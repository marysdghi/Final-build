import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EvermoreGiftStore, StoreError } from '../server/giftStore';
import {
  GIFT_CATALOG,
  createDefaultGreetingConfig,
  createDefaultItemConfig,
  createDefaultPackagingConfig,
  normalizeGiftCodeInput,
  formatGiftCodeForDisplay,
  buildInvitationMessageText,
} from './personalizedGifts';
import {
  buildWorldColliders,
  buildInteractables,
  getZoneNameAt,
  isPointInBuildingInterior,
} from './worldData';
import { resolveHorizontalCollisions } from './physics';

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'evermore-gifts-test-'));
}

test('Test 1: Existing account full lifecycle (create → finalize → mark sent → redeem → open → keep → thank you)', async () => {
  const dir = makeTempDir();
  try {
    const store = new EvermoreGiftStore({ dataDir: dir });
    const creator = (await store.createOrSignInAccount({ handle: 'elena', passphrase: 'secret', displayName: 'Elena' })).account;
    const friend = (await store.createOrSignInAccount({ handle: 'clara', passphrase: 'secret', displayName: 'Clara' })).account;

    // First-run claim locks creator access to Elena
    assert.equal((await store.getCreatorAuthStatus(creator.handle)).canClaimCreator, true);
    await store.claimFirstRunCreator(creator.handle);
    assert.equal(await store.isAuthorizedCreator(creator.handle), true);
    assert.equal(await store.isAuthorizedCreator(friend.handle), false);

    // Exact handle lookup succeeds without leaking a directory
    const found = await store.lookupRecipientByExactHandle('clara');
    assert.equal(found.found, true);
    assert.equal(found.recipient?.handle, 'clara');
    assert.equal((await store.lookupRecipientByExactHandle('nobody_here')).found, false);

    // Create & finalize draft bound to Clara
    const draft = await store.upsertDraft(creator, {
      recipientMode: 'existing',
      intendedRecipientHandle: 'clara',
      intendedRecipientLabel: 'Clara',
      item: { ...createDefaultItemConfig('snow_globe'), engraving: 'For Clara 2027' },
      packaging: createDefaultPackagingConfig(),
      greeting: { ...createDefaultGreetingConfig('2027'), recipientLabel: 'Clara', message: 'Happy New Year Clara!' },
      delivery: 'santa_sleigh',
    });
    assert.equal(draft.status, 'preparing');

    const { gift: readyGift, plaintextCode } = await store.finalizeGift(creator, draft.id);
    assert.equal(readyGift.status, 'ready');
    assert.ok(plaintextCode);
    assert.match(plaintextCode, /^EVMR-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);

    // Explicit external send confirmation updates status to 'sent'
    const sentGift = await store.confirmGiftSentExternally(creator, readyGift.id);
    assert.equal(sentGift.status, 'sent');
    assert.ok(sentGift.sentConfirmedAt);

    // Unrelated user cannot redeem a bound gift
    const intruder = (await store.createOrSignInAccount({ handle: 'mallory', passphrase: 'secret', displayName: 'Mallory' })).account;
    await assert.rejects(
      () => store.redeemCode(intruder, plaintextCode),
      (err: unknown) => err instanceof StoreError && err.status === 403
    );

    // Clara previews & redeems successfully
    const preview = await store.previewCodeForAccount(friend, plaintextCode);
    assert.equal(preview.valid, true);
    assert.equal(preview.senderDisplayName, 'Elena');
    assert.equal('itemName' in preview, false); // keeps gift sealed!

    const { gift: delivered } = await store.redeemCode(friend, plaintextCode);
    assert.equal(delivered.status, 'delivered');
    assert.equal(delivered.claimedRecipientHandle, 'clara');

    // Open → React → Keep in Collection (idempotent) → Thank You
    const opened = await store.openReceivedGift(friend, delivered.id);
    assert.equal(opened.status, 'opened');
    const reacted = await store.setGiftReaction(friend, delivered.id, 'love');
    assert.equal(reacted.reaction, 'love');
    const kept1 = await store.keepGiftInCollection(friend, delivered.id);
    const kept2 = await store.keepGiftInCollection(friend, delivered.id);
    assert.equal(kept1.gift.status, 'kept');
    assert.equal(kept1.entry.id, kept2.entry.id);
    assert.equal((await store.listIncomingGifts(friend)).collection.length, 1);

    const { letter } = await store.submitThankYouLetter(friend, delivered.id, {
      message: 'Thank you so much Elena, I love the snow globe!',
    });
    assert.equal(letter.readByCreator, false);
    assert.equal((await store.getUnreadCountsFor(creator.handle)).unreadThankYou, 1);
    await store.markThankYouRead(creator, delivered.id);
    assert.equal((await store.getUnreadCountsFor(creator.handle)).unreadThankYou, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Test 2: Unclaimed new-friend invite binds on first redemption', async () => {
  const dir = makeTempDir();
  try {
    const store = new EvermoreGiftStore({ dataDir: dir });
    const creator = (await store.createOrSignInAccount({ handle: 'host', passphrase: 'secret', displayName: 'Host' })).account;
    await store.claimFirstRunCreator(creator.handle);

    const draft = await store.upsertDraft(creator, {
      recipientMode: 'invite',
      intendedRecipientLabel: 'New Friend',
      item: createDefaultItemConfig('music_box'),
      packaging: createDefaultPackagingConfig(),
      greeting: { ...createDefaultGreetingConfig('2027'), message: 'Welcome to Evermore!' },
      delivery: 'express',
    });
    const { plaintextCode } = await store.finalizeGift(creator, draft.id);
    assert.ok(plaintextCode);

    // Friend signs up later and redeems the unbound invite
    const newcomer = (await store.createOrSignInAccount({ handle: 'sofia', passphrase: 'secret', displayName: 'Sofia' })).account;
    const { gift: redeemed } = await store.redeemCode(newcomer, plaintextCode.toLowerCase().replace(/-/g, ' '));
    assert.equal(redeemed.claimedRecipientHandle, 'sofia');
    assert.equal(redeemed.status, 'delivered');

    // Second account trying same already-redeemed PRIVATE code receives 409 already_redeemed
    const latecomer = (await store.createOrSignInAccount({ handle: 'alex', passphrase: 'secret', displayName: 'Alex' })).account;
    await assert.rejects(
      () => store.redeemCode(latecomer, plaintextCode),
      (err: unknown) => err instanceof StoreError && err.status === 409 && err.code === 'already_redeemed'
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Test 3: Concurrent redemption is atomic and single-use', async () => {
  const dir = makeTempDir();
  try {
    const store = new EvermoreGiftStore({ dataDir: dir });
    const creator = (await store.createOrSignInAccount({ handle: 'host', passphrase: 'secret', displayName: 'Host' })).account;
    await store.claimFirstRunCreator(creator.handle);
    const a = (await store.createOrSignInAccount({ handle: 'alice', passphrase: 'secret', displayName: 'Alice' })).account;
    const b = (await store.createOrSignInAccount({ handle: 'bob', passphrase: 'secret', displayName: 'Bob' })).account;

    const draft = await store.upsertDraft(creator, {
      recipientMode: 'invite',
      item: createDefaultItemConfig('ceramic_mug'),
      packaging: createDefaultPackagingConfig(),
      greeting: { ...createDefaultGreetingConfig('2027'), message: 'Cozy mug!' },
      delivery: 'postman',
    });
    const { plaintextCode } = await store.finalizeGift(creator, draft.id);
    assert.ok(plaintextCode);

    const results = await Promise.allSettled([
      store.redeemCode(a, plaintextCode),
      store.redeemCode(b, plaintextCode),
    ]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    assert.equal(fulfilled.length, 1, 'Exactly one concurrent redemption must succeed');
    assert.equal(rejected.length, 1, 'Exactly one concurrent redemption must fail');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Test 4: Persistence survives fresh store reload & plaintext code is NEVER stored on disk', async () => {
  const dir = makeTempDir();
  try {
    const store1 = new EvermoreGiftStore({ dataDir: dir });
    const creator = (await store1.createOrSignInAccount({ handle: 'host', passphrase: 'secret', displayName: 'Host' })).account;
    await store1.claimFirstRunCreator(creator.handle);
    const draft = await store1.upsertDraft(creator, {
      recipientMode: 'invite',
      item: createDefaultItemConfig('mini_lantern'),
      packaging: createDefaultPackagingConfig(),
      greeting: { ...createDefaultGreetingConfig('2027'), message: 'Shine bright!' },
      delivery: 'postman',
    });
    const { gift: finalized, plaintextCode } = await store1.finalizeGift(creator, draft.id);
    assert.ok(plaintextCode);

    // Check raw disk file contains NO plaintext code
    const rawDisk = fs.readFileSync(store1.getStoragePath(), 'utf8');
    const normalized = normalizeGiftCodeInput(plaintextCode);
    assert.equal(rawDisk.includes(plaintextCode), false, 'Formatted code must never appear on disk');
    assert.equal(rawDisk.includes(normalized), false, 'Normalized plaintext code must never appear on disk');

    // Reload brand-new store instance pointing at same directory
    const store2 = new EvermoreGiftStore({ dataDir: dir });
    const friend = (await store2.createOrSignInAccount({ handle: 'nina', passphrase: 'secret', displayName: 'Nina' })).account;
    const { gift: redeemed } = await store2.redeemCode(friend, plaintextCode);
    assert.equal(redeemed.id, finalized.id);
    await store2.openReceivedGift(friend, finalized.id);
    await store2.keepGiftInCollection(friend, finalized.id);

    // Third reload verifies collection entry persisted permanently
    const store3 = new EvermoreGiftStore({ dataDir: dir });
    const collection = (await store3.listIncomingGifts({ handle: 'nina', displayName: 'Nina' })).collection;
    assert.equal(collection.length, 1);
    assert.equal(collection[0].giftId, finalized.id);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Test 5: Creator authorization, isolation, and code revoke/regenerate', async () => {
  const dir = makeTempDir();
  try {
    const store = new EvermoreGiftStore({ dataDir: dir, ownerPasscodeEnv: 'wintersnow99' });
    const other = (await store.createOrSignInAccount({ handle: 'visitor', passphrase: 'secret', displayName: 'Visitor' })).account;
    const host = (await store.createOrSignInAccount({ handle: 'keeper', passphrase: 'secret', displayName: 'Keeper' })).account;

    // Default-deny before unlock
    assert.equal(await store.isAuthorizedCreator(other.handle), false);
    await assert.rejects(
      () => store.upsertDraft(other, { recipientMode: 'invite' }),
      (err: unknown) => err instanceof StoreError && err.status === 403
    );

    // Wrong passcode rejected, right passcode unlocks
    await assert.rejects(() => store.unlockCreatorWithPasscode(host.handle, 'wrong'));
    await store.unlockCreatorWithPasscode(host.handle, 'wintersnow99');
    assert.equal(await store.isAuthorizedCreator(host.handle), true);

    const draft = await store.upsertDraft(host, {
      recipientMode: 'invite',
      item: createDefaultItemConfig('plush_bear'),
      packaging: createDefaultPackagingConfig(),
      greeting: { ...createDefaultGreetingConfig('2027'), message: 'Cozy bear!' },
      delivery: 'postman',
    });
    const { gift: finalized, plaintextCode: oldCode } = await store.finalizeGift(host, draft.id);
    assert.ok(oldCode);

    // Regenerate revokes oldCode & issues working newCode
    const { plaintextCode: newCode } = await store.regenerateGiftCode(host, finalized.id);
    assert.ok(newCode);
    assert.notEqual(oldCode, newCode);

    await assert.rejects(
      () => store.redeemCode(other, oldCode),
      (err: unknown) => err instanceof StoreError && err.status === 410 && err.code === 'revoked_code'
    );
    const { gift: redeemed } = await store.redeemCode(other, newCode);
    assert.equal(redeemed.id, finalized.id);

    // Cannot regenerate once redeemed
    await assert.rejects(
      () => store.regenerateGiftCode(host, finalized.id),
      (err: unknown) => err instanceof StoreError && err.status === 409
    );

    // Visitor cannot access Creator Desk list
    await assert.rejects(
      () => store.listCreatorGifts(other),
      (err: unknown) => err instanceof StoreError && err.status === 403
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Test 6: Catalog integrity, code formatting helpers & Gift Atelier interior pocket safety', () => {
  assert.equal(GIFT_CATALOG.length, 7);
  const formatted = formatGiftCodeForDisplay('ABCD2345EFGH6789');
  assert.equal(formatted, 'EVMR-ABCD-2345-EFGH-6789');
  const msg = buildInvitationMessageText({ recipientLabel: 'Clara', creatorDisplayName: 'Elena', code: formatted, yearLabel: '2027' });
  assert.ok(msg.includes(formatted) && msg.includes('Clara') && msg.includes('Redeem a Gift'));

  // Gift Atelier twin-wing interior zone & collider pocket
  assert.equal(getZoneNameAt(-120, 0), 'Gift Atelier & Post Office');
  assert.equal(isPointInBuildingInterior(-124, 0), 'gift_atelier');
  const colliders = buildWorldColliders();
  const interactables = buildInteractables();
  assert.ok(interactables.some((i) => i.id === 'i_atelier_door'));
  assert.ok(interactables.some((i) => i.id === 'i_atelier_exit'));
  assert.ok(interactables.some((i) => i.id === 'i_atelier_table'));
  assert.ok(interactables.some((i) => i.id === 'i_atelier_counter'));
  assert.ok(interactables.some((i) => i.id === 'i_atelier_pickup'));
  assert.ok(interactables.some((i) => i.id === 'i_atelier_desk'));

  // Player stays inside Gift Atelier pocket (not clamped to globe radius)
  const moved = resolveHorizontalCollisions(-120, 0, 2.2, 0.35, colliders);
  assert.ok(moved.x < -112 && moved.x > -128, `Expected player to remain inside Atelier pocket, got x=${moved.x}`);
  assert.ok(moved.z < 4.7 && moved.z > -4.7, `Expected player to remain inside Atelier pocket, got z=${moved.z}`);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EvermoreGiftStore, StoreError } from './giftStore';
import { SupabasePostgresAdapter } from './postgresGiftAdapter';
import { resolveGiftStorage } from './storageFactory';
import {
  createDefaultGreetingConfig,
  createDefaultItemConfig,
  createDefaultPackagingConfig,
  createNeutralTestGiftDraft,
  normalizeGiftCodeInput,
} from '../game/personalizedGifts';

function makeTempDir(prefix = 'evermore-infra-test-'): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

async function setupNeutralGift(store: EvermoreGiftStore, creator: { handle: string; displayName: string }, opts?: {
  recipientMode?: 'existing' | 'invite';
  intendedRecipientHandle?: string;
  recipientId?: string | null;
}) {
  const neutral = createNeutralTestGiftDraft();
  return store.upsertDraft(creator, {
    ...neutral,
    recipientId: opts?.recipientId ?? null,
    recipientMode: opts?.recipientMode ?? 'invite',
    intendedRecipientHandle: opts?.intendedRecipientHandle,
    intendedRecipientLabel: opts?.intendedRecipientHandle ? 'Test Recipient' : 'Neutral Test Friend',
    item: { ...createDefaultItemConfig('snow_globe'), engraving: 'Evermore Test' },
    packaging: createDefaultPackagingConfig(),
    greeting: { ...createDefaultGreetingConfig('2027'), message: 'Neutral infrastructure verification gift.' },
  });
}

test('Infra 1: Creator authentication (env handles, timing-safe passcode, first-run claim lock)', async () => {
  const dir1 = makeTempDir();
  const dir2 = makeTempDir();
  const dir3 = makeTempDir();
  try {
    // 1a. Env handle allowlist
    const sHandles = new EvermoreGiftStore({ dataDir: dir1, creatorHandlesEnv: 'alice, creator_one' });
    const c1 = (await sHandles.createOrSignInAccount({ handle: 'creator_one', passphrase: 'pass_one' })).account;
    const v1 = (await sHandles.createOrSignInAccount({ handle: 'visitor', passphrase: 'pass_two' })).account;
    assert.equal(await sHandles.isAuthorizedCreator(c1.handle), true);
    assert.equal(await sHandles.isAuthorizedCreator(v1.handle), false);
    assert.equal((await sHandles.getCreatorAuthStatus(v1.handle)).canClaimCreator, false);
    await assert.rejects(
      () => sHandles.claimFirstRunCreator(v1.handle),
      (err: unknown) => err instanceof StoreError && err.status === 403 && err.code === 'claim_disabled'
    );

    // 1b. Env passcode unlock (no hardcoded default)
    const sPass = new EvermoreGiftStore({ dataDir: dir2, ownerPasscodeEnv: 'S3cr3t-Winters!' });
    const u2 = (await sPass.createOrSignInAccount({ handle: 'keeper', passphrase: 'keeper_pass' })).account;
    assert.equal(await sPass.isAuthorizedCreator(u2.handle), false);
    await assert.rejects(
      () => sPass.unlockCreatorWithPasscode(u2.handle, 'EVERMORE-OWNER'),
      (err: unknown) => err instanceof StoreError && err.status === 401
    );
    await sPass.unlockCreatorWithPasscode(u2.handle, 'S3cr3t-Winters!');
    assert.equal(await sPass.isAuthorizedCreator(u2.handle), true);

    // 1c. First-run claim locks out second user
    const sClaim = new EvermoreGiftStore({ dataDir: dir3 });
    const first = (await sClaim.createOrSignInAccount({ handle: 'first', passphrase: 'first_pass' })).account;
    const second = (await sClaim.createOrSignInAccount({ handle: 'second', passphrase: 'second_pass' })).account;
    await sClaim.claimFirstRunCreator(first.handle);
    assert.equal(await sClaim.isAuthorizedCreator(first.handle), true);
    assert.equal(await sClaim.isAuthorizedCreator(second.handle), false);
    await assert.rejects(
      () => sClaim.claimFirstRunCreator(second.handle),
      (err: unknown) => err instanceof StoreError && err.status === 409 && err.code === 'already_claimed'
    );
  } finally {
    fs.rmSync(dir1, { recursive: true, force: true });
    fs.rmSync(dir2, { recursive: true, force: true });
    fs.rmSync(dir3, { recursive: true, force: true });
  }
});

test('Infra 2: Unauthorized dashboard access is blocked with 403 on all creator routes', async () => {
  const dir = makeTempDir();
  try {
    const store = new EvermoreGiftStore({ dataDir: dir, creatorHandlesEnv: 'owner' });
    const owner = (await store.createOrSignInAccount({ handle: 'owner', passphrase: 'owner_pass' })).account;
    const intruder = (await store.createOrSignInAccount({ handle: 'intruder', passphrase: 'intruder_pass' })).account;

    const draft = await setupNeutralGift(store, owner);
    const { codeRecord } = await store.finalizeGift(owner, draft.id, { codeType: 'PRIVATE' });
    assert.ok(codeRecord);

    const checks: Array<() => Promise<unknown>> = [
      () => store.listCreatorGifts(intruder),
      () => store.listRecipients(intruder),
      () => store.upsertRecipient(intruder, { displayName: 'Spoof' }),
      () => store.listGiftCodes(intruder),
      () => store.listRedemptionHistory(intruder),
      () => store.exportCreatorRegistry(intruder),
      () => store.upsertDraft(intruder, { recipientMode: 'invite' }),
      () => store.revokeGiftCode(intruder, codeRecord.id),
      () => store.upsertLetter(intruder, { title: 'Bad', body: 'Blocked' }),
      () => store.upsertMemory(intruder, { title: 'Bad' }),
    ];
    for (const fn of checks) {
      await assert.rejects(fn, (err: unknown) => err instanceof StoreError && err.status === 403);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Infra 3: Private code generation hashes at rest, uses 80-bit format, and never leaks secrets on export', async () => {
  const dir = makeTempDir();
  try {
    const store = new EvermoreGiftStore({ dataDir: dir, creatorHandlesEnv: 'owner', codePepperEnv: 'test-pepper-123' });
    const owner = (await store.createOrSignInAccount({ handle: 'owner', passphrase: 'owner_pass' })).account;
    const draft = await setupNeutralGift(store, owner);
    const { plaintextCode, codeRecord } = await store.finalizeGift(store.mode === 'local_json' ? owner : owner, draft.id, {
      codeType: 'PRIVATE',
    });
    assert.ok(plaintextCode);
    assert.ok(codeRecord);
    assert.match(plaintextCode, /^EVMR-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    assert.equal(codeRecord.codeType, 'PRIVATE');
    assert.equal(codeRecord.usageLimit, 1);

    const disk = fs.readFileSync(store.getStoragePath(), 'utf8');
    assert.equal(disk.includes(plaintextCode), false);
    assert.equal(disk.includes(normalizeGiftCodeInput(plaintextCode)), false);

    const exported = JSON.stringify(await store.exportCreatorRegistry(owner));
    assert.equal(exported.includes('codeHash'), false);
    assert.equal(exported.includes('passHashHex'), false);
    assert.equal(exported.includes('tokenHash'), false);
    assert.equal(exported.includes('"salt"'), false);
    assert.equal(exported.includes(plaintextCode), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Infra 4, 5 & 6: Correct private redemption, wrong recipient rejection, and duplicate private redemption rejection', async () => {
  const dir = makeTempDir();
  try {
    const store = new EvermoreGiftStore({ dataDir: dir, creatorHandlesEnv: 'owner' });
    const owner = (await store.createOrSignInAccount({ handle: 'owner', passphrase: 'owner_pass' })).account;
    const intended = (await store.createOrSignInAccount({ handle: 'target', passphrase: 'target_pass', displayName: 'Target' })).account;
    const wrongUser = (await store.createOrSignInAccount({ handle: 'other', passphrase: 'other_pass', displayName: 'Other' })).account;

    const rec = await store.upsertRecipient(owner, {
      accountHandle: 'target',
      displayName: 'Target Friend',
      relationship: 'Test',
      privateNotes: 'Secret creator note',
    });
    const draft = await setupNeutralGift(store, owner, {
      recipientMode: 'existing',
      intendedRecipientHandle: 'target',
      recipientId: rec.id,
    });
    const { plaintextCode } = await store.finalizeGift(owner, draft.id, { codeType: 'PRIVATE' });
    assert.ok(plaintextCode);

    // Wrong recipient rejected (Infra 5)
    await assert.rejects(
      () => store.redeemCode(wrongUser, plaintextCode),
      (err: unknown) => err instanceof StoreError && err.status === 403 && err.code === 'recipient_mismatch'
    );

    // Intended recipient redeems (Infra 4)
    const redeemed = await store.redeemCode(intended, plaintextCode);
    assert.equal(redeemed.codeType, 'PRIVATE');
    assert.equal(redeemed.gift.status, 'delivered');
    assert.equal(redeemed.gift.recipientId, null); // internal recipientId not exposed to recipient

    // Duplicate redemption by same account rejected (Infra 6a)
    await assert.rejects(
      () => store.redeemCode(intended, plaintextCode),
      (err: unknown) => err instanceof StoreError && err.status === 409 && err.code === 'already_redeemed'
    );

    // Duplicate redemption by another account rejected (Infra 6b)
    await assert.rejects(
      () => store.redeemCode(wrongUser, plaintextCode),
      (err: unknown) => err instanceof StoreError && err.status === 409 && err.code === 'already_redeemed'
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Infra 7 & 8: Shared code multi-recipient redemption, usage limit enforcement, privacy masking, and duplicate per account', async () => {
  const dir = makeTempDir();
  try {
    const store = new EvermoreGiftStore({ dataDir: dir, creatorHandlesEnv: 'owner' });
    const owner = (await store.createOrSignInAccount({ handle: 'owner', passphrase: 'owner_pass' })).account;
    const u1 = (await store.createOrSignInAccount({ handle: 'guest_one', passphrase: 'pass_one', displayName: 'Guest One' })).account;
    const u2 = (await store.createOrSignInAccount({ handle: 'guest_two', passphrase: 'pass_two', displayName: 'Guest Two' })).account;
    const u3 = (await store.createOrSignInAccount({ handle: 'guest_three', passphrase: 'pass_three', displayName: 'Guest Three' })).account;

    const draft = await setupNeutralGift(store, owner, { recipientMode: 'invite' });
    const { plaintextCode, codeRecord } = await store.finalizeGift(owner, draft.id, {
      codeType: 'SHARED',
      usageLimit: 2,
    });
    assert.ok(plaintextCode);
    assert.equal(codeRecord?.codeType, 'SHARED');
    assert.equal(codeRecord?.usageLimit, 2);

    // Preview masks private recipient label
    const preview = await store.previewCodeForAccount(u1, plaintextCode);
    assert.equal(preview.codeType, 'SHARED');
    assert.equal(preview.recipientLabel, 'Evermore Guest');

    // Guest 1 & Guest 2 succeed
    const r1 = await store.redeemCode(u1, plaintextCode);
    assert.equal(r1.codeType, 'SHARED');
    assert.equal(r1.gift.intendedRecipientLabel, 'Evermore Guest');
    assert.equal(r1.gift.claimedRecipientDisplayName, null);

    // Duplicate redemption by Guest 1 rejected (Infra 8)
    await assert.rejects(
      () => store.redeemCode(u1, plaintextCode),
      (err: unknown) => err instanceof StoreError && err.status === 409 && err.code === 'already_redeemed'
    );

    const r2 = await store.redeemCode(u2, plaintextCode);
    assert.equal(r2.codeType, 'SHARED');
    assert.equal(r2.gift.id, r1.gift.id);

    // Third user blocked by usage limit
    await assert.rejects(
      () => store.redeemCode(u3, plaintextCode),
      (err: unknown) => err instanceof StoreError && err.status === 410 && err.code === 'usage_limit_reached'
    );

    // Creator sees both redemptions in history
    const history = await store.listRedemptionHistory(owner, draft.id);
    assert.equal(history.length, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Infra 9 & 10: Revoked and expired codes are strictly rejected', async () => {
  const dir = makeTempDir();
  try {
    const store = new EvermoreGiftStore({ dataDir: dir, creatorHandlesEnv: 'owner' });
    const owner = (await store.createOrSignInAccount({ handle: 'owner', passphrase: 'owner_pass' })).account;
    const guest = (await store.createOrSignInAccount({ handle: 'guest', passphrase: 'guest_pass' })).account;

    const draft = await setupNeutralGift(store, owner);
    const issued = await store.finalizeGift(owner, draft.id, { codeType: 'PRIVATE' });
    assert.ok(issued.codeRecord && issued.plaintextCode);

    // Revoke code (Infra 9)
    const revoked = await store.revokeGiftCode(owner, issued.codeRecord.id);
    assert.equal(revoked.status, 'revoked');
    await assert.rejects(
      () => store.redeemCode(guest, issued.plaintextCode!),
      (err: unknown) => err instanceof StoreError && err.status === 410 && err.code === 'revoked_code'
    );

    // Expired code (Infra 10)
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    const exp = await store.issueGiftCode(owner, draft.id, {
      codeType: 'SHARED',
      usageLimit: 5,
      expiresAt: pastIso,
    });
    await assert.rejects(
      () => store.redeemCode(guest, exp.plaintextCode),
      (err: unknown) => err instanceof StoreError && err.status === 410 && err.code === 'expired_code'
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Infra 11: Concurrent PRIVATE (exactly 1 wins) and SHARED (exactly usageLimit win) redemptions', async () => {
  const dir = makeTempDir();
  try {
    const store = new EvermoreGiftStore({ dataDir: dir, creatorHandlesEnv: 'owner' });
    const owner = (await store.createOrSignInAccount({ handle: 'owner', passphrase: 'owner_pass' })).account;
    const users = await Promise.all(
      ['u1', 'u2', 'u3', 'u4', 'u5'].map(async (h) =>
        (await store.createOrSignInAccount({ handle: h, passphrase: `${h}_pass` })).account
      )
    );

    // PRIVATE race
    const privDraft = await setupNeutralGift(store, owner);
    const { plaintextCode: privCode } = await store.finalizeGift(owner, privDraft.id, { codeType: 'PRIVATE' });
    const privResults = await Promise.allSettled(users.map((u) => store.redeemCode(u, privCode!)));
    assert.equal(privResults.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal((await store.listRedemptionHistory(owner, privDraft.id)).length, 1);

    // SHARED race with usageLimit = 2
    const sharedDraft = await setupNeutralGift(store, owner);
    const { plaintextCode: sharedCode } = await store.finalizeGift(owner, sharedDraft.id, {
      codeType: 'SHARED',
      usageLimit: 2,
    });
    const sharedResults = await Promise.allSettled(users.map((u) => store.redeemCode(u, sharedCode!)));
    assert.equal(sharedResults.filter((r) => r.status === 'fulfilled').length, 2);
    assert.equal((await store.listRedemptionHistory(owner, sharedDraft.id)).length, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Infra 12 & 13: Private letter/memory access isolation and private collection isolation', async () => {
  const dir = makeTempDir();
  try {
    const store = new EvermoreGiftStore({ dataDir: dir, creatorHandlesEnv: 'owner' });
    const owner = (await store.createOrSignInAccount({ handle: 'owner', passphrase: 'owner_pass' })).account;
    const alice = (await store.createOrSignInAccount({ handle: 'alice', passphrase: 'alice_pass' })).account;
    const bob = (await store.createOrSignInAccount({ handle: 'bob', passphrase: 'bob_pass' })).account;

    const draft = await setupNeutralGift(store, owner, {
      recipientMode: 'existing',
      intendedRecipientHandle: 'alice',
    });
    const { plaintextCode } = await store.finalizeGift(owner, draft.id, { codeType: 'PRIVATE' });
    await store.redeemCode(alice, plaintextCode!);
    await store.openReceivedGift(alice, draft.id);
    await store.keepGiftInCollection(alice, draft.id);

    // Private letter & memory for Alice only
    await store.upsertLetter(owner, {
      giftId: draft.id,
      recipientHandle: 'alice',
      title: 'Private Note for Alice',
      body: 'Only Alice and creator may read this.',
      isPrivate: true,
    });
    await store.upsertMemory(owner, {
      giftId: draft.id,
      recipientHandle: 'alice',
      title: 'Private Memory',
      caption: 'Hidden from Bob.',
      isPrivate: true,
    });

    // Shared (non-private) gift-attached letter visible to Alice (redeemer), not Bob
    await store.upsertLetter(owner, {
      giftId: draft.id,
      title: 'Attached Greeting',
      body: 'Visible to holders of this gift.',
      isPrivate: false,
    });

    // Letter/memory isolation (Infra 12)
    assert.equal((await store.listLettersForUser(owner)).length, 2);
    assert.equal((await store.listLettersForUser(alice)).length, 2);
    assert.equal((await store.listLettersForUser(bob)).length, 0);
    assert.equal((await store.listMemoriesForUser(owner)).length, 1);
    assert.equal((await store.listMemoriesForUser(alice)).length, 1);
    assert.equal((await store.listMemoriesForUser(bob)).length, 0);

    // Collection isolation (Infra 13)
    assert.equal((await store.listIncomingGifts(alice)).collection.length, 1);
    assert.equal((await store.listIncomingGifts(bob)).collection.length, 0);
    await assert.rejects(
      () => store.getGiftByIdForUser(bob, draft.id),
      (err: unknown) => err instanceof StoreError && err.status === 403
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Infra 14 & 15: Persistence after application restart and after new login session', async () => {
  const dir = makeTempDir();
  try {
    const store1 = new EvermoreGiftStore({ dataDir: dir, creatorHandlesEnv: 'owner' });
    const owner = (await store1.createOrSignInAccount({ handle: 'owner', passphrase: 'owner_pass' })).account;
    const friend = (await store1.createOrSignInAccount({ handle: 'friend', passphrase: 'friend_pass' })).account;

    const rec = await store1.upsertRecipient(owner, { accountHandle: 'friend', displayName: 'Friend' });
    const draft = await setupNeutralGift(store1, owner, {
      recipientMode: 'existing',
      intendedRecipientHandle: 'friend',
      recipientId: rec.id,
    });
    const { plaintextCode } = await store1.finalizeGift(owner, draft.id, { codeType: 'PRIVATE' });
    await store1.redeemCode(friend, plaintextCode!);
    await store1.openReceivedGift(friend, draft.id);
    await store1.keepGiftInCollection(friend, draft.id);

    // Simulate application restart with fresh store instance (Infra 14)
    const store2 = new EvermoreGiftStore({ dataDir: dir, creatorHandlesEnv: 'owner' });
    assert.equal((await store2.listRecipients(owner)).length, 1);
    assert.equal((await store2.listCreatorGifts(owner)).gifts.length, 1);
    assert.equal((await store2.listRedemptionHistory(owner)).length, 1);
    assert.equal((await store2.listIncomingGifts(friend)).collection.length, 1);

    // Simulate brand-new login session (Infra 15)
    const loginRes = await store2.createOrSignInAccount({ handle: 'friend', passphrase: 'friend_pass' });
    assert.equal(loginRes.created, false);
    const session = await store2.getSession(loginRes.token);
    assert.ok(session);
    const col = (await store2.listIncomingGifts(session)).collection;
    assert.equal(col.length, 1);
    assert.equal(col[0].giftId, draft.id);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Infra 16: Database connection failure handling and production fail-closed without DB URL', async () => {
  // 16a. Production without SUPABASE_DB_URL / DATABASE_URL fails closed (no ephemeral JSON fallback)
  const prodResolved = resolveGiftStorage({ NODE_ENV: 'production' });
  assert.equal(prodResolved.mode, 'unconfigured_production');
  assert.equal(prodResolved.adapter, null);
  const prodHealth = await prodResolved.getHealth();
  assert.equal(prodHealth.ok, false);
  assert.equal(prodHealth.connected, false);
  assert.throws(
    () => prodResolved.requireAdapter(),
    (err: unknown) => err instanceof StoreError && err.status === 503 && err.code === 'db_not_configured'
  );

  // 16b. Postgres adapter maps connection failures to 503 db_unavailable without leaking credentials
  const fakeSecretConn = 'postgresql://evermore_user:TOP_SECRET_PASS@db.invalid.local:5432/postgres';
  const failingPool = {
    query: async () => {
      const e = new Error(`connect ECONNREFUSED ${fakeSecretConn}`) as Error & { code: string };
      e.code = 'ECONNREFUSED';
      throw e;
    },
    connect: async () => {
      const e = new Error(`connect ECONNREFUSED ${fakeSecretConn}`) as Error & { code: string };
      e.code = 'ECONNREFUSED';
      throw e;
    },
    end: async () => {},
  };
  const pgAdapter = new SupabasePostgresAdapter({
    connectionString: fakeSecretConn,
    poolFactory: () => failingPool,
  });

  const health = await pgAdapter.healthCheck();
  assert.equal(health.ok, false);
  assert.equal(health.connected, false);
  assert.equal(JSON.stringify(health).includes('TOP_SECRET_PASS'), false);

  await assert.rejects(
    () => pgAdapter.lookupRecipientByExactHandle('alice'),
    (err: unknown) =>
      err instanceof StoreError &&
      err.status === 503 &&
      err.code === 'db_unavailable' &&
      !err.message.includes('TOP_SECRET_PASS')
  );
  await pgAdapter.close();

  // 16c. Ensure no hardcoded EVERMORE-OWNER default exists in server.ts or GameModals.tsx
  const serverSrc = fs.readFileSync('server.ts', 'utf8');
  const modalsSrc = fs.readFileSync('src/components/GameModals.tsx', 'utf8');
  assert.equal(serverSrc.includes('EVERMORE-OWNER'), false, 'server.ts must not contain EVERMORE-OWNER fallback');
  assert.equal(modalsSrc.includes('EVERMORE-OWNER'), false, 'GameModals.tsx must not contain EVERMORE-OWNER placeholder');
});

test('Infra 17: URL scheme validation, non-secret config warnings, and PostgreSQL 23505 conflict mapping', async () => {
  // 17a. HTTPS project API URL pasted into SUPABASE_DB_URL is rejected fail-closed without leaking URL
  const badUrlResolved = resolveGiftStorage({
    NODE_ENV: 'production',
    SUPABASE_DB_URL: 'https://secret-ref.supabase.co',
  });
  assert.equal(badUrlResolved.mode, 'unconfigured_production');
  assert.equal(badUrlResolved.adapter, null);
  assert.equal(badUrlResolved.startupWarning?.includes('secret-ref'), false);
  assert.throws(
    () => badUrlResolved.requireAdapter(),
    (err: unknown) => err instanceof StoreError && err.status === 503 && err.code === 'invalid_db_url'
  );

  // 17b. Weak/legacy passcode and passcode==pepper emit warnings without leaking secret values
  const dir = makeTempDir();
  try {
    const reusedSecret = 'SuperSecretReusedValue-999!';
    const reusedResolved = resolveGiftStorage({
      NODE_ENV: 'development',
      EVERMORE_DATA_DIR: dir,
      OWNER_ADMIN_PASSCODE: reusedSecret,
      GIFT_CODE_PEPPER: reusedSecret,
    });
    assert.ok(reusedResolved.startupWarning?.includes('distinct secrets'));
    assert.equal(reusedResolved.startupWarning?.includes(reusedSecret), false);

    const legacyResolved = resolveGiftStorage({
      NODE_ENV: 'development',
      EVERMORE_DATA_DIR: dir,
      OWNER_ADMIN_PASSCODE: 'EVERMORE-OWNER',
    });
    assert.ok(legacyResolved.startupWarning?.includes('deprecated legacy value'));
    assert.equal(legacyResolved.startupWarning?.includes('EVERMORE-OWNER'), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // 17c. Postgres adapter maps PG 23505 unique constraint errors to 409 StoreErrors
  const uniqueErr = Object.assign(new Error('duplicate key value violates unique constraint'), { code: '23505' });
  const conflictPool = {
    query: async (sql: string) => {
      if (sql.includes('FROM evermore_accounts')) return { rows: [{ handle: 'alice', display_name: 'Alice' }], rowCount: 1 };
      if (sql.includes('INSERT INTO recipients')) throw uniqueErr;
      return { rows: [], rowCount: 0 };
    },
    connect: async () => ({
      query: async (sql: string) => {
        if (sql === 'BEGIN' || sql === 'ROLLBACK' || sql === 'COMMIT') return { rows: [], rowCount: 0 };
        if (sql.includes('SELECT handle, display_name, pass_salt')) return { rows: [], rowCount: 0 };
        if (sql.includes('INSERT INTO evermore_accounts')) throw uniqueErr;
        return { rows: [], rowCount: 0 };
      },
      release: () => {},
    }),
    end: async () => {},
  };
  const pgAdapter = new SupabasePostgresAdapter({
    connectionString: 'postgresql://localhost:5432/evermore_test',
    creatorHandlesEnv: 'owner',
    poolFactory: () => conflictPool as any,
  });

  await assert.rejects(
    () => pgAdapter.createOrSignInAccount({ handle: 'racer', passphrase: 'valid_password' }),
    (err: unknown) => err instanceof StoreError && err.status === 409 && err.code === 'handle_taken'
  );
  await assert.rejects(
    () => pgAdapter.upsertRecipient({ handle: 'owner', displayName: 'Owner' }, { accountHandle: 'alice', displayName: 'Alice' }),
    (err: unknown) => err instanceof StoreError && err.status === 409 && err.code === 'duplicate_recipient'
  );
  await pgAdapter.close();
});


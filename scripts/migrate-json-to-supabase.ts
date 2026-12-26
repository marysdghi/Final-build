/**
 * Safe, idempotent migration script: Local JSON store -> Supabase PostgreSQL
 *
 * Usage:
 *   SUPABASE_DB_URL="postgres://..." npx tsx scripts/migrate-json-to-supabase.ts
 *   SUPABASE_DB_URL="postgres://..." npx tsx scripts/migrate-json-to-supabase.ts --input ./data/evermore-store.json --dry-run
 *
 * Safety guarantees:
 *   - Never deletes or truncates existing PostgreSQL records.
 *   - Never overwrites conflicting rows (uses ON CONFLICT DO NOTHING).
 *   - Never prints passphrases, token hashes, code hashes, or raw secrets.
 *   - Never modifies or deletes the source JSON file.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

function parseArgs(argv: string[]) {
  let inputPath = path.resolve(process.env.EVERMORE_DATA_DIR || path.join(process.cwd(), 'data'), 'evermore-store.json');
  let dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--input' && argv[i + 1]) {
      inputPath = path.resolve(argv[++i]);
    } else if (argv[i] === '--dry-run') {
      dryRun = true;
    }
  }
  return { inputPath, dryRun };
}

function getPgSslConfig(connStr: string) {
  const mode = (process.env.PGSSLMODE || '').toLowerCase();
  if (mode === 'disable' || /localhost|127\.0\.0\.1/.test(connStr)) {
    return undefined;
  }
  return { rejectUnauthorized: mode === 'verify-full' || mode === 'verify-ca' };
}

async function main() {
  const { inputPath, dryRun } = parseArgs(process.argv.slice(2));
  const dbUrl = (process.env.SUPABASE_DB_URL || process.env.DATABASE_URL || '').trim();

  if (!fs.existsSync(inputPath)) {
    console.error(`Source JSON file not found: ${inputPath}`);
    process.exit(1);
  }
  const raw = fs.readFileSync(inputPath, 'utf8');
  const data = JSON.parse(raw) as Record<string, unknown>;

  const accounts = Array.isArray(data.accounts) ? data.accounts : [];
  const recipients = Array.isArray(data.recipients) ? data.recipients : [];
  const gifts = Array.isArray(data.gifts) ? data.gifts : [];
  const giftCredentials = Array.isArray(data.giftCredentials) ? data.giftCredentials : [];
  const giftItems = Array.isArray(data.giftItems) ? data.giftItems : [];
  const redemptionHistory = Array.isArray(data.redemptionHistory) ? data.redemptionHistory : [];
  const collection = Array.isArray(data.collection) ? data.collection : [];
  const letters = Array.isArray(data.letters) ? data.letters : [];
  const memories = Array.isArray(data.memories) ? data.memories : [];
  const giftEvents = Array.isArray(data.giftEvents) ? data.giftEvents : [];
  const thankYouLetters = Array.isArray(data.thankYouLetters) ? data.thankYouLetters : [];
  const mailboxLetters = Array.isArray(data.mailboxLetters) ? data.mailboxLetters : [];
  const mailboxGifts = Array.isArray(data.mailboxGifts) ? data.mailboxGifts : [];

  console.log('Evermore JSON -> Supabase migration summary (source unchanged):');
  console.log({
    inputPath,
    dryRun,
    accounts: accounts.length,
    recipients: recipients.length,
    gifts: gifts.length,
    giftCodes: giftCredentials.length,
    giftItems: giftItems.length,
    redemptionHistory: redemptionHistory.length,
    collection: collection.length,
    letters: letters.length,
    memories: memories.length,
    giftEvents: giftEvents.length,
    thankYouLetters: thankYouLetters.length,
    mailboxLetters: mailboxLetters.length,
    mailboxGifts: mailboxGifts.length,
  });

  if (dryRun) {
    console.log('Dry run complete. No database writes were made.');
    return;
  }

  if (!dbUrl) {
    console.error('Missing SUPABASE_DB_URL or DATABASE_URL environment variable.');
    process.exit(1);
  }
  if (!/^postgres(ql)?:\/\//i.test(dbUrl)) {
    console.error('SUPABASE_DB_URL / DATABASE_URL must start with postgres:// or postgresql:// (not https://).');
    process.exit(1);
  }

  const pool = new Pool({
    connectionString: dbUrl,
    ssl: getPgSslConfig(dbUrl),
    max: 3,
    connectionTimeoutMillis: 8000,
  });

  const client = await pool.connect();
  const inserted: Record<string, number> = {};
  const track = (key: string, rowCount: number | null) => {
    inserted[key] = (inserted[key] || 0) + (rowCount || 0);
  };

  try {
    await client.query('BEGIN');

    for (const a of accounts as any[]) {
      const r = await client.query(
        `INSERT INTO evermore_accounts (handle, display_name, pass_salt, pass_hash_hex, created_at)
         VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, NOW()))
         ON CONFLICT (handle) DO NOTHING`,
        [a.handle, a.displayName, a.salt, a.passHashHex, a.createdAt || null]
      );
      track('accounts', r.rowCount);
    }

    const creatorAuth = (data.creatorAuth && typeof data.creatorAuth === 'object' ? data.creatorAuth : {}) as any;
    if (creatorAuth.claimedCreatorHandle || (Array.isArray(creatorAuth.unlockedHandles) && creatorAuth.unlockedHandles.length > 0)) {
      await client.query(
        `INSERT INTO creator_auth_state (id, claimed_creator_handle, claimed_at, unlocked_handles)
         VALUES (1, $1, $2::timestamptz, $3::text[])
         ON CONFLICT (id) DO UPDATE
           SET claimed_creator_handle = COALESCE(creator_auth_state.claimed_creator_handle, EXCLUDED.claimed_creator_handle),
               claimed_at = COALESCE(creator_auth_state.claimed_at, EXCLUDED.claimed_at),
               unlocked_handles = (
                 SELECT ARRAY(SELECT DISTINCT unnest(creator_auth_state.unlocked_handles || EXCLUDED.unlocked_handles))
               )`,
        [
          creatorAuth.claimedCreatorHandle || null,
          creatorAuth.claimedAt || null,
          Array.isArray(creatorAuth.unlockedHandles) ? creatorAuth.unlockedHandles : [],
        ]
      );
    }

    for (const rec of recipients as any[]) {
      const r = await client.query(
        `INSERT INTO recipients (id, creator_handle, account_handle, display_name, relationship, private_notes, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7::timestamptz, NOW()), COALESCE($8::timestamptz, NOW()))
         ON CONFLICT DO NOTHING`,
        [rec.id, rec.creatorHandle, rec.accountHandle || null, rec.displayName, rec.relationship || '', rec.privateNotes || '', rec.createdAt || null, rec.updatedAt || null]
      );
      track('recipients', r.rowCount);
    }

    for (const g of gifts as any[]) {
      const r = await client.query(
        `INSERT INTO gifts (
           id, creator_handle, creator_display_name, recipient_id,
           intended_recipient_handle, intended_recipient_display_name, intended_recipient_label,
           claimed_recipient_handle, claimed_recipient_display_name, recipient_mode,
           item_name, item_config, packaging_config, greeting_config, content_package,
           delivery_presentation, status, is_published, reaction, kept_in_collection,
           created_at, updated_at, finalized_at, sent_confirmed_at, redeemed_at, delivered_at, opened_at, kept_at
         ) VALUES (
           $1, $2, $3, $4,
           $5, $6, $7,
           $8, $9, $10,
           $11, $12::jsonb, $13::jsonb, $14::jsonb, $15::jsonb,
           $16, $17, $18, $19, $20,
           COALESCE($21::timestamptz, NOW()), COALESCE($22::timestamptz, NOW()),
           $23::timestamptz, $24::timestamptz, $25::timestamptz, $26::timestamptz, $27::timestamptz, $28::timestamptz
         )
         ON CONFLICT (id) DO NOTHING`,
        [
          g.id,
          g.creatorHandle,
          g.creatorDisplayName,
          g.recipientId || null,
          g.intendedRecipientHandle || null,
          g.intendedRecipientDisplayName || null,
          g.intendedRecipientLabel || 'Dear Friend',
          g.claimedRecipientHandle || null,
          g.claimedRecipientDisplayName || null,
          g.recipientMode === 'existing' ? 'existing' : 'invite',
          g.itemName,
          JSON.stringify(g.item || {}),
          JSON.stringify(g.packaging || {}),
          JSON.stringify(g.greeting || {}),
          JSON.stringify(g.contentPackage || {}),
          g.delivery || 'postman',
          g.status || 'preparing',
          g.isPublished ?? (g.status !== 'preparing'),
          g.reaction || null,
          Boolean(g.keptInCollection),
          g.createdAt || null,
          g.updatedAt || null,
          g.finalizedAt || null,
          g.sentConfirmedAt || null,
          g.redeemedAt || null,
          g.deliveredAt || null,
          g.openedAt || null,
          g.keptAt || null,
        ]
      );
      track('gifts', r.rowCount);
    }

    for (const gi of giftItems as any[]) {
      const r = await client.query(
        `INSERT INTO gift_items (id, gift_id, catalog_id, title, description, config, sort_order, created_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, COALESCE($8::timestamptz, NOW()))
         ON CONFLICT (id) DO NOTHING`,
        [gi.id, gi.giftId, gi.catalogId, gi.title, gi.description || '', JSON.stringify(gi.config || {}), gi.sortOrder || 0, gi.createdAt || null]
      );
      track('giftItems', r.rowCount);
    }

    for (const c of giftCredentials as any[]) {
      const codeType = c.codeType === 'SHARED' ? 'SHARED' : 'PRIVATE';
      const usageLimit = codeType === 'PRIVATE' ? 1 : (typeof c.usageLimit === 'number' ? c.usageLimit : null);
      const status = c.status === 'revoked' || c.revokedAt ? 'revoked' : 'active';
      const redemptionCount =
        typeof c.redemptionCount === 'number' ? c.redemptionCount : (c.redeemedAt ? 1 : 0);
      const r = await client.query(
        `INSERT INTO gift_codes (
           id, gift_id, code_type, code_hash, code_preview,
           intended_recipient_id, intended_handle, usage_limit, redemption_count,
           expires_at, status, created_at, revoked_at, redeemed_at, redeemed_by_handle
         ) VALUES (
           $1, $2, $3, $4, $5,
           $6, $7, $8, $9,
           $10::timestamptz, $11, COALESCE($12::timestamptz, NOW()),
           $13::timestamptz, $14::timestamptz, $15
         )
         ON CONFLICT DO NOTHING`,
        [
          c.id,
          c.giftId,
          codeType,
          c.codeHash,
          c.codePreview,
          c.intendedRecipientId || null,
          c.intendedHandle || null,
          usageLimit,
          codeType === 'PRIVATE' ? Math.min(1, redemptionCount) : redemptionCount,
          c.expiresAt || null,
          status,
          c.createdAt || null,
          c.revokedAt || null,
          c.redeemedAt || null,
          c.redeemedByHandle || null,
        ]
      );
      track('giftCodes', r.rowCount);
    }

    for (const rh of redemptionHistory as any[]) {
      const r = await client.query(
        `INSERT INTO redemption_history (id, gift_code_id, gift_id, account_handle, code_type, redeemed_at)
         VALUES ($1, $2, $3, $4, $5, COALESCE($6::timestamptz, NOW()))
         ON CONFLICT DO NOTHING`,
        [rh.id, rh.giftCodeId, rh.giftId, rh.accountHandle, rh.codeType === 'SHARED' ? 'SHARED' : 'PRIVATE', rh.redeemedAt || null]
      );
      track('redemptionHistory', r.rowCount);
    }

    for (const col of collection as any[]) {
      const r = await client.query(
        `INSERT INTO gift_collections (
           id, account_handle, gift_id, sender_handle, sender_display_name,
           item_name, item_config, packaging_config, greeting_config, content_package,
           delivery, reaction, display_slot, delivered_at, opened_at, kept_at
         ) VALUES (
           $1, $2, $3, $4, $5,
           $6, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb,
           $11, $12, $13, $14::timestamptz, $15::timestamptz, COALESCE($16::timestamptz, NOW())
         )
         ON CONFLICT (account_handle, gift_id) DO NOTHING`,
        [
          col.id,
          col.recipientHandle,
          col.giftId,
          col.senderHandle,
          col.senderDisplayName,
          col.itemName,
          JSON.stringify(col.item || {}),
          JSON.stringify(col.packaging || {}),
          JSON.stringify(col.greeting || {}),
          JSON.stringify(col.contentPackage || {}),
          col.delivery || 'postman',
          col.reaction || null,
          col.displaySlot || null,
          col.deliveredAt || null,
          col.openedAt || null,
          col.keptAt || null,
        ]
      );
      track('collection', r.rowCount);
    }

    for (const l of letters as any[]) {
      const r = await client.query(
        `INSERT INTO letters (id, gift_id, owner_handle, recipient_handle, title, body, card_style, ink_color, is_private, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10::timestamptz, NOW()), COALESCE($11::timestamptz, NOW()))
         ON CONFLICT (id) DO NOTHING`,
        [l.id, l.giftId || null, l.ownerHandle, l.recipientHandle || null, l.title, l.body, l.cardStyle || 'classic_letter', l.inkColor || '#2c1914', l.isPrivate !== false, l.createdAt || null, l.updatedAt || null]
      );
      track('letters', r.rowCount);
    }

    for (const m of memories as any[]) {
      const r = await client.query(
        `INSERT INTO memories (id, gift_id, owner_handle, recipient_handle, title, caption, memory_date, media_url, is_private, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10::timestamptz, NOW()), COALESCE($11::timestamptz, NOW()))
         ON CONFLICT (id) DO NOTHING`,
        [m.id, m.giftId || null, m.ownerHandle, m.recipientHandle || null, m.title, m.caption || '', m.memoryDate || '', m.mediaUrl || '', m.isPrivate !== false, m.createdAt || null, m.updatedAt || null]
      );
      track('memories', r.rowCount);
    }

    for (const ev of giftEvents as any[]) {
      const r = await client.query(
        `INSERT INTO gift_events (id, gift_id, event, actor_handle, note, at)
         VALUES ($1, $2, $3, $4, $5, COALESCE($6::timestamptz, NOW()))
         ON CONFLICT (id) DO NOTHING`,
        [ev.id, ev.giftId, ev.event, ev.actorHandle || null, ev.note || null, ev.at || null]
      );
      track('giftEvents', r.rowCount);
    }

    for (const ty of thankYouLetters as any[]) {
      const r = await client.query(
        `INSERT INTO thank_you_letters (id, gift_id, from_handle, from_display_name, to_handle, message, card_style, ink_color, read_by_creator, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10::timestamptz, NOW()), COALESCE($11::timestamptz, NOW()))
         ON CONFLICT (gift_id, from_handle) DO NOTHING`,
        [ty.id, ty.giftId, ty.fromHandle, ty.fromDisplayName, ty.toHandle, ty.message, ty.cardStyle || 'classic_letter', ty.inkColor || '#2c1914', Boolean(ty.readByCreator), ty.createdAt || null, ty.updatedAt || null]
      );
      track('thankYouLetters', r.rowCount);
    }

    for (const ml of mailboxLetters as any[]) {
      const r = await client.query(
        `INSERT INTO mailbox_letters (id, recipient_handle, sender_handle, sender_name, subject, body, seal_color, read, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9::timestamptz, NOW()))
         ON CONFLICT (id) DO NOTHING`,
        [ml.id, ml.recipientHandle, ml.senderHandle, ml.senderName, ml.subject, ml.body, ml.sealColor || '#9c1722', Boolean(ml.read), ml.createdAt || null]
      );
      track('mailboxLetters', r.rowCount);
    }

    for (const mg of mailboxGifts as any[]) {
      const r = await client.query(
        `INSERT INTO mailbox_gifts (id, recipient_handle, sender_handle, sender_name, gift_type_id, gift_name, description, note, wrap_color, ribbon_color, unwrapped, unwrapped_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::timestamptz, COALESCE($13::timestamptz, NOW()))
         ON CONFLICT (id) DO NOTHING`,
        [mg.id, mg.recipientHandle, mg.senderHandle, mg.senderName, mg.giftTypeId, mg.giftName, mg.description, mg.note, mg.wrapColor, mg.ribbonColor, Boolean(mg.unwrapped), mg.unwrappedAt || null, mg.createdAt || null]
      );
      track('mailboxGifts', r.rowCount);
    }

    await client.query('COMMIT');
    console.log('Migration committed successfully. Newly inserted rows:', inserted);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Migration rolled back due to error:', err instanceof Error ? err.message : 'Unknown error');
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();

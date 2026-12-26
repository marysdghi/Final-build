import crypto from 'node:crypto';
import { Pool, PoolClient, PoolConfig } from 'pg';
import {
  CardStyleId,
  createDefaultContentPackage,
  getCatalogItem,
  GiftCodeSummary,
  GiftCodeType,
  GiftCollectionEntry,
  GiftEventRecord,
  GiftLetterEntry,
  GiftMemoryEntry,
  GiftPublicSnapshot,
  GiftReactionId,
  GiftRecipientProfile,
  GiftThankYouRecord,
  normalizeGiftCodeInput,
  RedemptionHistoryEntry,
  sanitizeHexColor,
} from '../game/personalizedGifts';
import {
  clampStr,
  generateGiftCode,
  hashGiftCode,
  hashPassphrase,
  hashToken,
  isDeprecatedLegacyPasscode,
  maskGiftCode,
  normalizeHandle,
  sanitizeCardStyle,
  sanitizeContentPackage,
  sanitizeDelivery,
  sanitizeGreetingConfig,
  sanitizeItemConfig,
  sanitizeOptionalIsoDate,
  sanitizePackagingConfig,
  sanitizeSafeMediaUrl,
  timingSafeEqualString,
  verifyPassphraseHash,
} from './giftSanitizers';
import {
  ActorSession,
  CodePreviewResult,
  CreatorAuthStatus,
  GiftRegistryExport,
  GiftStorageAdapter,
  IssueCodeInput,
  IssuedCodeResult,
  StorageHealth,
  StoreError,
  UpsertGiftInput,
} from './giftStorageAdapter';

export interface PostgresAdapterOptions {
  connectionString?: string;
  pool?: Pick<Pool, 'query' | 'connect' | 'end'>;
  ownsPool?: boolean;
  creatorHandlesEnv?: string;
  ownerPasscodeEnv?: string;
  codePepperEnv?: string;
  sessionTtlMs?: number;
  poolFactory?: (config: PoolConfig) => Pick<Pool, 'query' | 'connect' | 'end'>;
}

function resolveSslConfig(connStr: string): PoolConfig['ssl'] {
  const mode = (process.env.PGSSLMODE || '').toLowerCase();
  if (mode === 'disable' || /localhost|127\.0\.0\.1/.test(connStr)) {
    return undefined;
  }
  return { rejectUnauthorized: mode === 'verify-full' || mode === 'verify-ca' };
}

function isDbConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as { code?: unknown }).code || '');
  const msg = String((err as { message?: unknown }).message || '');
  return (
    ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET', '57P01', '57P03', '08000', '08003', '08006'].includes(code) ||
    /connection|connect econn|timeout|pool is closed|terminated unexpectedly/i.test(msg)
  );
}

function isUniqueViolation(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && String((err as { code?: unknown }).code || '') === '23505');
}

function wrapDbError(err: unknown): never {
  if (err instanceof StoreError) throw err;
  if (isDbConnectionError(err)) {
    throw new StoreError(
      503,
      'db_unavailable',
      'Gift database is temporarily unavailable. Please try again in a moment.'
    );
  }
  throw err;
}

function iso(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function mapRecipientRow(r: any): GiftRecipientProfile {
  return {
    id: r.id,
    creatorHandle: r.creator_handle,
    accountHandle: r.account_handle ?? null,
    displayName: r.display_name,
    relationship: r.relationship || '',
    privateNotes: r.private_notes || '',
    createdAt: iso(r.created_at)!,
    updatedAt: iso(r.updated_at)!,
  };
}

function mapCodeRow(r: any): GiftCodeSummary {
  return {
    id: r.id,
    giftId: r.gift_id,
    codeType: r.code_type === 'SHARED' ? 'SHARED' : 'PRIVATE',
    codePreview: r.code_preview,
    intendedRecipientId: r.intended_recipient_id ?? null,
    intendedHandle: r.intended_handle ?? null,
    usageLimit: r.usage_limit ?? null,
    redemptionCount: Number(r.redemption_count || 0),
    expiresAt: iso(r.expires_at),
    status: r.status === 'revoked' ? 'revoked' : 'active',
    createdAt: iso(r.created_at)!,
    revokedAt: iso(r.revoked_at),
    redeemedAt: iso(r.redeemed_at),
    redeemedByHandle: r.redeemed_by_handle ?? null,
  };
}

function mapHistoryRow(r: any): RedemptionHistoryEntry {
  return {
    id: r.id,
    giftCodeId: r.gift_code_id,
    giftId: r.gift_id,
    accountHandle: r.account_handle,
    codeType: r.code_type === 'SHARED' ? 'SHARED' : 'PRIVATE',
    redeemedAt: iso(r.redeemed_at)!,
  };
}

function mapLetterRow(r: any): GiftLetterEntry {
  return {
    id: r.id,
    giftId: r.gift_id ?? null,
    ownerHandle: r.owner_handle,
    recipientHandle: r.recipient_handle ?? null,
    title: r.title,
    body: r.body,
    cardStyle: sanitizeCardStyle(r.card_style),
    inkColor: r.ink_color || '#2c1914',
    isPrivate: Boolean(r.is_private),
    createdAt: iso(r.created_at)!,
    updatedAt: iso(r.updated_at)!,
  };
}

function mapMemoryRow(r: any): GiftMemoryEntry {
  return {
    id: r.id,
    giftId: r.gift_id ?? null,
    ownerHandle: r.owner_handle,
    recipientHandle: r.recipient_handle ?? null,
    title: r.title,
    caption: r.caption || '',
    memoryDate: r.memory_date || '',
    mediaUrl: r.media_url || '',
    isPrivate: Boolean(r.is_private),
    createdAt: iso(r.created_at)!,
    updatedAt: iso(r.updated_at)!,
  };
}

function mapThankYouRow(r: any): GiftThankYouRecord {
  return {
    id: r.id,
    giftId: r.gift_id,
    fromHandle: r.from_handle,
    fromDisplayName: r.from_display_name,
    toHandle: r.to_handle,
    message: r.message,
    cardStyle: sanitizeCardStyle(r.card_style),
    inkColor: r.ink_color || '#2c1914',
    readByCreator: Boolean(r.read_by_creator),
    createdAt: iso(r.created_at)!,
    updatedAt: iso(r.updated_at)!,
  };
}

export class SupabasePostgresAdapter implements GiftStorageAdapter {
  public readonly mode = 'postgres' as const;

  private readonly pool: Pick<Pool, 'query' | 'connect' | 'end'>;
  private readonly ownsPool: boolean;
  private readonly envCreatorHandles: Set<string>;
  private readonly envOwnerPasscode: string;
  private readonly codePepper: string;
  private readonly sessionTtlMs: number;

  constructor(opts: PostgresAdapterOptions) {
    if (opts.pool) {
      this.pool = opts.pool;
      this.ownsPool = opts.ownsPool ?? false;
    } else {
      if (!opts.connectionString) {
        throw new Error('PostgresAdapterOptions requires either pool or connectionString.');
      }
      const config: PoolConfig = {
        connectionString: opts.connectionString,
        ssl: resolveSslConfig(opts.connectionString),
        max: 10,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
      };
      this.pool = opts.poolFactory ? opts.poolFactory(config) : new Pool(config);
      this.ownsPool = opts.ownsPool ?? true;
    }

    const rawHandles = opts.creatorHandlesEnv ?? process.env.EVERMORE_CREATOR_HANDLES ?? '';
    this.envCreatorHandles = new Set(
      rawHandles
        .split(',')
        .map((h) => normalizeHandle(h))
        .filter((h) => h.length >= 2)
    );
    this.envOwnerPasscode = (opts.ownerPasscodeEnv ?? process.env.OWNER_ADMIN_PASSCODE ?? '').trim();
    this.codePepper = opts.codePepperEnv ?? process.env.GIFT_CODE_PEPPER ?? '';
    this.sessionTtlMs = opts.sessionTtlMs ?? 1000 * 60 * 60 * 24;
  }

  public async healthCheck(): Promise<StorageHealth> {
    const start = Date.now();
    try {
      await this.pool.query('SELECT 1');
      return {
        ok: true,
        mode: 'postgres',
        connected: true,
        latencyMs: Date.now() - start,
      };
    } catch {
      return {
        ok: false,
        mode: 'postgres',
        connected: false,
        latencyMs: Date.now() - start,
        detail: 'Could not reach PostgreSQL database.',
      };
    }
  }

  public async close(): Promise<void> {
    if (this.ownsPool) {
      await this.pool.end();
    }
  }

  private async runTx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    let client: PoolClient | null = null;
    try {
      client = await this.pool.connect();
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      if (client) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // ignore rollback error after disconnect
        }
      }
      wrapDbError(err);
    } finally {
      client?.release();
    }
  }

  private async query<T extends Record<string, any> = any>(sql: string, params?: any[]): Promise<{ rows: T[]; rowCount: number | null }> {
    try {
      return await this.pool.query<T>(sql, params);
    } catch (err) {
      wrapDbError(err);
    }
  }

  // --- Accounts & Sessions ---
  public async createOrSignInAccount(params: {
    handle: string;
    displayName?: string;
    passphrase: string;
  }): Promise<{ created: boolean; token: string; account: ActorSession }> {
    const handle = normalizeHandle(params.handle || '');
    const passphrase = typeof params.passphrase === 'string' ? params.passphrase : '';
    if (handle.length < 2 || handle.length > 20) {
      throw new StoreError(400, 'invalid_handle', 'Handle must be 2–20 letters, numbers, dashes, or underscores.');
    }
    if (passphrase.length < 4 || passphrase.length > 64) {
      throw new StoreError(400, 'invalid_passphrase', 'Passphrase must be 4–64 characters.');
    }

    return this.runTx(async (client) => {
      const existing = await client.query(
        'SELECT handle, display_name, pass_salt, pass_hash_hex FROM evermore_accounts WHERE handle = $1',
        [handle]
      );
      let displayName = '';
      let created = false;
      if (existing.rowCount === 0) {
        const salt = crypto.randomBytes(16).toString('hex');
        const passHashHex = hashPassphrase(passphrase, salt);
        displayName =
          typeof params.displayName === 'string' && params.displayName.trim()
            ? params.displayName.trim().slice(0, 28)
            : params.handle.trim().slice(0, 28) || handle;
        try {
          await client.query(
            `INSERT INTO evermore_accounts (handle, display_name, pass_salt, pass_hash_hex)
             VALUES ($1, $2, $3, $4)`,
            [handle, displayName, salt, passHashHex]
          );
        } catch (err) {
          if (isUniqueViolation(err)) {
            throw new StoreError(409, 'handle_taken', 'That Evermore handle was just registered. Please sign in again.');
          }
          throw err;
        }
        created = true;
      } else {
        const row = existing.rows[0];
        if (!verifyPassphraseHash(passphrase, row.pass_salt, row.pass_hash_hex)) {
          throw new StoreError(401, 'wrong_passphrase', 'Incorrect passphrase for this Evermore handle.');
        }
        displayName = row.display_name;
      }

      await client.query('DELETE FROM evermore_sessions WHERE expires_at <= NOW()');
      const token = crypto.randomBytes(24).toString('base64url');
      const expiresAt = new Date(Date.now() + this.sessionTtlMs).toISOString();
      await client.query(
        `INSERT INTO evermore_sessions (token_hash, account_handle, expires_at)
         VALUES ($1, $2, $3::timestamptz)`,
        [hashToken(token), handle, expiresAt]
      );
      return { created, token, account: { handle, displayName } };
    });
  }

  public async getSession(token: string): Promise<ActorSession | null> {
    if (!token) return null;
    const res = await this.query(
      `SELECT a.handle, a.display_name
       FROM evermore_sessions s
       JOIN evermore_accounts a ON a.handle = s.account_handle
       WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
      [hashToken(token)]
    );
    if (res.rowCount === 0) return null;
    return { handle: res.rows[0].handle, displayName: res.rows[0].display_name };
  }

  public async accountExists(handle: string): Promise<boolean> {
    const h = normalizeHandle(handle);
    if (!h) return false;
    const res = await this.query('SELECT 1 FROM evermore_accounts WHERE handle = $1', [h]);
    return (res.rowCount || 0) > 0;
  }

  // --- Creator Auth ---
  private isCreatorEnvConfigured(): boolean {
    return this.envCreatorHandles.size > 0 || this.envOwnerPasscode.length > 0;
  }

  private async getCreatorAuthRow() {
    const res = await this.query(
      'SELECT claimed_creator_handle, unlocked_handles FROM creator_auth_state WHERE id = 1'
    );
    return res.rows[0] || { claimed_creator_handle: null, unlocked_handles: [] };
  }

  public async isAuthorizedCreator(handle: string): Promise<boolean> {
    const h = normalizeHandle(handle);
    if (!h) return false;
    if (this.envCreatorHandles.size > 0) return this.envCreatorHandles.has(h);
    const state = await this.getCreatorAuthRow();
    if (this.envOwnerPasscode.length > 0) {
      return Array.isArray(state.unlocked_handles) && state.unlocked_handles.includes(h);
    }
    return Boolean(state.claimed_creator_handle && state.claimed_creator_handle === h);
  }

  public async getCreatorAuthStatus(handle: string): Promise<CreatorAuthStatus> {
    const isCreator = await this.isAuthorizedCreator(handle);
    if (this.envCreatorHandles.size > 0) {
      return { isCreator, mode: 'handles', canUnlockWithPasscode: false, canClaimCreator: false };
    }
    if (this.envOwnerPasscode.length > 0) {
      return { isCreator, mode: 'passcode', canUnlockWithPasscode: !isCreator, canClaimCreator: false };
    }
    const state = await this.getCreatorAuthRow();
    if (!state.claimed_creator_handle) {
      return { isCreator: false, mode: 'first_run_claim', canUnlockWithPasscode: false, canClaimCreator: true };
    }
    return { isCreator, mode: 'claimed', canUnlockWithPasscode: false, canClaimCreator: false };
  }

  public async unlockCreatorWithPasscode(handle: string, passcode: string): Promise<boolean> {
    const h = normalizeHandle(handle);
    if (!this.envOwnerPasscode) {
      throw new StoreError(400, 'passcode_not_configured', 'Creator passcode is not configured on this server.');
    }
    if (!passcode || isDeprecatedLegacyPasscode(passcode) || !timingSafeEqualString(passcode.trim(), this.envOwnerPasscode)) {
      throw new StoreError(401, 'invalid_passcode', 'Incorrect creator passcode.');
    }
    await this.query('INSERT INTO creator_auth_state (id) VALUES (1) ON CONFLICT (id) DO NOTHING');
    await this.query(
      `UPDATE creator_auth_state
       SET unlocked_handles = (
         SELECT ARRAY(SELECT DISTINCT unnest(unlocked_handles || ARRAY[$1]::text[]))
       ), updated_at = NOW()
       WHERE id = 1`,
      [h]
    );
    return true;
  }

  public async claimFirstRunCreator(handle: string): Promise<boolean> {
    if (this.isCreatorEnvConfigured()) {
      throw new StoreError(403, 'claim_disabled', 'Creator access is managed by server configuration.');
    }
    const h = normalizeHandle(handle);
    await this.query('INSERT INTO creator_auth_state (id) VALUES (1) ON CONFLICT (id) DO NOTHING');
    const res = await this.query(
      `UPDATE creator_auth_state
       SET claimed_creator_handle = $1, claimed_at = NOW(), updated_at = NOW()
       WHERE id = 1 AND claimed_creator_handle IS NULL
       RETURNING claimed_creator_handle`,
      [h]
    );
    if ((res.rowCount || 0) === 0) {
      throw new StoreError(409, 'already_claimed', 'A creator account has already been claimed on this server.');
    }
    return true;
  }

  private async assertCreator(handle: string): Promise<void> {
    if (!(await this.isAuthorizedCreator(handle))) {
      throw new StoreError(403, 'creator_required', 'Authorized creator access is required for the Gift Desk.');
    }
  }

  // --- Safe Exact Handle Lookup ---
  public async lookupRecipientByExactHandle(rawHandle: string): Promise<{ found: boolean; recipient?: ActorSession }> {
    const h = normalizeHandle(rawHandle || '');
    if (h.length < 2 || h.length > 20) return { found: false };
    const res = await this.query('SELECT handle, display_name FROM evermore_accounts WHERE handle = $1', [h]);
    if (res.rowCount === 0) return { found: false };
    return { found: true, recipient: { handle: res.rows[0].handle, displayName: res.rows[0].display_name } };
  }

  // --- Recipients CRUD ---
  public async listRecipients(actor: ActorSession): Promise<GiftRecipientProfile[]> {
    await this.assertCreator(actor.handle);
    const res = await this.query(
      'SELECT * FROM recipients WHERE creator_handle = $1 ORDER BY display_name ASC',
      [actor.handle]
    );
    return res.rows.map(mapRecipientRow);
  }

  public async upsertRecipient(
    actor: ActorSession,
    input: { id?: string; accountHandle?: string | null; displayName: string; relationship?: string; privateNotes?: string }
  ): Promise<GiftRecipientProfile> {
    await this.assertCreator(actor.handle);
    const displayName = clampStr(input.displayName, 60, false);
    if (!displayName) throw new StoreError(400, 'invalid_recipient', 'Recipient display name is required.');
    const accountHandle = input.accountHandle ? normalizeHandle(input.accountHandle) : null;
    if (accountHandle && !(await this.accountExists(accountHandle))) {
      throw new StoreError(404, 'account_not_found', `No Evermore account exists yet for @${accountHandle}.`);
    }
    const relationship = clampStr(input.relationship, 60, false);
    const privateNotes = clampStr(input.privateNotes, 600, true);

    try {
      if (input.id) {
        const res = await this.query(
          `UPDATE recipients
           SET account_handle = $1, display_name = $2, relationship = $3, private_notes = $4, updated_at = NOW()
           WHERE id = $5 AND creator_handle = $6
           RETURNING *`,
          [accountHandle, displayName, relationship, privateNotes, input.id, actor.handle]
        );
        if (res.rowCount === 0) throw new StoreError(404, 'not_found', 'Recipient not found.');
        return mapRecipientRow(res.rows[0]);
      }
      const id = `rec_${crypto.randomUUID().slice(0, 12)}`;
      const res = await this.query(
        `INSERT INTO recipients (id, creator_handle, account_handle, display_name, relationship, private_notes)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [id, actor.handle, accountHandle, displayName, relationship, privateNotes]
      );
      return mapRecipientRow(res.rows[0]);
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new StoreError(409, 'duplicate_recipient', 'A recipient entry linked to this Evermore account already exists.');
      }
      throw err;
    }
  }

  public async deleteRecipient(actor: ActorSession, recipientId: string): Promise<void> {
    await this.assertCreator(actor.handle);
    const res = await this.query('DELETE FROM recipients WHERE id = $1 AND creator_handle = $2', [
      recipientId,
      actor.handle,
    ]);
    if (res.rowCount === 0) throw new StoreError(404, 'not_found', 'Recipient not found.');
  }

  private async appendEvent(client: PoolClient | Pick<Pool, 'query'>, giftId: string, event: GiftEventRecord['event'], actorHandle?: string, note?: string) {
    await client.query(
      `INSERT INTO gift_events (id, gift_id, event, actor_handle, note)
       VALUES ($1, $2, $3, $4, $5)`,
      [`gev_${crypto.randomUUID().slice(0, 10)}`, giftId, event, actorHandle || null, note ? note.slice(0, 160) : null]
    );
  }

  private async hydrateGift(
    row: any,
    viewerRole: 'creator' | 'recipient',
    viewerHandle?: string,
    client?: PoolClient
  ): Promise<GiftPublicSnapshot> {
    const q = (sql: string, params?: any[]) => (client ? client.query(sql, params) : this.query(sql, params));
    const [codesRes, eventsRes, thankYouRes, histRes, colRes, myHistRes] = await Promise.all([
      q('SELECT * FROM gift_codes WHERE gift_id = $1 ORDER BY created_at DESC', [row.id]),
      q('SELECT * FROM gift_events WHERE gift_id = $1 ORDER BY at ASC', [row.id]),
      viewerRole === 'creator'
        ? q('SELECT * FROM thank_you_letters WHERE gift_id = $1 ORDER BY created_at DESC LIMIT 1', [row.id])
        : q('SELECT * FROM thank_you_letters WHERE gift_id = $1 AND from_handle = $2 LIMIT 1', [row.id, viewerHandle || '']),
      viewerRole === 'creator'
        ? q('SELECT * FROM redemption_history WHERE gift_id = $1 ORDER BY redeemed_at DESC', [row.id])
        : Promise.resolve({ rows: [] }),
      viewerRole === 'recipient' && viewerHandle
        ? q('SELECT reaction, kept_at, opened_at FROM gift_collections WHERE gift_id = $1 AND account_handle = $2', [row.id, viewerHandle])
        : Promise.resolve({ rows: [] }),
      viewerRole === 'recipient' && viewerHandle
        ? q('SELECT redeemed_at, opened_at, reaction, kept_at FROM redemption_history WHERE gift_id = $1 AND account_handle = $2 LIMIT 1', [row.id, viewerHandle])
        : Promise.resolve({ rows: [] }),
    ]);

    const codes = codesRes.rows.map(mapCodeRow);
    const activeCode = codes.find(
      (c) =>
        c.status === 'active' &&
        (!c.expiresAt || new Date(c.expiresAt).getTime() > Date.now()) &&
        (c.usageLimit === null || c.redemptionCount < c.usageLimit)
    );
    const anyActive = codes.find((c) => c.status === 'active');
    const isSharedRecipient = viewerRole === 'recipient' && codes.some((c) => c.codeType === 'SHARED');
    const col = colRes.rows[0];
    const rh = myHistRes.rows[0];
    const isPrivateOwner = viewerRole === 'recipient' && viewerHandle && row.claimed_recipient_handle === viewerHandle;

    const effectiveOpenedAt =
      viewerRole === 'recipient'
        ? (isSharedRecipient
            ? (rh?.opened_at ? iso(rh.opened_at) : (col?.opened_at ? iso(col.opened_at) : null))
            : (rh?.opened_at ? iso(rh.opened_at) : iso(row.opened_at)))
        : iso(row.opened_at);

    const effectiveKeptAt =
      viewerRole === 'recipient' && viewerHandle
        ? (col ? iso(col.kept_at) : (rh?.kept_at ? iso(rh.kept_at) : null))
        : iso(row.kept_at);

    const effectiveReaction =
      viewerRole === 'recipient'
        ? (col?.reaction ?? rh?.reaction ?? (isPrivateOwner ? (row.reaction ?? null) : null))
        : (row.reaction ?? null);

    const effectiveStatus =
      viewerRole === 'recipient'
        ? (col || effectiveKeptAt
            ? 'kept'
            : (effectiveOpenedAt
                ? 'opened'
                : (isSharedRecipient ? 'delivered' : row.status)))
        : row.status;

    const events = eventsRes.rows
      .filter((e: any) =>
        viewerRole === 'creator'
          ? true
          : (['delivered', 'opened', 'kept', 'reaction', 'thank_you_sent'].includes(e.event) &&
              (!isSharedRecipient || !e.actor_handle || e.actor_handle === viewerHandle))
      )
      .map((e: any) => ({
        id: e.id,
        giftId: e.gift_id,
        event: e.event,
        at: iso(e.at)!,
        actorHandle: e.actor_handle ?? undefined,
        note: e.note ?? undefined,
      }));

    return {
      id: row.id,
      creatorHandle: row.creator_handle,
      creatorDisplayName: row.creator_display_name,
      recipientId: viewerRole === 'creator' ? (row.recipient_id ?? null) : null,
      intendedRecipientHandle: viewerRole === 'creator' ? (row.intended_recipient_handle ?? null) : (viewerHandle || row.claimed_recipient_handle || null),
      intendedRecipientDisplayName: viewerRole === 'creator' ? (row.intended_recipient_display_name ?? null) : (isSharedRecipient ? null : (row.claimed_recipient_display_name ?? null)),
      intendedRecipientLabel: isSharedRecipient ? 'Evermore Guest' : row.intended_recipient_label,
      claimedRecipientHandle: viewerRole === 'creator' ? (row.claimed_recipient_handle ?? null) : (viewerHandle || row.claimed_recipient_handle || null),
      claimedRecipientDisplayName: viewerRole === 'creator' ? (row.claimed_recipient_display_name ?? null) : (isSharedRecipient ? null : (row.claimed_recipient_display_name ?? null)),
      recipientMode: row.recipient_mode === 'existing' ? 'existing' : 'invite',
      item: row.item_config,
      itemName: row.item_name,
      packaging: row.packaging_config,
      greeting: row.greeting_config,
      contentPackage: row.content_package?.schemaVersion
        ? row.content_package
        : createDefaultContentPackage({ catalogId: row.item_config?.catalogId, itemName: row.item_name }),
      delivery: row.delivery_presentation,
      status: effectiveStatus,
      isPublished: Boolean(row.is_published),
      reaction: effectiveReaction,
      keptInCollection: viewerRole === 'recipient' && viewerHandle ? Boolean(col) : Boolean(row.kept_in_collection),
      hasActiveCode: Boolean(activeCode),
      codePreview: viewerRole === 'creator' ? (activeCode?.codePreview ?? anyActive?.codePreview ?? null) : null,
      codes: viewerRole === 'creator' ? codes : undefined,
      redemptions: viewerRole === 'creator' ? histRes.rows.map(mapHistoryRow) : undefined,
      createdAt: iso(row.created_at)!,
      updatedAt: iso(row.updated_at)!,
      finalizedAt: iso(row.finalized_at),
      sentConfirmedAt: iso(row.sent_confirmed_at),
      redeemedAt: isSharedRecipient && rh?.redeemed_at ? iso(rh.redeemed_at) : iso(row.redeemed_at),
      deliveredAt: isSharedRecipient && rh?.redeemed_at ? iso(rh.redeemed_at) : iso(row.delivered_at),
      openedAt: effectiveOpenedAt,
      keptAt: effectiveKeptAt,
      events,
      thankYou: thankYouRes.rows[0] ? mapThankYouRow(thankYouRes.rows[0]) : null,
    };
  }

  private async createUniqueCodeRow(
    client: PoolClient,
    params: {
      giftId: string;
      codeType: GiftCodeType;
      intendedRecipientId: string | null;
      intendedHandle: string | null;
      usageLimit: number | null;
      expiresAt: string | null;
    }
  ): Promise<{ row: any; plaintextCode: string }> {
    if (process.env.NODE_ENV === 'production' && this.codePepper.trim().length < 32) {
      throw new StoreError(
        503,
        'pepper_not_configured',
        'Server gift code pepper (GIFT_CODE_PEPPER, >=32 chars) must be configured before issuing codes in production.'
      );
    }
    for (let attempt = 0; attempt < 12; attempt++) {
      const gen = generateGiftCode();
      const codeHash = hashGiftCode(gen.normalized, this.codePepper);
      const id = `gcred_${crypto.randomUUID().slice(0, 10)}`;
      const res = await client.query(
        `INSERT INTO gift_codes (
           id, gift_id, code_type, code_hash, code_preview,
           intended_recipient_id, intended_handle, usage_limit, redemption_count, expires_at, status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0, $9::timestamptz, 'active')
         ON CONFLICT (code_hash) DO NOTHING
         RETURNING *`,
        [
          id,
          params.giftId,
          params.codeType,
          codeHash,
          maskGiftCode(gen.normalized),
          params.codeType === 'PRIVATE' ? params.intendedRecipientId : null,
          params.codeType === 'PRIVATE' ? params.intendedHandle : null,
          params.codeType === 'PRIVATE' ? 1 : params.usageLimit,
          params.expiresAt,
        ]
      );
      if ((res.rowCount || 0) > 0) {
        return { row: res.rows[0], plaintextCode: gen.display };
      }
    }
    throw new StoreError(500, 'code_gen_failed', 'Could not generate a unique code. Please retry.');
  }

  // --- Creator Draft CRUD ---
  public async upsertDraft(actor: ActorSession, input: UpsertGiftInput): Promise<GiftPublicSnapshot> {
    await this.assertCreator(actor.handle);
    return this.runTx(async (client) => {
      let recipientId: string | null = null;
      if (typeof input.recipientId === 'string' && input.recipientId.trim()) {
        const rec = await client.query(
          'SELECT id FROM recipients WHERE id = $1 AND creator_handle = $2',
          [input.recipientId.trim(), actor.handle]
        );
        if (rec.rowCount === 0) throw new StoreError(404, 'recipient_not_found', 'Recipient record not found.');
        recipientId = rec.rows[0].id;
      }

      const recipientMode: 'existing' | 'invite' = input.recipientMode === 'existing' ? 'existing' : 'invite';
      let intendedRecipientHandle: string | null = null;
      let intendedRecipientDisplayName: string | null = null;
      let intendedRecipientLabel = clampStr(input.intendedRecipientLabel, 40, false);

      if (recipientMode === 'existing') {
        const rawHandle = typeof input.intendedRecipientHandle === 'string' ? normalizeHandle(input.intendedRecipientHandle) : '';
        if (rawHandle) {
          const found = await client.query(
            'SELECT handle, display_name FROM evermore_accounts WHERE handle = $1',
            [rawHandle]
          );
          if (found.rowCount === 0) {
            throw new StoreError(
              404,
              'recipient_not_found',
              `No Evermore account found for @${rawHandle}. Switch to "New Friend Invite" if they haven't joined yet.`
            );
          }
          intendedRecipientHandle = found.rows[0].handle;
          intendedRecipientDisplayName = found.rows[0].display_name;
          if (!intendedRecipientLabel) intendedRecipientLabel = found.rows[0].display_name;
        }
      }

      const item = sanitizeItemConfig(input.item);
      const meta = getCatalogItem(item.catalogId);
      const packaging = sanitizePackagingConfig(input.packaging);
      const greeting = sanitizeGreetingConfig(input.greeting);
      if (!greeting.recipientLabel && intendedRecipientLabel) greeting.recipientLabel = intendedRecipientLabel;
      if (!greeting.signature) greeting.signature = actor.displayName;
      const contentPackage = sanitizeContentPackage(input.contentPackage, item, meta.name);
      const delivery = sanitizeDelivery(input.delivery);
      const finalLabel = intendedRecipientLabel || greeting.recipientLabel || 'Dear Friend';

      if (typeof input.id === 'string' && input.id.trim()) {
        const existingRes = await client.query('SELECT * FROM gifts WHERE id = $1 FOR UPDATE', [input.id.trim()]);
        if (existingRes.rowCount && existingRes.rowCount > 0) {
          const ex = existingRes.rows[0];
          if (ex.creator_handle !== actor.handle) {
            throw new StoreError(403, 'forbidden', 'You may only edit your own gift drafts.');
          }
          if (ex.status !== 'preparing') {
            throw new StoreError(409, 'immutable_gift', 'This gift has already been finalized and can no longer be edited.');
          }
          const updated = await client.query(
            `UPDATE gifts SET
               recipient_id = $1, intended_recipient_handle = $2, intended_recipient_display_name = $3,
               intended_recipient_label = $4, recipient_mode = $5, item_name = $6,
               item_config = $7::jsonb, packaging_config = $8::jsonb, greeting_config = $9::jsonb,
               content_package = $10::jsonb, delivery_presentation = $11,
               is_published = COALESCE($12::boolean, is_published),
               updated_at = NOW()
             WHERE id = $13 RETURNING *`,
            [
              recipientId,
              intendedRecipientHandle,
              intendedRecipientDisplayName,
              finalLabel,
              recipientMode,
              meta.name,
              JSON.stringify(item),
              JSON.stringify(packaging),
              JSON.stringify(greeting),
              JSON.stringify(contentPackage),
              delivery,
              typeof input.isPublished === 'boolean' ? input.isPublished : null,
              ex.id,
            ]
          );
          await this.appendEvent(client, ex.id, 'draft_updated', actor.handle);
          return this.hydrateGift(updated.rows[0], 'creator', actor.handle, client);
        }
      }

      const newId = `pgft_${crypto.randomUUID().slice(0, 12)}`;
      const created = await client.query(
        `INSERT INTO gifts (
           id, creator_handle, creator_display_name, recipient_id,
           intended_recipient_handle, intended_recipient_display_name, intended_recipient_label,
           recipient_mode, item_name, item_config, packaging_config, greeting_config, content_package,
           delivery_presentation, status, is_published
         ) VALUES (
           $1, $2, $3, $4,
           $5, $6, $7,
           $8, $9, $10::jsonb, $11::jsonb, $12::jsonb, $13::jsonb,
           $14, 'preparing', FALSE
         ) RETURNING *`,
        [
          newId,
          actor.handle,
          actor.displayName,
          recipientId,
          intendedRecipientHandle,
          intendedRecipientDisplayName,
          finalLabel,
          recipientMode,
          meta.name,
          JSON.stringify(item),
          JSON.stringify(packaging),
          JSON.stringify(greeting),
          JSON.stringify(contentPackage),
          delivery,
        ]
      );
      await this.appendEvent(client, newId, 'draft_created', actor.handle);
      return this.hydrateGift(created.rows[0], 'creator', actor.handle, client);
    });
  }

  public async getCreatorDraft(actor: ActorSession, giftId: string): Promise<GiftPublicSnapshot> {
    await this.assertCreator(actor.handle);
    const res = await this.query('SELECT * FROM gifts WHERE id = $1 AND creator_handle = $2', [giftId, actor.handle]);
    if (res.rowCount === 0) throw new StoreError(404, 'not_found', 'Gift not found.');
    return this.hydrateGift(res.rows[0], 'creator', actor.handle);
  }

  public async deleteDraft(actor: ActorSession, giftId: string): Promise<void> {
    await this.assertCreator(actor.handle);
    const res = await this.query(
      `DELETE FROM gifts WHERE id = $1 AND creator_handle = $2 AND status = 'preparing'`,
      [giftId, actor.handle]
    );
    if (res.rowCount === 0) throw new StoreError(404, 'not_found', 'Preparing draft not found.');
  }

  public async setGiftPublished(actor: ActorSession, giftId: string, isPublished: boolean): Promise<GiftPublicSnapshot> {
    await this.assertCreator(actor.handle);
    const res = await this.query(
      `UPDATE gifts SET is_published = $1, updated_at = NOW() WHERE id = $2 AND creator_handle = $3 RETURNING *`,
      [Boolean(isPublished), giftId, actor.handle]
    );
    if (res.rowCount === 0) throw new StoreError(404, 'not_found', 'Gift not found.');
    return this.hydrateGift(res.rows[0], 'creator', actor.handle);
  }

  public async finalizeGift(
    actor: ActorSession,
    giftId: string,
    codeOpts: IssueCodeInput = {}
  ): Promise<{ gift: GiftPublicSnapshot; plaintextCode: string | null; codeRecord?: GiftCodeSummary; alreadyFinalized: boolean }> {
    await this.assertCreator(actor.handle);
    return this.runTx(async (client) => {
      const gRes = await client.query('SELECT * FROM gifts WHERE id = $1 AND creator_handle = $2 FOR UPDATE', [
        giftId,
        actor.handle,
      ]);
      if (gRes.rowCount === 0) throw new StoreError(404, 'not_found', 'Gift draft not found.');
      const gift = gRes.rows[0];
      if (gift.status !== 'preparing') {
        return {
          gift: await this.hydrateGift(gift, 'creator', actor.handle, client),
          plaintextCode: null,
          alreadyFinalized: true,
        };
      }
      if (!gift.greeting_config?.message || String(gift.greeting_config.message).trim().length < 2) {
        throw new StoreError(400, 'missing_message', 'Please write a personal message before dispatching your gift.');
      }
      const codeType: GiftCodeType = codeOpts.codeType === 'SHARED' ? 'SHARED' : 'PRIVATE';
      const usageLimit =
        codeType === 'PRIVATE'
          ? 1
          : (typeof codeOpts.usageLimit === 'number' && Number.isInteger(codeOpts.usageLimit) && codeOpts.usageLimit >= 1
              ? codeOpts.usageLimit
              : null);
      const expiresAt = sanitizeOptionalIsoDate(codeOpts.expiresAt);
      const intendedHandle = codeType === 'PRIVATE'
        ? (codeOpts.intendedHandle ? normalizeHandle(codeOpts.intendedHandle) : gift.intended_recipient_handle)
        : null;

      const { row: codeRow, plaintextCode } = await this.createUniqueCodeRow(client, {
        giftId: gift.id,
        codeType,
        intendedRecipientId: codeType === 'PRIVATE' ? (codeOpts.intendedRecipientId ?? gift.recipient_id) : null,
        intendedHandle,
        usageLimit,
        expiresAt,
      });

      const updated = await client.query(
        `UPDATE gifts SET status = 'ready', is_published = TRUE, finalized_at = NOW(), updated_at = NOW() WHERE id = $1 RETURNING *`,
        [gift.id]
      );
      await this.appendEvent(client, gift.id, 'finalized', actor.handle, `Issued ${codeType} code`);
      return {
        gift: await this.hydrateGift(updated.rows[0], 'creator', actor.handle, client),
        codeRecord: mapCodeRow(codeRow),
        plaintextCode,
        alreadyFinalized: false,
      };
    });
  }

  public async confirmGiftSentExternally(actor: ActorSession, giftId: string): Promise<GiftPublicSnapshot> {
    await this.assertCreator(actor.handle);
    return this.runTx(async (client) => {
      const res = await client.query(
        `UPDATE gifts
         SET sent_confirmed_at = COALESCE(sent_confirmed_at, NOW()),
             status = CASE WHEN status = 'ready' THEN 'sent' ELSE status END,
             updated_at = NOW()
         WHERE id = $1 AND creator_handle = $2 AND status <> 'preparing'
         RETURNING *`,
        [giftId, actor.handle]
      );
      if (res.rowCount === 0) throw new StoreError(404, 'not_found', 'Finalized gift not found.');
      await this.appendEvent(client, giftId, 'sent_confirmed', actor.handle, 'Creator confirmed sharing code externally.');
      return this.hydrateGift(res.rows[0], 'creator', actor.handle, client);
    });
  }

  public async issueGiftCode(actor: ActorSession, giftId: string, opts: IssueCodeInput): Promise<IssuedCodeResult> {
    await this.assertCreator(actor.handle);
    return this.runTx(async (client) => {
      const gRes = await client.query('SELECT * FROM gifts WHERE id = $1 AND creator_handle = $2 FOR UPDATE', [
        giftId,
        actor.handle,
      ]);
      if (gRes.rowCount === 0) throw new StoreError(404, 'not_found', 'Gift not found.');
      let giftRow = gRes.rows[0];
      if (giftRow.status === 'preparing') {
        const up = await client.query(
          `UPDATE gifts SET status = 'ready', is_published = TRUE, finalized_at = NOW(), updated_at = NOW() WHERE id = $1 RETURNING *`,
          [giftId]
        );
        giftRow = up.rows[0];
      }
      const codeType: GiftCodeType = opts.codeType === 'SHARED' ? 'SHARED' : 'PRIVATE';
      let intendedHandle: string | null = null;
      if (codeType === 'PRIVATE' && opts.intendedHandle) {
        const clean = normalizeHandle(opts.intendedHandle);
        const found = await client.query('SELECT 1 FROM evermore_accounts WHERE handle = $1', [clean]);
        if (found.rowCount === 0) throw new StoreError(404, 'recipient_not_found', `No Evermore account exists for @${clean}.`);
        intendedHandle = clean;
      } else if (codeType === 'PRIVATE') {
        intendedHandle = giftRow.intended_recipient_handle;
      }
      const usageLimit =
        codeType === 'PRIVATE'
          ? 1
          : (typeof opts.usageLimit === 'number' && Number.isInteger(opts.usageLimit) && opts.usageLimit >= 1
              ? opts.usageLimit
              : null);
      const { row: codeRow, plaintextCode } = await this.createUniqueCodeRow(client, {
        giftId,
        codeType,
        intendedRecipientId: codeType === 'PRIVATE' ? (opts.intendedRecipientId ?? giftRow.recipient_id) : null,
        intendedHandle,
        usageLimit,
        expiresAt: sanitizeOptionalIsoDate(opts.expiresAt),
      });
      await this.appendEvent(client, giftId, 'finalized', actor.handle, `Issued additional ${codeType} code`);
      return {
        gift: await this.hydrateGift(giftRow, 'creator', actor.handle, client),
        codeRecord: mapCodeRow(codeRow),
        plaintextCode,
      };
    });
  }

  public async regenerateGiftCode(actor: ActorSession, giftId: string): Promise<{ gift: GiftPublicSnapshot; plaintextCode: string }> {
    await this.assertCreator(actor.handle);
    return this.runTx(async (client) => {
      const gRes = await client.query('SELECT * FROM gifts WHERE id = $1 AND creator_handle = $2 FOR UPDATE', [
        giftId,
        actor.handle,
      ]);
      if (gRes.rowCount === 0) throw new StoreError(404, 'not_found', 'Gift not found.');
      const gift = gRes.rows[0];
      if (gift.status === 'preparing') throw new StoreError(409, 'not_finalized', 'Finalize draft first.');
      if (gift.claimed_recipient_handle || ['delivered', 'opened', 'kept'].includes(gift.status)) {
        throw new StoreError(409, 'already_redeemed', 'Gift already redeemed; code cannot be regenerated.');
      }
      await client.query(
        `UPDATE gift_codes SET status = 'revoked', revoked_at = NOW()
         WHERE gift_id = $1 AND code_type = 'PRIVATE' AND status = 'active' AND redemption_count = 0`,
        [giftId]
      );
      const { plaintextCode } = await this.createUniqueCodeRow(client, {
        giftId,
        codeType: 'PRIVATE',
        intendedRecipientId: gift.recipient_id,
        intendedHandle: gift.intended_recipient_handle,
        usageLimit: 1,
        expiresAt: null,
      });
      await this.appendEvent(client, giftId, 'code_regenerated', actor.handle, 'Previous unredeemed code revoked.');
      return {
        gift: await this.hydrateGift(gift, 'creator', actor.handle, client),
        plaintextCode,
      };
    });
  }

  public async revokeGiftCode(actor: ActorSession, codeId: string): Promise<GiftCodeSummary> {
    await this.assertCreator(actor.handle);
    return this.runTx(async (client) => {
      const res = await client.query(
        `UPDATE gift_codes c SET status = 'revoked', revoked_at = COALESCE(c.revoked_at, NOW())
         FROM gifts g
         WHERE c.id = $1 AND c.gift_id = g.id AND g.creator_handle = $2
         RETURNING c.*`,
        [codeId, actor.handle]
      );
      if (res.rowCount === 0) throw new StoreError(404, 'not_found', 'Gift code not found.');
      await this.appendEvent(client, res.rows[0].gift_id, 'code_regenerated', actor.handle, `Code ${res.rows[0].code_preview} revoked.`);
      return mapCodeRow(res.rows[0]);
    });
  }

  public async listGiftCodes(actor: ActorSession, giftId?: string): Promise<GiftCodeSummary[]> {
    await this.assertCreator(actor.handle);
    const res = giftId
      ? await this.query(
          `SELECT c.* FROM gift_codes c JOIN gifts g ON g.id = c.gift_id
           WHERE g.creator_handle = $1 AND g.id = $2 ORDER BY c.created_at DESC`,
          [actor.handle, giftId]
        )
      : await this.query(
          `SELECT c.* FROM gift_codes c JOIN gifts g ON g.id = c.gift_id
           WHERE g.creator_handle = $1 ORDER BY c.created_at DESC`,
          [actor.handle]
        );
    return res.rows.map(mapCodeRow);
  }

  public async listRedemptionHistory(actor: ActorSession, giftId?: string): Promise<RedemptionHistoryEntry[]> {
    await this.assertCreator(actor.handle);
    const res = giftId
      ? await this.query(
          `SELECT r.* FROM redemption_history r JOIN gifts g ON g.id = r.gift_id
           WHERE g.creator_handle = $1 AND g.id = $2 ORDER BY r.redeemed_at DESC`,
          [actor.handle, giftId]
        )
      : await this.query(
          `SELECT r.* FROM redemption_history r JOIN gifts g ON g.id = r.gift_id
           WHERE g.creator_handle = $1 ORDER BY r.redeemed_at DESC`,
          [actor.handle]
        );
    return res.rows.map(mapHistoryRow);
  }

  // --- Letters & Memories ---
  public async listLettersForUser(actor: ActorSession, giftId?: string): Promise<GiftLetterEntry[]> {
    const isCreator = await this.isAuthorizedCreator(actor.handle);
    const res = await this.query(
      `SELECT l.* FROM letters l
       WHERE ($2::text IS NULL OR l.gift_id = $2)
         AND (
           ($3::boolean AND l.owner_handle = $1)
           OR l.recipient_handle = $1
           OR (l.gift_id IS NOT NULL AND l.is_private = FALSE AND EXISTS (
             SELECT 1 FROM redemption_history r WHERE r.gift_id = l.gift_id AND r.account_handle = $1
           ))
         )
       ORDER BY l.created_at DESC`,
      [actor.handle, giftId || null, isCreator]
    );
    return res.rows.map(mapLetterRow);
  }

  public async upsertLetter(
    actor: ActorSession,
    input: { id?: string; giftId?: string | null; recipientHandle?: string | null; title: string; body: string; cardStyle?: CardStyleId; inkColor?: string; isPrivate?: boolean }
  ): Promise<GiftLetterEntry> {
    await this.assertCreator(actor.handle);
    const title = clampStr(input.title, 80, false);
    const body = clampStr(input.body, 4000, true);
    if (!title || !body) throw new StoreError(400, 'invalid_letter', 'Letter title and body are required.');
    const recipientHandle = input.recipientHandle ? normalizeHandle(input.recipientHandle) : null;
    if (recipientHandle && !(await this.accountExists(recipientHandle))) {
      throw new StoreError(404, 'recipient_not_found', `No Evermore account found for @${recipientHandle}.`);
    }
    const cardStyle = sanitizeCardStyle(input.cardStyle);
    const inkColor = sanitizeHexColor(input.inkColor, '#2c1914');
    const isPrivate = input.isPrivate !== false;

    if (input.id) {
      const res = await this.query(
        `UPDATE letters SET gift_id = $1, recipient_handle = $2, title = $3, body = $4, card_style = $5, ink_color = $6, is_private = $7, updated_at = NOW()
         WHERE id = $8 AND owner_handle = $9 RETURNING *`,
        [input.giftId || null, recipientHandle, title, body, cardStyle, inkColor, isPrivate, input.id, actor.handle]
      );
      if (res.rowCount === 0) throw new StoreError(404, 'not_found', 'Letter not found.');
      return mapLetterRow(res.rows[0]);
    }
    const res = await this.query(
      `INSERT INTO letters (id, gift_id, owner_handle, recipient_handle, title, body, card_style, ink_color, is_private)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [`gltr_${crypto.randomUUID().slice(0, 12)}`, input.giftId || null, actor.handle, recipientHandle, title, body, cardStyle, inkColor, isPrivate]
    );
    return mapLetterRow(res.rows[0]);
  }

  public async deleteLetter(actor: ActorSession, letterId: string): Promise<void> {
    await this.assertCreator(actor.handle);
    const res = await this.query('DELETE FROM letters WHERE id = $1 AND owner_handle = $2', [letterId, actor.handle]);
    if (res.rowCount === 0) throw new StoreError(404, 'not_found', 'Letter not found.');
  }

  public async listMemoriesForUser(actor: ActorSession, giftId?: string): Promise<GiftMemoryEntry[]> {
    const isCreator = await this.isAuthorizedCreator(actor.handle);
    const res = await this.query(
      `SELECT m.* FROM memories m
       WHERE ($2::text IS NULL OR m.gift_id = $2)
         AND (
           ($3::boolean AND m.owner_handle = $1)
           OR m.recipient_handle = $1
           OR (m.gift_id IS NOT NULL AND m.is_private = FALSE AND EXISTS (
             SELECT 1 FROM redemption_history r WHERE r.gift_id = m.gift_id AND r.account_handle = $1
           ))
         )
       ORDER BY m.created_at DESC`,
      [actor.handle, giftId || null, isCreator]
    );
    return res.rows.map(mapMemoryRow);
  }

  public async upsertMemory(
    actor: ActorSession,
    input: { id?: string; giftId?: string | null; recipientHandle?: string | null; title: string; caption?: string; memoryDate?: string; mediaUrl?: string; isPrivate?: boolean }
  ): Promise<GiftMemoryEntry> {
    await this.assertCreator(actor.handle);
    const title = clampStr(input.title, 80, false);
    if (!title) throw new StoreError(400, 'invalid_memory', 'Memory title is required.');
    const recipientHandle = input.recipientHandle ? normalizeHandle(input.recipientHandle) : null;
    if (recipientHandle && !(await this.accountExists(recipientHandle))) {
      throw new StoreError(404, 'recipient_not_found', `No Evermore account found for @${recipientHandle}.`);
    }
    const caption = clampStr(input.caption, 1200, true);
    const memoryDate = clampStr(input.memoryDate, 32, false);
    const mediaUrl = sanitizeSafeMediaUrl(input.mediaUrl);
    const isPrivate = input.isPrivate !== false;

    if (input.id) {
      const res = await this.query(
        `UPDATE memories SET gift_id = $1, recipient_handle = $2, title = $3, caption = $4, memory_date = $5, media_url = $6, is_private = $7, updated_at = NOW()
         WHERE id = $8 AND owner_handle = $9 RETURNING *`,
        [input.giftId || null, recipientHandle, title, caption, memoryDate, mediaUrl, isPrivate, input.id, actor.handle]
      );
      if (res.rowCount === 0) throw new StoreError(404, 'not_found', 'Memory not found.');
      return mapMemoryRow(res.rows[0]);
    }
    const res = await this.query(
      `INSERT INTO memories (id, gift_id, owner_handle, recipient_handle, title, caption, memory_date, media_url, is_private)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [`gmem_${crypto.randomUUID().slice(0, 12)}`, input.giftId || null, actor.handle, recipientHandle, title, caption, memoryDate, mediaUrl, isPrivate]
    );
    return mapMemoryRow(res.rows[0]);
  }

  public async deleteMemory(actor: ActorSession, memoryId: string): Promise<void> {
    await this.assertCreator(actor.handle);
    const res = await this.query('DELETE FROM memories WHERE id = $1 AND owner_handle = $2', [memoryId, actor.handle]);
    if (res.rowCount === 0) throw new StoreError(404, 'not_found', 'Memory not found.');
  }

  // --- Creator Desk & Secure Registry Export ---
  public async listCreatorGifts(actor: ActorSession) {
    await this.assertCreator(actor.handle);
    const gRes = await this.query('SELECT * FROM gifts WHERE creator_handle = $1 ORDER BY updated_at DESC', [actor.handle]);
    const gifts = await Promise.all(gRes.rows.map((r) => this.hydrateGift(r, 'creator', actor.handle)));
    const tyRes = await this.query('SELECT * FROM thank_you_letters WHERE to_handle = $1 ORDER BY created_at DESC', [actor.handle]);
    const thankYouLetters = tyRes.rows.map(mapThankYouRow);
    return {
      gifts,
      thankYouLetters,
      unreadThankYouCount: thankYouLetters.filter((t) => !t.readByCreator).length,
    };
  }

  public async markThankYouRead(actor: ActorSession, giftId: string): Promise<GiftThankYouRecord> {
    await this.assertCreator(actor.handle);
    const res = await this.query(
      `UPDATE thank_you_letters SET read_by_creator = TRUE, updated_at = NOW() WHERE gift_id = $1 AND to_handle = $2 RETURNING *`,
      [giftId, actor.handle]
    );
    if (res.rowCount === 0) throw new StoreError(404, 'not_found', 'Thank-you letter not found.');
    return mapThankYouRow(res.rows[0]);
  }

  public async exportCreatorRegistry(actor: ActorSession): Promise<GiftRegistryExport> {
    await this.assertCreator(actor.handle);
    const [recipients, desk, codes, redemptionHistory, letters, memories] = await Promise.all([
      this.listRecipients(actor),
      this.listCreatorGifts(actor),
      this.listGiftCodes(actor),
      this.listRedemptionHistory(actor),
      this.listLettersForUser(actor),
      this.listMemoriesForUser(actor),
    ]);
    return {
      exportedAt: new Date().toISOString(),
      storageMode: this.mode,
      schemaVersion: 1,
      creatorHandle: actor.handle,
      recipients,
      gifts: desk.gifts,
      codes,
      redemptionHistory,
      letters,
      memories,
      thankYouLetters: desk.thankYouLetters,
    };
  }

  // --- Atomic Row-Locked Code Preview & Redemption ---
  public async previewCodeForAccount(actor: ActorSession, rawCode: string): Promise<CodePreviewResult> {
    const normalized = normalizeGiftCodeInput(rawCode || '');
    if (normalized.length !== 16 || !/^[A-HJ-NP-Z2-9]{16}$/.test(normalized)) {
      throw new StoreError(400, 'invalid_code', 'That code could not be matched to a waiting Evermore gift.');
    }
    const codeHash = hashGiftCode(normalized, this.codePepper);
    const res = await this.query(
      `SELECT c.*, g.creator_display_name, g.intended_recipient_label, g.intended_recipient_handle,
              g.greeting_config, g.delivery_presentation, g.packaging_config, g.content_package,
              g.claimed_recipient_handle
       FROM gift_codes c JOIN gifts g ON g.id = c.gift_id
       WHERE c.code_hash = $1`,
      [codeHash]
    );
    if (res.rowCount === 0) throw new StoreError(404, 'invalid_code', 'That code could not be matched to a waiting Evermore gift.');
    const row = res.rows[0];
    if (row.status === 'revoked' || row.revoked_at) throw new StoreError(410, 'revoked_code', 'This gift code has been revoked by its creator.');
    if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) throw new StoreError(410, 'expired_code', 'This gift code has expired.');

    if (row.code_type === 'PRIVATE') {
      if (row.redeemed_at || Number(row.redemption_count) >= 1) {
        if (row.redeemed_by_handle === actor.handle || row.claimed_recipient_handle === actor.handle) {
          throw new StoreError(409, 'already_redeemed', 'You have already redeemed this gift — check your Post Office shelf!');
        }
        throw new StoreError(409, 'already_redeemed', 'This private gift code has already been redeemed.');
      }
      const boundHandle = row.intended_handle || row.intended_recipient_handle;
      if (boundHandle && boundHandle !== actor.handle) {
        throw new StoreError(403, 'recipient_mismatch', 'This private code is reserved for another recipient account.');
      }
    } else {
      const hist = await this.query(
        'SELECT 1 FROM redemption_history WHERE (gift_code_id = $1 OR gift_id = $2) AND account_handle = $3',
        [row.id, row.gift_id, actor.handle]
      );
      if ((hist.rowCount || 0) > 0) {
        throw new StoreError(409, 'already_redeemed', 'You have already claimed this celebration gift on your account!');
      }
      if (row.usage_limit !== null && Number(row.redemption_count) >= Number(row.usage_limit)) {
        throw new StoreError(410, 'usage_limit_reached', 'This celebration code has reached its redemption limit.');
      }
    }

    return {
      valid: true,
      codeType: row.code_type === 'SHARED' ? 'SHARED' : 'PRIVATE',
      senderDisplayName: row.creator_display_name,
      recipientLabel: row.code_type === 'SHARED' ? 'Evermore Guest' : row.intended_recipient_label,
      yearLabel: row.greeting_config?.yearLabel || '',
      delivery: row.delivery_presentation,
      boxStyle: row.packaging_config?.boxStyle || 'classic',
      paperColor: row.packaging_config?.paperColor || '#6e1c2b',
      ribbonColor: row.packaging_config?.ribbonColor || '#d4a359',
      waxSealColor: row.packaging_config?.waxSealColor || '#8f1b28',
      presentationTitle: row.content_package?.presentationTitle || 'A Winter Keepsake',
      expiresAt: iso(row.expires_at),
    };
  }

  public async redeemCode(
    actor: ActorSession,
    rawCode: string
  ): Promise<{ gift: GiftPublicSnapshot; codeType: GiftCodeType }> {
    const normalized = normalizeGiftCodeInput(rawCode || '');
    if (normalized.length !== 16 || !/^[A-HJ-NP-Z2-9]{16}$/.test(normalized)) {
      throw new StoreError(400, 'invalid_code', 'That code could not be matched to a waiting Evermore gift.');
    }
    const codeHash = hashGiftCode(normalized, this.codePepper);

    return this.runTx(async (client) => {
      // Row-level FOR UPDATE lock serializes concurrent redemption attempts safely!
      const lockRes = await client.query(
        'SELECT * FROM gift_codes WHERE code_hash = $1 FOR UPDATE',
        [codeHash]
      );
      if (lockRes.rowCount === 0) throw new StoreError(404, 'invalid_code', 'That code could not be matched to a waiting Evermore gift.');
      const cred = lockRes.rows[0];
      if (cred.status === 'revoked' || cred.revoked_at) {
        throw new StoreError(410, 'revoked_code', 'This gift code has been revoked by its creator.');
      }
      if (cred.expires_at && new Date(cred.expires_at).getTime() <= Date.now()) {
        throw new StoreError(410, 'expired_code', 'This gift code has expired.');
      }

      const gRes = await client.query('SELECT * FROM gifts WHERE id = $1 FOR UPDATE', [cred.gift_id]);
      if (gRes.rowCount === 0) throw new StoreError(404, 'invalid_code', 'That code could not be matched to a waiting Evermore gift.');
      const gift = gRes.rows[0];

      if (cred.code_type === 'PRIVATE') {
        if (cred.redeemed_at || Number(cred.redemption_count) >= 1) {
          if (cred.redeemed_by_handle === actor.handle || gift.claimed_recipient_handle === actor.handle) {
            throw new StoreError(409, 'already_redeemed', 'You have already redeemed this gift — check your Post Office shelf!');
          }
          throw new StoreError(409, 'already_redeemed', 'This private gift code has already been redeemed.');
        }
        const boundHandle = cred.intended_handle || gift.intended_recipient_handle;
        if (boundHandle && boundHandle !== actor.handle) {
          throw new StoreError(403, 'recipient_mismatch', 'This private code is reserved for another recipient account.');
        }
        await client.query(
          `UPDATE gift_codes SET redemption_count = 1, redeemed_at = NOW(), redeemed_by_handle = $1 WHERE id = $2`,
          [actor.handle, cred.id]
        );
        await client.query(
          `UPDATE gifts SET claimed_recipient_handle = $1, claimed_recipient_display_name = $2,
                            redeemed_at = NOW(), delivered_at = NOW(), status = 'delivered', updated_at = NOW()
           WHERE id = $3`,
          [actor.handle, actor.displayName, gift.id]
        );
      } else {
        const dup = await client.query(
          'SELECT 1 FROM redemption_history WHERE (gift_code_id = $1 OR gift_id = $2) AND account_handle = $3',
          [cred.id, gift.id, actor.handle]
        );
        if ((dup.rowCount || 0) > 0) {
          throw new StoreError(409, 'already_redeemed', 'You have already claimed this celebration gift on your account!');
        }
        if (cred.usage_limit !== null && Number(cred.redemption_count) >= Number(cred.usage_limit)) {
          throw new StoreError(410, 'usage_limit_reached', 'This celebration code has reached its redemption limit.');
        }
        await client.query(
          'UPDATE gift_codes SET redemption_count = redemption_count + 1 WHERE id = $1',
          [cred.id]
        );
        await client.query(
          'UPDATE gifts SET delivered_at = COALESCE(delivered_at, NOW()), updated_at = NOW() WHERE id = $1',
          [gift.id]
        );
      }

      await client.query(
        `INSERT INTO redemption_history (id, gift_code_id, gift_id, account_handle, code_type)
         VALUES ($1, $2, $3, $4, $5)`,
        [`red_${crypto.randomUUID().slice(0, 12)}`, cred.id, gift.id, actor.handle, cred.code_type]
      );
      await this.appendEvent(client, gift.id, 'delivered', actor.handle, `${cred.code_type} code redeemed.`);

      const refreshed = await client.query('SELECT * FROM gifts WHERE id = $1', [gift.id]);
      return {
        gift: await this.hydrateGift(refreshed.rows[0], 'recipient', actor.handle, client),
        codeType: cred.code_type === 'SHARED' ? 'SHARED' : 'PRIVATE',
      };
    });
  }

  private async userOwnsGift(handle: string, giftId: string): Promise<boolean> {
    const res = await this.query(
      `SELECT 1 FROM gifts g
       WHERE g.id = $1 AND (
         g.claimed_recipient_handle = $2
         OR EXISTS (SELECT 1 FROM redemption_history r WHERE r.gift_id = g.id AND r.account_handle = $2)
       )`,
      [giftId, handle]
    );
    return (res.rowCount || 0) > 0;
  }

  public async listIncomingGifts(actor: ActorSession) {
    const gRes = await this.query(
      `SELECT g.* FROM gifts g
       WHERE g.claimed_recipient_handle = $1
          OR EXISTS (SELECT 1 FROM redemption_history r WHERE r.gift_id = g.id AND r.account_handle = $1)
       ORDER BY COALESCE(g.delivered_at, g.updated_at) DESC`,
      [actor.handle]
    );
    const incoming = await Promise.all(gRes.rows.map((r) => this.hydrateGift(r, 'recipient', actor.handle)));
    const colRes = await this.query(
      'SELECT * FROM gift_collections WHERE account_handle = $1 ORDER BY kept_at DESC',
      [actor.handle]
    );
    const collection: GiftCollectionEntry[] = colRes.rows.map((r: any) => ({
      id: r.id,
      giftId: r.gift_id,
      recipientHandle: r.account_handle,
      senderHandle: r.sender_handle,
      senderDisplayName: r.sender_display_name,
      itemName: r.item_name,
      item: r.item_config,
      packaging: r.packaging_config,
      greeting: r.greeting_config,
      contentPackage: r.content_package?.schemaVersion ? r.content_package : undefined,
      delivery: r.delivery,
      reaction: r.reaction ?? null,
      keptAt: iso(r.kept_at)!,
      deliveredAt: iso(r.delivered_at),
      openedAt: iso(r.opened_at),
      displaySlot: r.display_slot ?? null,
    }));
    return {
      incoming,
      collection,
      unopenedCount: incoming.filter((g) => !g.openedAt && !g.keptInCollection).length,
    };
  }

  public async getGiftByIdForUser(actor: ActorSession, giftId: string): Promise<GiftPublicSnapshot> {
    const res = await this.query('SELECT * FROM gifts WHERE id = $1', [giftId]);
    if (res.rowCount === 0) throw new StoreError(404, 'not_found', 'Gift not found.');
    const row = res.rows[0];
    if (row.creator_handle === actor.handle && (await this.isAuthorizedCreator(actor.handle))) {
      return this.hydrateGift(row, 'creator', actor.handle);
    }
    if (await this.userOwnsGift(actor.handle, giftId)) {
      return this.hydrateGift(row, 'recipient', actor.handle);
    }
    throw new StoreError(403, 'forbidden', 'You do not have access to this gift.');
  }

  public async getUnreadCountsFor(handle: string) {
    const h = normalizeHandle(handle);
    const incRes = await this.query(
      `SELECT COUNT(DISTINCT g.id)::int AS cnt
       FROM gifts g
       LEFT JOIN redemption_history r ON r.gift_id = g.id AND r.account_handle = $1
       WHERE (
         (r.account_handle IS NOT NULL AND r.opened_at IS NULL)
         OR (r.account_handle IS NULL AND g.claimed_recipient_handle = $1 AND g.opened_at IS NULL)
       )`,
      [h]
    );
    const isCreator = await this.isAuthorizedCreator(h);
    let unreadThankYou = 0;
    if (isCreator) {
      const tyRes = await this.query(
        'SELECT COUNT(*)::int AS cnt FROM thank_you_letters WHERE to_handle = $1 AND read_by_creator = FALSE',
        [h]
      );
      unreadThankYou = tyRes.rows[0]?.cnt || 0;
    }
    return { unopenedIncoming: incRes.rows[0]?.cnt || 0, unreadThankYou };
  }

  public async openReceivedGift(actor: ActorSession, giftId: string): Promise<GiftPublicSnapshot> {
    if (!(await this.userOwnsGift(actor.handle, giftId))) {
      throw new StoreError(404, 'not_found', 'Gift not found in your Post Office parcel shelf.');
    }
    return this.runTx(async (client) => {
      await client.query(
        `UPDATE redemption_history SET opened_at = COALESCE(opened_at, NOW())
         WHERE gift_id = $1 AND account_handle = $2`,
        [giftId, actor.handle]
      );
      const gRes = await client.query('SELECT * FROM gifts WHERE id = $1', [giftId]);
      let giftRow = gRes.rows[0];
      if (giftRow.claimed_recipient_handle === actor.handle) {
        const up = await client.query(
          `UPDATE gifts SET opened_at = COALESCE(opened_at, NOW()),
                            status = CASE WHEN status = 'delivered' THEN 'opened' ELSE status END,
                            updated_at = NOW()
           WHERE id = $1 RETURNING *`,
          [giftId]
        );
        giftRow = up.rows[0];
      }
      await this.appendEvent(client, giftId, 'opened', actor.handle, 'Recipient unwrapped the parcel.');
      return this.hydrateGift(giftRow, 'recipient', actor.handle, client);
    });
  }

  public async setGiftReaction(actor: ActorSession, giftId: string, reaction: GiftReactionId): Promise<GiftPublicSnapshot> {
    if (!['aww', 'love', 'so_cute'].includes(reaction)) {
      throw new StoreError(400, 'invalid_reaction', 'Please choose a valid reaction.');
    }
    if (!(await this.userOwnsGift(actor.handle, giftId))) {
      throw new StoreError(404, 'not_found', 'Gift not found.');
    }
    return this.runTx(async (client) => {
      await client.query(
        `UPDATE redemption_history SET reaction = $1 WHERE gift_id = $2 AND account_handle = $3`,
        [reaction, giftId, actor.handle]
      );
      await client.query(
        `UPDATE gift_collections SET reaction = $1 WHERE gift_id = $2 AND account_handle = $3`,
        [reaction, giftId, actor.handle]
      );
      const gRes = await client.query('SELECT * FROM gifts WHERE id = $1', [giftId]);
      let giftRow = gRes.rows[0];
      if (giftRow.claimed_recipient_handle === actor.handle) {
        const up = await client.query(
          'UPDATE gifts SET reaction = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
          [reaction, giftId]
        );
        giftRow = up.rows[0];
      }
      await this.appendEvent(client, giftId, 'reaction', actor.handle, reaction);
      return this.hydrateGift(giftRow, 'recipient', actor.handle, client);
    });
  }

  public async keepGiftInCollection(actor: ActorSession, giftId: string) {
    if (!(await this.userOwnsGift(actor.handle, giftId))) {
      throw new StoreError(404, 'not_found', 'Gift not found.');
    }
    return this.runTx(async (client) => {
      const gRes = await client.query('SELECT * FROM gifts WHERE id = $1 FOR UPDATE', [giftId]);
      const gift = gRes.rows[0];
      const existing = await client.query(
        'SELECT * FROM gift_collections WHERE gift_id = $1 AND account_handle = $2',
        [giftId, actor.handle]
      );
      if ((existing.rowCount || 0) > 0) {
        const r = existing.rows[0];
        return {
          gift: await this.hydrateGift(gift, 'recipient', actor.handle, client),
          entry: {
            id: r.id,
            giftId: r.gift_id,
            recipientHandle: r.account_handle,
            senderHandle: r.sender_handle,
            senderDisplayName: r.sender_display_name,
            itemName: r.item_name,
            item: r.item_config,
            packaging: r.packaging_config,
            greeting: r.greeting_config,
            contentPackage: r.content_package?.schemaVersion ? r.content_package : undefined,
            delivery: r.delivery,
            reaction: r.reaction ?? null,
            keptAt: iso(r.kept_at)!,
            deliveredAt: iso(r.delivered_at),
            openedAt: iso(r.opened_at),
            displaySlot: r.display_slot ?? null,
          },
          alreadyKept: true,
        };
      }

      const rhRes = await client.query(
        `UPDATE redemption_history
         SET opened_at = COALESCE(opened_at, NOW()), kept_at = COALESCE(kept_at, NOW())
         WHERE gift_id = $1 AND account_handle = $2
         RETURNING redeemed_at, opened_at, reaction`,
        [giftId, actor.handle]
      );
      const rh = rhRes.rows[0];
      const isPrivateOwner = gift.claimed_recipient_handle === actor.handle;
      let updatedGiftRow = gift;
      if (isPrivateOwner) {
        const up = await client.query(
          `UPDATE gifts SET opened_at = COALESCE(opened_at, NOW()), kept_in_collection = TRUE, kept_at = NOW(), status = 'kept', updated_at = NOW()
           WHERE id = $1 RETURNING *`,
          [giftId]
        );
        updatedGiftRow = up.rows[0];
      }
      const id = `col_${crypto.randomUUID().slice(0, 12)}`;
      const entryReaction = rh?.reaction ?? (isPrivateOwner ? (gift.reaction || null) : null);
      const entryDeliveredAt = rh?.redeemed_at ?? gift.delivered_at;
      const entryOpenedAt = rh?.opened_at ?? (isPrivateOwner ? gift.opened_at : null);
      const ins = await client.query(
        `INSERT INTO gift_collections (
           id, account_handle, gift_id, sender_handle, sender_display_name,
           item_name, item_config, packaging_config, greeting_config, content_package,
           delivery, reaction, delivered_at, opened_at
         ) VALUES (
           $1, $2, $3, $4, $5,
           $6, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb,
           $11, $12, $13, COALESCE($14::timestamptz, NOW())
         ) RETURNING *`,
        [
          id,
          actor.handle,
          gift.id,
          gift.creator_handle,
          gift.creator_display_name,
          gift.item_name,
          JSON.stringify(gift.item_config),
          JSON.stringify(gift.packaging_config),
          JSON.stringify(gift.greeting_config),
          JSON.stringify(gift.content_package || {}),
          gift.delivery_presentation,
          entryReaction,
          entryDeliveredAt,
          entryOpenedAt,
        ]
      );
      await this.appendEvent(client, giftId, 'kept', actor.handle, 'Saved to personal Gift Collection.');
      const r = ins.rows[0];
      return {
        gift: await this.hydrateGift(updatedGiftRow, 'recipient', actor.handle, client),
        entry: {
          id: r.id,
          giftId: r.gift_id,
          recipientHandle: r.account_handle,
          senderHandle: r.sender_handle,
          senderDisplayName: r.sender_display_name,
          itemName: r.item_name,
          item: r.item_config,
          packaging: r.packaging_config,
          greeting: r.greeting_config,
          contentPackage: r.content_package?.schemaVersion ? r.content_package : undefined,
          delivery: r.delivery,
          reaction: r.reaction ?? null,
          keptAt: iso(r.kept_at)!,
          deliveredAt: iso(r.delivered_at),
          openedAt: iso(r.opened_at),
          displaySlot: r.display_slot ?? null,
        },
        alreadyKept: false,
      };
    });
  }

  public async submitThankYouLetter(
    actor: ActorSession,
    giftId: string,
    input: { message: string; cardStyle?: unknown; inkColor?: unknown; allowUpdate?: boolean }
  ) {
    if (!(await this.userOwnsGift(actor.handle, giftId))) {
      throw new StoreError(404, 'not_found', 'Gift not found.');
    }
    const message = clampStr(input.message, 900, true);
    if (message.length < 2) throw new StoreError(400, 'empty_message', 'Please write a short thank-you note first.');
    const cardStyle: CardStyleId = sanitizeCardStyle(input.cardStyle);
    const inkColor = sanitizeHexColor(input.inkColor, '#2c1914');

    return this.runTx(async (client) => {
      const [gRes, rhRes] = await Promise.all([
        client.query('SELECT * FROM gifts WHERE id = $1', [giftId]),
        client.query('SELECT opened_at FROM redemption_history WHERE gift_id = $1 AND account_handle = $2 LIMIT 1', [
          giftId,
          actor.handle,
        ]),
      ]);
      const gift = gRes.rows[0];
      const rh = rhRes.rows[0];
      const isOpenedByActor = Boolean(rh?.opened_at) || (gift.claimed_recipient_handle === actor.handle && Boolean(gift.opened_at));
      if (!isOpenedByActor) {
        throw new StoreError(409, 'not_opened', 'Open your gift first before writing a Thank You letter.');
      }

      const existing = await client.query(
        'SELECT * FROM thank_you_letters WHERE gift_id = $1 AND from_handle = $2',
        [giftId, actor.handle]
      );
      if ((existing.rowCount || 0) > 0) {
        if (!input.allowUpdate) {
          return {
            letter: mapThankYouRow(existing.rows[0]),
            gift: await this.hydrateGift(gift, 'recipient', actor.handle, client),
            duplicateIgnored: true,
          };
        }
        const up = await client.query(
          `UPDATE thank_you_letters SET message = $1, card_style = $2, ink_color = $3, read_by_creator = FALSE, updated_at = NOW()
           WHERE gift_id = $4 AND from_handle = $5 RETURNING *`,
          [message, cardStyle, inkColor, giftId, actor.handle]
        );
        return {
          letter: mapThankYouRow(up.rows[0]),
          gift: await this.hydrateGift(gift, 'recipient', actor.handle, client),
          duplicateIgnored: false,
        };
      }
      const ins = await client.query(
        `INSERT INTO thank_you_letters (id, gift_id, from_handle, from_display_name, to_handle, message, card_style, ink_color, read_by_creator)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE) RETURNING *`,
        [`ty_${crypto.randomUUID().slice(0, 10)}`, giftId, actor.handle, actor.displayName, gift.creator_handle, message, cardStyle, inkColor]
      );
      await this.appendEvent(client, giftId, 'thank_you_sent', actor.handle, 'Recipient sent a Thank You Letter.');
      return {
        letter: mapThankYouRow(ins.rows[0]),
        gift: await this.hydrateGift(gift, 'recipient', actor.handle, client),
        duplicateIgnored: false,
      };
    });
  }

  public async listMailboxForUser(handle: string) {
    const h = normalizeHandle(handle);
    const [lettersRes, giftsRes] = await Promise.all([
      this.query('SELECT * FROM mailbox_letters WHERE recipient_handle = $1 ORDER BY created_at DESC', [h]),
      this.query('SELECT * FROM mailbox_gifts WHERE recipient_handle = $1 ORDER BY created_at DESC', [h]),
    ]);
    return {
      letters: lettersRes.rows.map((l: any) => ({
        id: l.id,
        senderHandle: l.sender_handle,
        senderName: l.sender_name,
        subject: l.subject,
        body: l.body,
        sealColor: l.seal_color,
        read: Boolean(l.read),
        createdAt: iso(l.created_at)!,
      })),
      gifts: giftsRes.rows.map((g: any) => ({
        id: g.id,
        senderHandle: g.sender_handle,
        senderName: g.sender_name,
        giftTypeId: g.gift_type_id,
        giftName: g.gift_name,
        description: g.description,
        note: g.note,
        wrapColor: g.wrap_color,
        ribbonColor: g.ribbon_color,
        unwrapped: Boolean(g.unwrapped),
        unwrappedAt: iso(g.unwrapped_at) ?? undefined,
        createdAt: iso(g.created_at)!,
      })),
    };
  }
}

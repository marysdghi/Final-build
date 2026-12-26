import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  CardStyleId,
  createDefaultContentPackage,
  formatGiftCodeForDisplay,
  getCatalogItem,
  GiftCodeStatus,
  GiftCodeSummary,
  GiftCodeType,
  GiftCollectionEntry,
  GiftContentPackage,
  GiftEventRecord,
  GiftGreetingConfig,
  GiftItemConfig,
  GiftLetterEntry,
  GiftLifecycleStatus,
  GiftMemoryEntry,
  GiftPackagingConfig,
  GiftPublicSnapshot,
  GiftReactionId,
  GiftRecipientProfile,
  GiftThankYouRecord,
  normalizeGiftCodeInput,
  RedemptionHistoryEntry,
  sanitizeHexColor,
  DeliveryPresentationId,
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

export {
  StoreError,
  normalizeHandle,
  hashPassphrase,
  hashToken,
  generateGiftCode,
  hashGiftCode,
  maskGiftCode,
  timingSafeEqualString,
};

export interface PersistedAccount {
  handle: string;
  displayName: string;
  salt: string;
  passHashHex: string;
  createdAt: string;
}

export interface PersistedSession {
  tokenHash: string;
  handle: string;
  expiresAt: number;
}

export interface PersistedGiftCredential {
  id: string;
  giftId: string;
  codeType: GiftCodeType;
  codeHash: string;
  codePreview: string;
  intendedRecipientId: string | null;
  intendedHandle: string | null;
  usageLimit: number | null;
  redemptionCount: number;
  expiresAt: string | null;
  status: GiftCodeStatus;
  createdAt: string;
  revokedAt: string | null;
  redeemedAt: string | null;
  redeemedByHandle: string | null;
}

export interface PersistedGiftRecord {
  id: string;
  creatorHandle: string;
  creatorDisplayName: string;
  recipientId: string | null;
  intendedRecipientHandle: string | null;
  intendedRecipientDisplayName: string | null;
  intendedRecipientLabel: string;
  claimedRecipientHandle: string | null;
  claimedRecipientDisplayName: string | null;
  recipientMode: 'existing' | 'invite';
  item: GiftItemConfig;
  itemName: string;
  packaging: GiftPackagingConfig;
  greeting: GiftGreetingConfig;
  contentPackage: GiftContentPackage;
  delivery: DeliveryPresentationId;
  status: GiftLifecycleStatus;
  isPublished: boolean;
  reaction: GiftReactionId | null;
  keptInCollection: boolean;
  createdAt: string;
  updatedAt: string;
  finalizedAt: string | null;
  sentConfirmedAt: string | null;
  redeemedAt: string | null;
  deliveredAt: string | null;
  openedAt: string | null;
  keptAt: string | null;
}

export interface PersistedMailboxLetter {
  id: string;
  recipientHandle: string;
  senderHandle: string;
  senderName: string;
  subject: string;
  body: string;
  sealColor: string;
  read: boolean;
  createdAt: string;
}

export interface PersistedMailboxGift {
  id: string;
  recipientHandle: string;
  senderHandle: string;
  senderName: string;
  giftTypeId: string;
  giftName: string;
  description: string;
  note: string;
  wrapColor: string;
  ribbonColor: string;
  unwrapped: boolean;
  unwrappedAt?: string;
  createdAt: string;
}

export interface PersistedCreatorAuth {
  claimedCreatorHandle: string | null;
  claimedAt: string | null;
  unlockedHandles: string[];
}

export interface PersistedDatabase {
  version: number;
  accounts: PersistedAccount[];
  sessions: PersistedSession[];
  creatorAuth: PersistedCreatorAuth;
  recipients: GiftRecipientProfile[];
  gifts: PersistedGiftRecord[];
  giftCredentials: PersistedGiftCredential[];
  redemptionHistory: RedemptionHistoryEntry[];
  giftEvents: GiftEventRecord[];
  letters: GiftLetterEntry[];
  memories: GiftMemoryEntry[];
  thankYouLetters: GiftThankYouRecord[];
  collection: GiftCollectionEntry[];
  mailboxLetters: PersistedMailboxLetter[];
  mailboxGifts: PersistedMailboxGift[];
}

export function verifyPassphrase(passphrase: string, account: PersistedAccount): boolean {
  return verifyPassphraseHash(passphrase, account.salt, account.passHashHex);
}

const DEFAULT_DB = (): PersistedDatabase => ({
  version: 2,
  accounts: [],
  sessions: [],
  creatorAuth: {
    claimedCreatorHandle: null,
    claimedAt: null,
    unlockedHandles: [],
  },
  recipients: [],
  gifts: [],
  giftCredentials: [],
  redemptionHistory: [],
  giftEvents: [],
  letters: [],
  memories: [],
  thankYouLetters: [],
  collection: [],
  mailboxLetters: [],
  mailboxGifts: [],
});

export interface EvermoreStoreOptions {
  dataDir?: string;
  fileName?: string;
  creatorHandlesEnv?: string;
  ownerPasscodeEnv?: string;
  codePepperEnv?: string;
  sessionTtlMs?: number;
}

export class EvermoreGiftStore implements GiftStorageAdapter {
  public readonly mode = 'local_json' as const;

  private readonly filePath: string;
  private readonly dataDir: string;
  private readonly envCreatorHandles: Set<string>;
  private readonly envOwnerPasscode: string;
  private readonly codePepper: string;
  private readonly sessionTtlMs: number;
  private db: PersistedDatabase;
  private mutationQueue: Promise<unknown> = Promise.resolve();

  constructor(opts: EvermoreStoreOptions = {}) {
    this.dataDir = path.resolve(opts.dataDir || process.env.EVERMORE_DATA_DIR || path.join(process.cwd(), 'data'));
    const fileName = opts.fileName || 'evermore-store.json';
    this.filePath = path.join(this.dataDir, fileName);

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
    this.db = this.loadFromDisk();
  }

  public async healthCheck(): Promise<StorageHealth> {
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      return {
        ok: true,
        mode: 'local_json',
        connected: true,
        detail: 'Local development JSON store active.',
      };
    } catch (err) {
      return {
        ok: false,
        mode: 'local_json',
        connected: false,
        detail: err instanceof Error ? err.message : 'Local store inaccessible.',
      };
    }
  }

  public async close(): Promise<void> {
    // Nothing persistent open for local JSON store
  }

  private loadFromDisk(): PersistedDatabase {
    try {
      if (!fs.existsSync(this.filePath)) {
        return DEFAULT_DB();
      }
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedDatabase>;
      const base = DEFAULT_DB();
      const loadedCreds: PersistedGiftCredential[] = Array.isArray(parsed.giftCredentials)
        ? parsed.giftCredentials.map((c: any) => {
            const codeType: GiftCodeType = c.codeType === 'SHARED' ? 'SHARED' : 'PRIVATE';
            return {
              id: c.id,
              giftId: c.giftId,
              codeType,
              codeHash: c.codeHash,
              codePreview: c.codePreview,
              intendedRecipientId: c.intendedRecipientId ?? null,
              intendedHandle: c.intendedHandle ?? null,
              usageLimit: codeType === 'PRIVATE' ? 1 : (typeof c.usageLimit === 'number' ? c.usageLimit : null),
              redemptionCount: typeof c.redemptionCount === 'number' ? c.redemptionCount : (c.redeemedAt ? 1 : 0),
              expiresAt: c.expiresAt ?? null,
              status: c.status === 'revoked' || c.revokedAt ? 'revoked' : 'active',
              createdAt: c.createdAt,
              revokedAt: c.revokedAt ?? null,
              redeemedAt: c.redeemedAt ?? null,
              redeemedByHandle: c.redeemedByHandle ?? null,
            };
          })
        : base.giftCredentials;

      const loadedGifts: PersistedGiftRecord[] = Array.isArray(parsed.gifts)
        ? parsed.gifts.map((g: any) => ({
            ...g,
            recipientId: g.recipientId ?? null,
            isPublished: typeof g.isPublished === 'boolean' ? g.isPublished : g.status !== 'preparing',
            contentPackage: g.contentPackage
              ? sanitizeContentPackage(g.contentPackage, g.item, g.itemName)
              : createDefaultContentPackage({ catalogId: g.item?.catalogId, itemName: g.itemName }),
          }))
        : base.gifts;

      // Backfill redemptionHistory for v1 stores if empty
      let history: RedemptionHistoryEntry[] = Array.isArray(parsed.redemptionHistory)
        ? parsed.redemptionHistory
        : [];
      if (history.length === 0) {
        for (const c of loadedCreds) {
          if (c.redeemedAt && c.redeemedByHandle) {
            history.push({
              id: `red_${crypto.createHash('sha256').update(`${c.id}:${c.redeemedByHandle}`).digest('hex').slice(0, 10)}`,
              giftCodeId: c.id,
              giftId: c.giftId,
              accountHandle: c.redeemedByHandle,
              codeType: c.codeType,
              redeemedAt: c.redeemedAt,
            });
          }
        }
      }

      return {
        version: 2,
        accounts: Array.isArray(parsed.accounts) ? parsed.accounts : base.accounts,
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions.filter((s) => s.expiresAt > Date.now()) : base.sessions,
        creatorAuth: {
          claimedCreatorHandle:
            typeof parsed.creatorAuth?.claimedCreatorHandle === 'string'
              ? normalizeHandle(parsed.creatorAuth.claimedCreatorHandle)
              : null,
          claimedAt: typeof parsed.creatorAuth?.claimedAt === 'string' ? parsed.creatorAuth.claimedAt : null,
          unlockedHandles: Array.isArray(parsed.creatorAuth?.unlockedHandles)
            ? parsed.creatorAuth.unlockedHandles.map((h) => normalizeHandle(String(h))).filter(Boolean)
            : [],
        },
        recipients: Array.isArray(parsed.recipients) ? parsed.recipients : base.recipients,
        gifts: loadedGifts,
        giftCredentials: loadedCreds,
        redemptionHistory: history,
        giftEvents: Array.isArray(parsed.giftEvents) ? parsed.giftEvents : base.giftEvents,
        letters: Array.isArray(parsed.letters) ? parsed.letters : base.letters,
        memories: Array.isArray(parsed.memories) ? parsed.memories : base.memories,
        thankYouLetters: Array.isArray(parsed.thankYouLetters) ? parsed.thankYouLetters : base.thankYouLetters,
        collection: Array.isArray(parsed.collection) ? parsed.collection : base.collection,
        mailboxLetters: Array.isArray(parsed.mailboxLetters) ? parsed.mailboxLetters : base.mailboxLetters,
        mailboxGifts: Array.isArray(parsed.mailboxGifts) ? parsed.mailboxGifts : base.mailboxGifts,
      };
    } catch {
      return DEFAULT_DB();
    }
  }

  private persistSync(): void {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const tmpPath = `${this.filePath}.${process.pid}.${crypto.randomUUID().slice(0, 6)}.tmp`;
    const serialized = JSON.stringify(this.db, null, 2);
    fs.writeFileSync(tmpPath, serialized, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, this.filePath);
  }

  private withLock<T>(fn: () => T | Promise<T>): Promise<T> {
    const run = this.mutationQueue.then(async () => await fn());
    this.mutationQueue = run.catch(() => {});
    return run;
  }

  public getStoragePath(): string {
    return this.filePath;
  }

  // --- Accounts & Sessions (shared with Mailbox) ---
  public getAccount(handle: string): PersistedAccount | undefined {
    return this.db.accounts.find((a) => a.handle === normalizeHandle(handle));
  }

  public async accountExists(handle: string): Promise<boolean> {
    return Boolean(this.getAccount(handle));
  }

  public getMailboxLetters(): PersistedMailboxLetter[] {
    return this.db.mailboxLetters;
  }

  public getMailboxGifts(): PersistedMailboxGift[] {
    return this.db.mailboxGifts;
  }

  public async listMailboxForUser(handle: string) {
    const h = normalizeHandle(handle);
    return {
      letters: this.db.mailboxLetters
        .filter((l) => l.recipientHandle === h)
        .map(({ recipientHandle: _omit, ...pub }) => pub),
      gifts: this.db.mailboxGifts
        .filter((g) => g.recipientHandle === h)
        .map(({ recipientHandle: _omit, ...pub }) => pub),
    };
  }

  public saveRawState(): void {
    this.persistSync();
  }

  public async createOrSignInAccount(params: {
    handle: string;
    displayName?: string;
    passphrase: string;
    onNewAccount?: (acct: PersistedAccount) => void;
  }): Promise<{ created: boolean; token: string; account: ActorSession }> {
    return this.withLock(() => {
      const handle = normalizeHandle(params.handle || '');
      const passphrase = typeof params.passphrase === 'string' ? params.passphrase : '';
      if (handle.length < 2 || handle.length > 20) {
        throw new StoreError(400, 'invalid_handle', 'Handle must be 2–20 letters, numbers, dashes, or underscores.');
      }
      if (passphrase.length < 4 || passphrase.length > 64) {
        throw new StoreError(400, 'invalid_passphrase', 'Passphrase must be 4–64 characters.');
      }

      let acct = this.db.accounts.find((a) => a.handle === handle);
      let created = false;
      if (!acct) {
        const salt = crypto.randomBytes(16).toString('hex');
        const displayName =
          typeof params.displayName === 'string' && params.displayName.trim()
            ? params.displayName.trim().slice(0, 28)
            : params.handle.trim().slice(0, 28) || handle;
        acct = {
          handle,
          displayName,
          salt,
          passHashHex: hashPassphrase(passphrase, salt),
          createdAt: new Date().toISOString(),
        };
        this.db.accounts.push(acct);
        params.onNewAccount?.(acct);
        created = true;
      } else if (!verifyPassphrase(passphrase, acct)) {
        throw new StoreError(401, 'wrong_passphrase', 'Incorrect passphrase for this Evermore handle.');
      }

      const now = Date.now();
      this.db.sessions = this.db.sessions.filter((s) => s.expiresAt > now);
      const token = crypto.randomBytes(24).toString('base64url');
      this.db.sessions.push({
        tokenHash: hashToken(token),
        handle: acct.handle,
        expiresAt: now + this.sessionTtlMs,
      });
      this.persistSync();
      return { created, token, account: { handle: acct.handle, displayName: acct.displayName } };
    });
  }

  public getSessionSync(token: string): ActorSession | null {
    if (!token) return null;
    const hashed = hashToken(token);
    const entry = this.db.sessions.find((s) => s.tokenHash === hashed);
    if (!entry || Date.now() > entry.expiresAt) return null;
    const acct = this.db.accounts.find((a) => a.handle === entry.handle);
    if (!acct) return null;
    return { handle: acct.handle, displayName: acct.displayName };
  }

  public async getSession(token: string): Promise<ActorSession | null> {
    return this.getSessionSync(token);
  }

  // --- Creator Authorization ---
  public isCreatorEnvConfigured(): boolean {
    return this.envCreatorHandles.size > 0 || this.envOwnerPasscode.length > 0;
  }

  public isAuthorizedCreatorSync(handle: string): boolean {
    const h = normalizeHandle(handle);
    if (!h) return false;
    if (this.envCreatorHandles.size > 0) return this.envCreatorHandles.has(h);
    if (this.envOwnerPasscode.length > 0) return this.db.creatorAuth.unlockedHandles.includes(h);
    return Boolean(this.db.creatorAuth.claimedCreatorHandle && this.db.creatorAuth.claimedCreatorHandle === h);
  }

  public async isAuthorizedCreator(handle: string): Promise<boolean> {
    return this.isAuthorizedCreatorSync(handle);
  }

  public getCreatorAuthStatusSync(handle: string): CreatorAuthStatus {
    const isCreator = this.isAuthorizedCreatorSync(handle);
    if (this.envCreatorHandles.size > 0) {
      return { isCreator, mode: 'handles', canUnlockWithPasscode: false, canClaimCreator: false };
    }
    if (this.envOwnerPasscode.length > 0) {
      return { isCreator, mode: 'passcode', canUnlockWithPasscode: !isCreator, canClaimCreator: false };
    }
    if (!this.db.creatorAuth.claimedCreatorHandle) {
      return { isCreator: false, mode: 'first_run_claim', canUnlockWithPasscode: false, canClaimCreator: true };
    }
    return { isCreator, mode: 'claimed', canUnlockWithPasscode: false, canClaimCreator: false };
  }

  public async getCreatorAuthStatus(handle: string): Promise<CreatorAuthStatus> {
    return this.getCreatorAuthStatusSync(handle);
  }

  public async unlockCreatorWithPasscode(handle: string, passcode: string): Promise<boolean> {
    return this.withLock(() => {
      const h = normalizeHandle(handle);
      if (!this.envOwnerPasscode) {
        throw new StoreError(400, 'passcode_not_configured', 'Creator passcode is not configured on this server.');
      }
      if (!passcode || isDeprecatedLegacyPasscode(passcode) || !timingSafeEqualString(passcode.trim(), this.envOwnerPasscode)) {
        throw new StoreError(401, 'invalid_passcode', 'Incorrect creator passcode.');
      }
      if (!this.db.creatorAuth.unlockedHandles.includes(h)) {
        this.db.creatorAuth.unlockedHandles.push(h);
        this.persistSync();
      }
      return true;
    });
  }

  public async claimFirstRunCreator(handle: string): Promise<boolean> {
    return this.withLock(() => {
      const h = normalizeHandle(handle);
      if (this.isCreatorEnvConfigured()) {
        throw new StoreError(403, 'claim_disabled', 'Creator access is managed by server configuration.');
      }
      if (this.db.creatorAuth.claimedCreatorHandle) {
        throw new StoreError(409, 'already_claimed', 'A creator account has already been claimed on this server.');
      }
      this.db.creatorAuth.claimedCreatorHandle = h;
      this.db.creatorAuth.claimedAt = new Date().toISOString();
      this.persistSync();
      return true;
    });
  }

  private assertCreator(handle: string): void {
    if (!this.isAuthorizedCreatorSync(handle)) {
      throw new StoreError(403, 'creator_required', 'Authorized creator access is required for the Gift Desk.');
    }
  }

  // --- Safe exact-username lookup ---
  public async lookupRecipientByExactHandle(
    rawHandle: string
  ): Promise<{ found: boolean; recipient?: ActorSession }> {
    const h = normalizeHandle(rawHandle || '');
    if (h.length < 2 || h.length > 20) return { found: false };
    const acct = this.db.accounts.find((a) => a.handle === h);
    if (!acct) return { found: false };
    return { found: true, recipient: { handle: acct.handle, displayName: acct.displayName } };
  }

  // --- Creator Recipients CRUD ---
  public async listRecipients(actor: ActorSession): Promise<GiftRecipientProfile[]> {
    this.assertCreator(actor.handle);
    return this.db.recipients
      .filter((r) => r.creatorHandle === actor.handle)
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
      .map((r) => structuredClone(r));
  }

  public async upsertRecipient(
    actor: ActorSession,
    input: {
      id?: string;
      accountHandle?: string | null;
      displayName: string;
      relationship?: string;
      privateNotes?: string;
    }
  ): Promise<GiftRecipientProfile> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const displayName = clampStr(input.displayName, 60, false);
      if (displayName.length < 1) {
        throw new StoreError(400, 'invalid_recipient', 'Recipient display name is required.');
      }
      const accountHandle = input.accountHandle ? normalizeHandle(input.accountHandle) : null;
      if (accountHandle && !this.db.accounts.some((a) => a.handle === accountHandle)) {
        throw new StoreError(404, 'account_not_found', `No Evermore account exists yet for @${accountHandle}.`);
      }
      const relationship = clampStr(input.relationship, 60, false);
      const privateNotes = clampStr(input.privateNotes, 600, true);
      const now = new Date().toISOString();

      if (input.id) {
        const existing = this.db.recipients.find((r) => r.id === input.id && r.creatorHandle === actor.handle);
        if (!existing) throw new StoreError(404, 'not_found', 'Recipient not found.');
        existing.displayName = displayName;
        existing.accountHandle = accountHandle;
        existing.relationship = relationship;
        existing.privateNotes = privateNotes;
        existing.updatedAt = now;
        this.persistSync();
        return structuredClone(existing);
      }

      if (accountHandle) {
        const dup = this.db.recipients.find(
          (r) => r.creatorHandle === actor.handle && r.accountHandle === accountHandle
        );
        if (dup) {
          throw new StoreError(409, 'duplicate_recipient', `A recipient record already exists for @${accountHandle}.`);
        }
      }

      const created: GiftRecipientProfile = {
        id: `rec_${crypto.randomUUID().slice(0, 12)}`,
        creatorHandle: actor.handle,
        accountHandle,
        displayName,
        relationship,
        privateNotes,
        createdAt: now,
        updatedAt: now,
      };
      this.db.recipients.unshift(created);
      this.persistSync();
      return structuredClone(created);
    });
  }

  public async deleteRecipient(actor: ActorSession, recipientId: string): Promise<void> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const idx = this.db.recipients.findIndex((r) => r.id === recipientId && r.creatorHandle === actor.handle);
      if (idx === -1) throw new StoreError(404, 'not_found', 'Recipient not found.');
      this.db.recipients.splice(idx, 1);
      for (const g of this.db.gifts) {
        if (g.recipientId === recipientId) g.recipientId = null;
      }
      this.persistSync();
    });
  }

  private appendEvent(giftId: string, event: GiftEventRecord['event'], actorHandle?: string, note?: string): void {
    this.db.giftEvents.push({
      id: `gev_${crypto.randomUUID().slice(0, 10)}`,
      giftId,
      event,
      at: new Date().toISOString(),
      actorHandle,
      note: note ? note.slice(0, 160) : undefined,
    });
  }

  private toCodeSummary(c: PersistedGiftCredential): GiftCodeSummary {
    return {
      id: c.id,
      giftId: c.giftId,
      codeType: c.codeType,
      codePreview: c.codePreview,
      intendedRecipientId: c.intendedRecipientId,
      intendedHandle: c.intendedHandle,
      usageLimit: c.usageLimit,
      redemptionCount: c.redemptionCount,
      expiresAt: c.expiresAt,
      status: c.status,
      createdAt: c.createdAt,
      revokedAt: c.revokedAt,
      redeemedAt: c.redeemedAt,
      redeemedByHandle: c.redeemedByHandle,
    };
  }

  private toPublicGift(
    g: PersistedGiftRecord,
    viewerRole: 'creator' | 'recipient',
    viewerHandle?: string
  ): GiftPublicSnapshot {
    const giftCreds = this.db.giftCredentials.filter((c) => c.giftId === g.id);
    const activeCred = giftCreds.find(
      (c) =>
        c.status === 'active' &&
        !c.revokedAt &&
        (!c.expiresAt || new Date(c.expiresAt).getTime() > Date.now()) &&
        (c.usageLimit === null || c.redemptionCount < c.usageLimit)
    );
    const anyCred = giftCreds.find((c) => c.status === 'active' && !c.revokedAt);
    const events = this.db.giftEvents
      .filter((e) => e.giftId === g.id)
      .filter((e) =>
        viewerRole === 'creator'
          ? true
          : ['delivered', 'opened', 'kept', 'reaction', 'thank_you_sent'].includes(e.event)
      )
      .sort((a, b) => a.at.localeCompare(b.at));

    const thankYou = viewerRole === 'creator'
      ? (this.db.thankYouLetters.find((t) => t.giftId === g.id) ?? null)
      : (this.db.thankYouLetters.find((t) => t.giftId === g.id && (!viewerHandle || t.fromHandle === viewerHandle)) ?? null);

    const isSharedRecipient =
      viewerRole === 'recipient' &&
      viewerHandle &&
      giftCreds.some((c) => c.codeType === 'SHARED');

    const colEntry = viewerRole === 'recipient' && viewerHandle
      ? this.db.collection.find((c) => c.giftId === g.id && c.recipientHandle === viewerHandle)
      : undefined;

    return {
      id: g.id,
      creatorHandle: g.creatorHandle,
      creatorDisplayName: g.creatorDisplayName,
      recipientId: viewerRole === 'creator' ? g.recipientId : null,
      intendedRecipientHandle: viewerRole === 'creator' ? g.intendedRecipientHandle : (viewerHandle || g.claimedRecipientHandle),
      intendedRecipientDisplayName: viewerRole === 'creator' ? g.intendedRecipientDisplayName : (isSharedRecipient ? null : g.claimedRecipientDisplayName),
      intendedRecipientLabel: isSharedRecipient ? 'Evermore Guest' : g.intendedRecipientLabel,
      claimedRecipientHandle: viewerRole === 'creator' ? g.claimedRecipientHandle : (viewerHandle || g.claimedRecipientHandle),
      claimedRecipientDisplayName: viewerRole === 'creator' ? g.claimedRecipientDisplayName : (isSharedRecipient ? null : g.claimedRecipientDisplayName),
      recipientMode: g.recipientMode,
      item: structuredClone(g.item),
      itemName: g.itemName,
      packaging: structuredClone(g.packaging),
      greeting: structuredClone(g.greeting),
      contentPackage: structuredClone(g.contentPackage),
      delivery: g.delivery,
      status: colEntry ? 'kept' : g.status,
      isPublished: g.isPublished,
      reaction: colEntry ? colEntry.reaction : g.reaction,
      keptInCollection: viewerRole === 'recipient' && viewerHandle ? Boolean(colEntry) : g.keptInCollection,
      hasActiveCode: Boolean(activeCred),
      codePreview: viewerRole === 'creator' ? (activeCred?.codePreview ?? anyCred?.codePreview ?? null) : null,
      codes: viewerRole === 'creator' ? giftCreds.map((c) => this.toCodeSummary(c)) : undefined,
      redemptions:
        viewerRole === 'creator'
          ? this.db.redemptionHistory
              .filter((r) => r.giftId === g.id)
              .sort((a, b) => b.redeemedAt.localeCompare(a.redeemedAt))
              .map((r) => structuredClone(r))
          : undefined,
      createdAt: g.createdAt,
      updatedAt: g.updatedAt,
      finalizedAt: g.finalizedAt,
      sentConfirmedAt: g.sentConfirmedAt,
      redeemedAt: g.redeemedAt,
      deliveredAt: g.deliveredAt,
      openedAt: g.openedAt,
      keptAt: colEntry ? colEntry.keptAt : g.keptAt,
      events,
      thankYou: thankYou ? structuredClone(thankYou) : null,
    };
  }

  private createUniqueCodeEntry(params: {
    giftId: string;
    codeType: GiftCodeType;
    intendedRecipientId: string | null;
    intendedHandle: string | null;
    usageLimit: number | null;
    expiresAt: string | null;
  }): { cred: PersistedGiftCredential; plaintextCode: string } {
    let normalized = '';
    let display = '';
    let codeHash = '';
    for (let attempt = 0; attempt < 12; attempt++) {
      const gen = generateGiftCode();
      const candidateHash = hashGiftCode(gen.normalized, this.codePepper);
      if (!this.db.giftCredentials.some((c) => c.codeHash === candidateHash)) {
        normalized = gen.normalized;
        display = gen.display;
        codeHash = candidateHash;
        break;
      }
    }
    if (!codeHash) throw new StoreError(500, 'code_gen_failed', 'Could not generate a unique code. Please retry.');

    const now = new Date().toISOString();
    const cred: PersistedGiftCredential = {
      id: `gcred_${crypto.randomUUID().slice(0, 10)}`,
      giftId: params.giftId,
      codeType: params.codeType,
      codeHash,
      codePreview: maskGiftCode(normalized),
      intendedRecipientId: params.codeType === 'PRIVATE' ? params.intendedRecipientId : null,
      intendedHandle: params.codeType === 'PRIVATE' ? params.intendedHandle : null,
      usageLimit: params.codeType === 'PRIVATE' ? 1 : params.usageLimit,
      redemptionCount: 0,
      expiresAt: params.expiresAt,
      status: 'active',
      createdAt: now,
      revokedAt: null,
      redeemedAt: null,
      redeemedByHandle: null,
    };
    this.db.giftCredentials.push(cred);
    return { cred, plaintextCode: display };
  }

  // --- Creator Draft CRUD ---
  public async upsertDraft(actor: ActorSession, input: UpsertGiftInput): Promise<GiftPublicSnapshot> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const now = new Date().toISOString();

      let recipientId: string | null = null;
      if (typeof input.recipientId === 'string' && input.recipientId.trim()) {
        const rec = this.db.recipients.find(
          (r) => r.id === input.recipientId && r.creatorHandle === actor.handle
        );
        if (!rec) throw new StoreError(404, 'recipient_not_found', 'Referenced recipient record not found.');
        recipientId = rec.id;
      }

      const recipientMode: 'existing' | 'invite' = input.recipientMode === 'existing' ? 'existing' : 'invite';
      let intendedRecipientHandle: string | null = null;
      let intendedRecipientDisplayName: string | null = null;
      let intendedRecipientLabel = clampStr(input.intendedRecipientLabel, 40, false);

      if (recipientMode === 'existing') {
        const rawHandle = typeof input.intendedRecipientHandle === 'string' ? normalizeHandle(input.intendedRecipientHandle) : '';
        if (rawHandle) {
          const found = this.db.accounts.find((a) => a.handle === rawHandle);
          if (!found) {
            throw new StoreError(
              404,
              'recipient_not_found',
              `No Evermore account found for @${rawHandle}. Switch to "New Friend Invite" if they haven't joined yet.`
            );
          }
          intendedRecipientHandle = found.handle;
          intendedRecipientDisplayName = found.displayName;
          if (!intendedRecipientLabel) intendedRecipientLabel = found.displayName;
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

      const draftId = typeof input.id === 'string' && input.id.trim() ? input.id.trim() : '';
      const existing = draftId ? this.db.gifts.find((g) => g.id === draftId) : undefined;

      if (existing) {
        if (existing.creatorHandle !== actor.handle) {
          throw new StoreError(403, 'forbidden', 'You may only edit your own gift drafts.');
        }
        if (existing.status !== 'preparing') {
          throw new StoreError(409, 'immutable_gift', 'This gift has already been finalized and can no longer be edited.');
        }
        existing.recipientId = recipientId;
        existing.item = item;
        existing.itemName = meta.name;
        existing.packaging = packaging;
        existing.greeting = greeting;
        existing.contentPackage = contentPackage;
        existing.delivery = delivery;
        existing.recipientMode = recipientMode;
        existing.intendedRecipientHandle = intendedRecipientHandle;
        existing.intendedRecipientDisplayName = intendedRecipientDisplayName;
        existing.intendedRecipientLabel = intendedRecipientLabel || greeting.recipientLabel || 'Dear Friend';
        if (typeof input.isPublished === 'boolean') existing.isPublished = input.isPublished;
        existing.updatedAt = now;
        this.appendEvent(existing.id, 'draft_updated', actor.handle);
        this.persistSync();
        return this.toPublicGift(existing, 'creator');
      }

      const created: PersistedGiftRecord = {
        id: `pgft_${crypto.randomUUID().slice(0, 12)}`,
        creatorHandle: actor.handle,
        creatorDisplayName: actor.displayName,
        recipientId,
        intendedRecipientHandle,
        intendedRecipientDisplayName,
        intendedRecipientLabel: intendedRecipientLabel || greeting.recipientLabel || 'Dear Friend',
        claimedRecipientHandle: null,
        claimedRecipientDisplayName: null,
        recipientMode,
        item,
        itemName: meta.name,
        packaging,
        greeting,
        contentPackage,
        delivery,
        status: 'preparing',
        isPublished: false,
        reaction: null,
        keptInCollection: false,
        createdAt: now,
        updatedAt: now,
        finalizedAt: null,
        sentConfirmedAt: null,
        redeemedAt: null,
        deliveredAt: null,
        openedAt: null,
        keptAt: null,
      };
      this.db.gifts.unshift(created);
      this.appendEvent(created.id, 'draft_created', actor.handle);
      this.persistSync();
      return this.toPublicGift(created, 'creator');
    });
  }

  public async getCreatorDraft(actor: ActorSession, giftId: string): Promise<GiftPublicSnapshot> {
    this.assertCreator(actor.handle);
    const gift = this.db.gifts.find((g) => g.id === giftId);
    if (!gift || gift.creatorHandle !== actor.handle) {
      throw new StoreError(404, 'not_found', 'Gift not found.');
    }
    return this.toPublicGift(gift, 'creator');
  }

  public async setGiftPublished(actor: ActorSession, giftId: string, isPublished: boolean): Promise<GiftPublicSnapshot> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const gift = this.db.gifts.find((g) => g.id === giftId && g.creatorHandle === actor.handle);
      if (!gift) throw new StoreError(404, 'not_found', 'Gift not found.');
      gift.isPublished = Boolean(isPublished);
      gift.updatedAt = new Date().toISOString();
      this.persistSync();
      return this.toPublicGift(gift, 'creator');
    });
  }

  // --- Finalize gift & generate PRIVATE or SHARED code ---
  public async finalizeGift(
    actor: ActorSession,
    giftId: string,
    codeOpts: IssueCodeInput = {}
  ): Promise<{ gift: GiftPublicSnapshot; plaintextCode: string | null; codeRecord?: GiftCodeSummary; alreadyFinalized: boolean }> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const gift = this.db.gifts.find((g) => g.id === giftId);
      if (!gift || gift.creatorHandle !== actor.handle) {
        throw new StoreError(404, 'not_found', 'Gift draft not found.');
      }
      if (gift.status !== 'preparing') {
        return { gift: this.toPublicGift(gift, 'creator'), plaintextCode: null, alreadyFinalized: true };
      }
      if (!gift.greeting.message || gift.greeting.message.trim().length < 2) {
        throw new StoreError(400, 'missing_message', 'Please write a personal message before dispatching your gift.');
      }
      const codeType: GiftCodeType = codeOpts.codeType === 'SHARED' ? 'SHARED' : 'PRIVATE';
      if (codeType === 'PRIVATE' && gift.recipientMode === 'existing' && !gift.intendedRecipientHandle && !codeOpts.intendedHandle) {
        throw new StoreError(400, 'missing_recipient', 'Please select an existing Evermore username or switch to New Friend Invite.');
      }

      const usageLimit =
        codeType === 'PRIVATE'
          ? 1
          : (typeof codeOpts.usageLimit === 'number' && Number.isInteger(codeOpts.usageLimit) && codeOpts.usageLimit >= 1
              ? codeOpts.usageLimit
              : null);
      const expiresAt = sanitizeOptionalIsoDate(codeOpts.expiresAt);
      const intendedHandle = codeType === 'PRIVATE'
        ? (codeOpts.intendedHandle ? normalizeHandle(codeOpts.intendedHandle) : gift.intendedRecipientHandle)
        : null;

      const { cred, plaintextCode } = this.createUniqueCodeEntry({
        giftId: gift.id,
        codeType,
        intendedRecipientId: codeType === 'PRIVATE' ? (codeOpts.intendedRecipientId ?? gift.recipientId) : null,
        intendedHandle,
        usageLimit,
        expiresAt,
      });

      const now = new Date().toISOString();
      gift.status = 'ready';
      gift.isPublished = true;
      gift.finalizedAt = now;
      gift.updatedAt = now;
      this.appendEvent(gift.id, 'finalized', actor.handle, `Issued ${codeType} code via ${gift.delivery}`);
      this.persistSync();
      return {
        gift: this.toPublicGift(gift, 'creator'),
        codeRecord: this.toCodeSummary(cred),
        plaintextCode,
        alreadyFinalized: false,
      };
    });
  }

  public async issueGiftCode(
    actor: ActorSession,
    giftId: string,
    opts: IssueCodeInput
  ): Promise<IssuedCodeResult> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const gift = this.db.gifts.find((g) => g.id === giftId && g.creatorHandle === actor.handle);
      if (!gift) throw new StoreError(404, 'not_found', 'Gift not found.');
      if (gift.status === 'preparing') {
        gift.status = 'ready';
        gift.isPublished = true;
        gift.finalizedAt = new Date().toISOString();
      }
      const codeType: GiftCodeType = opts.codeType === 'SHARED' ? 'SHARED' : 'PRIVATE';
      let intendedHandle: string | null = null;
      if (codeType === 'PRIVATE' && opts.intendedHandle) {
        const clean = normalizeHandle(opts.intendedHandle);
        if (!this.db.accounts.some((a) => a.handle === clean)) {
          throw new StoreError(404, 'recipient_not_found', `No Evermore account exists for @${clean}.`);
        }
        intendedHandle = clean;
      } else if (codeType === 'PRIVATE') {
        intendedHandle = gift.intendedRecipientHandle;
      }
      const usageLimit =
        codeType === 'PRIVATE'
          ? 1
          : (typeof opts.usageLimit === 'number' && Number.isInteger(opts.usageLimit) && opts.usageLimit >= 1
              ? opts.usageLimit
              : null);
      const expiresAt = sanitizeOptionalIsoDate(opts.expiresAt);
      const { cred, plaintextCode } = this.createUniqueCodeEntry({
        giftId: gift.id,
        codeType,
        intendedRecipientId: codeType === 'PRIVATE' ? (opts.intendedRecipientId ?? gift.recipientId) : null,
        intendedHandle,
        usageLimit,
        expiresAt,
      });
      gift.updatedAt = new Date().toISOString();
      this.appendEvent(gift.id, 'finalized', actor.handle, `Issued additional ${codeType} code`);
      this.persistSync();
      return {
        gift: this.toPublicGift(gift, 'creator'),
        codeRecord: this.toCodeSummary(cred),
        plaintextCode,
      };
    });
  }

  public async revokeGiftCode(actor: ActorSession, codeId: string): Promise<GiftCodeSummary> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const cred = this.db.giftCredentials.find((c) => c.id === codeId);
      if (!cred) throw new StoreError(404, 'not_found', 'Gift code not found.');
      const gift = this.db.gifts.find((g) => g.id === cred.giftId && g.creatorHandle === actor.handle);
      if (!gift) throw new StoreError(403, 'forbidden', 'You may only revoke codes for your own gifts.');
      if (cred.status !== 'revoked') {
        cred.status = 'revoked';
        cred.revokedAt = new Date().toISOString();
        gift.updatedAt = cred.revokedAt;
        this.appendEvent(gift.id, 'code_regenerated', actor.handle, `Code ${cred.codePreview} revoked.`);
        this.persistSync();
      }
      return this.toCodeSummary(cred);
    });
  }

  public async listGiftCodes(actor: ActorSession, giftId?: string): Promise<GiftCodeSummary[]> {
    this.assertCreator(actor.handle);
    const ownedGiftIds = new Set(
      this.db.gifts
        .filter((g) => g.creatorHandle === actor.handle && (!giftId || g.id === giftId))
        .map((g) => g.id)
    );
    return this.db.giftCredentials
      .filter((c) => ownedGiftIds.has(c.giftId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((c) => this.toCodeSummary(c));
  }

  public async listRedemptionHistory(actor: ActorSession, giftId?: string): Promise<RedemptionHistoryEntry[]> {
    this.assertCreator(actor.handle);
    const ownedGiftIds = new Set(
      this.db.gifts
        .filter((g) => g.creatorHandle === actor.handle && (!giftId || g.id === giftId))
        .map((g) => g.id)
    );
    return this.db.redemptionHistory
      .filter((r) => ownedGiftIds.has(r.giftId))
      .sort((a, b) => b.redeemedAt.localeCompare(a.redeemedAt))
      .map((r) => structuredClone(r));
  }

  public async confirmGiftSentExternally(actor: ActorSession, giftId: string): Promise<GiftPublicSnapshot> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const gift = this.db.gifts.find((g) => g.id === giftId);
      if (!gift || gift.creatorHandle !== actor.handle) throw new StoreError(404, 'not_found', 'Gift not found.');
      if (gift.status === 'preparing') {
        throw new StoreError(409, 'not_finalized', 'Finalize and generate the gift code before marking it sent.');
      }
      if (!gift.sentConfirmedAt) {
        const now = new Date().toISOString();
        gift.sentConfirmedAt = now;
        gift.updatedAt = now;
        if (gift.status === 'ready') gift.status = 'sent';
        this.appendEvent(gift.id, 'sent_confirmed', actor.handle, 'Creator confirmed sharing code externally.');
        this.persistSync();
      }
      return this.toPublicGift(gift, 'creator');
    });
  }

  public async regenerateGiftCode(
    actor: ActorSession,
    giftId: string
  ): Promise<{ gift: GiftPublicSnapshot; plaintextCode: string }> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const gift = this.db.gifts.find((g) => g.id === giftId);
      if (!gift || gift.creatorHandle !== actor.handle) throw new StoreError(404, 'not_found', 'Gift not found.');
      if (gift.status === 'preparing') {
        throw new StoreError(409, 'not_finalized', 'Finalize the draft first to issue its code.');
      }
      if (gift.claimedRecipientHandle || ['delivered', 'opened', 'kept'].includes(gift.status)) {
        throw new StoreError(409, 'already_redeemed', 'This gift has already been redeemed; its code cannot be regenerated.');
      }
      const now = new Date().toISOString();
      for (const cred of this.db.giftCredentials) {
        if (cred.giftId === gift.id && cred.codeType === 'PRIVATE' && cred.status === 'active' && cred.redemptionCount === 0) {
          cred.status = 'revoked';
          cred.revokedAt = now;
        }
      }
      const { plaintextCode } = this.createUniqueCodeEntry({
        giftId: gift.id,
        codeType: 'PRIVATE',
        intendedRecipientId: gift.recipientId,
        intendedHandle: gift.intendedRecipientHandle,
        usageLimit: 1,
        expiresAt: null,
      });
      gift.updatedAt = now;
      this.appendEvent(gift.id, 'code_regenerated', actor.handle, 'Previous unredeemed code revoked.');
      this.persistSync();
      return { gift: this.toPublicGift(gift, 'creator'), plaintextCode };
    });
  }

  public async deleteDraft(actor: ActorSession, giftId: string): Promise<void> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const idx = this.db.gifts.findIndex((g) => g.id === giftId);
      if (idx === -1 || this.db.gifts[idx].creatorHandle !== actor.handle) {
        throw new StoreError(404, 'not_found', 'Draft not found.');
      }
      if (this.db.gifts[idx].status !== 'preparing') {
        throw new StoreError(409, 'immutable_gift', 'Only preparing drafts can be discarded.');
      }
      this.db.gifts.splice(idx, 1);
      this.db.giftEvents = this.db.giftEvents.filter((e) => e.giftId !== giftId);
      this.persistSync();
    });
  }

  // --- Letters & Memories (Strict Creator / Recipient Access Isolation) ---
  public async listLettersForUser(actor: ActorSession, giftId?: string): Promise<GiftLetterEntry[]> {
    const isCreator = this.isAuthorizedCreatorSync(actor.handle);
    return this.db.letters
      .filter((l) => {
        if (giftId && l.giftId !== giftId) return false;
        if (isCreator && l.ownerHandle === actor.handle) return true;
        if (l.recipientHandle === actor.handle) return true;
        if (l.giftId && !l.isPrivate) {
          return this.db.redemptionHistory.some((r) => r.giftId === l.giftId && r.accountHandle === actor.handle);
        }
        return false;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((l) => structuredClone(l));
  }

  public async upsertLetter(
    actor: ActorSession,
    input: {
      id?: string;
      giftId?: string | null;
      recipientHandle?: string | null;
      title: string;
      body: string;
      cardStyle?: CardStyleId;
      inkColor?: string;
      isPrivate?: boolean;
    }
  ): Promise<GiftLetterEntry> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const title = clampStr(input.title, 80, false);
      const body = clampStr(input.body, 4000, true);
      if (!title || !body) throw new StoreError(400, 'invalid_letter', 'Letter title and body are required.');
      const recipientHandle = input.recipientHandle ? normalizeHandle(input.recipientHandle) : null;
      if (recipientHandle && !this.db.accounts.some((a) => a.handle === recipientHandle)) {
        throw new StoreError(404, 'recipient_not_found', `No Evermore account found for @${recipientHandle}.`);
      }
      const giftId = input.giftId?.trim() || null;
      if (giftId && !this.db.gifts.some((g) => g.id === giftId && g.creatorHandle === actor.handle)) {
        throw new StoreError(404, 'gift_not_found', 'Gift not found.');
      }
      const now = new Date().toISOString();
      if (input.id) {
        const existing = this.db.letters.find((l) => l.id === input.id && l.ownerHandle === actor.handle);
        if (!existing) throw new StoreError(404, 'not_found', 'Letter not found.');
        existing.giftId = giftId;
        existing.recipientHandle = recipientHandle;
        existing.title = title;
        existing.body = body;
        existing.cardStyle = sanitizeCardStyle(input.cardStyle);
        existing.inkColor = sanitizeHexColor(input.inkColor, existing.inkColor);
        existing.isPrivate = input.isPrivate !== false;
        existing.updatedAt = now;
        this.persistSync();
        return structuredClone(existing);
      }
      const entry: GiftLetterEntry = {
        id: `gltr_${crypto.randomUUID().slice(0, 12)}`,
        giftId,
        ownerHandle: actor.handle,
        recipientHandle,
        title,
        body,
        cardStyle: sanitizeCardStyle(input.cardStyle),
        inkColor: sanitizeHexColor(input.inkColor, '#2c1914'),
        isPrivate: input.isPrivate !== false,
        createdAt: now,
        updatedAt: now,
      };
      this.db.letters.unshift(entry);
      this.persistSync();
      return structuredClone(entry);
    });
  }

  public async deleteLetter(actor: ActorSession, letterId: string): Promise<void> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const idx = this.db.letters.findIndex((l) => l.id === letterId && l.ownerHandle === actor.handle);
      if (idx === -1) throw new StoreError(404, 'not_found', 'Letter not found.');
      this.db.letters.splice(idx, 1);
      this.persistSync();
    });
  }

  public async listMemoriesForUser(actor: ActorSession, giftId?: string): Promise<GiftMemoryEntry[]> {
    const isCreator = this.isAuthorizedCreatorSync(actor.handle);
    return this.db.memories
      .filter((m) => {
        if (giftId && m.giftId !== giftId) return false;
        if (isCreator && m.ownerHandle === actor.handle) return true;
        if (m.recipientHandle === actor.handle) return true;
        if (m.giftId && !m.isPrivate) {
          return this.db.redemptionHistory.some((r) => r.giftId === m.giftId && r.accountHandle === actor.handle);
        }
        return false;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((m) => structuredClone(m));
  }

  public async upsertMemory(
    actor: ActorSession,
    input: {
      id?: string;
      giftId?: string | null;
      recipientHandle?: string | null;
      title: string;
      caption?: string;
      memoryDate?: string;
      mediaUrl?: string;
      isPrivate?: boolean;
    }
  ): Promise<GiftMemoryEntry> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const title = clampStr(input.title, 80, false);
      if (!title) throw new StoreError(400, 'invalid_memory', 'Memory title is required.');
      const recipientHandle = input.recipientHandle ? normalizeHandle(input.recipientHandle) : null;
      if (recipientHandle && !this.db.accounts.some((a) => a.handle === recipientHandle)) {
        throw new StoreError(404, 'recipient_not_found', `No Evermore account found for @${recipientHandle}.`);
      }
      const giftId = input.giftId?.trim() || null;
      if (giftId && !this.db.gifts.some((g) => g.id === giftId && g.creatorHandle === actor.handle)) {
        throw new StoreError(404, 'gift_not_found', 'Gift not found.');
      }
      const now = new Date().toISOString();
      if (input.id) {
        const existing = this.db.memories.find((m) => m.id === input.id && m.ownerHandle === actor.handle);
        if (!existing) throw new StoreError(404, 'not_found', 'Memory not found.');
        existing.giftId = giftId;
        existing.recipientHandle = recipientHandle;
        existing.title = title;
        existing.caption = clampStr(input.caption, 1200, true);
        existing.memoryDate = clampStr(input.memoryDate, 32, false);
        existing.mediaUrl = sanitizeSafeMediaUrl(input.mediaUrl);
        existing.isPrivate = input.isPrivate !== false;
        existing.updatedAt = now;
        this.persistSync();
        return structuredClone(existing);
      }
      const entry: GiftMemoryEntry = {
        id: `gmem_${crypto.randomUUID().slice(0, 12)}`,
        giftId,
        ownerHandle: actor.handle,
        recipientHandle,
        title,
        caption: clampStr(input.caption, 1200, true),
        memoryDate: clampStr(input.memoryDate, 32, false),
        mediaUrl: sanitizeSafeMediaUrl(input.mediaUrl),
        isPrivate: input.isPrivate !== false,
        createdAt: now,
        updatedAt: now,
      };
      this.db.memories.unshift(entry);
      this.persistSync();
      return structuredClone(entry);
    });
  }

  public async deleteMemory(actor: ActorSession, memoryId: string): Promise<void> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const idx = this.db.memories.findIndex((m) => m.id === memoryId && m.ownerHandle === actor.handle);
      if (idx === -1) throw new StoreError(404, 'not_found', 'Memory not found.');
      this.db.memories.splice(idx, 1);
      this.persistSync();
    });
  }

  // --- Creator Gift Desk list & Thank You read state ---
  public async listCreatorGifts(actor: ActorSession): Promise<{
    gifts: GiftPublicSnapshot[];
    thankYouLetters: GiftThankYouRecord[];
    unreadThankYouCount: number;
  }> {
    this.assertCreator(actor.handle);
    const gifts = this.db.gifts
      .filter((g) => g.creatorHandle === actor.handle)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((g) => this.toPublicGift(g, 'creator'));
    const thankYouLetters = this.db.thankYouLetters
      .filter((t) => t.toHandle === actor.handle)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((t) => structuredClone(t));
    return {
      gifts,
      thankYouLetters,
      unreadThankYouCount: thankYouLetters.filter((t) => !t.readByCreator).length,
    };
  }

  public async markThankYouRead(actor: ActorSession, giftId: string): Promise<GiftThankYouRecord> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const letter = this.db.thankYouLetters.find((t) => t.giftId === giftId && t.toHandle === actor.handle);
      if (!letter) throw new StoreError(404, 'not_found', 'Thank-you letter not found.');
      letter.readByCreator = true;
      letter.updatedAt = new Date().toISOString();
      this.persistSync();
      return structuredClone(letter);
    });
  }

  // Secure export (never includes codeHash, passHashHex, salt, or session tokenHash!)
  public async exportCreatorRegistry(actor: ActorSession): Promise<GiftRegistryExport> {
    this.assertCreator(actor.handle);
    const gifts = this.db.gifts
      .filter((g) => g.creatorHandle === actor.handle)
      .map((g) => this.toPublicGift(g, 'creator'));
    const ownedIds = new Set(gifts.map((g) => g.id));
    return {
      exportedAt: new Date().toISOString(),
      storageMode: this.mode,
      schemaVersion: 1,
      creatorHandle: actor.handle,
      recipients: this.db.recipients.filter((r) => r.creatorHandle === actor.handle).map((r) => structuredClone(r)),
      gifts,
      codes: this.db.giftCredentials.filter((c) => ownedIds.has(c.giftId)).map((c) => this.toCodeSummary(c)),
      redemptionHistory: this.db.redemptionHistory.filter((r) => ownedIds.has(r.giftId)).map((r) => structuredClone(r)),
      letters: this.db.letters.filter((l) => l.ownerHandle === actor.handle).map((l) => structuredClone(l)),
      memories: this.db.memories.filter((m) => m.ownerHandle === actor.handle).map((m) => structuredClone(m)),
      thankYouLetters: this.db.thankYouLetters.filter((t) => t.toHandle === actor.handle).map((t) => structuredClone(t)),
    };
  }

  // --- Shared validation helper for both preview & atomic redeem ---
  private validateCodeForAccount(actor: ActorSession, rawCode: string) {
    const normalized = normalizeGiftCodeInput(rawCode || '');
    if (normalized.length !== 16 || !/^[A-HJ-NP-Z2-9]{16}$/.test(normalized)) {
      throw new StoreError(400, 'invalid_code', 'That code could not be matched to a waiting Evermore gift.');
    }
    const codeHash = hashGiftCode(normalized, this.codePepper);
    const cred = this.db.giftCredentials.find((c) => c.codeHash === codeHash);
    if (!cred) {
      throw new StoreError(404, 'invalid_code', 'That code could not be matched to a waiting Evermore gift.');
    }
    if (cred.status === 'revoked' || cred.revokedAt) {
      throw new StoreError(410, 'revoked_code', 'This gift code has been revoked by its creator.');
    }
    if (cred.expiresAt && new Date(cred.expiresAt).getTime() <= Date.now()) {
      throw new StoreError(410, 'expired_code', 'This gift code has expired.');
    }
    const gift = this.db.gifts.find((g) => g.id === cred.giftId);
    if (!gift) {
      throw new StoreError(404, 'invalid_code', 'That code could not be matched to a waiting Evermore gift.');
    }

    if (cred.codeType === 'PRIVATE') {
      const boundHandle = cred.intendedHandle || gift.intendedRecipientHandle;
      if (cred.redeemedAt || cred.redemptionCount >= 1) {
        if (cred.redeemedByHandle === actor.handle || gift.claimedRecipientHandle === actor.handle) {
          throw new StoreError(
            409,
            'already_redeemed',
            'You have already redeemed this gift — check your Post Office parcel shelf or Collection!'
          );
        }
        throw new StoreError(409, 'already_redeemed', 'This private gift code has already been redeemed.');
      }
      if (boundHandle && boundHandle !== actor.handle) {
        throw new StoreError(403, 'recipient_mismatch', 'This private code is reserved for another recipient account.');
      }
    } else {
      // SHARED celebration code: multi-account, max once per account, optional limit
      const alreadyByUser = this.db.redemptionHistory.some(
        (r) => (r.giftCodeId === cred.id || r.giftId === gift.id) && r.accountHandle === actor.handle
      );
      if (alreadyByUser) {
        throw new StoreError(
          409,
          'already_redeemed',
          'You have already claimed this celebration gift on your account!'
        );
      }
      if (cred.usageLimit !== null && cred.redemptionCount >= cred.usageLimit) {
        throw new StoreError(410, 'usage_limit_reached', 'This celebration code has reached its redemption limit.');
      }
    }

    return { cred, gift };
  }

  public async redeemCode(
    actor: ActorSession,
    rawCode: string
  ): Promise<{ gift: GiftPublicSnapshot; codeType: GiftCodeType; alreadyRedeemedByYou?: boolean }> {
    return this.withLock(() => {
      const { cred, gift } = this.validateCodeForAccount(actor, rawCode);
      const now = new Date().toISOString();

      cred.redemptionCount += 1;
      if (cred.codeType === 'PRIVATE') {
        cred.redeemedAt = now;
        cred.redeemedByHandle = actor.handle;
        gift.claimedRecipientHandle = actor.handle;
        gift.claimedRecipientDisplayName = actor.displayName;
        gift.redeemedAt = now;
        gift.deliveredAt = now;
        gift.status = 'delivered';
      } else {
        if (!gift.deliveredAt) gift.deliveredAt = now;
      }
      gift.updatedAt = now;

      this.db.redemptionHistory.push({
        id: `red_${crypto.randomUUID().slice(0, 12)}`,
        giftCodeId: cred.id,
        giftId: gift.id,
        accountHandle: actor.handle,
        codeType: cred.codeType,
        redeemedAt: now,
      });

      this.appendEvent(gift.id, 'delivered', actor.handle, `${cred.codeType} code redeemed; parcel arrived.`);
      this.persistSync();
      return {
        gift: this.toPublicGift(gift, 'recipient', actor.handle),
        codeType: cred.codeType,
      };
    });
  }

  public async previewCodeForAccount(actor: ActorSession, rawCode: string): Promise<CodePreviewResult> {
    const { cred, gift } = this.validateCodeForAccount(actor, rawCode);
    return {
      valid: true,
      codeType: cred.codeType,
      senderDisplayName: gift.creatorDisplayName,
      recipientLabel: cred.codeType === 'SHARED' ? 'Evermore Guest' : gift.intendedRecipientLabel,
      yearLabel: gift.greeting.yearLabel,
      delivery: gift.delivery,
      boxStyle: gift.packaging.boxStyle,
      paperColor: gift.packaging.paperColor,
      ribbonColor: gift.packaging.ribbonColor,
      waxSealColor: gift.packaging.waxSealColor,
      presentationTitle: gift.contentPackage.presentationTitle,
      expiresAt: cred.expiresAt,
    };
  }

  private userOwnsGift(handle: string, gift: PersistedGiftRecord): boolean {
    if (gift.claimedRecipientHandle === handle) return true;
    return this.db.redemptionHistory.some((r) => r.giftId === gift.id && r.accountHandle === handle);
  }

  public async listIncomingGifts(actor: ActorSession): Promise<{
    incoming: GiftPublicSnapshot[];
    collection: GiftCollectionEntry[];
    unopenedCount: number;
  }> {
    const incoming = this.db.gifts
      .filter((g) => this.userOwnsGift(actor.handle, g))
      .sort((a, b) => (b.deliveredAt || b.updatedAt).localeCompare(a.deliveredAt || a.updatedAt))
      .map((g) => this.toPublicGift(g, 'recipient', actor.handle));
    const collection = this.db.collection
      .filter((c) => c.recipientHandle === actor.handle)
      .sort((a, b) => b.keptAt.localeCompare(a.keptAt))
      .map((c) => structuredClone(c));
    return {
      incoming,
      collection,
      unopenedCount: incoming.filter((g) => !g.openedAt && !g.keptInCollection).length,
    };
  }

  public getUnreadCountsForSync(handle: string): { unopenedIncoming: number; unreadThankYou: number } {
    const h = normalizeHandle(handle);
    const unopenedIncoming = this.db.gifts.filter((g) => this.userOwnsGift(h, g) && !g.openedAt).length;
    const unreadThankYou = this.isAuthorizedCreatorSync(h)
      ? this.db.thankYouLetters.filter((t) => t.toHandle === h && !t.readByCreator).length
      : 0;
    return { unopenedIncoming, unreadThankYou };
  }

  public async getUnreadCountsFor(handle: string) {
    return this.getUnreadCountsForSync(handle);
  }

  public async openReceivedGift(actor: ActorSession, giftId: string): Promise<GiftPublicSnapshot> {
    return this.withLock(() => {
      const gift = this.db.gifts.find((g) => g.id === giftId);
      if (!gift || !this.userOwnsGift(actor.handle, gift)) {
        throw new StoreError(404, 'not_found', 'Gift not found in your Post Office parcel shelf.');
      }
      if (!gift.openedAt) {
        const now = new Date().toISOString();
        gift.openedAt = now;
        gift.updatedAt = now;
        if (gift.status === 'delivered') gift.status = 'opened';
        this.appendEvent(gift.id, 'opened', actor.handle, 'Recipient unwrapped the parcel.');
        this.persistSync();
      }
      return this.toPublicGift(gift, 'recipient', actor.handle);
    });
  }

  public async setGiftReaction(
    actor: ActorSession,
    giftId: string,
    reaction: GiftReactionId
  ): Promise<GiftPublicSnapshot> {
    return this.withLock(() => {
      const gift = this.db.gifts.find((g) => g.id === giftId);
      if (!gift || !this.userOwnsGift(actor.handle, gift)) {
        throw new StoreError(404, 'not_found', 'Gift not found.');
      }
      if (!['aww', 'love', 'so_cute'].includes(reaction)) {
        throw new StoreError(400, 'invalid_reaction', 'Please choose a valid reaction.');
      }
      const changed = gift.reaction !== reaction;
      gift.reaction = reaction;
      gift.updatedAt = new Date().toISOString();
      const col = this.db.collection.find((c) => c.giftId === gift.id && c.recipientHandle === actor.handle);
      if (col) col.reaction = reaction;
      if (changed) this.appendEvent(gift.id, 'reaction', actor.handle, reaction);
      this.persistSync();
      return this.toPublicGift(gift, 'recipient', actor.handle);
    });
  }

  public async keepGiftInCollection(
    actor: ActorSession,
    giftId: string
  ): Promise<{ gift: GiftPublicSnapshot; entry: GiftCollectionEntry; alreadyKept: boolean }> {
    return this.withLock(() => {
      const gift = this.db.gifts.find((g) => g.id === giftId);
      if (!gift || !this.userOwnsGift(actor.handle, gift)) {
        throw new StoreError(404, 'not_found', 'Gift not found.');
      }
      const existing = this.db.collection.find((c) => c.giftId === gift.id && c.recipientHandle === actor.handle);
      if (existing) {
        return {
          gift: this.toPublicGift(gift, 'recipient', actor.handle),
          entry: structuredClone(existing),
          alreadyKept: true,
        };
      }
      const now = new Date().toISOString();
      if (!gift.openedAt) gift.openedAt = now;
      if (gift.claimedRecipientHandle === actor.handle) {
        gift.keptInCollection = true;
        gift.keptAt = now;
        gift.status = 'kept';
      }
      gift.updatedAt = now;

      const entry: GiftCollectionEntry = {
        id: `col_${crypto.randomUUID().slice(0, 12)}`,
        giftId: gift.id,
        recipientHandle: actor.handle,
        senderHandle: gift.creatorHandle,
        senderDisplayName: gift.creatorDisplayName,
        itemName: gift.itemName,
        item: structuredClone(gift.item),
        packaging: structuredClone(gift.packaging),
        greeting: structuredClone(gift.greeting),
        contentPackage: structuredClone(gift.contentPackage),
        delivery: gift.delivery,
        reaction: gift.reaction,
        keptAt: now,
        deliveredAt: gift.deliveredAt,
        openedAt: gift.openedAt,
        displaySlot: null,
      };
      this.db.collection.unshift(entry);
      this.appendEvent(gift.id, 'kept', actor.handle, 'Saved to personal Gift Collection.');
      this.persistSync();
      return {
        gift: this.toPublicGift(gift, 'recipient', actor.handle),
        entry: structuredClone(entry),
        alreadyKept: false,
      };
    });
  }

  public async submitThankYouLetter(
    actor: ActorSession,
    giftId: string,
    input: { message: string; cardStyle?: unknown; inkColor?: unknown; allowUpdate?: boolean }
  ): Promise<{ letter: GiftThankYouRecord; gift: GiftPublicSnapshot; duplicateIgnored: boolean }> {
    return this.withLock(() => {
      const gift = this.db.gifts.find((g) => g.id === giftId);
      if (!gift || !this.userOwnsGift(actor.handle, gift)) {
        throw new StoreError(404, 'not_found', 'Gift not found.');
      }
      if (!gift.openedAt) {
        throw new StoreError(409, 'not_opened', 'Open your gift first before writing a Thank You letter.');
      }
      const message = clampStr(input.message, 900, true);
      if (message.length < 2) {
        throw new StoreError(400, 'empty_message', 'Please write a short thank-you note first.');
      }
      const cardStyle: CardStyleId = sanitizeCardStyle(input.cardStyle);
      const inkColor = sanitizeHexColor(input.inkColor, '#2c1914');

      const existing = this.db.thankYouLetters.find(
        (t) => t.giftId === gift.id && t.fromHandle === actor.handle
      );
      if (existing) {
        if (!input.allowUpdate) {
          return {
            letter: structuredClone(existing),
            gift: this.toPublicGift(gift, 'recipient', actor.handle),
            duplicateIgnored: true,
          };
        }
        existing.message = message;
        existing.cardStyle = cardStyle;
        existing.inkColor = inkColor;
        existing.updatedAt = new Date().toISOString();
        existing.readByCreator = false;
        this.persistSync();
        return {
          letter: structuredClone(existing),
          gift: this.toPublicGift(gift, 'recipient', actor.handle),
          duplicateIgnored: false,
        };
      }

      const now = new Date().toISOString();
      const letter: GiftThankYouRecord = {
        id: `ty_${crypto.randomUUID().slice(0, 10)}`,
        giftId: gift.id,
        fromHandle: actor.handle,
        fromDisplayName: actor.displayName,
        toHandle: gift.creatorHandle,
        message,
        cardStyle,
        inkColor,
        createdAt: now,
        updatedAt: now,
        readByCreator: false,
      };
      this.db.thankYouLetters.unshift(letter);
      gift.updatedAt = now;
      this.appendEvent(gift.id, 'thank_you_sent', actor.handle, 'Recipient sent a Thank You Letter.');
      this.persistSync();
      return {
        letter: structuredClone(letter),
        gift: this.toPublicGift(gift, 'recipient', actor.handle),
        duplicateIgnored: false,
      };
    });
  }

  public async getGiftByIdForUser(actor: ActorSession, giftId: string): Promise<GiftPublicSnapshot> {
    const gift = this.db.gifts.find((g) => g.id === giftId);
    if (!gift) throw new StoreError(404, 'not_found', 'Gift not found.');
    if (gift.creatorHandle === actor.handle && this.isAuthorizedCreatorSync(actor.handle)) {
      return this.toPublicGift(gift, 'creator');
    }
    if (this.userOwnsGift(actor.handle, gift)) {
      return this.toPublicGift(gift, 'recipient', actor.handle);
    }
    throw new StoreError(403, 'forbidden', 'You do not have access to this gift.');
  }
}

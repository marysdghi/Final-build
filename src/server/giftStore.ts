import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  BoxStyleId,
  CardStyleId,
  createDefaultGreetingConfig,
  createDefaultItemConfig,
  createDefaultPackagingConfig,
  DeliveryPresentationId,
  formatGiftCodeForDisplay,
  getCatalogItem,
  GiftCollectionEntry,
  GiftEventRecord,
  GiftGreetingConfig,
  GiftItemConfig,
  GiftItemTypeId,
  GiftLifecycleStatus,
  GiftPackagingConfig,
  GiftPublicSnapshot,
  GiftReactionId,
  GiftThankYouRecord,
  normalizeGiftCodeInput,
  PaperPatternId,
  sanitizeHexColor,
  WaxSealId,
  WrapAddonId,
  BowStyleId,
  GIFT_CATALOG,
  BOX_STYLES,
  PAPER_PATTERNS,
  BOW_STYLES,
  WRAP_ADDONS,
  WAX_SEAL_STYLES,
  CARD_STYLES,
  DELIVERY_PRESENTATIONS,
} from '../game/personalizedGifts';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 chars (5 bits/char => 16 chars = 80 bits)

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
  codeHash: string;
  codePreview: string;
  createdAt: string;
  revokedAt: string | null;
  redeemedAt: string | null;
  redeemedByHandle: string | null;
}

export interface PersistedGiftRecord {
  id: string;
  creatorHandle: string;
  creatorDisplayName: string;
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
  delivery: DeliveryPresentationId;
  status: GiftLifecycleStatus;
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
  gifts: PersistedGiftRecord[];
  giftCredentials: PersistedGiftCredential[];
  giftEvents: GiftEventRecord[];
  thankYouLetters: GiftThankYouRecord[];
  collection: GiftCollectionEntry[];
  mailboxLetters: PersistedMailboxLetter[];
  mailboxGifts: PersistedMailboxGift[];
}

const DEFAULT_DB = (): PersistedDatabase => ({
  version: 1,
  accounts: [],
  sessions: [],
  creatorAuth: {
    claimedCreatorHandle: null,
    claimedAt: null,
    unlockedHandles: [],
  },
  gifts: [],
  giftCredentials: [],
  giftEvents: [],
  thankYouLetters: [],
  collection: [],
  mailboxLetters: [],
  mailboxGifts: [],
});

export function normalizeHandle(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
}

export function hashPassphrase(passphrase: string, salt: string): string {
  return crypto.scryptSync(passphrase, salt, 32).toString('hex');
}

export function verifyPassphrase(passphrase: string, account: PersistedAccount): boolean {
  const actual = Buffer.from(hashPassphrase(passphrase, account.salt), 'hex');
  const expected = Buffer.from(account.passHashHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateGiftCode(): { normalized: string; display: string } {
  const bytes = crypto.randomBytes(16);
  let normalized = '';
  for (let i = 0; i < 16; i++) {
    // 256 is an exact multiple of 32 — zero modulo bias!
    normalized += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return { normalized, display: formatGiftCodeForDisplay(normalized) };
}

export function hashGiftCode(raw: string, pepper?: string): string {
  const normalized = normalizeGiftCodeInput(raw);
  if (pepper && pepper.length > 0) {
    return crypto.createHmac('sha256', pepper).update(normalized).digest('hex');
  }
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

export function maskGiftCode(normalized: string): string {
  const c = normalizeGiftCodeInput(normalized);
  const tail = c.length >= 4 ? c.slice(-4) : '••••';
  return `EVMR-••••-••••-${tail}`;
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function clampStr(raw: unknown, maxLen: number, preserveNewlines = false): string {
  if (typeof raw !== 'string') return '';
  let s = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!preserveNewlines) s = s.replace(/\s+/g, ' ');
  return s.trim().slice(0, maxLen);
}

function sanitizeItemConfig(raw: unknown): GiftItemConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<GiftItemConfig>;
  const validCat = GIFT_CATALOG.some((c) => c.id === r.catalogId)
    ? (r.catalogId as GiftItemTypeId)
    : 'snow_globe';
  const def = createDefaultItemConfig(validCat);
  const meta = getCatalogItem(validCat);
  const pattern =
    typeof r.pattern === 'string' && meta.patterns.some((p) => p.id === r.pattern)
      ? r.pattern
      : def.pattern;
  const accessory =
    typeof r.accessory === 'string' && meta.accessories.some((a) => a.id === r.accessory)
      ? r.accessory
      : def.accessory;
  const bundleAddon = ['none', 'hot_cocoa_sachet', 'pine_candle', 'cinnamon_charm'].includes(String(r.bundleAddon))
    ? (r.bundleAddon as GiftItemConfig['bundleAddon'])
    : 'none';
  return {
    catalogId: validCat,
    primaryColor: sanitizeHexColor(r.primaryColor, def.primaryColor),
    accentColor: sanitizeHexColor(r.accentColor, def.accentColor),
    secondaryColor: sanitizeHexColor(r.secondaryColor, def.secondaryColor),
    pattern,
    accessory,
    engraving: clampStr(r.engraving, 24, false),
    includeMiniCard: r.includeMiniCard !== false,
    bundleAddon,
  };
}

function sanitizePackagingConfig(raw: unknown): GiftPackagingConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<GiftPackagingConfig>;
  const def = createDefaultPackagingConfig();
  return {
    boxStyle: BOX_STYLES.some((b) => b.id === r.boxStyle) ? (r.boxStyle as BoxStyleId) : def.boxStyle,
    paperColor: sanitizeHexColor(r.paperColor, def.paperColor),
    paperPattern: PAPER_PATTERNS.some((p) => p.id === r.paperPattern)
      ? (r.paperPattern as PaperPatternId)
      : def.paperPattern,
    ribbonColor: sanitizeHexColor(r.ribbonColor, def.ribbonColor),
    bowStyle: BOW_STYLES.some((b) => b.id === r.bowStyle) ? (r.bowStyle as BowStyleId) : def.bowStyle,
    addon: WRAP_ADDONS.some((a) => a.id === r.addon) ? (r.addon as WrapAddonId) : def.addon,
    waxSeal: WAX_SEAL_STYLES.some((w) => w.id === r.waxSeal) ? (r.waxSeal as WaxSealId) : def.waxSeal,
    waxSealColor: sanitizeHexColor(r.waxSealColor, def.waxSealColor),
    tagText: clampStr(r.tagText, 32, false) || def.tagText,
  };
}

function sanitizeGreetingConfig(raw: unknown): GiftGreetingConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<GiftGreetingConfig>;
  const def = createDefaultGreetingConfig();
  const cardStyle = CARD_STYLES.some((c) => c.id === r.cardStyle)
    ? (r.cardStyle as CardStyleId)
    : def.cardStyle;
  return {
    cardStyle,
    recipientLabel: clampStr(r.recipientLabel, 40, false),
    yearLabel: clampStr(r.yearLabel, 12, false) || def.yearLabel,
    headline: clampStr(r.headline, 72, false) || def.headline,
    message: clampStr(r.message, 1200, true),
    inkColor: sanitizeHexColor(r.inkColor, def.inkColor),
    accentColor: sanitizeHexColor(r.accentColor, def.accentColor),
    signature: clampStr(r.signature, 40, false),
  };
}

function sanitizeDelivery(raw: unknown): DeliveryPresentationId {
  return DELIVERY_PRESENTATIONS.some((d) => d.id === raw)
    ? (raw as DeliveryPresentationId)
    : 'postman';
}

export class StoreError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface EvermoreStoreOptions {
  dataDir?: string;
  fileName?: string;
  creatorHandlesEnv?: string;
  ownerPasscodeEnv?: string;
  codePepperEnv?: string;
  sessionTtlMs?: number;
}

export class EvermoreGiftStore {
  private readonly filePath: string;
  private readonly dataDir: string;
  private readonly envCreatorHandles: Set<string>;
  private readonly envOwnerPasscode: string;
  private readonly codePepper: string;
  private readonly sessionTtlMs: number;
  private db: PersistedDatabase;
  private writeChain: Promise<void> = Promise.resolve();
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
    this.sessionTtlMs = opts.sessionTtlMs ?? 1000 * 60 * 60 * 24; // 24 hours
    this.db = this.loadFromDisk();
  }

  private loadFromDisk(): PersistedDatabase {
    try {
      if (!fs.existsSync(this.filePath)) {
        return DEFAULT_DB();
      }
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedDatabase>;
      const base = DEFAULT_DB();
      return {
        version: 1,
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
        gifts: Array.isArray(parsed.gifts) ? parsed.gifts : base.gifts,
        giftCredentials: Array.isArray(parsed.giftCredentials) ? parsed.giftCredentials : base.giftCredentials,
        giftEvents: Array.isArray(parsed.giftEvents) ? parsed.giftEvents : base.giftEvents,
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
    const run = this.mutationQueue.then(async () => {
      const result = await fn();
      return result;
    });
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

  public getMailboxLetters(): PersistedMailboxLetter[] {
    return this.db.mailboxLetters;
  }

  public getMailboxGifts(): PersistedMailboxGift[] {
    return this.db.mailboxGifts;
  }

  public saveRawState(): void {
    this.persistSync();
  }

  public async createOrSignInAccount(params: {
    handle: string;
    displayName?: string;
    passphrase: string;
    onNewAccount?: (acct: PersistedAccount) => void;
  }): Promise<{ created: boolean; token: string; account: { handle: string; displayName: string } }> {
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

      // Prune expired sessions and store only SHA-256 hash of bearer token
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

  public getSession(token: string): { handle: string; displayName: string } | null {
    if (!token) return null;
    const hashed = hashToken(token);
    const entry = this.db.sessions.find((s) => s.tokenHash === hashed);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) return null;
    const acct = this.db.accounts.find((a) => a.handle === entry.handle);
    if (!acct) return null;
    return { handle: acct.handle, displayName: acct.displayName };
  }

  // --- Creator Authorization (strict server-side; zero hardcoded secrets) ---
  public isCreatorEnvConfigured(): boolean {
    return this.envCreatorHandles.size > 0 || this.envOwnerPasscode.length > 0;
  }

  public isAuthorizedCreator(handle: string): boolean {
    const h = normalizeHandle(handle);
    if (!h) return false;
    // Env-configured handles strictly override any fallback claim
    if (this.envCreatorHandles.size > 0) {
      return this.envCreatorHandles.has(h);
    }
    if (this.envOwnerPasscode.length > 0) {
      return this.db.creatorAuth.unlockedHandles.includes(h);
    }
    // First-run claim fallback when neither env var is configured
    return Boolean(this.db.creatorAuth.claimedCreatorHandle && this.db.creatorAuth.claimedCreatorHandle === h);
  }

  public getCreatorAuthStatus(handle: string): {
    isCreator: boolean;
    mode: 'handles' | 'passcode' | 'first_run_claim' | 'claimed';
    canUnlockWithPasscode: boolean;
    canClaimCreator: boolean;
  } {
    const isCreator = this.isAuthorizedCreator(handle);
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

  public async unlockCreatorWithPasscode(handle: string, passcode: string): Promise<boolean> {
    return this.withLock(() => {
      const h = normalizeHandle(handle);
      if (!this.envOwnerPasscode) {
        throw new StoreError(400, 'passcode_not_configured', 'Creator passcode is not configured on this server.');
      }
      if (!passcode || !timingSafeEqualString(passcode.trim(), this.envOwnerPasscode)) {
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
    if (!this.isAuthorizedCreator(handle)) {
      throw new StoreError(403, 'creator_required', 'Authorized creator access is required for the Gift Desk.');
    }
  }

  // Safe exact-username lookup (no public directory exposed!)
  public lookupRecipientByExactHandle(rawHandle: string): { found: boolean; recipient?: { handle: string; displayName: string } } {
    const h = normalizeHandle(rawHandle || '');
    if (h.length < 2 || h.length > 20) return { found: false };
    const acct = this.db.accounts.find((a) => a.handle === h);
    if (!acct) return { found: false };
    return { found: true, recipient: { handle: acct.handle, displayName: acct.displayName } };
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

  private toPublicGift(g: PersistedGiftRecord, viewerRole: 'creator' | 'recipient'): GiftPublicSnapshot {
    const activeCred = this.db.giftCredentials.find((c) => c.giftId === g.id && !c.revokedAt && !c.redeemedAt);
    const anyCred = this.db.giftCredentials.find((c) => c.giftId === g.id && !c.revokedAt);
    const events = this.db.giftEvents
      .filter((e) => e.giftId === g.id)
      .filter((e) =>
        viewerRole === 'creator'
          ? true
          : ['delivered', 'opened', 'kept', 'reaction', 'thank_you_sent'].includes(e.event)
      )
      .sort((a, b) => a.at.localeCompare(b.at));
    const thankYou = this.db.thankYouLetters.find((t) => t.giftId === g.id) ?? null;

    return {
      id: g.id,
      creatorHandle: g.creatorHandle,
      creatorDisplayName: g.creatorDisplayName,
      intendedRecipientHandle: viewerRole === 'creator' ? g.intendedRecipientHandle : g.claimedRecipientHandle,
      intendedRecipientDisplayName: viewerRole === 'creator' ? g.intendedRecipientDisplayName : g.claimedRecipientDisplayName,
      intendedRecipientLabel: g.intendedRecipientLabel,
      claimedRecipientHandle: g.claimedRecipientHandle,
      claimedRecipientDisplayName: g.claimedRecipientDisplayName,
      recipientMode: g.recipientMode,
      item: structuredClone(g.item),
      itemName: g.itemName,
      packaging: structuredClone(g.packaging),
      greeting: structuredClone(g.greeting),
      delivery: g.delivery,
      status: g.status,
      reaction: g.reaction,
      keptInCollection: g.keptInCollection,
      hasActiveCode: Boolean(activeCred),
      codePreview: viewerRole === 'creator' ? (activeCred?.codePreview ?? anyCred?.codePreview ?? null) : null,
      createdAt: g.createdAt,
      updatedAt: g.updatedAt,
      finalizedAt: g.finalizedAt,
      sentConfirmedAt: g.sentConfirmedAt,
      redeemedAt: g.redeemedAt,
      deliveredAt: g.deliveredAt,
      openedAt: g.openedAt,
      keptAt: g.keptAt,
      events,
      thankYou: thankYou ? structuredClone(thankYou) : null,
    };
  }

  // --- Creator Draft CRUD ---
  public async upsertDraft(
    actor: { handle: string; displayName: string },
    input: {
      id?: string;
      item?: unknown;
      packaging?: unknown;
      greeting?: unknown;
      delivery?: unknown;
      recipientMode?: unknown;
      intendedRecipientHandle?: unknown;
      intendedRecipientLabel?: unknown;
    }
  ): Promise<GiftPublicSnapshot> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const now = new Date().toISOString();

      let recipientMode: 'existing' | 'invite' = input.recipientMode === 'existing' ? 'existing' : 'invite';
      let intendedRecipientHandle: string | null = null;
      let intendedRecipientDisplayName: string | null = null;
      let intendedRecipientLabel = clampStr(input.intendedRecipientLabel, 40, false);

      if (recipientMode === 'existing') {
        const rawHandle = typeof input.intendedRecipientHandle === 'string' ? normalizeHandle(input.intendedRecipientHandle) : '';
        if (rawHandle) {
          const found = this.db.accounts.find((a) => a.handle === rawHandle);
          if (!found) {
            throw new StoreError(404, 'recipient_not_found', `No Evermore account found for @${rawHandle}. Switch to "New Friend Invite" if they haven't joined yet.`);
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
      const delivery = sanitizeDelivery(input.delivery);

      const draftId = typeof input.id === 'string' && input.id.trim() ? input.id.trim() : '';
      let existing = draftId ? this.db.gifts.find((g) => g.id === draftId) : undefined;

      if (existing) {
        if (existing.creatorHandle !== actor.handle) {
          throw new StoreError(403, 'forbidden', 'You may only edit your own gift drafts.');
        }
        if (existing.status !== 'preparing') {
          throw new StoreError(409, 'immutable_gift', 'This gift has already been finalized and can no longer be edited.');
        }
        existing.item = item;
        existing.itemName = meta.name;
        existing.packaging = packaging;
        existing.greeting = greeting;
        existing.delivery = delivery;
        existing.recipientMode = recipientMode;
        existing.intendedRecipientHandle = intendedRecipientHandle;
        existing.intendedRecipientDisplayName = intendedRecipientDisplayName;
        existing.intendedRecipientLabel = intendedRecipientLabel || greeting.recipientLabel || 'Dear Friend';
        existing.updatedAt = now;
        this.appendEvent(existing.id, 'draft_updated', actor.handle);
        this.persistSync();
        return this.toPublicGift(existing, 'creator');
      }

      const created: PersistedGiftRecord = {
        id: `pgft_${crypto.randomUUID().slice(0, 12)}`,
        creatorHandle: actor.handle,
        creatorDisplayName: actor.displayName,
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
        delivery,
        status: 'preparing',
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

  public getCreatorDraft(actor: { handle: string }, giftId: string): GiftPublicSnapshot {
    this.assertCreator(actor.handle);
    const gift = this.db.gifts.find((g) => g.id === giftId);
    if (!gift || gift.creatorHandle !== actor.handle) {
      throw new StoreError(404, 'not_found', 'Gift not found.');
    }
    return this.toPublicGift(gift, 'creator');
  }

  // --- Finalize gift & generate secure unique redemption code ---
  public async finalizeGift(
    actor: { handle: string; displayName: string },
    giftId: string
  ): Promise<{ gift: GiftPublicSnapshot; plaintextCode: string | null; alreadyFinalized: boolean }> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const gift = this.db.gifts.find((g) => g.id === giftId);
      if (!gift || gift.creatorHandle !== actor.handle) {
        throw new StoreError(404, 'not_found', 'Gift draft not found.');
      }
      if (gift.status !== 'preparing') {
        // Idempotent retry: never generate duplicate codes!
        return { gift: this.toPublicGift(gift, 'creator'), plaintextCode: null, alreadyFinalized: true };
      }
      if (!gift.greeting.message || gift.greeting.message.trim().length < 2) {
        throw new StoreError(400, 'missing_message', 'Please write a personal message before dispatching your gift.');
      }
      if (gift.recipientMode === 'existing' && !gift.intendedRecipientHandle) {
        throw new StoreError(400, 'missing_recipient', 'Please select an existing Evermore username or switch to New Friend Invite.');
      }

      // Generate collision-free cryptographic code
      let normalized = '';
      let display = '';
      let codeHash = '';
      for (let attempt = 0; attempt < 10; attempt++) {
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
      gift.status = 'ready';
      gift.finalizedAt = now;
      gift.updatedAt = now;
      gift.item = structuredClone(gift.item);
      gift.packaging = structuredClone(gift.packaging);
      gift.greeting = structuredClone(gift.greeting);

      this.db.giftCredentials.push({
        id: `gcred_${crypto.randomUUID().slice(0, 10)}`,
        giftId: gift.id,
        codeHash,
        codePreview: maskGiftCode(normalized),
        createdAt: now,
        revokedAt: null,
        redeemedAt: null,
        redeemedByHandle: null,
      });

      this.appendEvent(gift.id, 'finalized', actor.handle, `Dispatched via ${gift.delivery}`);
      this.persistSync();
      return { gift: this.toPublicGift(gift, 'creator'), plaintextCode: display, alreadyFinalized: false };
    });
  }

  // --- Creator explicitly confirms they shared the code outside Evermore ---
  public async confirmGiftSentExternally(actor: { handle: string }, giftId: string): Promise<GiftPublicSnapshot> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const gift = this.db.gifts.find((g) => g.id === giftId);
      if (!gift || gift.creatorHandle !== actor.handle) {
        throw new StoreError(404, 'not_found', 'Gift not found.');
      }
      if (gift.status === 'preparing') {
        throw new StoreError(409, 'not_finalized', 'Finalize and generate the gift code before marking it sent.');
      }
      if (!gift.sentConfirmedAt) {
        const now = new Date().toISOString();
        gift.sentConfirmedAt = now;
        gift.updatedAt = now;
        if (gift.status === 'ready') {
          gift.status = 'sent';
        }
        this.appendEvent(gift.id, 'sent_confirmed', actor.handle, 'Creator confirmed sharing code externally.');
        this.persistSync();
      }
      return this.toPublicGift(gift, 'creator');
    });
  }

  // --- Safely revoke & regenerate code ONLY before redemption ---
  public async regenerateGiftCode(
    actor: { handle: string },
    giftId: string
  ): Promise<{ gift: GiftPublicSnapshot; plaintextCode: string }> {
    return this.withLock(() => {
      this.assertCreator(actor.handle);
      const gift = this.db.gifts.find((g) => g.id === giftId);
      if (!gift || gift.creatorHandle !== actor.handle) {
        throw new StoreError(404, 'not_found', 'Gift not found.');
      }
      if (gift.status === 'preparing') {
        throw new StoreError(409, 'not_finalized', 'Finalize the draft first to issue its code.');
      }
      if (gift.claimedRecipientHandle || ['delivered', 'opened', 'kept'].includes(gift.status)) {
        throw new StoreError(409, 'already_redeemed', 'This gift has already been redeemed; its code cannot be regenerated.');
      }

      const now = new Date().toISOString();
      for (const cred of this.db.giftCredentials) {
        if (cred.giftId === gift.id && !cred.revokedAt && !cred.redeemedAt) {
          cred.revokedAt = now;
        }
      }

      let normalized = '';
      let display = '';
      let codeHash = '';
      for (let attempt = 0; attempt < 10; attempt++) {
        const gen = generateGiftCode();
        const candidateHash = hashGiftCode(gen.normalized, this.codePepper);
        if (!this.db.giftCredentials.some((c) => c.codeHash === candidateHash)) {
          normalized = gen.normalized;
          display = gen.display;
          codeHash = candidateHash;
          break;
        }
      }
      if (!codeHash) throw new StoreError(500, 'code_gen_failed', 'Could not regenerate code. Please retry.');

      this.db.giftCredentials.push({
        id: `gcred_${crypto.randomUUID().slice(0, 10)}`,
        giftId: gift.id,
        codeHash,
        codePreview: maskGiftCode(normalized),
        createdAt: now,
        revokedAt: null,
        redeemedAt: null,
        redeemedByHandle: null,
      });
      gift.updatedAt = now;
      this.appendEvent(gift.id, 'code_regenerated', actor.handle, 'Previous unredeemed code revoked.');
      this.persistSync();
      return { gift: this.toPublicGift(gift, 'creator'), plaintextCode: display };
    });
  }

  public async deleteDraft(actor: { handle: string }, giftId: string): Promise<void> {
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

  // --- Creator Gift Desk list & Thank You read state ---
  public listCreatorGifts(actor: { handle: string }): {
    gifts: GiftPublicSnapshot[];
    thankYouLetters: GiftThankYouRecord[];
    unreadThankYouCount: number;
  } {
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

  public async markThankYouRead(actor: { handle: string }, giftId: string): Promise<GiftThankYouRecord> {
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

  // --- Recipient Redemption (atomic, single-use, strictly bound!) ---
  public async redeemCode(
    actor: { handle: string; displayName: string },
    rawCode: string
  ): Promise<{ gift: GiftPublicSnapshot; alreadyRedeemedByYou?: boolean }> {
    return this.withLock(() => {
      const normalized = normalizeGiftCodeInput(rawCode || '');
      if (normalized.length !== 16 || !/^[A-HJ-NP-Z2-9]{16}$/.test(normalized)) {
        throw new StoreError(400, 'invalid_code', 'That code could not be matched to a waiting Evermore gift.');
      }

      const codeHash = hashGiftCode(normalized, this.codePepper);
      const cred = this.db.giftCredentials.find((c) => c.codeHash === codeHash);
      if (!cred || cred.revokedAt) {
        throw new StoreError(404, 'invalid_code', 'That code could not be matched to a waiting Evermore gift.');
      }

      const gift = this.db.gifts.find((g) => g.id === cred.giftId);
      if (!gift) {
        throw new StoreError(404, 'invalid_code', 'That code could not be matched to a waiting Evermore gift.');
      }

      // Already redeemed: avoid leaking other users' identities
      if (cred.redeemedAt || gift.claimedRecipientHandle) {
        if (gift.claimedRecipientHandle === actor.handle) {
          throw new StoreError(409, 'already_in_mailbox', 'You have already redeemed this gift — check your Post Office parcel shelf or Collection!');
        }
        throw new StoreError(404, 'invalid_code', 'That code could not be matched to a waiting Evermore gift.');
      }

      // Bound to a specific existing Evermore account
      if (gift.intendedRecipientHandle && gift.intendedRecipientHandle !== actor.handle) {
        throw new StoreError(403, 'wrong_recipient', 'This code is not available for this account.');
      }

      // Atomic claim & permanent binding
      const now = new Date().toISOString();
      cred.redeemedAt = now;
      cred.redeemedByHandle = actor.handle;
      gift.claimedRecipientHandle = actor.handle;
      gift.claimedRecipientDisplayName = actor.displayName;
      gift.redeemedAt = now;
      gift.deliveredAt = now;
      gift.status = 'delivered';
      gift.updatedAt = now;

      this.appendEvent(gift.id, 'delivered', actor.handle, 'Code redeemed; parcel arrived in Post Office.');
      this.persistSync();
      return { gift: this.toPublicGift(gift, 'recipient') };
    });
  }

  // --- Optional safe preview of a valid unredeemed code before claiming ---
  public previewCodeForAccount(actor: { handle: string }, rawCode: string): {
    valid: boolean;
    senderDisplayName: string;
    recipientLabel: string;
    yearLabel: string;
    delivery: DeliveryPresentationId;
    boxStyle: BoxStyleId;
    paperColor: string;
    ribbonColor: string;
    waxSealColor: string;
  } {
    const normalized = normalizeGiftCodeInput(rawCode || '');
    if (normalized.length !== 16 || !/^[A-HJ-NP-Z2-9]{16}$/.test(normalized)) {
      throw new StoreError(404, 'invalid_code', 'That code could not be matched to a waiting Evermore gift.');
    }
    const codeHash = hashGiftCode(normalized, this.codePepper);
    const cred = this.db.giftCredentials.find((c) => c.codeHash === codeHash);
    if (!cred || cred.revokedAt) {
      throw new StoreError(404, 'invalid_code', 'That code could not be matched to a waiting Evermore gift.');
    }
    const gift = this.db.gifts.find((g) => g.id === cred.giftId);
    if (!gift) {
      throw new StoreError(404, 'invalid_code', 'That code could not be matched to a waiting Evermore gift.');
    }
    if (cred.redeemedAt || gift.claimedRecipientHandle) {
      if (gift.claimedRecipientHandle === actor.handle) {
        throw new StoreError(409, 'already_in_mailbox', 'You have already redeemed this gift — check your Post Office parcel shelf or Collection!');
      }
      throw new StoreError(404, 'invalid_code', 'That code could not be matched to a waiting Evermore gift.');
    }
    if (gift.intendedRecipientHandle && gift.intendedRecipientHandle !== actor.handle) {
      throw new StoreError(403, 'wrong_recipient', 'This code is not available for this account.');
    }
    // Minimal teaser only — keep actual gift item & private letter sealed until redeemed & opened!
    return {
      valid: true,
      senderDisplayName: gift.creatorDisplayName,
      recipientLabel: gift.intendedRecipientLabel,
      yearLabel: gift.greeting.yearLabel,
      delivery: gift.delivery,
      boxStyle: gift.packaging.boxStyle,
      paperColor: gift.packaging.paperColor,
      ribbonColor: gift.packaging.ribbonColor,
      waxSealColor: gift.packaging.waxSealColor,
    };
  }

  // --- Recipient Incoming Gifts & Collection ---
  public listIncomingGifts(actor: { handle: string }): {
    incoming: GiftPublicSnapshot[];
    collection: GiftCollectionEntry[];
    unopenedCount: number;
  } {
    const incoming = this.db.gifts
      .filter((g) => g.claimedRecipientHandle === actor.handle)
      .sort((a, b) => (b.deliveredAt || b.updatedAt).localeCompare(a.deliveredAt || a.updatedAt))
      .map((g) => this.toPublicGift(g, 'recipient'));
    const collection = this.db.collection
      .filter((c) => c.recipientHandle === actor.handle)
      .sort((a, b) => b.keptAt.localeCompare(a.keptAt))
      .map((c) => structuredClone(c));
    return {
      incoming,
      collection,
      unopenedCount: incoming.filter((g) => !g.openedAt).length,
    };
  }

  public getUnreadCountsFor(handle: string): {
    unopenedIncoming: number;
    unreadThankYou: number;
  } {
    const h = normalizeHandle(handle);
    const unopenedIncoming = this.db.gifts.filter((g) => g.claimedRecipientHandle === h && !g.openedAt).length;
    const unreadThankYou = this.isAuthorizedCreator(h)
      ? this.db.thankYouLetters.filter((t) => t.toHandle === h && !t.readByCreator).length
      : 0;
    return { unopenedIncoming, unreadThankYou };
  }

  public async openReceivedGift(actor: { handle: string }, giftId: string): Promise<GiftPublicSnapshot> {
    return this.withLock(() => {
      const gift = this.db.gifts.find((g) => g.id === giftId);
      if (!gift || gift.claimedRecipientHandle !== actor.handle) {
        throw new StoreError(404, 'not_found', 'Gift not found in your Post Office parcel shelf.');
      }
      if (!gift.openedAt) {
        const now = new Date().toISOString();
        gift.openedAt = now;
        gift.updatedAt = now;
        if (gift.status === 'delivered') {
          gift.status = 'opened';
        }
        this.appendEvent(gift.id, 'opened', actor.handle, 'Recipient unwrapped the parcel.');
        this.persistSync();
      }
      return this.toPublicGift(gift, 'recipient');
    });
  }

  public async setGiftReaction(
    actor: { handle: string },
    giftId: string,
    reaction: GiftReactionId
  ): Promise<GiftPublicSnapshot> {
    return this.withLock(() => {
      const gift = this.db.gifts.find((g) => g.id === giftId);
      if (!gift || gift.claimedRecipientHandle !== actor.handle) {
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
      if (changed) {
        this.appendEvent(gift.id, 'reaction', actor.handle, reaction);
      }
      this.persistSync();
      return this.toPublicGift(gift, 'recipient');
    });
  }

  public async keepGiftInCollection(
    actor: { handle: string },
    giftId: string
  ): Promise<{ gift: GiftPublicSnapshot; entry: GiftCollectionEntry; alreadyKept: boolean }> {
    return this.withLock(() => {
      const gift = this.db.gifts.find((g) => g.id === giftId);
      if (!gift || gift.claimedRecipientHandle !== actor.handle) {
        throw new StoreError(404, 'not_found', 'Gift not found.');
      }
      const existing = this.db.collection.find((c) => c.giftId === gift.id && c.recipientHandle === actor.handle);
      if (existing) {
        return { gift: this.toPublicGift(gift, 'recipient'), entry: structuredClone(existing), alreadyKept: true };
      }
      const now = new Date().toISOString();
      if (!gift.openedAt) gift.openedAt = now;
      gift.keptInCollection = true;
      gift.keptAt = now;
      gift.status = 'kept';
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
      return { gift: this.toPublicGift(gift, 'recipient'), entry: structuredClone(entry), alreadyKept: false };
    });
  }

  // --- Thank You Letter (recipient -> creator, idempotent per gift) ---
  public async submitThankYouLetter(
    actor: { handle: string; displayName: string },
    giftId: string,
    input: { message: string; cardStyle?: unknown; inkColor?: unknown; allowUpdate?: boolean }
  ): Promise<{ letter: GiftThankYouRecord; gift: GiftPublicSnapshot; duplicateIgnored: boolean }> {
    return this.withLock(() => {
      const gift = this.db.gifts.find((g) => g.id === giftId);
      if (!gift || gift.claimedRecipientHandle !== actor.handle) {
        throw new StoreError(404, 'not_found', 'Gift not found.');
      }
      if (!gift.openedAt) {
        throw new StoreError(409, 'not_opened', 'Open your gift first before writing a Thank You letter.');
      }
      const message = clampStr(input.message, 900, true);
      if (message.length < 2) {
        throw new StoreError(400, 'empty_message', 'Please write a short thank-you note first.');
      }
      const cardStyle: CardStyleId = CARD_STYLES.some((c) => c.id === input.cardStyle)
        ? (input.cardStyle as CardStyleId)
        : 'classic_letter';
      const inkColor = sanitizeHexColor(input.inkColor, '#2c1914');

      const existing = this.db.thankYouLetters.find((t) => t.giftId === gift.id);
      if (existing) {
        if (!input.allowUpdate) {
          return {
            letter: structuredClone(existing),
            gift: this.toPublicGift(gift, 'recipient'),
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
          gift: this.toPublicGift(gift, 'recipient'),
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
        gift: this.toPublicGift(gift, 'recipient'),
        duplicateIgnored: false,
      };
    });
  }

  public getGiftByIdForUser(actor: { handle: string }, giftId: string): GiftPublicSnapshot {
    const gift = this.db.gifts.find((g) => g.id === giftId);
    if (!gift) throw new StoreError(404, 'not_found', 'Gift not found.');
    if (gift.creatorHandle === actor.handle && this.isAuthorizedCreator(actor.handle)) {
      return this.toPublicGift(gift, 'creator');
    }
    if (gift.claimedRecipientHandle === actor.handle) {
      return this.toPublicGift(gift, 'recipient');
    }
    throw new StoreError(403, 'forbidden', 'You do not have access to this gift.');
  }
}

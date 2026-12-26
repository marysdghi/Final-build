import type {
  BoxStyleId,
  CardStyleId,
  DeliveryPresentationId,
  GiftCodeStatus,
  GiftCodeSummary,
  GiftCodeType,
  GiftCollectionEntry,
  GiftContentPackage,
  GiftGreetingConfig,
  GiftItemConfig,
  GiftLetterEntry,
  GiftMemoryEntry,
  GiftPackagingConfig,
  GiftPublicSnapshot,
  GiftReactionId,
  GiftRecipientProfile,
  GiftThankYouRecord,
  RedemptionHistoryEntry,
} from '../game/personalizedGifts';

export class StoreError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface StorageHealth {
  ok: boolean;
  mode: 'postgres' | 'local_json' | 'unconfigured_production';
  connected: boolean;
  latencyMs?: number;
  detail?: string;
}

export interface ActorSession {
  handle: string;
  displayName: string;
}

export interface CreatorAuthStatus {
  isCreator: boolean;
  mode: 'handles' | 'passcode' | 'first_run_claim' | 'claimed';
  canUnlockWithPasscode: boolean;
  canClaimCreator: boolean;
}

export interface CodePreviewResult {
  valid: boolean;
  codeType: GiftCodeType;
  senderDisplayName: string;
  recipientLabel: string;
  yearLabel: string;
  delivery: DeliveryPresentationId;
  boxStyle: BoxStyleId;
  paperColor: string;
  ribbonColor: string;
  waxSealColor: string;
  presentationTitle: string;
  expiresAt: string | null;
}

export interface IssueCodeInput {
  codeType?: GiftCodeType;
  intendedRecipientId?: string | null;
  intendedHandle?: string | null;
  usageLimit?: number | null;
  expiresAt?: string | null;
}

export interface IssuedCodeResult {
  gift: GiftPublicSnapshot;
  codeRecord: GiftCodeSummary;
  plaintextCode: string;
}

export interface UpsertGiftInput {
  id?: string;
  recipientId?: string | null;
  item?: unknown;
  packaging?: unknown;
  greeting?: unknown;
  contentPackage?: unknown;
  delivery?: unknown;
  recipientMode?: unknown;
  intendedRecipientHandle?: unknown;
  intendedRecipientLabel?: unknown;
  isPublished?: unknown;
}

export interface GiftRegistryExport {
  exportedAt: string;
  storageMode: 'postgres' | 'local_json';
  schemaVersion: 1;
  creatorHandle: string;
  recipients: GiftRecipientProfile[];
  gifts: GiftPublicSnapshot[];
  codes: GiftCodeSummary[];
  redemptionHistory: RedemptionHistoryEntry[];
  letters: GiftLetterEntry[];
  memories: GiftMemoryEntry[];
  thankYouLetters: GiftThankYouRecord[];
}

export interface GiftStorageAdapter {
  readonly mode: 'postgres' | 'local_json';

  healthCheck(): Promise<StorageHealth>;
  close(): Promise<void>;

  // Auth & Accounts
  createOrSignInAccount(params: {
    handle: string;
    displayName?: string;
    passphrase: string;
  }): Promise<{ created: boolean; token: string; account: ActorSession }>;
  getSession(token: string): Promise<ActorSession | null>;
  accountExists(handle: string): Promise<boolean>;

  // Creator auth
  getCreatorAuthStatus(handle: string): Promise<CreatorAuthStatus>;
  isAuthorizedCreator(handle: string): Promise<boolean>;
  unlockCreatorWithPasscode(handle: string, passcode: string): Promise<boolean>;
  claimFirstRunCreator(handle: string): Promise<boolean>;

  // Safe exact lookup
  lookupRecipientByExactHandle(rawHandle: string): Promise<{ found: boolean; recipient?: ActorSession }>;

  // Creator Recipients CRUD
  listRecipients(actor: ActorSession): Promise<GiftRecipientProfile[]>;
  upsertRecipient(
    actor: ActorSession,
    input: {
      id?: string;
      accountHandle?: string | null;
      displayName: string;
      relationship?: string;
      privateNotes?: string;
    }
  ): Promise<GiftRecipientProfile>;
  deleteRecipient(actor: ActorSession, recipientId: string): Promise<void>;

  // Creator Gifts CRUD & lifecycle
  upsertDraft(actor: ActorSession, input: UpsertGiftInput): Promise<GiftPublicSnapshot>;
  getCreatorDraft(actor: ActorSession, giftId: string): Promise<GiftPublicSnapshot>;
  deleteDraft(actor: ActorSession, giftId: string): Promise<void>;
  setGiftPublished(actor: ActorSession, giftId: string, isPublished: boolean): Promise<GiftPublicSnapshot>;
  finalizeGift(
    actor: ActorSession,
    giftId: string,
    codeOpts?: IssueCodeInput
  ): Promise<{ gift: GiftPublicSnapshot; plaintextCode: string | null; codeRecord?: GiftCodeSummary; alreadyFinalized: boolean }>;
  confirmGiftSentExternally(actor: ActorSession, giftId: string): Promise<GiftPublicSnapshot>;

  // Codes: Independent PRIVATE & SHARED management
  issueGiftCode(actor: ActorSession, giftId: string, opts: IssueCodeInput): Promise<IssuedCodeResult>;
  regenerateGiftCode(actor: ActorSession, giftId: string): Promise<{ gift: GiftPublicSnapshot; plaintextCode: string }>;
  revokeGiftCode(actor: ActorSession, codeId: string): Promise<GiftCodeSummary>;
  listGiftCodes(actor: ActorSession, giftId?: string): Promise<GiftCodeSummary[]>;
  listRedemptionHistory(actor: ActorSession, giftId?: string): Promise<RedemptionHistoryEntry[]>;

  // Letters & Memories (Strict creator/recipient access isolation)
  listLettersForUser(actor: ActorSession, giftId?: string): Promise<GiftLetterEntry[]>;
  upsertLetter(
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
  ): Promise<GiftLetterEntry>;
  deleteLetter(actor: ActorSession, letterId: string): Promise<void>;

  listMemoriesForUser(actor: ActorSession, giftId?: string): Promise<GiftMemoryEntry[]>;
  upsertMemory(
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
  ): Promise<GiftMemoryEntry>;
  deleteMemory(actor: ActorSession, memoryId: string): Promise<void>;

  // Creator desk & secure export
  listCreatorGifts(actor: ActorSession): Promise<{
    gifts: GiftPublicSnapshot[];
    thankYouLetters: GiftThankYouRecord[];
    unreadThankYouCount: number;
  }>;
  markThankYouRead(actor: ActorSession, giftId: string): Promise<GiftThankYouRecord>;
  exportCreatorRegistry(actor: ActorSession): Promise<GiftRegistryExport>;

  // Recipient redemption & collection (strictly atomic & isolated)
  previewCodeForAccount(actor: ActorSession, rawCode: string): Promise<CodePreviewResult>;
  redeemCode(
    actor: ActorSession,
    rawCode: string
  ): Promise<{ gift: GiftPublicSnapshot; codeType: GiftCodeType; alreadyRedeemedByYou?: boolean }>;
  listIncomingGifts(actor: ActorSession): Promise<{
    incoming: GiftPublicSnapshot[];
    collection: GiftCollectionEntry[];
    unopenedCount: number;
  }>;
  getGiftByIdForUser(actor: ActorSession, giftId: string): Promise<GiftPublicSnapshot>;
  getUnreadCountsFor(handle: string): Promise<{ unopenedIncoming: number; unreadThankYou: number }>;
  openReceivedGift(actor: ActorSession, giftId: string): Promise<GiftPublicSnapshot>;
  setGiftReaction(actor: ActorSession, giftId: string, reaction: GiftReactionId): Promise<GiftPublicSnapshot>;
  keepGiftInCollection(
    actor: ActorSession,
    giftId: string
  ): Promise<{ gift: GiftPublicSnapshot; entry: GiftCollectionEntry; alreadyKept: boolean }>;
  submitThankYouLetter(
    actor: ActorSession,
    giftId: string,
    input: { message: string; cardStyle?: unknown; inkColor?: unknown; allowUpdate?: boolean }
  ): Promise<{ letter: GiftThankYouRecord; gift: GiftPublicSnapshot; duplicateIgnored: boolean }>;

  // Legacy mailbox parity helpers
  listMailboxForUser(handle: string): Promise<{
    letters: Array<{
      id: string;
      senderHandle: string;
      senderName: string;
      subject: string;
      body: string;
      sealColor: string;
      read: boolean;
      createdAt: string;
    }>;
    gifts: Array<{
      id: string;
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
    }>;
  }>;
}

export type {
  GiftCodeStatus,
  GiftCodeType,
  GiftContentPackage,
  GiftGreetingConfig,
  GiftItemConfig,
  GiftPackagingConfig,
};

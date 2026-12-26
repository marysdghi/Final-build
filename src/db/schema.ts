import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// ---------------------------------------------------------------------------
// 1. Firebase Auth Users (Cloud SQL canonical user identity table)
// ---------------------------------------------------------------------------
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  accountHandle: text('account_handle').references(() => evermoreAccounts.handle, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// 2. Core Account & Session Tables (shared with Post Office mailbox)
// ---------------------------------------------------------------------------
export const evermoreAccounts = pgTable(
  'evermore_accounts',
  {
    handle: text('handle').primaryKey(),
    displayName: text('display_name').notNull(),
    passSalt: text('pass_salt').notNull(),
    passHashHex: text('pass_hash_hex').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check('chk_accounts_handle_fmt', sql`${t.handle} ~ '^[a-z0-9_-]{2,20}$'`),
    check('chk_accounts_display_len', sql`char_length(${t.displayName}) BETWEEN 1 AND 40`),
  ]
);

export const evermoreSessions = pgTable(
  'evermore_sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    accountHandle: text('account_handle')
      .notNull()
      .references(() => evermoreAccounts.handle, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_evermore_sessions_handle').on(t.accountHandle),
    index('idx_evermore_sessions_expires').on(t.expiresAt),
  ]
);

export const creatorAuthState = pgTable(
  'creator_auth_state',
  {
    id: smallint('id').primaryKey().default(1),
    claimedCreatorHandle: text('claimed_creator_handle').references(() => evermoreAccounts.handle, {
      onDelete: 'set null',
    }),
    claimedAt: timestamp('claimed_at', { withTimezone: true }),
    unlockedHandles: text('unlocked_handles')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [check('chk_creator_auth_singleton', sql`${t.id} = 1`)]
);

// ---------------------------------------------------------------------------
// 3. Normalized Recipients Directory (Creator-private registry)
// ---------------------------------------------------------------------------
export const recipients = pgTable(
  'recipients',
  {
    id: text('id').primaryKey(),
    creatorHandle: text('creator_handle')
      .notNull()
      .references(() => evermoreAccounts.handle, { onDelete: 'cascade' }),
    accountHandle: text('account_handle').references(() => evermoreAccounts.handle, {
      onDelete: 'set null',
    }),
    displayName: text('display_name').notNull(),
    relationship: text('relationship').notNull().default(''),
    privateNotes: text('private_notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_recipients_creator').on(t.creatorHandle),
    index('idx_recipients_account')
      .on(t.accountHandle)
      .where(sql`${t.accountHandle} IS NOT NULL`),
    uniqueIndex('idx_recipients_creator_account_uniq')
      .on(t.creatorHandle, t.accountHandle)
      .where(sql`${t.accountHandle} IS NOT NULL`),
    check('chk_recipients_display_len', sql`char_length(${t.displayName}) BETWEEN 1 AND 60`),
    check('chk_recipients_rel_len', sql`char_length(${t.relationship}) <= 60`),
    check('chk_recipients_notes_len', sql`char_length(${t.privateNotes}) <= 600`),
  ]
);

// ---------------------------------------------------------------------------
// 4. Gifts (Unpublished drafts, published gifts, extensible JSONB content)
// ---------------------------------------------------------------------------
export const gifts = pgTable(
  'gifts',
  {
    id: text('id').primaryKey(),
    creatorHandle: text('creator_handle')
      .notNull()
      .references(() => evermoreAccounts.handle, { onDelete: 'cascade' }),
    creatorDisplayName: text('creator_display_name').notNull(),
    recipientId: text('recipient_id').references(() => recipients.id, { onDelete: 'set null' }),
    intendedRecipientHandle: text('intended_recipient_handle').references(
      () => evermoreAccounts.handle,
      { onDelete: 'set null' }
    ),
    intendedRecipientDisplayName: text('intended_recipient_display_name'),
    intendedRecipientLabel: text('intended_recipient_label').notNull().default('Dear Friend'),
    claimedRecipientHandle: text('claimed_recipient_handle').references(
      () => evermoreAccounts.handle,
      { onDelete: 'set null' }
    ),
    claimedRecipientDisplayName: text('claimed_recipient_display_name'),
    recipientMode: text('recipient_mode').notNull().default('invite'),
    itemName: text('item_name').notNull(),
    itemConfig: jsonb('item_config').notNull(),
    packagingConfig: jsonb('packaging_config').notNull(),
    greetingConfig: jsonb('greeting_config').notNull(),
    contentPackage: jsonb('content_package')
      .notNull()
      .default(sql`'{}'::jsonb`),
    deliveryPresentation: text('delivery_presentation').notNull().default('postman'),
    status: text('status').notNull().default('preparing'),
    isPublished: boolean('is_published').notNull().default(false),
    reaction: text('reaction'),
    keptInCollection: boolean('kept_in_collection').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    finalizedAt: timestamp('finalized_at', { withTimezone: true }),
    sentConfirmedAt: timestamp('sent_confirmed_at', { withTimezone: true }),
    redeemedAt: timestamp('redeemed_at', { withTimezone: true }),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    openedAt: timestamp('opened_at', { withTimezone: true }),
    keptAt: timestamp('kept_at', { withTimezone: true }),
  },
  (t) => [
    index('idx_gifts_creator').on(t.creatorHandle, t.updatedAt),
    index('idx_gifts_intended')
      .on(t.intendedRecipientHandle)
      .where(sql`${t.intendedRecipientHandle} IS NOT NULL`),
    index('idx_gifts_claimed')
      .on(t.claimedRecipientHandle)
      .where(sql`${t.claimedRecipientHandle} IS NOT NULL`),
    index('idx_gifts_status').on(t.status),
    check('chk_gifts_recipient_mode', sql`${t.recipientMode} IN ('existing', 'invite')`),
    check(
      'chk_gifts_delivery',
      sql`${t.deliveryPresentation} IN ('postman', 'express', 'santa_sleigh')`
    ),
    check(
      'chk_gifts_status',
      sql`${t.status} IN ('preparing', 'ready', 'sent', 'delivered', 'opened', 'kept')`
    ),
    check(
      'chk_gifts_reaction',
      sql`${t.reaction} IS NULL OR ${t.reaction} IN ('aww', 'love', 'so_cute')`
    ),
  ]
);

// ---------------------------------------------------------------------------
// 5. Gift Items (Structured 3D/interactive objects attached to a gift)
// ---------------------------------------------------------------------------
export const giftItems = pgTable(
  'gift_items',
  {
    id: text('id').primaryKey(),
    giftId: text('gift_id')
      .notNull()
      .references(() => gifts.id, { onDelete: 'cascade' }),
    catalogId: text('catalog_id').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    config: jsonb('config')
      .notNull()
      .default(sql`'{}'::jsonb`),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_gift_items_gift').on(t.giftId, t.sortOrder),
    check('chk_gift_items_title_len', sql`char_length(${t.title}) BETWEEN 1 AND 80`),
    check('chk_gift_items_desc_len', sql`char_length(${t.description}) <= 400`),
  ]
);

// ---------------------------------------------------------------------------
// 6. Gift Codes (Hashed PRIVATE single-use & SHARED celebration codes)
// ---------------------------------------------------------------------------
export const giftCodes = pgTable(
  'gift_codes',
  {
    id: text('id').primaryKey(),
    giftId: text('gift_id')
      .notNull()
      .references(() => gifts.id, { onDelete: 'cascade' }),
    codeType: text('code_type').notNull().default('PRIVATE'),
    codeHash: text('code_hash').notNull().unique(),
    codePreview: text('code_preview').notNull(),
    intendedRecipientId: text('intended_recipient_id').references(() => recipients.id, {
      onDelete: 'set null',
    }),
    intendedHandle: text('intended_handle').references(() => evermoreAccounts.handle, {
      onDelete: 'set null',
    }),
    usageLimit: integer('usage_limit'),
    redemptionCount: integer('redemption_count').notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    redeemedAt: timestamp('redeemed_at', { withTimezone: true }),
    redeemedByHandle: text('redeemed_by_handle').references(() => evermoreAccounts.handle, {
      onDelete: 'set null',
    }),
  },
  (t) => [
    index('idx_gift_codes_gift').on(t.giftId),
    index('idx_gift_codes_status').on(t.status, t.codeType),
    index('idx_gift_codes_intended_handle')
      .on(t.intendedHandle)
      .where(sql`${t.intendedHandle} IS NOT NULL`),
    check('chk_gift_codes_type', sql`${t.codeType} IN ('PRIVATE', 'SHARED')`),
    check('chk_gift_codes_usage_pos', sql`${t.usageLimit} IS NULL OR ${t.usageLimit} >= 1`),
    check('chk_gift_codes_count_nonneg', sql`${t.redemptionCount} >= 0`),
    check('chk_gift_codes_status', sql`${t.status} IN ('active', 'revoked')`),
    check(
      'chk_private_single_use',
      sql`${t.codeType} <> 'PRIVATE' OR (${t.usageLimit} = 1 AND ${t.redemptionCount} <= 1)`
    ),
    check(
      'chk_usage_within_limit',
      sql`${t.usageLimit} IS NULL OR ${t.redemptionCount} <= ${t.usageLimit}`
    ),
  ]
);

// ---------------------------------------------------------------------------
// 7. Redemption History (Atomic audit log + once-per-account enforcement)
// ---------------------------------------------------------------------------
export const redemptionHistory = pgTable(
  'redemption_history',
  {
    id: text('id').primaryKey(),
    giftCodeId: text('gift_code_id')
      .notNull()
      .references(() => giftCodes.id, { onDelete: 'cascade' }),
    giftId: text('gift_id')
      .notNull()
      .references(() => gifts.id, { onDelete: 'cascade' }),
    accountHandle: text('account_handle')
      .notNull()
      .references(() => evermoreAccounts.handle, { onDelete: 'cascade' }),
    codeType: text('code_type').notNull(),
    redeemedAt: timestamp('redeemed_at', { withTimezone: true }).defaultNow().notNull(),
    openedAt: timestamp('opened_at', { withTimezone: true }),
    reaction: text('reaction'),
    keptAt: timestamp('kept_at', { withTimezone: true }),
  },
  (t) => [
    unique('uq_redemption_code_account').on(t.giftCodeId, t.accountHandle),
    unique('uq_redemption_gift_account').on(t.giftId, t.accountHandle),
    index('idx_redemption_history_gift').on(t.giftId, t.redeemedAt),
    index('idx_redemption_history_account').on(t.accountHandle, t.redeemedAt),
    check('chk_redemption_code_type', sql`${t.codeType} IN ('PRIVATE', 'SHARED')`),
    check(
      'chk_redemption_reaction',
      sql`${t.reaction} IS NULL OR ${t.reaction} IN ('aww', 'love', 'so_cute')`
    ),
  ]
);

// ---------------------------------------------------------------------------
// 8. Gift Collections (Private, persistent, unique per account + gift)
// ---------------------------------------------------------------------------
export const giftCollections = pgTable(
  'gift_collections',
  {
    id: text('id').primaryKey(),
    accountHandle: text('account_handle')
      .notNull()
      .references(() => evermoreAccounts.handle, { onDelete: 'cascade' }),
    giftId: text('gift_id')
      .notNull()
      .references(() => gifts.id, { onDelete: 'cascade' }),
    senderHandle: text('sender_handle').notNull(),
    senderDisplayName: text('sender_display_name').notNull(),
    itemName: text('item_name').notNull(),
    itemConfig: jsonb('item_config').notNull(),
    packagingConfig: jsonb('packaging_config').notNull(),
    greetingConfig: jsonb('greeting_config').notNull(),
    contentPackage: jsonb('content_package')
      .notNull()
      .default(sql`'{}'::jsonb`),
    delivery: text('delivery').notNull().default('postman'),
    reaction: text('reaction'),
    displaySlot: text('display_slot'),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    openedAt: timestamp('opened_at', { withTimezone: true }),
    keptAt: timestamp('kept_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    unique('uq_gift_collections_account_gift').on(t.accountHandle, t.giftId),
    index('idx_gift_collections_account').on(t.accountHandle, t.keptAt),
    check(
      'chk_gift_collections_reaction',
      sql`${t.reaction} IS NULL OR ${t.reaction} IN ('aww', 'love', 'so_cute')`
    ),
  ]
);

// ---------------------------------------------------------------------------
// 9. Private Letters & Memories (Strict creator/recipient access isolation)
// ---------------------------------------------------------------------------
export const letters = pgTable(
  'letters',
  {
    id: text('id').primaryKey(),
    giftId: text('gift_id').references(() => gifts.id, { onDelete: 'cascade' }),
    ownerHandle: text('owner_handle')
      .notNull()
      .references(() => evermoreAccounts.handle, { onDelete: 'cascade' }),
    recipientHandle: text('recipient_handle').references(() => evermoreAccounts.handle, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    body: text('body').notNull(),
    cardStyle: text('card_style').notNull().default('classic_letter'),
    inkColor: text('ink_color').notNull().default('#2c1914'),
    isPrivate: boolean('is_private').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_letters_gift').on(t.giftId),
    index('idx_letters_owner').on(t.ownerHandle),
    index('idx_letters_recipient')
      .on(t.recipientHandle)
      .where(sql`${t.recipientHandle} IS NOT NULL`),
    check('chk_letters_title_len', sql`char_length(${t.title}) BETWEEN 1 AND 80`),
    check('chk_letters_body_len', sql`char_length(${t.body}) BETWEEN 1 AND 4000`),
  ]
);

export const memories = pgTable(
  'memories',
  {
    id: text('id').primaryKey(),
    giftId: text('gift_id').references(() => gifts.id, { onDelete: 'cascade' }),
    ownerHandle: text('owner_handle')
      .notNull()
      .references(() => evermoreAccounts.handle, { onDelete: 'cascade' }),
    recipientHandle: text('recipient_handle').references(() => evermoreAccounts.handle, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    caption: text('caption').notNull().default(''),
    memoryDate: text('memory_date').notNull().default(''),
    mediaUrl: text('media_url').notNull().default(''),
    isPrivate: boolean('is_private').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_memories_gift').on(t.giftId),
    index('idx_memories_owner').on(t.ownerHandle),
    index('idx_memories_recipient')
      .on(t.recipientHandle)
      .where(sql`${t.recipientHandle} IS NOT NULL`),
    check('chk_memories_title_len', sql`char_length(${t.title}) BETWEEN 1 AND 80`),
    check('chk_memories_caption_len', sql`char_length(${t.caption}) <= 1200`),
    check('chk_memories_media_len', sql`char_length(${t.mediaUrl}) <= 500`),
  ]
);

// ---------------------------------------------------------------------------
// 10. Gift Events Timeline & Thank-You Letters
// ---------------------------------------------------------------------------
export const giftEvents = pgTable(
  'gift_events',
  {
    id: text('id').primaryKey(),
    giftId: text('gift_id')
      .notNull()
      .references(() => gifts.id, { onDelete: 'cascade' }),
    event: text('event').notNull(),
    actorHandle: text('actor_handle'),
    note: text('note'),
    at: timestamp('at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_gift_events_gift').on(t.giftId, t.at)]
);

export const thankYouLetters = pgTable(
  'thank_you_letters',
  {
    id: text('id').primaryKey(),
    giftId: text('gift_id')
      .notNull()
      .references(() => gifts.id, { onDelete: 'cascade' }),
    fromHandle: text('from_handle')
      .notNull()
      .references(() => evermoreAccounts.handle, { onDelete: 'cascade' }),
    fromDisplayName: text('from_display_name').notNull(),
    toHandle: text('to_handle')
      .notNull()
      .references(() => evermoreAccounts.handle, { onDelete: 'cascade' }),
    message: text('message').notNull(),
    cardStyle: text('card_style').notNull().default('classic_letter'),
    inkColor: text('ink_color').notNull().default('#2c1914'),
    readByCreator: boolean('read_by_creator').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    unique('uq_thank_you_gift_sender').on(t.giftId, t.fromHandle),
    index('idx_thank_you_to').on(t.toHandle, t.createdAt),
    check('chk_thank_you_msg_len', sql`char_length(${t.message}) BETWEEN 1 AND 1200`),
  ]
);

// ---------------------------------------------------------------------------
// 11. Personal Post Office Mail & Gifts
// ---------------------------------------------------------------------------
export const mailboxLetters = pgTable(
  'mailbox_letters',
  {
    id: text('id').primaryKey(),
    recipientHandle: text('recipient_handle')
      .notNull()
      .references(() => evermoreAccounts.handle, { onDelete: 'cascade' }),
    senderHandle: text('sender_handle').notNull(),
    senderName: text('sender_name').notNull(),
    subject: text('subject').notNull(),
    body: text('body').notNull(),
    sealColor: text('seal_color').notNull().default('#9c1722'),
    read: boolean('read').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_mailbox_letters_recipient').on(t.recipientHandle, t.createdAt)]
);

export const mailboxGifts = pgTable(
  'mailbox_gifts',
  {
    id: text('id').primaryKey(),
    recipientHandle: text('recipient_handle')
      .notNull()
      .references(() => evermoreAccounts.handle, { onDelete: 'cascade' }),
    senderHandle: text('sender_handle').notNull(),
    senderName: text('sender_name').notNull(),
    giftTypeId: text('gift_type_id').notNull(),
    giftName: text('gift_name').notNull(),
    description: text('description').notNull(),
    note: text('note').notNull(),
    wrapColor: text('wrap_color').notNull(),
    ribbonColor: text('ribbon_color').notNull(),
    unwrapped: boolean('unwrapped').notNull().default(false),
    unwrappedAt: timestamp('unwrapped_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_mailbox_gifts_recipient').on(t.recipientHandle, t.createdAt)]
);

// ---------------------------------------------------------------------------
// 12. Owner Inbox, Legacy Codes, Sessions, Dedupe & Distributed Rate Limiting
// ---------------------------------------------------------------------------
export const ownerSubmissions = pgTable(
  'owner_submissions',
  {
    id: text('id').primaryKey(),
    senderName: text('sender_name').notNull(),
    anonymous: boolean('anonymous').notNull().default(false),
    kind: text('kind').notNull().default('letter'),
    subject: text('subject').notNull(),
    message: text('message').notNull(),
    itemName: text('item_name'),
    status: text('status').notNull().default('unread'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_owner_submissions_created').on(t.createdAt),
    check('chk_owner_sub_kind', sql`${t.kind} IN ('letter', 'wish', 'gift', 'keepsake')`),
    check('chk_owner_sub_status', sql`${t.status} IN ('unread', 'accepted', 'archived')`),
    check('chk_owner_sub_msg_len', sql`char_length(${t.message}) BETWEEN 1 AND 1000`),
  ]
);

export const ownerSessions = pgTable(
  'owner_sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_owner_sessions_expires').on(t.expiresAt)]
);

export const legacyGiftCodes = pgTable(
  'legacy_gift_codes',
  {
    id: text('id').primaryKey(),
    codeHash: text('code_hash').notNull().unique(),
    codePreview: text('code_preview').notNull(),
    type: text('type').notNull(),
    recipientName: text('recipient_name').notNull(),
    giftName: text('gift_name').notNull(),
    giftDescription: text('gift_description').notNull(),
    giftColor: text('gift_color').notNull(),
    ribbonColor: text('ribbon_color').notNull(),
    letterText: text('letter_text').notNull(),
    singleUse: boolean('single_use').notNull().default(true),
    redeemed: boolean('redeemed').notNull().default(false),
    redeemedAt: timestamp('redeemed_at', { withTimezone: true }),
    redeemedBy: text('redeemed_by'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revoked: boolean('revoked').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_legacy_gift_codes_type').on(t.type),
    check('chk_legacy_code_type', sql`${t.type} IN ('santa', 'tree')`),
  ]
);

export const rateLimitEvents = pgTable(
  'rate_limit_events',
  {
    id: serial('id').primaryKey(),
    bucketKey: text('bucket_key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_rate_limit_bucket_time').on(t.bucketKey, t.createdAt)]
);

export const mailboxSendDedupes = pgTable(
  'mailbox_send_dedupes',
  {
    dedupeKey: text('dedupe_key').primaryKey(),
    payload: jsonb('payload').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_mailbox_dedupes_created').on(t.createdAt)]
);

// ---------------------------------------------------------------------------
// Drizzle Relations
// ---------------------------------------------------------------------------
export const evermoreAccountsRelations = relations(evermoreAccounts, ({ many }) => ({
  sessions: many(evermoreSessions),
  createdGifts: many(gifts),
  recipients: many(recipients),
  redemptions: many(redemptionHistory),
  collectionEntries: many(giftCollections),
  mailboxLetters: many(mailboxLetters),
  mailboxGifts: many(mailboxGifts),
}));

export const giftsRelations = relations(gifts, ({ one, many }) => ({
  creator: one(evermoreAccounts, {
    fields: [gifts.creatorHandle],
    references: [evermoreAccounts.handle],
  }),
  recipient: one(recipients, {
    fields: [gifts.recipientId],
    references: [recipients.id],
  }),
  items: many(giftItems),
  codes: many(giftCodes),
  redemptions: many(redemptionHistory),
  events: many(giftEvents),
  letters: many(letters),
  memories: many(memories),
  thankYouLetters: many(thankYouLetters),
}));

export const giftCodesRelations = relations(giftCodes, ({ one, many }) => ({
  gift: one(gifts, {
    fields: [giftCodes.giftId],
    references: [gifts.id],
  }),
  redemptions: many(redemptionHistory),
}));

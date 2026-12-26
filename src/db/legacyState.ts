import crypto from 'node:crypto';
import { and, desc, eq, gt, lt, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  legacyGiftCodes,
  mailboxGifts,
  mailboxLetters,
  mailboxSendDedupes,
  ownerSessions,
  ownerSubmissions,
  rateLimitEvents,
} from './schema.ts';
import { hashToken } from '../server/giftSanitizers';

const OWNER_SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const DEDUPE_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

// --- Distributed PostgreSQL Sliding-Window Rate Limiter ---
export async function checkRateLimitPg(
  bucketKey: string,
  maxRequests: number,
  windowMs = 60_000
): Promise<boolean> {
  const cutoff = new Date(Date.now() - windowMs);
  // Periodically prune expired rows (~5% of calls) so the table stays tiny without a cron job
  if (Math.random() < 0.05) {
    await db
      .delete(rateLimitEvents)
      .where(lt(rateLimitEvents.createdAt, new Date(Date.now() - 10 * 60_000)))
      .catch(() => {});
  }
  const countRows = await db
    .select({ cnt: sql<number>`count(*)::int` })
    .from(rateLimitEvents)
    .where(and(eq(rateLimitEvents.bucketKey, bucketKey), gt(rateLimitEvents.createdAt, cutoff)));
  const currentCount = countRows[0]?.cnt ?? 0;
  if (currentCount >= maxRequests) return true;
  await db.insert(rateLimitEvents).values({ bucketKey });
  return false;
}

// --- Owner Sessions (hashed tokens persisted in Cloud SQL) ---
export async function createOwnerSessionPg(): Promise<string> {
  await db.delete(ownerSessions).where(lt(ownerSessions.expiresAt, new Date())).catch(() => {});
  const token = crypto.randomBytes(24).toString('hex');
  await db.insert(ownerSessions).values({
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + OWNER_SESSION_TTL_MS),
  });
  return token;
}

export async function verifyOwnerSessionPg(token: string): Promise<boolean> {
  if (!token) return false;
  const rows = await db
    .select({ tokenHash: ownerSessions.tokenHash })
    .from(ownerSessions)
    .where(and(eq(ownerSessions.tokenHash, hashToken(token)), gt(ownerSessions.expiresAt, new Date())))
    .limit(1);
  return rows.length > 0;
}

// --- Owner Submissions (Private Post Office Mailbox) ---
export async function createOwnerSubmissionPg(entry: {
  id: string;
  senderName: string;
  anonymous: boolean;
  kind: 'letter' | 'wish' | 'gift' | 'keepsake';
  subject: string;
  message: string;
  itemName?: string;
}) {
  const [inserted] = await db
    .insert(ownerSubmissions)
    .values({
      id: entry.id,
      senderName: entry.senderName,
      anonymous: entry.anonymous,
      kind: entry.kind,
      subject: entry.subject,
      message: entry.message,
      itemName: entry.itemName ?? null,
      status: 'unread',
    })
    .returning();
  return inserted;
}

export async function listOwnerSubmissionsPg() {
  const rows = await db
    .select()
    .from(ownerSubmissions)
    .orderBy(desc(ownerSubmissions.createdAt));
  return rows.map((r) => ({
    id: r.id,
    senderName: r.senderName,
    anonymous: r.anonymous,
    kind: r.kind as 'letter' | 'wish' | 'gift' | 'keepsake',
    subject: r.subject,
    message: r.message,
    itemName: r.itemName ?? undefined,
    status: r.status as 'unread' | 'accepted' | 'archived',
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function updateOwnerSubmissionStatusPg(
  id: string,
  status: 'accepted' | 'archived' | 'delete'
): Promise<boolean> {
  if (status === 'delete') {
    const res = await db
      .delete(ownerSubmissions)
      .where(eq(ownerSubmissions.id, id))
      .returning({ id: ownerSubmissions.id });
    return res.length > 0;
  }
  const res = await db
    .update(ownerSubmissions)
    .set({ status, updatedAt: new Date() })
    .where(eq(ownerSubmissions.id, id))
    .returning({ id: ownerSubmissions.id });
  return res.length > 0;
}

// --- Legacy Santa / Tree Gift Codes ---
export async function listLegacyGiftCodesPg() {
  const rows = await db
    .select()
    .from(legacyGiftCodes)
    .orderBy(desc(legacyGiftCodes.createdAt));
  return rows.map((g) => ({
    id: g.id,
    codePreview: g.codePreview,
    type: g.type as 'santa' | 'tree',
    recipientName: g.recipientName,
    giftName: g.giftName,
    redeemed: g.redeemed,
    redeemedAt: g.redeemedAt?.toISOString(),
    expiresAt: g.expiresAt?.toISOString(),
    revoked: g.revoked,
  }));
}

export async function createLegacyGiftCodePg(entry: {
  id: string;
  codeHash: string;
  codePreview: string;
  type: 'santa' | 'tree';
  recipientName: string;
  giftName: string;
  giftDescription: string;
  giftColor: string;
  ribbonColor: string;
  letterText: string;
  singleUse: boolean;
}): Promise<{ conflict: boolean }> {
  const existing = await db
    .select({ id: legacyGiftCodes.id })
    .from(legacyGiftCodes)
    .where(and(eq(legacyGiftCodes.codeHash, entry.codeHash), eq(legacyGiftCodes.revoked, false)))
    .limit(1);
  if (existing.length > 0) return { conflict: true };
  await db.insert(legacyGiftCodes).values({
    id: entry.id,
    codeHash: entry.codeHash,
    codePreview: entry.codePreview,
    type: entry.type,
    recipientName: entry.recipientName,
    giftName: entry.giftName,
    giftDescription: entry.giftDescription,
    giftColor: entry.giftColor,
    ribbonColor: entry.ribbonColor,
    letterText: entry.letterText,
    singleUse: entry.singleUse,
  });
  return { conflict: false };
}

export async function redeemLegacyGiftCodePg(params: {
  codeHash: string;
  type?: 'santa' | 'tree';
  playerName: string;
}): Promise<
  | { status: 'not_found' | 'expired' | 'already_redeemed' }
  | {
      status: 'ok';
      delivery: {
        id: string;
        type: string;
        recipientName: string;
        giftName: string;
        giftDescription: string;
        giftColor: string;
        ribbonColor: string;
        letterText: string;
        acquiredAt: string;
      };
    }
> {
  return db.transaction(async (tx) => {
    const found = await tx
      .select()
      .from(legacyGiftCodes)
      .where(
        params.type
          ? and(eq(legacyGiftCodes.codeHash, params.codeHash), eq(legacyGiftCodes.type, params.type))
          : eq(legacyGiftCodes.codeHash, params.codeHash)
      )
      .for('update')
      .limit(1);
    const entry = found[0];
    if (!entry || entry.revoked) return { status: 'not_found' as const };
    if (entry.expiresAt && entry.expiresAt.getTime() < Date.now()) {
      return { status: 'expired' as const };
    }
    if (entry.singleUse && entry.redeemed) {
      return { status: 'already_redeemed' as const };
    }
    const now = new Date();
    await tx
      .update(legacyGiftCodes)
      .set({
        redeemed: true,
        redeemedAt: now,
        redeemedBy: params.playerName,
        updatedAt: now,
      })
      .where(eq(legacyGiftCodes.id, entry.id));
    return {
      status: 'ok' as const,
      delivery: {
        id: `gift_${crypto.randomUUID().slice(0, 8)}`,
        type: entry.type,
        recipientName: entry.recipientName,
        giftName: entry.giftName,
        giftDescription: entry.giftDescription,
        giftColor: entry.giftColor,
        ribbonColor: entry.ribbonColor,
        letterText: entry.letterText,
        acquiredAt: now.toISOString(),
      },
    };
  });
}

// --- Personal Post Office Mailbox (Reuses existing mailbox_letters & mailbox_gifts tables) ---
export async function seedWelcomeMailboxPg(handle: string, displayName: string): Promise<void> {
  await db.insert(mailboxLetters).values({
    id: `ltr_${crypto.randomUUID().slice(0, 10)}`,
    recipientHandle: handle,
    senderHandle: 'evermore_post',
    senderName: 'Evermore Royal Post',
    subject: `Welcome to Evermore, ${displayName}`,
    body: `Dearest ${displayName},\n\nWelcome to our little world of Christmas magic. Any personal letters or wrapped keepsakes addressed to @${handle} arrive privately right here inside your Victorian pillar postbox.\n\nWarm snow, bright lanterns, and happy holidays!\n— The Post Elf`,
    sealColor: '#9c1722',
    read: false,
  });
  await db.insert(mailboxGifts).values({
    id: `gft_${crypto.randomUUID().slice(0, 10)}`,
    recipientHandle: handle,
    senderHandle: 'santa',
    senderName: 'Santa Claus',
    giftTypeId: 'snow_globe',
    giftName: 'Brass Snow Globe Key',
    description:
      'A tiny antique brass key etched with a snowflake crest — a welcome keepsake from Evermore Square.',
    note: 'Keep this close beside your heart all winter long. — Santa',
    wrapColor: '#183b32',
    ribbonColor: '#d4a359',
    unwrapped: false,
  });
}

export async function getMailboxForUserPg(handle: string) {
  const [inboxLetters, inboxGifts, sentLetters, sentGifts] = await Promise.all([
    db
      .select()
      .from(mailboxLetters)
      .where(eq(mailboxLetters.recipientHandle, handle))
      .orderBy(desc(mailboxLetters.createdAt)),
    db
      .select()
      .from(mailboxGifts)
      .where(eq(mailboxGifts.recipientHandle, handle))
      .orderBy(desc(mailboxGifts.createdAt)),
    db
      .select()
      .from(mailboxLetters)
      .where(eq(mailboxLetters.senderHandle, handle))
      .orderBy(desc(mailboxLetters.createdAt)),
    db
      .select()
      .from(mailboxGifts)
      .where(eq(mailboxGifts.senderHandle, handle))
      .orderBy(desc(mailboxGifts.createdAt)),
  ]);
  return {
    letters: inboxLetters.map(({ recipientHandle: _r, ...l }) => ({
      ...l,
      createdAt: l.createdAt.toISOString(),
    })),
    gifts: inboxGifts.map(({ recipientHandle: _r, ...g }) => ({
      ...g,
      unwrappedAt: g.unwrappedAt?.toISOString(),
      createdAt: g.createdAt.toISOString(),
    })),
    sentLetters: sentLetters.map(({ senderHandle: _s, ...l }) => ({
      ...l,
      createdAt: l.createdAt.toISOString(),
    })),
    sentGifts: sentGifts.map(({ senderHandle: _s, ...g }) => ({
      ...g,
      unwrappedAt: g.unwrappedAt?.toISOString(),
      createdAt: g.createdAt.toISOString(),
    })),
  };
}

export async function getMailboxUnreadCountPg(handle: string): Promise<number> {
  const [ltrRows, gftRows] = await Promise.all([
    db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(mailboxLetters)
      .where(and(eq(mailboxLetters.recipientHandle, handle), eq(mailboxLetters.read, false))),
    db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(mailboxGifts)
      .where(and(eq(mailboxGifts.recipientHandle, handle), eq(mailboxGifts.unwrapped, false))),
  ]);
  return (ltrRows[0]?.cnt ?? 0) + (gftRows[0]?.cnt ?? 0);
}

export async function openMailboxLetterPg(handle: string, id: string) {
  const rows = await db
    .update(mailboxLetters)
    .set({ read: true })
    .where(and(eq(mailboxLetters.id, id), eq(mailboxLetters.recipientHandle, handle)))
    .returning();
  if (!rows[0]) return null;
  const { recipientHandle: _r, ...pub } = rows[0];
  return { ...pub, createdAt: pub.createdAt.toISOString() };
}

export async function unwrapMailboxGiftPg(handle: string, id: string) {
  return db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(mailboxGifts)
      .where(and(eq(mailboxGifts.id, id), eq(mailboxGifts.recipientHandle, handle)))
      .for('update')
      .limit(1);
    if (!existing[0]) return { status: 'not_found' as const };
    if (existing[0].unwrapped) return { status: 'already_claimed' as const };
    const now = new Date();
    const [updated] = await tx
      .update(mailboxGifts)
      .set({ unwrapped: true, unwrappedAt: now })
      .where(eq(mailboxGifts.id, id))
      .returning();
    const { recipientHandle: _r, ...pub } = updated;
    return {
      status: 'ok' as const,
      gift: {
        ...pub,
        unwrappedAt: pub.unwrappedAt?.toISOString(),
        createdAt: pub.createdAt.toISOString(),
      },
    };
  });
}

export async function sendMailboxLetterPg(entry: {
  id: string;
  recipientHandle: string;
  senderHandle: string;
  senderName: string;
  subject: string;
  body: string;
}) {
  await db.insert(mailboxLetters).values({
    ...entry,
    sealColor: '#9c1722',
    read: false,
  });
}

export async function sendMailboxGiftPg(entry: {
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
}) {
  await db.insert(mailboxGifts).values({
    ...entry,
    unwrapped: false,
  });
}

export async function getMailboxDedupePg(dedupeKey: string): Promise<Record<string, unknown> | null> {
  const rows = await db
    .select({ payload: mailboxSendDedupes.payload })
    .from(mailboxSendDedupes)
    .where(eq(mailboxSendDedupes.dedupeKey, dedupeKey))
    .limit(1);
  return rows[0] ? (rows[0].payload as Record<string, unknown>) : null;
}

export async function setMailboxDedupePg(dedupeKey: string, payload: Record<string, unknown>) {
  if (Math.random() < 0.05) {
    await db
      .delete(mailboxSendDedupes)
      .where(lt(mailboxSendDedupes.createdAt, new Date(Date.now() - DEDUPE_TTL_MS)))
      .catch(() => {});
  }
  await db
    .insert(mailboxSendDedupes)
    .values({ dedupeKey, payload })
    .onConflictDoNothing();
}

export async function deleteExpiredSessionsPg(): Promise<void> {
  await db
    .delete(ownerSessions)
    .where(or(lt(ownerSessions.expiresAt, new Date())))
    .catch(() => {});
}

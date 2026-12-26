import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { isDeprecatedLegacyPasscode, timingSafeEqualString } from './src/server/giftSanitizers';
import { StoreError } from './src/server/giftStorageAdapter';
import { resolveGiftStorage } from './src/server/storageFactory';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { getOrCreateUser } from './src/db/users.ts';
import {
  checkRateLimitPg,
  createLegacyGiftCodePg,
  createOwnerSessionPg,
  createOwnerSubmissionPg,
  getMailboxDedupePg,
  getMailboxForUserPg,
  getMailboxUnreadCountPg,
  listLegacyGiftCodesPg,
  listOwnerSubmissionsPg,
  openMailboxLetterPg,
  redeemLegacyGiftCodePg,
  seedWelcomeMailboxPg,
  sendMailboxGiftPg,
  sendMailboxLetterPg,
  setMailboxDedupePg,
  unwrapMailboxGiftPg,
  updateOwnerSubmissionStatusPg,
  verifyOwnerSessionPg,
} from './src/db/legacyState.ts';

const giftStorage = resolveGiftStorage();
const giftStore = giftStorage.localStore;
const usePgLegacy = giftStorage.provider === 'cloudsql';
if (giftStorage.startupWarning) {
  console.warn(`[EVERMORE] ${giftStorage.startupWarning}`);
}

const PORT = Number(process.env.PORT || 3000);
const OWNER_PASSCODE = (process.env.OWNER_ADMIN_PASSCODE || '').trim();
const hashCode = (raw: string) => crypto.createHash('sha256').update(raw.trim().toUpperCase()).digest('hex');

// --- Authoritative Server State (In-Memory Persistent Session Store) ---
interface StoredGiftCode {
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
  redeemed: boolean;
  redeemedAt?: string;
  redeemedBy?: string;
  expiresAt?: string;
  revoked: boolean;
}

interface StoredSubmission {
  id: string;
  senderName: string;
  anonymous: boolean;
  kind: 'letter' | 'wish' | 'gift' | 'keepsake';
  subject: string;
  message: string;
  itemName?: string;
  status: 'unread' | 'accepted' | 'archived';
  createdAt: string;
}

// Seeded example delivery codes (only hashes stored!)
const giftCodes: StoredGiftCode[] = [
  {
    id: 'seed_santa_1',
    codeHash: hashCode('SANTA-2026'),
    codePreview: 'SANTA-••••',
    type: 'santa',
    recipientName: 'Dear Guest',
    giftName: 'Gilded Alpine Music Box',
    giftDescription: 'An heirloom brass music box crafted in the North Wing of Evermore.',
    giftColor: '#7a222f',
    ribbonColor: '#c99d5a',
    letterText: 'Ho ho ho! May your lantern stay bright, your cocoa stay warm, and your heart stay at home in Evermore.',
    singleUse: false,
    redeemed: false,
    revoked: false,
  },
  {
    id: 'seed_tree_1',
    codeHash: hashCode('EVERMORE-TREE'),
    codePreview: 'EVERM-••••',
    type: 'tree',
    recipientName: 'Dear Guest',
    giftName: 'Antique Glass Star Ornament',
    giftDescription: 'A blown-glass heirloom ornament from beneath the Grand Christmas Tree.',
    giftColor: '#183b32',
    ribbonColor: '#e8c47a',
    letterText: 'A quiet keepsake tucked beneath the boughs for your winter collection.',
    singleUse: false,
    redeemed: false,
    revoked: false,
  },
];

// Private owner-only mailbox (NEVER sent via WebSocket or public APIs!)
const ownerSubmissions: StoredSubmission[] = [
  {
    id: 'sub_welcome_1',
    senderName: 'PostmasterPip',
    anonymous: false,
    kind: 'letter',
    subject: 'Welcome to the Secret Post Office',
    message: 'Your private mailbox is sealed with burgundy wax. Only the owner account may open letters and keepsakes placed here.',
    status: 'unread',
    createdAt: new Date().toISOString(),
  },
];

// Simple sliding-window rate limiters for auth, codes, and private mailbox actions
const rateBuckets = new Map<string, number[]>();
function isBucketRateLimited(key: string, maxRequests: number, windowMs = 60_000): boolean {
  const now = Date.now();
  const list = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= maxRequests) {
    rateBuckets.set(key, list);
    return true;
  }
  list.push(now);
  rateBuckets.set(key, list);
  return false;
}
async function isBucketRateLimitedAsync(key: string, maxRequests: number, windowMs = 60_000): Promise<boolean> {
  if (usePgLegacy) {
    try {
      return await checkRateLimitPg(key, maxRequests, windowMs);
    } catch (err) {
      console.error('[EVERMORE] Distributed rate limiter query failed; falling back to local limiter:', err);
    }
  }
  return isBucketRateLimited(key, maxRequests, windowMs);
}
function isRateLimited(ip: string): boolean {
  return isBucketRateLimited(`code:${ip}`, 10, 60_000);
}
async function isRateLimitedAsync(ip: string): Promise<boolean> {
  return isBucketRateLimitedAsync(`code:${ip}`, 10, 60_000);
}

// Mystery Gift Machine transparent probabilities across Small, Medium & Large gift boxes
export const MYSTERY_TIERS = {
  small: {
    size: 'small' as const,
    label: 'Small Gift Box',
    costSnowflakes: 3,
    items: [
      { tier: 'Little Surprise', probability: 0.55, name: 'Spiced Pine Candle', description: 'A tiny dipped beeswax candle scented with cedar and clove.', color: '#e6d8be', accent: '#c99d5a' },
      { tier: 'Little Surprise', probability: 0.30, name: 'Velvet Ribbon Bookmark', description: 'Burgundy silk ribbon tipped with an antique brass snowflake.', color: '#681d2a', accent: '#e8c47a' },
      { tier: 'Lovely Gift', probability: 0.15, name: 'Honeycomb Wax Seal', description: 'A crimson stamp embossed with the Evermore crest.', color: '#8f2232', accent: '#d4ad62' },
    ],
  },
  medium: {
    size: 'medium' as const,
    label: 'Medium Gift Box',
    costSnowflakes: 5,
    items: [
      { tier: 'Little Surprise', probability: 0.40, name: 'Evermore Tea Tin', description: 'Cinnamon-orange winter tea packed in embossed brass.', color: '#183b32', accent: '#e8c47a' },
      { tier: 'Lovely Gift', probability: 0.42, name: 'Silver Sleigh Bell', description: 'A sweet ringing bell polished at Toymaker’s Court.', color: '#c8d3e0', accent: '#8fa6bf' },
      { tier: 'Grand Surprise', probability: 0.18, name: 'Knit Alpine Scarf', description: 'Soft burgundy wool scarf woven by village artisans.', color: '#7a1f2d', accent: '#efe3cd' },
    ],
  },
  large: {
    size: 'large' as const,
    label: 'Large Gift Box',
    costSnowflakes: 8,
    items: [
      { tier: 'Lovely Gift', probability: 0.45, name: 'Porcelain Cocoa Set', description: 'Hand-painted winter mug and saucer trimmed in warm gold.', color: '#efe6d5', accent: '#c99d5a' },
      { tier: 'Grand Surprise', probability: 0.35, name: 'Heirloom Snow Globe Pin', description: 'A tiny enamelled lapel pin capturing Evermore under glass.', color: '#183b32', accent: '#e8a64c' },
      { tier: 'Heirloom', probability: 0.20, name: 'Gilded Star Music Box', description: 'A miniature wind-up box that chimes softly in the parlor.', color: '#681d2a', accent: '#f3d185' },
    ],
  },
};

// Owner session tokens (hashed in Cloud SQL when provider === 'cloudsql')
const ownerTokens = new Set<string>();
function extractBearerToken(req: express.Request): string {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}
async function verifyOwnerAuthAsync(req: express.Request): Promise<boolean> {
  const token = extractBearerToken(req);
  if (!token) return false;
  if (usePgLegacy) {
    try {
      return await verifyOwnerSessionPg(token);
    } catch {
      return false;
    }
  }
  return ownerTokens.has(token);
}

// --- Express App & APIs ---
const app = express();
if (process.env.K_SERVICE || process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}
app.use(express.json({ limit: '128kb' }));

app.get('/api/health', async (_req, res) => {
  const storage = await giftStorage.getHealth();
  res.status(storage.ok || giftStorage.mode === 'local_json' ? 200 : 503).json({
    ok: storage.ok,
    service: 'evermore',
    storage: {
      ...storage,
      provider: giftStorage.provider,
    },
    time: Date.now(),
  });
});

// Firebase Auth user sync (verifies Bearer ID token cryptographically, upserts into Cloud SQL users table)
app.post('/api/auth/firebase-sync', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const user = await getOrCreateUser(uid, email);
    return res.json({ ok: true, user });
  } catch (error) {
    console.error('Failed to sync Firebase user:', error);
    return res.status(500).json({ ok: false, error: 'Database query failed. Please try again later.' });
  }
});

// Transparent Mystery Gift odds (supports ?size=small|medium|large + full tiers list)
app.get('/api/machines/mystery/odds', (_req, res) => {
  res.json({
    costSnowflakes: MYSTERY_TIERS.small.costSnowflakes,
    items: MYSTERY_TIERS.medium.items.map(({ tier, probability, name }) => ({ tier, probability, name })),
    tiers: Object.values(MYSTERY_TIERS).map((t) => ({
      size: t.size,
      label: t.label,
      costSnowflakes: t.costSnowflakes,
      items: t.items.map(({ tier, probability, name }) => ({ tier, probability, name })),
    })),
  });
});

app.post('/api/machines/mystery', (req, res) => {
  const requested = req.body?.size;
  const sizeKey: 'small' | 'medium' | 'large' =
    requested === 'small' || requested === 'medium' || requested === 'large' ? requested : 'medium';
  const tierConfig = MYSTERY_TIERS[sizeKey];
  const r = Math.random();
  let acc = 0;
  let picked = tierConfig.items[0];
  for (const item of tierConfig.items) {
    acc += item.probability;
    if (r <= acc) {
      picked = item;
      break;
    }
  }
  const wrapColor = sizeKey === 'small' ? '#183b32' : sizeKey === 'large' ? '#681d2a' : '#263850';
  res.json({
    ok: true,
    costSnowflakes: tierConfig.costSnowflakes,
    reward: {
      id: `mystery_${crypto.randomUUID().slice(0, 8)}`,
      name: `${tierConfig.label}`,
      category: 'gift',
      giftSize: sizeKey,
      opened: false,
      tier: picked.tier,
      description: `An unopened ${sizeKey} mystery parcel from the Arcade. Open it in your satchel or give it to a villager!`,
      rewardName: picked.name,
      rewardDescription: picked.description,
      color: wrapColor,
      accent: picked.accent,
      ribbonColor: '#e8c47a',
      acquiredAt: new Date().toISOString(),
    },
  });
});

// Server-authoritative Santa & Tree gift code redemption
app.post('/api/gift/redeem', async (req, res) => {
  const ip = req.ip || 'local';
  if (await isRateLimitedAsync(ip)) {
    return res.status(429).json({ ok: false, message: 'Too many attempts. Please wait a moment before trying again.' });
  }

  const { code, type, playerName } = req.body as { code?: string; type?: 'santa' | 'tree'; playerName?: string };
  if (!code || typeof code !== 'string' || code.trim().length < 4) {
    return res.status(400).json({ ok: false, message: 'Please enter a valid delivery code.' });
  }

  const hashed = hashCode(code);
  const cleanType = type === 'santa' || type === 'tree' ? type : undefined;
  const cleanPlayer = typeof playerName === 'string' && playerName.trim() ? playerName.trim().slice(0, 32) : 'Guest';

  if (usePgLegacy) {
    try {
      const result = await redeemLegacyGiftCodePg({ codeHash: hashed, type: cleanType, playerName: cleanPlayer });
      if (result.status === 'not_found') {
        return res.status(404).json({ ok: false, message: 'That code could not be matched to a waiting parcel.' });
      }
      if (result.status === 'expired') {
        return res.status(410).json({ ok: false, message: 'This delivery code has expired.' });
      }
      if (result.status === 'ok') {
        return res.json({ ok: true, delivery: result.delivery });
      }
      return res.status(409).json({ ok: false, message: 'This delivery code has already been opened.' });
    } catch (err) {
      console.error('[EVERMORE] Legacy gift redemption failed:', err);
      return res.status(503).json({ ok: false, message: 'Database temporarily unavailable. Please try again.' });
    }
  }

  const entry = giftCodes.find((g) => g.codeHash === hashed && (!cleanType || g.type === cleanType));

  if (!entry || entry.revoked) {
    return res.status(404).json({ ok: false, message: 'That code could not be matched to a waiting parcel.' });
  }
  if (entry.expiresAt && new Date(entry.expiresAt).getTime() < Date.now()) {
    return res.status(410).json({ ok: false, message: 'This delivery code has expired.' });
  }
  if (entry.singleUse && entry.redeemed) {
    return res.status(409).json({ ok: false, message: 'This delivery code has already been opened.' });
  }

  entry.redeemed = true;
  entry.redeemedAt = new Date().toISOString();
  entry.redeemedBy = cleanPlayer;

  return res.json({
    ok: true,
    delivery: {
      id: `gift_${crypto.randomUUID().slice(0, 8)}`,
      type: entry.type,
      recipientName: entry.recipientName,
      giftName: entry.giftName,
      giftDescription: entry.giftDescription,
      giftColor: entry.giftColor,
      ribbonColor: entry.ribbonColor,
      letterText: entry.letterText,
      acquiredAt: entry.redeemedAt,
    },
  });
});

// Member -> Owner private submission (no readback of inbox!)
app.post('/api/post-office/submit', async (req, res) => {
  const ip = req.ip || 'local';
  if (await isBucketRateLimitedAsync(`post:${ip}`, 10, 60_000)) {
    return res.status(429).json({ ok: false, message: 'Too many sealed letters sent right now. Please pause a moment.' });
  }
  const { senderName, anonymous, kind, subject, message, itemName } = req.body as Partial<StoredSubmission>;
  if (!message || typeof message !== 'string' || message.trim().length < 2) {
    return res.status(400).json({ ok: false, message: 'Please write a short note before sealing your letter.' });
  }
  if (message.length > 1000) {
    return res.status(400).json({ ok: false, message: 'Letters must be 1,000 characters or fewer.' });
  }
  const cleanKind = ['letter', 'wish', 'gift', 'keepsake'].includes(String(kind)) ? (kind as StoredSubmission['kind']) : 'letter';
  const entry: StoredSubmission = {
    id: `sub_${crypto.randomUUID().slice(0, 8)}`,
    senderName: anonymous ? 'A Secret Admirer' : (typeof senderName === 'string' && senderName.trim() ? senderName.trim().slice(0, 32) : 'Village Guest'),
    anonymous: Boolean(anonymous),
    kind: cleanKind,
    subject: typeof subject === 'string' && subject.trim() ? subject.trim().slice(0, 80) : 'Winter Greeting',
    message: message.trim(),
    itemName: typeof itemName === 'string' && itemName.trim() ? itemName.trim().slice(0, 60) : undefined,
    status: 'unread',
    createdAt: new Date().toISOString(),
  };

  if (usePgLegacy) {
    try {
      await createOwnerSubmissionPg(entry);
      return res.json({
        ok: true,
        confirmationId: entry.id,
        message: 'Your parcel has been sealed and placed safely inside the owner’s private mailbox.',
      });
    } catch (err) {
      console.error('[EVERMORE] Post Office submission failed:', err);
      return res.status(503).json({ ok: false, message: 'Could not seal your letter right now. Please try again.' });
    }
  }

  ownerSubmissions.unshift(entry);
  return res.json({
    ok: true,
    confirmationId: entry.id,
    message: 'Your parcel has been sealed and placed safely inside the owner’s private mailbox.',
  });
});

// Owner Login
app.post('/api/owner/login', async (req, res) => {
  const ip = req.ip || 'local';
  if (await isBucketRateLimitedAsync(`owner:${ip}`, 8, 60_000)) {
    return res.status(429).json({ ok: false, message: 'Too many login attempts. Please wait a minute before trying again.' });
  }
  if (!OWNER_PASSCODE) {
    return res.status(503).json({ ok: false, message: 'Owner passcode is not configured on this server. Set OWNER_ADMIN_PASSCODE in the environment.' });
  }
  const { passcode } = req.body as { passcode?: string };
  if (typeof passcode !== 'string' || isDeprecatedLegacyPasscode(passcode) || !timingSafeEqualString(passcode.trim(), OWNER_PASSCODE)) {
    return res.status(401).json({ ok: false, message: 'Incorrect owner passcode.' });
  }
  if (usePgLegacy) {
    try {
      const token = await createOwnerSessionPg();
      return res.json({ ok: true, token });
    } catch (err) {
      console.error('[EVERMORE] Owner session persistence failed:', err);
      return res.status(503).json({ ok: false, message: 'Could not start owner session right now.' });
    }
  }
  const token = crypto.randomBytes(24).toString('hex');
  ownerTokens.add(token);
  return res.json({ ok: true, token });
});

// Owner-Only Private Inbox & Gift Code Management
app.get('/api/owner/inbox', async (req, res) => {
  if (!(await verifyOwnerAuthAsync(req))) {
    return res.status(403).json({ ok: false, message: 'Owner authorization required to view private mail.' });
  }
  if (usePgLegacy) {
    try {
      const [submissions, codes] = await Promise.all([listOwnerSubmissionsPg(), listLegacyGiftCodesPg()]);
      return res.json({ ok: true, submissions, codes });
    } catch (err) {
      console.error('[EVERMORE] Owner inbox query failed:', err);
      return res.status(503).json({ ok: false, message: 'Could not load owner inbox right now.' });
    }
  }
  return res.json({
    ok: true,
    submissions: ownerSubmissions,
    codes: giftCodes.map((g) => ({
      id: g.id,
      codePreview: g.codePreview,
      type: g.type,
      recipientName: g.recipientName,
      giftName: g.giftName,
      redeemed: g.redeemed,
      redeemedAt: g.redeemedAt,
      expiresAt: g.expiresAt,
      revoked: g.revoked,
    })),
  });
});

app.post('/api/owner/inbox/status', async (req, res) => {
  if (!(await verifyOwnerAuthAsync(req))) return res.status(403).json({ ok: false, message: 'Owner authorization required.' });
  const { id, status } = req.body as { id?: string; status?: 'accepted' | 'archived' | 'delete' };
  if (status !== 'accepted' && status !== 'archived' && status !== 'delete') {
    return res.status(400).json({ ok: false, message: 'Invalid status. Use accepted, archived, or delete.' });
  }
  if (!id || typeof id !== 'string') {
    return res.status(400).json({ ok: false, message: 'Submission ID is required.' });
  }
  if (usePgLegacy) {
    try {
      const found = await updateOwnerSubmissionStatusPg(id, status);
      if (!found) return res.status(404).json({ ok: false, message: 'Submission not found.' });
      return res.json({ ok: true });
    } catch (err) {
      console.error('[EVERMORE] Owner submission status update failed:', err);
      return res.status(503).json({ ok: false, message: 'Could not update submission status right now.' });
    }
  }
  const idx = ownerSubmissions.findIndex((s) => s.id === id);
  if (idx === -1) return res.status(404).json({ ok: false, message: 'Submission not found.' });
  if (status === 'delete') ownerSubmissions.splice(idx, 1);
  else ownerSubmissions[idx].status = status;
  return res.json({ ok: true });
});

app.post('/api/owner/codes', async (req, res) => {
  if (!(await verifyOwnerAuthAsync(req))) return res.status(403).json({ ok: false, message: 'Owner authorization required.' });
  const { code, type, recipientName, giftName, letterText, singleUse } = req.body as {
    code?: string;
    type?: 'santa' | 'tree';
    recipientName?: string;
    giftName?: string;
    letterText?: string;
    singleUse?: boolean;
  };
  if (!code || code.trim().length < 4 || !giftName || !giftName.trim()) {
    return res.status(400).json({ ok: false, message: 'Code (min 4 chars) and gift name are required.' });
  }
  const cleanCode = code.trim().toUpperCase();
  const codeHash = hashCode(cleanCode);
  const createdId = `code_${crypto.randomUUID().slice(0, 8)}`;
  const codePreview = `${cleanCode.slice(0, 4)}-••••`;
  const cleanType: 'santa' | 'tree' = type === 'tree' ? 'tree' : 'santa';

  if (usePgLegacy) {
    try {
      const result = await createLegacyGiftCodePg({
        id: createdId,
        codeHash,
        codePreview,
        type: cleanType,
        recipientName: recipientName?.trim() || 'Dear Guest',
        giftName: giftName.trim().slice(0, 60),
        giftDescription: 'A specially assigned Evermore delivery.',
        giftColor: cleanType === 'tree' ? '#183b32' : '#681d2a',
        ribbonColor: '#c99d5a',
        letterText: letterText?.trim() || 'With warmest wishes from Evermore.',
        singleUse: singleUse !== false,
      });
      if (result.conflict) {
        return res.status(409).json({ ok: false, message: 'An active delivery code with that value already exists.' });
      }
      return res.json({ ok: true, id: createdId, codePreview });
    } catch (err) {
      console.error('[EVERMORE] Owner legacy code creation failed:', err);
      return res.status(503).json({ ok: false, message: 'Could not create delivery code right now.' });
    }
  }

  if (giftCodes.some((g) => g.codeHash === codeHash && !g.revoked)) {
    return res.status(409).json({ ok: false, message: 'An active delivery code with that value already exists.' });
  }
  const created: StoredGiftCode = {
    id: createdId,
    codeHash,
    codePreview,
    type: cleanType,
    recipientName: recipientName?.trim() || 'Dear Guest',
    giftName: giftName.trim().slice(0, 60),
    giftDescription: 'A specially assigned Evermore delivery.',
    giftColor: cleanType === 'tree' ? '#183b32' : '#681d2a',
    ribbonColor: '#c99d5a',
    letterText: letterText?.trim() || 'With warmest wishes from Evermore.',
    singleUse: singleUse !== false,
    redeemed: false,
    revoked: false,
  };
  giftCodes.unshift(created);
  return res.json({ ok: true, id: created.id, codePreview: created.codePreview });
});

// --- Private Account-Isolated Personal Mailbox (In-memory store; resets on server restart) ---
interface MailboxAccount {
  handle: string; // normalized lowercase [a-z0-9_-]
  displayName: string;
  salt: string;
  passHashHex: string;
  createdAt: string;
}

interface MailboxGiftType {
  id: string;
  name: string;
  description: string;
  defaultWrapColor: string;
  ribbonColor: string;
}

const MAILBOX_GIFT_TYPES: MailboxGiftType[] = [
  {
    id: 'brass_star',
    name: 'Pocket Brass Star',
    description: 'A warm pocket-sized brass star charm stamped with the Evermore crest.',
    defaultWrapColor: '#7a1c2b',
    ribbonColor: '#d4a359',
  },
  {
    id: 'snow_globe',
    name: 'Miniature Snow Globe',
    description: 'A tiny blown-glass globe swirling gently with pearlescent snowfall.',
    defaultWrapColor: '#284266',
    ribbonColor: '#e8d09a',
  },
  {
    id: 'velvet_scarf',
    name: 'Crimson Velvet Scarf',
    description: 'A soft winter scarf woven with fine antique-gold stitching along each hem.',
    defaultWrapColor: '#681d2a',
    ribbonColor: '#c99d5a',
  },
  {
    id: 'music_box',
    name: 'Victorian Music Box',
    description: 'A lacquered walnut keepsake box that chimes a quiet winter lullaby.',
    defaultWrapColor: '#183b32',
    ribbonColor: '#d4a359',
  },
  {
    id: 'cocoa_tin',
    name: 'Sugarplum Cocoa Tin',
    description: 'A ribbon-tied tin of spiced hot cocoa and miniature vanilla marshmallows.',
    defaultWrapColor: '#8a622a',
    ribbonColor: '#f5ead4',
  },
  {
    id: 'silver_bell',
    name: 'Frostbell Sleigh Charm',
    description: 'A silvery sleigh bell engraved with holly leaves for good winter fortune.',
    defaultWrapColor: '#3a4a63',
    ribbonColor: '#e6c882',
  },
];

interface MailboxLetter {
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

interface MailboxGift {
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

const mailboxAccounts = new Map<string, MailboxAccount>();
const mailboxTokens = new Map<string, { handle: string; expiresAt: number }>();
const mailboxLetters: MailboxLetter[] = (giftStore ? giftStore.getMailboxLetters() : []) as MailboxLetter[];
const mailboxGifts: MailboxGift[] = (giftStore ? giftStore.getMailboxGifts() : []) as MailboxGift[];
const processedSendRequests = new Map<string, { at: number; payload: Record<string, unknown> }>();
const MAILBOX_TOKEN_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const MAX_SEND_CACHE = 500;

function normalizeHandle(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
}

function hashPassphrase(passphrase: string, salt: string): string {
  return crypto.scryptSync(passphrase, salt, 32).toString('hex');
}

function verifyPassphrase(passphrase: string, account: MailboxAccount): boolean {
  const actual = Buffer.from(hashPassphrase(passphrase, account.salt), 'hex');
  const expected = Buffer.from(account.passHashHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

async function getMailboxSessionAsync(req: express.Request): Promise<{ handle: string; displayName: string } | null> {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  try {
    const adapter = giftStorage.adapter;
    if (adapter) {
      const persisted = await adapter.getSession(token);
      if (persisted) return persisted;
    }
  } catch {
    // Fall through to null (never silently impersonate)
    return null;
  }
  const entry = mailboxTokens.get(token);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    mailboxTokens.delete(token);
    return null;
  }
  const acct = mailboxAccounts.get(entry.handle);
  if (!acct) return null;
  return { handle: acct.handle, displayName: acct.displayName };
}

function getMailboxSession(req: express.Request): { handle: string; displayName: string } | null {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (giftStore) {
    const persisted = giftStore.getSessionSync(token);
    if (persisted) return persisted;
  }
  const entry = mailboxTokens.get(token);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    mailboxTokens.delete(token);
    return null;
  }
  const acct = mailboxAccounts.get(entry.handle);
  if (!acct) return null;
  return { handle: acct.handle, displayName: acct.displayName };
}

function seedWelcomeMail(handle: string, displayName: string) {
  const now = new Date().toISOString();
  mailboxLetters.unshift({
    id: `ltr_${crypto.randomUUID().slice(0, 10)}`,
    recipientHandle: handle,
    senderHandle: 'evermore_post',
    senderName: 'Evermore Royal Post',
    subject: `Welcome to Evermore, ${displayName}`,
    body: `Dearest ${displayName},\n\nWelcome to our little world of Christmas magic. Any personal letters or wrapped keepsakes addressed to @${handle} arrive privately right here inside your Victorian pillar postbox.\n\nWarm snow, bright lanterns, and happy holidays!\n— The Post Elf`,
    sealColor: '#9c1722',
    read: false,
    createdAt: now,
  });
  mailboxGifts.unshift({
    id: `gft_${crypto.randomUUID().slice(0, 10)}`,
    recipientHandle: handle,
    senderHandle: 'santa',
    senderName: 'Santa Claus',
    giftTypeId: 'snow_globe',
    giftName: 'Brass Snow Globe Key',
    description: 'A tiny antique brass key etched with a snowflake crest — a welcome keepsake from Evermore Square.',
    note: 'Keep this close beside your heart all winter long. — Santa',
    wrapColor: '#183b32',
    ribbonColor: '#d4a359',
    unwrapped: false,
    createdAt: now,
  });
}

function sanitizeColor(raw: unknown, fallback: string): string {
  return typeof raw === 'string' && /^#[0-9a-f]{6}$/i.test(raw.trim()) ? raw.trim() : fallback;
}

function getUnreadCountFor(handle: string): number {
  const unreadLetters = mailboxLetters.filter((l) => l.recipientHandle === handle && !l.read).length;
  const unopenedGifts = mailboxGifts.filter((g) => g.recipientHandle === handle && !g.unwrapped).length;
  const pgCounts = giftStore ? giftStore.getUnreadCountsForSync(handle) : { unopenedIncoming: 0, unreadThankYou: 0 };
  return unreadLetters + unopenedGifts + pgCounts.unopenedIncoming + pgCounts.unreadThankYou;
}

async function getUnreadCountForAsync(handle: string): Promise<number> {
  if (usePgLegacy) {
    const [mboxCount, pgCounts] = await Promise.all([
      getMailboxUnreadCountPg(handle),
      giftStorage.adapter
        ? giftStorage.adapter.getUnreadCountsFor(handle)
        : Promise.resolve({ unopenedIncoming: 0, unreadThankYou: 0 }),
    ]);
    return mboxCount + pgCounts.unopenedIncoming + pgCounts.unreadThankYou;
  }
  return getUnreadCountFor(handle);
}

app.post('/api/mailbox/session', async (req, res) => {
  const ip = req.ip || 'local';
  if (await isBucketRateLimitedAsync(`mbox_auth:${ip}`, 15, 60_000)) {
    return res.status(429).json({ ok: false, message: 'Too many mailbox unlock attempts. Please wait a moment.' });
  }
  const body = (req.body ?? {}) as { handle?: unknown; displayName?: unknown; passphrase?: unknown };
  const rawHandle = typeof body.handle === 'string' ? body.handle : '';
  const displayName = typeof body.displayName === 'string' ? body.displayName : rawHandle;
  const passphrase = typeof body.passphrase === 'string' ? body.passphrase : '';

  try {
    const adapter = giftStorage.requireAdapter();
    let result: { created: boolean; token: string; account: { handle: string; displayName: string } };
    if (giftStore) {
      result = await giftStore.createOrSignInAccount({
        handle: rawHandle,
        displayName,
        passphrase,
        onNewAccount: (acct) => {
          seedWelcomeMail(acct.handle, acct.displayName);
        },
      });
      const stored = giftStore.getAccount(result.account.handle);
      if (stored) mailboxAccounts.set(stored.handle, stored);
    } else {
      result = await adapter.createOrSignInAccount({ handle: rawHandle, displayName, passphrase });
      if (result.created) {
        if (usePgLegacy) {
          await seedWelcomeMailboxPg(result.account.handle, result.account.displayName);
        } else {
          seedWelcomeMail(result.account.handle, result.account.displayName);
        }
      }
    }
    if (!usePgLegacy) {
      mailboxTokens.set(result.token, { handle: result.account.handle, expiresAt: Date.now() + MAILBOX_TOKEN_TTL_MS });
    }
    const unreadCount = await getUnreadCountForAsync(result.account.handle);
    return res.json({
      ok: true,
      created: result.created,
      token: result.token,
      account: result.account,
      unreadCount,
      creatorAuth: await adapter.getCreatorAuthStatus(result.account.handle),
    });
  } catch (err) {
    if (err instanceof StoreError) {
      return res.status(err.status).json({ ok: false, code: err.code, message: err.message });
    }
    return res.status(500).json({ ok: false, message: 'Could not unlock mailbox right now.' });
  }
});

app.get('/api/mailbox', async (req, res) => {
  const session = await getMailboxSessionAsync(req);
  if (!session) return res.status(401).json({ ok: false, message: 'Please unlock your personal mailbox first.' });

  if (usePgLegacy) {
    try {
      const [mbox, unreadCount] = await Promise.all([
        getMailboxForUserPg(session.handle),
        getUnreadCountForAsync(session.handle),
      ]);
      return res.json({
        ok: true,
        account: session,
        unreadCount,
        letters: mbox.letters,
        gifts: mbox.gifts,
        sentLetters: mbox.sentLetters,
        sentGifts: mbox.sentGifts,
        giftTypes: MAILBOX_GIFT_TYPES,
      });
    } catch (err) {
      console.error('[EVERMORE] Mailbox load failed:', err);
      return res.status(503).json({ ok: false, message: 'Could not load mailbox right now.' });
    }
  }

  const letters = mailboxLetters
    .filter((l) => l.recipientHandle === session.handle)
    .map(({ recipientHandle: _omit, ...pub }) => pub);
  const gifts = mailboxGifts
    .filter((g) => g.recipientHandle === session.handle)
    .map(({ recipientHandle: _omit, ...pub }) => pub);
  const sentLetters = mailboxLetters
    .filter((l) => l.senderHandle === session.handle)
    .map(({ senderHandle: _omit, ...pub }) => pub);
  const sentGifts = mailboxGifts
    .filter((g) => g.senderHandle === session.handle)
    .map(({ senderHandle: _omit, ...pub }) => pub);

  let extraUnread = 0;
  if (giftStorage.adapter) {
    try {
      const counts = await giftStorage.adapter.getUnreadCountsFor(session.handle);
      extraUnread = counts.unopenedIncoming + counts.unreadThankYou;
    } catch {
      extraUnread = 0;
    }
  }
  const unreadCount =
    letters.filter((l) => !l.read).length + gifts.filter((g) => !g.unwrapped).length + extraUnread;

  return res.json({
    ok: true,
    account: session,
    unreadCount,
    letters,
    gifts,
    sentLetters,
    sentGifts,
    giftTypes: MAILBOX_GIFT_TYPES,
  });
});

app.post('/api/mailbox/open', async (req, res) => {
  const session = await getMailboxSessionAsync(req);
  if (!session) return res.status(401).json({ ok: false, message: 'Please unlock your personal mailbox first.' });

  const body = (req.body ?? {}) as { kind?: unknown; id?: unknown };
  const kind = body.kind === 'gift' ? 'gift' : body.kind === 'letter' ? 'letter' : null;
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!kind || !id) return res.status(400).json({ ok: false, message: 'Invalid mail item.' });

  if (usePgLegacy) {
    try {
      if (kind === 'letter') {
        const letter = await openMailboxLetterPg(session.handle, id);
        if (!letter) return res.status(404).json({ ok: false, message: 'Letter not found in your mailbox.' });
        return res.json({ ok: true, letter, unreadCount: await getUnreadCountForAsync(session.handle) });
      }
      const result = await unwrapMailboxGiftPg(session.handle, id);
      if (result.status === 'not_found') return res.status(404).json({ ok: false, message: 'Gift not found in your mailbox.' });
      if (result.status === 'already_claimed') {
        return res.status(409).json({
          ok: false,
          alreadyClaimed: true,
          message: 'This gift has already been unwrapped and claimed.',
          unreadCount: await getUnreadCountForAsync(session.handle),
        });
      }
      return res.json({ ok: true, gift: result.gift, unreadCount: await getUnreadCountForAsync(session.handle) });
    } catch (err) {
      console.error('[EVERMORE] Mailbox open failed:', err);
      return res.status(503).json({ ok: false, message: 'Could not open mail item right now.' });
    }
  }

  if (kind === 'letter') {
    const item = mailboxLetters.find((l) => l.id === id && l.recipientHandle === session.handle);
    if (!item) return res.status(404).json({ ok: false, message: 'Letter not found in your mailbox.' });
    item.read = true;
    giftStore?.saveRawState();
    const { recipientHandle: _omit, ...pub } = item;
    return res.json({ ok: true, letter: pub, unreadCount: getUnreadCountFor(session.handle) });
  } else {
    const item = mailboxGifts.find((g) => g.id === id && g.recipientHandle === session.handle);
    if (!item) return res.status(404).json({ ok: false, message: 'Gift not found in your mailbox.' });
    if (item.unwrapped) {
      return res.status(409).json({
        ok: false,
        alreadyClaimed: true,
        message: 'This gift has already been unwrapped and claimed.',
        unreadCount: getUnreadCountFor(session.handle),
      });
    }
    item.unwrapped = true;
    item.unwrappedAt = new Date().toISOString();
    giftStore?.saveRawState();
    const { recipientHandle: _omit, ...pub } = item;
    return res.json({ ok: true, gift: pub, unreadCount: getUnreadCountFor(session.handle) });
  }
});

app.post('/api/mailbox/send', async (req, res) => {
  const session = await getMailboxSessionAsync(req);
  if (!session) return res.status(401).json({ ok: false, message: 'Please unlock your personal mailbox first.' });
  if (await isBucketRateLimitedAsync(`mbox_send:${session.handle}`, 20, 60_000)) {
    return res.status(429).json({ ok: false, message: 'You are sending mail very quickly. Please wait a moment.' });
  }

  const body = (req.body ?? {}) as {
    recipientHandle?: unknown;
    kind?: unknown;
    subject?: unknown;
    message?: unknown;
    giftTypeId?: unknown;
    giftName?: unknown;
    wrapColor?: unknown;
    ribbonColor?: unknown;
    clientRequestId?: unknown;
  };

  // Duplicate-submission protection scoped per authenticated sender handle
  const rawReqId = typeof body.clientRequestId === 'string' ? body.clientRequestId.trim().slice(0, 64) : '';
  const dedupeKey = rawReqId ? `${session.handle}:${rawReqId}` : '';
  if (dedupeKey) {
    if (usePgLegacy) {
      try {
        const cached = await getMailboxDedupePg(dedupeKey);
        if (cached) return res.json({ ...cached, duplicateIgnored: true });
      } catch {
        // continue gracefully
      }
    } else if (processedSendRequests.has(dedupeKey)) {
      const cached = processedSendRequests.get(dedupeKey)!;
      return res.json({ ...cached.payload, duplicateIgnored: true });
    }
  }

  const recipientHandle = typeof body.recipientHandle === 'string' ? normalizeHandle(body.recipientHandle) : '';
  const kind = body.kind === 'gift' ? 'gift' : 'letter';
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, 600) : '';

  if (recipientHandle.length < 2 || recipientHandle.length > 20) {
    return res.status(400).json({ ok: false, message: 'Enter a valid recipient handle (2–20 chars).' });
  }
  if (kind === 'gift' && recipientHandle === session.handle) {
    return res.status(400).json({ ok: false, message: 'Please pick a friend’s postbox handle to send a wrapped gift.' });
  }
  const existsInAdapter = giftStorage.adapter ? await giftStorage.adapter.accountExists(recipientHandle) : false;
  if (!mailboxAccounts.has(recipientHandle) && !existsInAdapter) {
    return res.status(404).json({
      ok: false,
      message: `No mailbox exists yet for @${recipientHandle}. Ask them to unlock their postbox first.`,
    });
  }
  if (!message) {
    return res.status(400).json({ ok: false, message: 'Write a short note before dropping it in the postbox.' });
  }

  const now = new Date().toISOString();
  let createdId = '';
  if (kind === 'gift') {
    const requestedTypeId = typeof body.giftTypeId === 'string' ? body.giftTypeId.trim() : '';
    let selectedType = MAILBOX_GIFT_TYPES[0];
    if (requestedTypeId) {
      const found = MAILBOX_GIFT_TYPES.find((t) => t.id === requestedTypeId);
      if (!found) {
        return res.status(400).json({ ok: false, message: 'Please choose a valid gift keepsake from the post office catalog.' });
      }
      selectedType = found;
    }
    const customName =
      typeof body.giftName === 'string' && body.giftName.trim()
        ? body.giftName.trim().slice(0, 48)
        : selectedType.name;
    createdId = `gft_${crypto.randomUUID().slice(0, 10)}`;
    const giftEntry = {
      id: createdId,
      recipientHandle,
      senderHandle: session.handle,
      senderName: session.displayName,
      giftTypeId: selectedType.id,
      giftName: customName,
      description: selectedType.description,
      note: message,
      wrapColor: sanitizeColor(body.wrapColor, selectedType.defaultWrapColor),
      ribbonColor: sanitizeColor(body.ribbonColor, selectedType.ribbonColor),
    };
    if (usePgLegacy) {
      await sendMailboxGiftPg(giftEntry);
    } else {
      mailboxGifts.unshift({ ...giftEntry, unwrapped: false, createdAt: now });
    }
  } else {
    const subject = typeof body.subject === 'string' && body.subject.trim()
      ? body.subject.trim().slice(0, 64)
      : `Holiday note from ${session.displayName}`;
    createdId = `ltr_${crypto.randomUUID().slice(0, 10)}`;
    const letterEntry = {
      id: createdId,
      recipientHandle,
      senderHandle: session.handle,
      senderName: session.displayName,
      subject,
      body: message,
    };
    if (usePgLegacy) {
      await sendMailboxLetterPg(letterEntry);
    } else {
      mailboxLetters.unshift({ ...letterEntry, sealColor: '#9c1722', read: false, createdAt: now });
    }
  }

  const payload = {
    ok: true,
    id: createdId,
    deliveredTo: recipientHandle,
    kind,
    recipientExists: true,
    unreadCount: await getUnreadCountForAsync(session.handle),
  };

  if (dedupeKey) {
    if (usePgLegacy) {
      await setMailboxDedupePg(dedupeKey, payload).catch(() => {});
    } else {
      if (processedSendRequests.size >= MAX_SEND_CACHE) {
        const oldestKey = processedSendRequests.keys().next().value;
        if (oldestKey) processedSendRequests.delete(oldestKey);
      }
      processedSendRequests.set(dedupeKey, { at: Date.now(), payload });
    }
  }

  giftStore?.saveRawState();
  return res.json(payload);
});

// --- Personalized Gifts & New Year Surprises API (Dual Storage: Supabase PostgreSQL / Local JSON) ---
function handleStoreErr(res: express.Response, err: unknown) {
  if (err instanceof StoreError) {
    return res.status(err.status).json({ ok: false, code: err.code, message: err.message });
  }
  return res.status(500).json({ ok: false, message: 'Something went wrong in the Gift Atelier. Please try again.' });
}

app.get('/api/gifts/session', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in with your Evermore handle first.' });
    const [creatorAuth, unread] = await Promise.all([
      adapter.getCreatorAuthStatus(session.handle),
      adapter.getUnreadCountsFor(session.handle),
    ]);
    return res.json({ ok: true, account: session, creatorAuth, unread, storageMode: adapter.mode });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/creator/unlock', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const ip = req.ip || 'local';
    if (await isBucketRateLimitedAsync(`creator_auth:${ip}`, 8, 60_000)) {
      return res.status(429).json({ ok: false, message: 'Too many creator unlock attempts. Please wait a minute.' });
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    await adapter.unlockCreatorWithPasscode(session.handle, passcode);
    return res.json({ ok: true, creatorAuth: await adapter.getCreatorAuthStatus(session.handle) });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/creator/claim', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    await adapter.claimFirstRunCreator(session.handle);
    return res.json({ ok: true, creatorAuth: await adapter.getCreatorAuthStatus(session.handle) });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.get('/api/gifts/creator/lookup', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    if (!(await adapter.isAuthorizedCreator(session.handle))) {
      return res.status(403).json({ ok: false, message: 'Authorized creator access required.' });
    }
    if (await isBucketRateLimitedAsync(`gift_lookup:${session.handle}`, 25, 60_000)) {
      return res.status(429).json({ ok: false, message: 'Too many lookups. Please pause briefly.' });
    }
    const handle = typeof req.query.handle === 'string' ? req.query.handle : '';
    return res.json({ ok: true, ...(await adapter.lookupRecipientByExactHandle(handle)) });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

// Creator Recipients CRUD
app.get('/api/gifts/creator/recipients', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    return res.json({ ok: true, recipients: await adapter.listRecipients(session) });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/creator/recipients', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const recipient = await adapter.upsertRecipient(session, req.body ?? {});
    return res.json({ ok: true, recipient });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.delete('/api/gifts/creator/recipients/:id', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    await adapter.deleteRecipient(session, req.params.id);
    return res.json({ ok: true });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

// Creator Gifts & Drafts
app.get('/api/gifts/creator/gifts', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    return res.json({ ok: true, ...(await adapter.listCreatorGifts(session)) });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/creator/drafts', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const gift = await adapter.upsertDraft(session, req.body ?? {});
    return res.json({ ok: true, gift });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.get('/api/gifts/creator/drafts/:id', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const gift = await adapter.getCreatorDraft(session, req.params.id);
    return res.json({ ok: true, gift });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.delete('/api/gifts/creator/drafts/:id', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    await adapter.deleteDraft(session, req.params.id);
    return res.json({ ok: true });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/creator/gifts/:id/publish', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const gift = await adapter.setGiftPublished(session, req.params.id, Boolean(req.body?.isPublished));
    return res.json({ ok: true, gift });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/creator/drafts/:id/finalize', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const result = await adapter.finalizeGift(session, req.params.id, {
      codeType: req.body?.codeType === 'SHARED' ? 'SHARED' : 'PRIVATE',
      usageLimit: typeof req.body?.usageLimit === 'number' ? req.body.usageLimit : null,
      expiresAt: typeof req.body?.expiresAt === 'string' ? req.body.expiresAt : null,
      intendedHandle: typeof req.body?.intendedHandle === 'string' ? req.body.intendedHandle : null,
      intendedRecipientId: typeof req.body?.intendedRecipientId === 'string' ? req.body.intendedRecipientId : null,
    });
    // Never log result.plaintextCode!
    return res.json({ ok: true, ...result });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/creator/gifts/:id/codes', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const result = await adapter.issueGiftCode(session, req.params.id, {
      codeType: req.body?.codeType === 'SHARED' ? 'SHARED' : 'PRIVATE',
      usageLimit: typeof req.body?.usageLimit === 'number' ? req.body.usageLimit : null,
      expiresAt: typeof req.body?.expiresAt === 'string' ? req.body.expiresAt : null,
      intendedHandle: typeof req.body?.intendedHandle === 'string' ? req.body.intendedHandle : null,
      intendedRecipientId: typeof req.body?.intendedRecipientId === 'string' ? req.body.intendedRecipientId : null,
    });
    // Never log result.plaintextCode!
    return res.json({ ok: true, ...result });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.get('/api/gifts/creator/codes', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const giftId = typeof req.query.giftId === 'string' ? req.query.giftId : undefined;
    return res.json({ ok: true, codes: await adapter.listGiftCodes(session, giftId) });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/creator/codes/:codeId/revoke', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const code = await adapter.revokeGiftCode(session, req.params.codeId);
    return res.json({ ok: true, code });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.get('/api/gifts/creator/redemptions', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const giftId = typeof req.query.giftId === 'string' ? req.query.giftId : undefined;
    return res.json({ ok: true, redemptions: await adapter.listRedemptionHistory(session, giftId) });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.get('/api/gifts/creator/export', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const payload = await adapter.exportCreatorRegistry(session);
    res.setHeader('Content-Disposition', 'attachment; filename="evermore-gift-registry.json"');
    return res.json({ ok: true, export: payload });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

// Letters & Memories CRUD (creator write, strictly isolated read)
app.get('/api/gifts/creator/letters', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    if (!(await adapter.isAuthorizedCreator(session.handle))) {
      return res.status(403).json({ ok: false, message: 'Authorized creator access required.' });
    }
    const giftId = typeof req.query.giftId === 'string' ? req.query.giftId : undefined;
    return res.json({ ok: true, letters: await adapter.listLettersForUser(session, giftId) });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/creator/letters', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const letter = await adapter.upsertLetter(session, req.body ?? {});
    return res.json({ ok: true, letter });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.delete('/api/gifts/creator/letters/:id', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    await adapter.deleteLetter(session, req.params.id);
    return res.json({ ok: true });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.get('/api/gifts/creator/memories', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    if (!(await adapter.isAuthorizedCreator(session.handle))) {
      return res.status(403).json({ ok: false, message: 'Authorized creator access required.' });
    }
    const giftId = typeof req.query.giftId === 'string' ? req.query.giftId : undefined;
    return res.json({ ok: true, memories: await adapter.listMemoriesForUser(session, giftId) });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/creator/memories', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const memory = await adapter.upsertMemory(session, req.body ?? {});
    return res.json({ ok: true, memory });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.delete('/api/gifts/creator/memories/:id', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    await adapter.deleteMemory(session, req.params.id);
    return res.json({ ok: true });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/creator/gifts/:id/mark-sent', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const gift = await adapter.confirmGiftSentExternally(session, req.params.id);
    return res.json({ ok: true, gift });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/creator/gifts/:id/regenerate-code', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const result = await adapter.regenerateGiftCode(session, req.params.id);
    // Never log result.plaintextCode!
    return res.json({ ok: true, ...result });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/creator/thank-you/:giftId/read', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const letter = await adapter.markThankYouRead(session, req.params.giftId);
    return res.json({ ok: true, letter });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/redeem/preview', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first to check a gift code.' });
    const ip = req.ip || 'local';
    if (
      (await isBucketRateLimitedAsync(`gift_redeem:${ip}`, 10, 60_000)) ||
      (await isBucketRateLimitedAsync(`gift_redeem_u:${session.handle}`, 10, 60_000))
    ) {
      return res.status(429).json({ ok: false, message: 'Too many code attempts. Please wait a moment before trying again.' });
    }
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const preview = await adapter.previewCodeForAccount(session, code);
    return res.json({ ok: true, preview });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/redeem', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first to redeem a gift.' });
    const ip = req.ip || 'local';
    if (
      (await isBucketRateLimitedAsync(`gift_redeem:${ip}`, 10, 60_000)) ||
      (await isBucketRateLimitedAsync(`gift_redeem_u:${session.handle}`, 10, 60_000))
    ) {
      return res.status(429).json({ ok: false, message: 'Too many code attempts. Please wait a moment before trying again.' });
    }
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const result = await adapter.redeemCode(session, code);
    return res.json({ ok: true, ...result });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.get('/api/gifts/incoming', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    return res.json({ ok: true, ...(await adapter.listIncomingGifts(session)) });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.get('/api/gifts/my-letters', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    return res.json({ ok: true, letters: await adapter.listLettersForUser(session) });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.get('/api/gifts/:id/letters', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    await adapter.getGiftByIdForUser(session, req.params.id);
    return res.json({ ok: true, letters: await adapter.listLettersForUser(session, req.params.id) });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.get('/api/gifts/:id/memories', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    await adapter.getGiftByIdForUser(session, req.params.id);
    return res.json({ ok: true, memories: await adapter.listMemoriesForUser(session, req.params.id) });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.get('/api/gifts/:id', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const gift = await adapter.getGiftByIdForUser(session, req.params.id);
    return res.json({ ok: true, gift });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/:id/open', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const gift = await adapter.openReceivedGift(session, req.params.id);
    return res.json({ ok: true, gift });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/:id/reaction', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const gift = await adapter.setGiftReaction(session, req.params.id, req.body?.reaction);
    return res.json({ ok: true, gift });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/:id/keep', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const result = await adapter.keepGiftInCollection(session, req.params.id);
    return res.json({ ok: true, ...result });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

app.post('/api/gifts/:id/thank-you', async (req, res) => {
  try {
    const adapter = giftStorage.requireAdapter();
    const session = await getMailboxSessionAsync(req);
    if (!session) return res.status(401).json({ ok: false, message: 'Please sign in first.' });
    const result = await adapter.submitThankYouLetter(session, req.params.id, req.body ?? {});
    return res.json({ ok: true, ...result });
  } catch (err) {
    return handleStoreErr(res, err);
  }
});

// --- Real WebSocket Multiplayer Rooms (No private data ever enters room state!) ---
interface LiveClient {
  id: string;
  ws: WebSocket;
  room: string;
  publicState: Record<string, unknown>;
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const rooms = new Map<string, Map<string, LiveClient>>();

const ROOM_CAPACITY = 16;

function broadcastRoom(roomId: string, payload: unknown, exceptId?: string) {
  const room = rooms.get(roomId);
  if (!room) return;
  const serialized = JSON.stringify(payload);
  for (const [id, client] of room.entries()) {
    if (id === exceptId) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(serialized);
    }
  }
}

function removeClientFromRoom(client: LiveClient) {
  const room = rooms.get(client.room);
  if (!room) return;
  room.delete(client.id);
  broadcastRoom(client.room, { type: 'player:leave', id: client.id });
  if (room.size === 0) rooms.delete(client.room);
}

wss.on('connection', (ws) => {
  const id = `pl_${crypto.randomUUID().slice(0, 8)}`;
  let current: LiveClient = {
    id,
    ws,
    room: 'village-1',
    publicState: {},
  };

  ws.send(JSON.stringify({ type: 'welcome', id }));

  ws.on('message', (buf) => {
    try {
      const msg = JSON.parse(buf.toString()) as { type: string; room?: string; state?: Record<string, unknown>; text?: string };
      if (msg.type === 'join') {
        removeClientFromRoom(current);
        let targetRoom = typeof msg.room === 'string' && /^[a-z0-9-]{2,28}$/i.test(msg.room) ? msg.room : 'village-1';
        const existing = rooms.get(targetRoom);
        if (existing && existing.size >= ROOM_CAPACITY) {
          targetRoom = `${targetRoom}-overflow`;
        }
        current.room = targetRoom;
        if (!rooms.has(targetRoom)) rooms.set(targetRoom, new Map());
        const roomMap = rooms.get(targetRoom)!;
        roomMap.set(id, current);
        const others = Array.from(roomMap.values())
          .filter((c) => c.id !== id && Object.keys(c.publicState).length > 0)
          .map((c) => ({ id: c.id, ...c.publicState }));
        ws.send(JSON.stringify({ type: 'room:init', room: targetRoom, players: others, count: roomMap.size }));
        return;
      }

      if (msg.type === 'state' && msg.state) {
        // Strictly whitelist public transform/avatar fields — NEVER private mail/codes!
        const s = msg.state;
        const clean = {
          id,
          name: String(s.name || 'Guest').slice(0, 24),
          room: current.room,
          x: Number(s.x) || 0,
          y: Number(s.y) || 0,
          z: Number(s.z) || 0,
          yaw: Number(s.yaw) || 0,
          speed: Number(s.speed) || 0,
          isGrounded: Boolean(s.isGrounded),
          isSeated: Boolean(s.isSeated),
          cameraMode: s.cameraMode === 'FPP' ? 'FPP' : 'TPP',
          heldItemType: s.heldItemType || null,
          heldItemColor: typeof s.heldItemColor === 'string' ? s.heldItemColor : undefined,
          appearance: s.appearance,
          updatedAt: Date.now(),
        };
        current.publicState = clean;
        broadcastRoom(current.room, { type: 'player:update', player: clean }, id);
        return;
      }

      if (msg.type === 'chat' && typeof msg.text === 'string' && msg.text.trim()) {
        const cleanText = msg.text.trim().slice(0, 180);
        const sender = String((current.publicState as { name?: string }).name || 'Guest');
        broadcastRoom(current.room, {
          type: 'chat:message',
          id: crypto.randomUUID().slice(0, 8),
          sender,
          text: cleanText,
          at: Date.now(),
        });
      }
    } catch {
      // Ignore malformed client frames
    }
  });

  ws.on('close', () => {
    removeClientFromRoom(current);
  });
});

// Mount Vite in dev or serve built static files in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`EVERMORE server running at http://localhost:${PORT} (gift storage: ${giftStorage.mode}/${giftStorage.provider})`);
  });

  const shutdown = (signal: string) => {
    console.log(`[EVERMORE] Received ${signal}; shutting down gracefully...`);
    wss.close();
    server.close(async () => {
      try {
        await giftStorage.adapter?.close();
      } catch {
        // ignore close error
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer();

import crypto from 'node:crypto';
import {
  BOW_STYLES,
  BOX_STYLES,
  BowStyleId,
  BoxStyleId,
  CARD_STYLES,
  CardStyleId,
  createDefaultContentPackage,
  createDefaultGreetingConfig,
  createDefaultItemConfig,
  createDefaultPackagingConfig,
  DELIVERY_PRESENTATIONS,
  DeliveryPresentationId,
  formatGiftCodeForDisplay,
  getCatalogItem,
  GIFT_CATALOG,
  GiftContentPackage,
  GiftGreetingConfig,
  GiftItemConfig,
  GiftItemTypeId,
  GiftPackagingConfig,
  normalizeGiftCodeInput,
  PAPER_PATTERNS,
  PaperPatternId,
  sanitizeHexColor,
  WAX_SEAL_STYLES,
  WaxSealId,
  WRAP_ADDONS,
  WrapAddonId,
} from '../game/personalizedGifts';

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 chars => 80 bits entropy for 16 chars

export function normalizeHandle(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
}

export function hashPassphrase(passphrase: string, salt: string): string {
  return crypto.scryptSync(passphrase, salt, 32).toString('hex');
}

export function verifyPassphraseHash(passphrase: string, salt: string, passHashHex: string): boolean {
  const actual = Buffer.from(hashPassphrase(passphrase, salt), 'hex');
  const expected = Buffer.from(passHashHex, 'hex');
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
    // 256 is an exact multiple of 32 => zero modulo bias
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

// SHA-256 digest of the deprecated legacy owner passcode (never stored in plaintext)
const DEPRECATED_PASSCODE_SHA256 =
  '219b51e4e3552795d18d68c86fd8dec27d6ce93195104c9b441a4e158cafd54a';

export function isDeprecatedLegacyPasscode(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;
  const candidateDigest = crypto.createHash('sha256').update(trimmed).digest('hex');
  return timingSafeEqualString(candidateDigest, DEPRECATED_PASSCODE_SHA256);
}

export function clampStr(raw: unknown, maxLen: number, preserveNewlines = false): string {
  if (typeof raw !== 'string') return '';
  let s = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!preserveNewlines) s = s.replace(/\s+/g, ' ');
  return s.trim().slice(0, maxLen);
}

export function sanitizeItemConfig(raw: unknown): GiftItemConfig {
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

export function sanitizePackagingConfig(raw: unknown): GiftPackagingConfig {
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

export function sanitizeGreetingConfig(raw: unknown): GiftGreetingConfig {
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

export function sanitizeDelivery(raw: unknown): DeliveryPresentationId {
  return DELIVERY_PRESENTATIONS.some((d) => d.id === raw)
    ? (raw as DeliveryPresentationId)
    : 'postman';
}

export function sanitizeSafeMediaUrl(raw: unknown): string {
  const s = clampStr(raw, 500, false);
  if (!s) return '';
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function sanitizeContentPackage(raw: unknown, item: GiftItemConfig, itemName: string): GiftContentPackage {
  const def = createDefaultContentPackage({
    catalogId: item.catalogId,
    itemName,
  });
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<GiftContentPackage>;
  const validThemes = ['burgundy_gold', 'evergreen_cream', 'starlight_blue', 'hearth_ivory'] as const;
  const theme = r.visualIdentity && validThemes.includes(r.visualIdentity.theme as any)
    ? r.visualIdentity.theme
    : def.visualIdentity.theme;

  return {
    schemaVersion: 1,
    presentationTitle: clampStr(r.presentationTitle, 90, false) || def.presentationTitle,
    visualIdentity: {
      theme,
      accentColor: sanitizeHexColor(r.visualIdentity?.accentColor, def.visualIdentity.accentColor),
      backdropColor: sanitizeHexColor(r.visualIdentity?.backdropColor, def.visualIdentity.backdropColor),
    },
    objects: Array.isArray(r.objects) && r.objects.length > 0
      ? r.objects.slice(0, 12).map((o, i) => ({
          id: clampStr(o?.id, 40, false) || `obj_${i + 1}`,
          catalogId: GIFT_CATALOG.some((c) => c.id === o?.catalogId) ? o.catalogId : item.catalogId,
          title: clampStr(o?.title, 80, false) || itemName,
          description: clampStr(o?.description, 320, false),
          positionSlot: clampStr(o?.positionSlot, 32, false) || 'center_table',
        }))
      : def.objects,
    letters: Array.isArray(r.letters)
      ? r.letters.slice(0, 10).map((l, i) => ({
          id: clampStr(l?.id, 40, false) || `cltr_${i + 1}`,
          title: clampStr(l?.title, 80, false) || 'A Note for You',
          body: clampStr(l?.body, 2000, true),
          cardStyle: CARD_STYLES.some((c) => c.id === l?.cardStyle) ? l.cardStyle : 'classic_letter',
          inkColor: sanitizeHexColor(l?.inkColor, '#2c1914'),
        }))
      : [],
    memories: Array.isArray(r.memories)
      ? r.memories.slice(0, 12).map((m, i) => ({
          id: clampStr(m?.id, 40, false) || `cmem_${i + 1}`,
          title: clampStr(m?.title, 80, false) || 'Winter Memory',
          caption: clampStr(m?.caption, 600, true),
          dateLabel: clampStr(m?.dateLabel, 32, false),
          mediaUrl: sanitizeSafeMediaUrl(m?.mediaUrl),
        }))
      : [],
    newYearWishes: Array.isArray(r.newYearWishes)
      ? r.newYearWishes
          .slice(0, 10)
          .map((w) => clampStr(w, 280, false))
          .filter(Boolean)
      : def.newYearWishes,
    hiddenInteractions: Array.isArray(r.hiddenInteractions)
      ? r.hiddenInteractions.slice(0, 8).map((hi, i) => ({
          id: clampStr(hi?.id, 40, false) || `hint_${i + 1}`,
          trigger: clampStr(hi?.trigger, 40, false) || 'tap_seal',
          label: clampStr(hi?.label, 60, false) || 'Hidden Keepsake Note',
          revealText: clampStr(hi?.revealText, 300, true),
        }))
      : [],
    audioRef: clampStr(r.audioRef, 80, false) || null,
    animationRef: clampStr(r.animationRef, 80, false) || def.animationRef,
    unboxingSequence:
      Array.isArray(r.unboxingSequence) && r.unboxingSequence.length > 0
        ? r.unboxingSequence.slice(0, 8).map((s) => clampStr(s, 32, false)).filter(Boolean)
        : def.unboxingSequence,
  };
}

export function sanitizeCardStyle(raw: unknown): CardStyleId {
  return CARD_STYLES.some((c) => c.id === raw) ? (raw as CardStyleId) : 'classic_letter';
}

export function sanitizeOptionalIsoDate(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw !== 'string') return null;
  const d = new Date(raw.trim());
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

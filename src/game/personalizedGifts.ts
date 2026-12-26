export type GiftCategoryId =
  | 'keepsakes'
  | 'cozy'
  | 'cute'
  | 'decorative'
  | 'magical'
  | 'stationery';

export type GiftItemTypeId =
  | 'snow_globe'
  | 'ceramic_mug'
  | 'plush_bear'
  | 'tree_ornament'
  | 'music_box'
  | 'stationery_set'
  | 'mini_lantern';

export type BoxStyleId = 'classic' | 'velvet' | 'wooden' | 'heart' | 'star';
export type PaperPatternId = 'solid' | 'stripes' | 'snowflakes' | 'tartan' | 'stars';
export type BowStyleId = 'classic' | 'double' | 'rosette';
export type WrapAddonId = 'none' | 'pine_sprig' | 'holly' | 'tiny_bell' | 'star_charm' | 'gift_tag';
export type WaxSealId = 'evermore_star' | 'holly_wreath' | 'snowflake' | 'crown';
export type CardStyleId = 'classic_letter' | 'cute_note' | 'vintage_postcard' | 'elegant_holiday';
export type DeliveryPresentationId = 'postman' | 'express' | 'santa_sleigh';

export type GiftLifecycleStatus =
  | 'preparing'
  | 'ready'
  | 'sent'
  | 'delivered'
  | 'opened'
  | 'kept';

export type GiftReactionId = 'aww' | 'love' | 'so_cute';

export interface ColorOption {
  id: string;
  label: string;
  hex: string;
}

export interface GiftCatalogItem {
  id: GiftItemTypeId;
  category: GiftCategoryId;
  name: string;
  subtitle: string;
  description: string;
  supportsEngraving: boolean;
  supportsPattern: boolean;
  patterns: Array<{ id: string; label: string }>;
  accessories: Array<{ id: string; label: string }>;
  defaultPrimaryColor: string;
  defaultAccentColor: string;
  defaultSecondaryColor: string;
  primaryPalette: ColorOption[];
  accentPalette: ColorOption[];
  secondaryPalette: ColorOption[];
  defaultPattern: string;
  defaultAccessory: string;
  displayable: boolean;
}

export interface GiftItemConfig {
  catalogId: GiftItemTypeId;
  primaryColor: string;
  accentColor: string;
  secondaryColor: string;
  pattern: string;
  accessory: string;
  engraving: string;
  includeMiniCard: boolean;
  bundleAddon: 'none' | 'hot_cocoa_sachet' | 'pine_candle' | 'cinnamon_charm';
}

export interface GiftPackagingConfig {
  boxStyle: BoxStyleId;
  paperColor: string;
  paperPattern: PaperPatternId;
  ribbonColor: string;
  bowStyle: BowStyleId;
  addon: WrapAddonId;
  waxSeal: WaxSealId;
  waxSealColor: string;
  tagText: string;
}

export interface GiftGreetingConfig {
  cardStyle: CardStyleId;
  recipientLabel: string;
  yearLabel: string;
  headline: string;
  message: string;
  inkColor: string;
  accentColor: string;
  signature: string;
}

export interface GiftEventRecord {
  id: string;
  giftId: string;
  event:
    | 'draft_created'
    | 'draft_updated'
    | 'finalized'
    | 'code_regenerated'
    | 'sent_confirmed'
    | 'delivered'
    | 'opened'
    | 'kept'
    | 'reaction'
    | 'thank_you_sent';
  at: string;
  actorHandle?: string;
  note?: string;
}

export interface GiftThankYouRecord {
  id: string;
  giftId: string;
  fromHandle: string;
  fromDisplayName: string;
  toHandle: string;
  message: string;
  cardStyle: CardStyleId;
  inkColor: string;
  createdAt: string;
  updatedAt: string;
  readByCreator: boolean;
}

export type GiftCodeType = 'PRIVATE' | 'SHARED';
export type GiftCodeStatus = 'active' | 'revoked';

export interface GiftContentObjectRef {
  id: string;
  catalogId?: GiftItemTypeId;
  title: string;
  description: string;
  positionSlot?: string;
}

export interface GiftContentLetterRef {
  id: string;
  title: string;
  body: string;
  cardStyle?: CardStyleId;
  inkColor?: string;
}

export interface GiftContentMemoryRef {
  id: string;
  title: string;
  caption: string;
  dateLabel?: string;
  mediaUrl?: string;
}

export interface GiftContentInteractionRef {
  id: string;
  trigger: string;
  label: string;
  revealText: string;
}

export interface GiftContentPackage {
  schemaVersion: 1;
  presentationTitle: string;
  visualIdentity: {
    theme: 'burgundy_gold' | 'evergreen_cream' | 'starlight_blue' | 'hearth_ivory';
    accentColor: string;
    backdropColor: string;
  };
  objects: GiftContentObjectRef[];
  letters: GiftContentLetterRef[];
  memories: GiftContentMemoryRef[];
  newYearWishes: string[];
  hiddenInteractions: GiftContentInteractionRef[];
  audioRef: string | null;
  animationRef: string | null;
  unboxingSequence: string[];
}

export interface GiftRecipientProfile {
  id: string;
  creatorHandle: string;
  accountHandle: string | null;
  displayName: string;
  relationship: string;
  privateNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface GiftCodeSummary {
  id: string;
  giftId: string;
  codeType: GiftCodeType;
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

export interface RedemptionHistoryEntry {
  id: string;
  giftCodeId: string;
  giftId: string;
  accountHandle: string;
  codeType: GiftCodeType;
  redeemedAt: string;
}

export interface GiftLetterEntry {
  id: string;
  giftId: string | null;
  ownerHandle: string;
  recipientHandle: string | null;
  title: string;
  body: string;
  cardStyle: CardStyleId;
  inkColor: string;
  isPrivate: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GiftMemoryEntry {
  id: string;
  giftId: string | null;
  ownerHandle: string;
  recipientHandle: string | null;
  title: string;
  caption: string;
  memoryDate: string;
  mediaUrl: string;
  isPrivate: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GiftPublicSnapshot {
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
  hasActiveCode: boolean;
  codePreview: string | null;
  codes?: GiftCodeSummary[];
  redemptions?: RedemptionHistoryEntry[];
  createdAt: string;
  updatedAt: string;
  finalizedAt: string | null;
  sentConfirmedAt: string | null;
  redeemedAt: string | null;
  deliveredAt: string | null;
  openedAt: string | null;
  keptAt: string | null;
  events: GiftEventRecord[];
  thankYou: GiftThankYouRecord | null;
}

export interface GiftCollectionEntry {
  id: string;
  giftId: string;
  recipientHandle: string;
  senderHandle: string;
  senderDisplayName: string;
  itemName: string;
  item: GiftItemConfig;
  packaging: GiftPackagingConfig;
  greeting: GiftGreetingConfig;
  contentPackage?: GiftContentPackage;
  delivery: DeliveryPresentationId;
  reaction: GiftReactionId | null;
  keptAt: string;
  deliveredAt: string | null;
  openedAt: string | null;
  displaySlot: string | null;
}

export const GIFT_CATEGORIES: Array<{ id: GiftCategoryId; label: string }> = [
  { id: 'keepsakes', label: 'Keepsakes' },
  { id: 'cozy', label: 'Cozy' },
  { id: 'cute', label: 'Cute' },
  { id: 'decorative', label: 'Decorative' },
  { id: 'magical', label: 'Magical' },
  { id: 'stationery', label: 'Stationery' },
];

export const GIFT_CATALOG: GiftCatalogItem[] = [
  {
    id: 'snow_globe',
    category: 'keepsakes',
    name: 'Miniature Snow Globe',
    subtitle: 'Hand-blown glass & swirling snow',
    description: 'A glowing keepsake dome cradling a frosted evergreen chalet on a turned wood-and-brass plinth.',
    supportsEngraving: true,
    supportsPattern: true,
    patterns: [
      { id: 'classic_village', label: 'Alpine Cottage' },
      { id: 'twin_pines', label: 'Snowy Pines' },
      { id: 'golden_star', label: 'Starlit Tree' },
    ],
    accessories: [
      { id: 'brass_plaque', label: 'Brass Plaque' },
      { id: 'velvet_rim', label: 'Velvet Base Rim' },
      { id: 'star_topper', label: 'Tiny Gold Star' },
    ],
    defaultPrimaryColor: '#5c1826',
    defaultAccentColor: '#d4a359',
    defaultSecondaryColor: '#e8eff7',
    primaryPalette: [
      { id: 'burgundy', label: 'Burgundy Walnut', hex: '#5c1826' },
      { id: 'evergreen', label: 'Forest Green', hex: '#183b32' },
      { id: 'walnut', label: 'Dark Walnut', hex: '#3d251d' },
      { id: 'midnight', label: 'Midnight Blue', hex: '#1e304c' },
    ],
    accentPalette: [
      { id: 'gold', label: 'Antique Brass', hex: '#d4a359' },
      { id: 'champagne', label: 'Champagne', hex: '#ebd29b' },
      { id: 'silver', label: 'Silver Frost', hex: '#c8d4e0' },
    ],
    secondaryPalette: [
      { id: 'snow', label: 'Pearl Snow', hex: '#e8eff7' },
      { id: 'gold_flitter', label: 'Warm Starlight', hex: '#f7e5b2' },
      { id: 'ice', label: 'Glacier Mist', hex: '#cde2f2' },
    ],
    defaultPattern: 'classic_village',
    defaultAccessory: 'brass_plaque',
    displayable: true,
  },
  {
    id: 'ceramic_mug',
    category: 'cozy',
    name: 'Winter Ceramic Mug',
    subtitle: 'Hand-glazed cocoa cup & saucer',
    description: 'A comforting stoneware mug trimmed in warm gold, piled with marshmallow cocoa and a cinnamon swirl.',
    supportsEngraving: true,
    supportsPattern: true,
    patterns: [
      { id: 'snowflakes', label: 'Snowflakes' },
      { id: 'gold_band', label: 'Gold Rim Band' },
      { id: 'holly_sprigs', label: 'Holly Sprigs' },
    ],
    accessories: [
      { id: 'marshmallows', label: 'Cocoa & Marshmallows' },
      { id: 'cinnamon_stick', label: 'Cinnamon Stick' },
      { id: 'saucer', label: 'Matching Saucer' },
    ],
    defaultPrimaryColor: '#f2e8d6',
    defaultAccentColor: '#8d2232',
    defaultSecondaryColor: '#c99d5a',
    primaryPalette: [
      { id: 'ivory', label: 'Warm Ivory', hex: '#f2e8d6' },
      { id: 'burgundy', label: 'Mulled Wine', hex: '#6e1e2b' },
      { id: 'pine', label: 'Alpine Pine', hex: '#1e463a' },
      { id: 'blue', label: 'Winter Porcelain', hex: '#2f4562' },
    ],
    accentPalette: [
      { id: 'crimson', label: 'Holly Crimson', hex: '#8d2232' },
      { id: 'gold', label: 'Antique Gold', hex: '#c99d5a' },
      { id: 'sage', label: 'Spruce Green', hex: '#2b5e4c' },
    ],
    secondaryPalette: [
      { id: 'gold', label: 'Gold Rim', hex: '#c99d5a' },
      { id: 'cream', label: 'Cream Glaze', hex: '#fbf5e8' },
      { id: 'copper', label: 'Brushed Copper', hex: '#b8764b' },
    ],
    defaultPattern: 'snowflakes',
    defaultAccessory: 'marshmallows',
    displayable: true,
  },
  {
    id: 'plush_bear',
    category: 'cute',
    name: 'Evermore Teddy Bear',
    subtitle: 'Soft plush with knitted scarf',
    description: 'An adorable stitched plush companion wearing a cozy winter scarf and tiny keepsake button.',
    supportsEngraving: true,
    supportsPattern: false,
    patterns: [{ id: 'classic_knit', label: 'Soft Plush' }],
    accessories: [
      { id: 'scarf_only', label: 'Knitted Scarf' },
      { id: 'santa_cap', label: 'Festive Cap' },
      { id: 'ribbon_bow', label: 'Velvet Bow Tie' },
    ],
    defaultPrimaryColor: '#a87549',
    defaultAccentColor: '#7a1c2b',
    defaultSecondaryColor: '#f3e7d0',
    primaryPalette: [
      { id: 'honey', label: 'Honey Caramel', hex: '#a87549' },
      { id: 'cream', label: 'Snow Puff', hex: '#dfd3c0' },
      { id: 'cocoa', label: 'Warm Cocoa', hex: '#684430' },
      { id: 'oat', label: 'Toasted Oat', hex: '#c5a480' },
    ],
    accentPalette: [
      { id: 'burgundy', label: 'Velvet Burgundy', hex: '#7a1c2b' },
      { id: 'forest', label: 'Evergreen Knit', hex: '#1e4a3d' },
      { id: 'navy', label: 'Midnight Wool', hex: '#263a59' },
      { id: 'gold', label: 'Butterscotch', hex: '#c99848' },
    ],
    secondaryPalette: [
      { id: 'ivory', label: 'Cream Snout', hex: '#f3e7d0' },
      { id: 'warm', label: 'Bisque', hex: '#e8d0b2' },
    ],
    defaultPattern: 'classic_knit',
    defaultAccessory: 'santa_cap',
    displayable: true,
  },
  {
    id: 'tree_ornament',
    category: 'decorative',
    name: 'Heirloom Glass Ornament',
    subtitle: 'Hand-painted finial bauble',
    description: 'A glistening blown-glass bauble with an antique brass crown cap, gilded band, and silk hanging loop.',
    supportsEngraving: true,
    supportsPattern: true,
    patterns: [
      { id: 'gilded_equator', label: 'Gilded Band' },
      { id: 'star_garland', label: 'Star Garland' },
      { id: 'frost_swirl', label: 'Frosted Swirl' },
    ],
    accessories: [
      { id: 'silk_loop', label: 'Silk Ribbon Loop' },
      { id: 'bell_drop', label: 'Tiny Brass Drop' },
      { id: 'holly_cap', label: 'Holly Cap Spray' },
    ],
    defaultPrimaryColor: '#8d2232',
    defaultAccentColor: '#e2bd72',
    defaultSecondaryColor: '#f8eed8',
    primaryPalette: [
      { id: 'ruby', label: 'Ruby Glass', hex: '#8d2232' },
      { id: 'emerald', label: 'Emerald Glass', hex: '#1b4f3f' },
      { id: 'sapphire', label: 'Starlight Blue', hex: '#233f68' },
      { id: 'pearl', label: 'Pearl Ivory', hex: '#ece2cf' },
    ],
    accentPalette: [
      { id: 'gold', label: 'Gilded Gold', hex: '#e2bd72' },
      { id: 'silver', label: 'Mercury Silver', hex: '#cfd9e3' },
      { id: 'rose', label: 'Rose Brass', hex: '#d39883' },
    ],
    secondaryPalette: [
      { id: 'cream', label: 'Warm Cream', hex: '#f8eed8' },
      { id: 'frost', label: 'Frost White', hex: '#eaf2fa' },
    ],
    defaultPattern: 'star_garland',
    defaultAccessory: 'holly_cap',
    displayable: true,
  },
  {
    id: 'music_box',
    category: 'magical',
    name: 'Starlight Music Box',
    subtitle: 'Lacquered chest & spinning star',
    description: 'An heirloom carved chest with a velvet interior, wind-up brass key, and slowly turning golden star.',
    supportsEngraving: true,
    supportsPattern: true,
    patterns: [
      { id: 'inlay_frame', label: 'Brass Inlay' },
      { id: 'star_crest', label: 'North Star Crest' },
      { id: 'wood_grain', label: 'Clean Lacquer' },
    ],
    accessories: [
      { id: 'spinning_star', label: 'Turning Gold Star' },
      { id: 'mini_tree', label: 'Turning Pine Tree' },
      { id: 'swan_key', label: 'Heart Wind Key' },
    ],
    defaultPrimaryColor: '#4a1c22',
    defaultAccentColor: '#d9b066',
    defaultSecondaryColor: '#1b3e33',
    primaryPalette: [
      { id: 'mahogany', label: 'Cherry Mahogany', hex: '#4a1c22' },
      { id: 'walnut', label: 'Alpine Walnut', hex: '#422c20' },
      { id: 'emerald', label: 'Lacquered Pine', hex: '#183b32' },
      { id: 'midnight', label: 'Midnight Lacquer', hex: '#1e2c44' },
    ],
    accentPalette: [
      { id: 'brass', label: 'Antique Brass', hex: '#d9b066' },
      { id: 'champagne', label: 'Champagne Gold', hex: '#ecd6a4' },
      { id: 'silver', label: 'Silver Filigree', hex: '#c8d2dd' },
    ],
    secondaryPalette: [
      { id: 'velvet_green', label: 'Pine Velvet', hex: '#1b3e33' },
      { id: 'velvet_red', label: 'Crimson Velvet', hex: '#6c1926' },
      { id: 'velvet_cream', label: 'Ivory Silk', hex: '#e9dcc4' },
    ],
    defaultPattern: 'star_crest',
    defaultAccessory: 'spinning_star',
    displayable: true,
  },
  {
    id: 'stationery_set',
    category: 'stationery',
    name: 'Holiday Stationery Set',
    subtitle: 'Wax-sealed letters & fountain pen',
    description: 'Hand-pressed cotton envelopes tied with satin ribbon, brass wax stamper, and a lacquered nib pen.',
    supportsEngraving: true,
    supportsPattern: true,
    patterns: [
      { id: 'deckled_gold', label: 'Gilded Border' },
      { id: 'botanical', label: 'Evergreen Trim' },
      { id: 'vintage_airmail', label: 'Vintage Post' },
    ],
    accessories: [
      { id: 'fountain_pen', label: 'Brass Fountain Pen' },
      { id: 'wax_stick', label: 'Burgundy Wax Stick' },
      { id: 'ribbon_tie', label: 'Silk Ribbon Tie' },
    ],
    defaultPrimaryColor: '#f3e7cf',
    defaultAccentColor: '#7a1c2b',
    defaultSecondaryColor: '#c99d5a',
    primaryPalette: [
      { id: 'cream', label: 'Cotton Ivory', hex: '#f3e7cf' },
      { id: 'blush', label: 'Rose Parchment', hex: '#ebd5cf' },
      { id: 'sage', label: 'Winter Sage', hex: '#d2dfd6' },
      { id: 'slate', label: 'Frost Paper', hex: '#d3dde8' },
    ],
    accentPalette: [
      { id: 'burgundy', label: 'Crimson Wax', hex: '#7a1c2b' },
      { id: 'forest', label: 'Pine Wax', hex: '#1d4a3a' },
      { id: 'gold', label: 'Gold Wax', hex: '#c5994d' },
    ],
    secondaryPalette: [
      { id: 'brass', label: 'Brass Nib', hex: '#c99d5a' },
      { id: 'silver', label: 'Silver Nib', hex: '#c4cdd6' },
    ],
    defaultPattern: 'deckled_gold',
    defaultAccessory: 'fountain_pen',
    displayable: true,
  },
  {
    id: 'mini_lantern',
    category: 'decorative',
    name: 'Candlelight Brass Lantern',
    subtitle: 'Glowing hearthside keepsake',
    description: 'A miniature Victorian street lantern casting a gentle amber candle glow through beveled glass panes.',
    supportsEngraving: true,
    supportsPattern: true,
    patterns: [
      { id: 'lattice', label: 'Gothic Lattice' },
      { id: 'arched', label: 'Arched Panes' },
      { id: 'plain_glass', label: 'Clear Glass' },
    ],
    accessories: [
      { id: 'holly_top', label: 'Holly & Ribbon' },
      { id: 'handle_ring', label: 'Brass Carry Ring' },
      { id: 'snow_dust', label: 'Frosted Roof' },
    ],
    defaultPrimaryColor: '#1f352e',
    defaultAccentColor: '#d4a359',
    defaultSecondaryColor: '#ffcb74',
    primaryPalette: [
      { id: 'forest', label: 'Heritage Green', hex: '#1f352e' },
      { id: 'brass', label: 'Aged Brass', hex: '#8b6a38' },
      { id: 'burgundy', label: 'Coachman Red', hex: '#681d2a' },
      { id: 'obsidian', label: 'Wrought Iron', hex: '#282d36' },
    ],
    accentPalette: [
      { id: 'gold', label: 'Gilded Trim', hex: '#d4a359' },
      { id: 'copper', label: 'Warm Copper', hex: '#b8764a' },
      { id: 'pewter', label: 'Pewter', hex: '#a8b2bc' },
    ],
    secondaryPalette: [
      { id: 'amber', label: 'Amber Candle', hex: '#ffcb74' },
      { id: 'ivory', label: 'Soft Ivory', hex: '#fff0cc' },
    ],
    defaultPattern: 'lattice',
    defaultAccessory: 'holly_top',
    displayable: true,
  },
];

export const BUNDLE_ADDONS: Array<{ id: GiftItemConfig['bundleAddon']; label: string }> = [
  { id: 'none', label: 'Single Gift' },
  { id: 'hot_cocoa_sachet', label: '+ Spiced Cocoa Packet' },
  { id: 'pine_candle', label: '+ Mini Pine Candle' },
  { id: 'cinnamon_charm', label: '+ Cinnamon Star Charm' },
];

export const BOX_STYLES: Array<{ id: BoxStyleId; label: string; desc: string }> = [
  { id: 'classic', label: 'Classic', desc: 'Tailored Victorian lid box' },
  { id: 'velvet', label: 'Velvet', desc: 'Plush matte keepsake case' },
  { id: 'wooden', label: 'Wooden', desc: 'Carved walnut crate with brass corners' },
  { id: 'heart', label: 'Heart', desc: 'Sweetheart keepsake silhouette' },
  { id: 'star', label: 'Star', desc: 'Festive fluted star hatbox' },
];

export const PAPER_COLORS: ColorOption[] = [
  { id: 'burgundy', label: 'Burgundy Velvet', hex: '#6e1c2b' },
  { id: 'forest', label: 'Alpine Evergreen', hex: '#183b32' },
  { id: 'ivory', label: 'Ivory Cream', hex: '#e9dcc6' },
  { id: 'midnight', label: 'Starlight Blue', hex: '#20314b' },
  { id: 'crimson', label: 'Holly Crimson', hex: '#8f2230' },
  { id: 'champagne', label: 'Champagne Gold', hex: '#b69054' },
];

export const PAPER_PATTERNS: Array<{ id: PaperPatternId; label: string }> = [
  { id: 'solid', label: 'Velvet Solid' },
  { id: 'stripes', label: 'Pinstripe' },
  { id: 'snowflakes', label: 'Snowflakes' },
  { id: 'tartan', label: 'Winter Tartan' },
  { id: 'stars', label: 'Gold Stars' },
];

export const RIBBON_PALETTE: ColorOption[] = [
  { id: 'gold', label: 'Antique Gold', hex: '#d4a359' },
  { id: 'cream', label: 'Silk Cream', hex: '#f4ebd9' },
  { id: 'crimson', label: 'Ruby Satin', hex: '#942131' },
  { id: 'emerald', label: 'Spruce Silk', hex: '#215443' },
  { id: 'navy', label: 'Midnight Satin', hex: '#283f62' },
];

export const BOW_STYLES: Array<{ id: BowStyleId; label: string }> = [
  { id: 'classic', label: 'Classic Bow' },
  { id: 'double', label: 'Double Ribbon' },
  { id: 'rosette', label: 'Silk Rosette' },
];

export const WRAP_ADDONS: Array<{ id: WrapAddonId; label: string }> = [
  { id: 'none', label: 'Clean Finish' },
  { id: 'pine_sprig', label: 'Pine Sprig' },
  { id: 'holly', label: 'Holly & Berries' },
  { id: 'tiny_bell', label: 'Brass Bell' },
  { id: 'star_charm', label: 'Gold Star Charm' },
  { id: 'gift_tag', label: 'Calligraphy Tag' },
];

export const WAX_SEAL_STYLES: Array<{ id: WaxSealId; label: string; glyph: string }> = [
  { id: 'evermore_star', label: 'Evermore Star', glyph: '✦' },
  { id: 'holly_wreath', label: 'Holly Crest', glyph: '❀' },
  { id: 'snowflake', label: 'Snowflake', glyph: '❄' },
  { id: 'crown', label: 'Royal Post', glyph: '♛' },
];

export const WAX_SEAL_COLORS: ColorOption[] = [
  { id: 'crimson', label: 'Crimson Wax', hex: '#8f1b28' },
  { id: 'gold', label: 'Antique Gold', hex: '#c5994d' },
  { id: 'forest', label: 'Pine Wax', hex: '#1c4a3a' },
  { id: 'ivory', label: 'Pearl Ivory', hex: '#e6d8c0' },
];

export const CARD_STYLES: Array<{
  id: CardStyleId;
  label: string;
  bg: string;
  border: string;
  defaultInk: string;
  defaultAccent: string;
}> = [
  {
    id: 'classic_letter',
    label: 'Classic Christmas Letter',
    bg: '#f6ecd7',
    border: '#b88b4a',
    defaultInk: '#2c1914',
    defaultAccent: '#7a1c2b',
  },
  {
    id: 'cute_note',
    label: 'Cute Little Note',
    bg: '#fbf3e7',
    border: '#c78a78',
    defaultInk: '#38231d',
    defaultAccent: '#943542',
  },
  {
    id: 'vintage_postcard',
    label: 'Vintage Postcard',
    bg: '#ead9bc',
    border: '#8c683d',
    defaultInk: '#2a1c15',
    defaultAccent: '#1d4739',
  },
  {
    id: 'elegant_holiday',
    label: 'Elegant Holiday Card',
    bg: '#241116',
    border: '#d4a359',
    defaultInk: '#f7e8c4',
    defaultAccent: '#e2bd72',
  },
];

export const CARD_INK_OPTIONS: ColorOption[] = [
  { id: 'espresso', label: 'Espresso Ink', hex: '#2c1914' },
  { id: 'burgundy', label: 'Burgundy Ink', hex: '#6c1b29' },
  { id: 'forest', label: 'Pine Ink', hex: '#1c4436' },
  { id: 'ivory', label: 'Ivory Ink', hex: '#f7e8c4' },
  { id: 'gold', label: 'Gold Ink', hex: '#e2bd72' },
];

export const DELIVERY_PRESENTATIONS: Array<{
  id: DeliveryPresentationId;
  label: string;
  tagline: string;
  routeText: string;
}> = [
  {
    id: 'postman',
    label: 'Postman Delivery',
    tagline: 'Hand-carried satchel dispatch',
    routeText: 'Stamped by Postmaster Finch & placed in the leather town satchel.',
  },
  {
    id: 'express',
    label: 'Christmas Express',
    tagline: 'Steam-train mail car',
    routeText: 'Routed onto the brass mail wagon aboard the Alpine Express.',
  },
  {
    id: 'santa_sleigh',
    label: "Santa's Special Delivery",
    tagline: 'Starlight sleigh pouch',
    routeText: 'Sealed with golden bell wax for Santa’s midnight sleigh route.',
  },
];

export const GIFT_STATUS_META: Record<
  GiftLifecycleStatus,
  { label: string; short: string; tone: string }
> = {
  preparing: { label: 'Preparing Draft', short: 'Preparing', tone: '#c9b38f' },
  ready: { label: 'Ready · Code Created', short: 'Ready', tone: '#e2bd72' },
  sent: { label: 'Sent Externally', short: 'Sent', tone: '#9ec5e6' },
  delivered: { label: 'Delivered to Post Office', short: 'Delivered', tone: '#8ad4b0' },
  opened: { label: 'Opened by Recipient', short: 'Opened', tone: '#f2b880' },
  kept: { label: 'Kept in Collection', short: 'Kept', tone: '#f5d796' },
};

export const GIFT_REACTION_OPTIONS: Array<{ id: GiftReactionId; label: string }> = [
  { id: 'aww', label: 'Aww!' },
  { id: 'love', label: 'I love it!' },
  { id: 'so_cute', label: 'So cute!' },
];

export const GREETING_STARTER_TEMPLATES = [
  {
    id: 'warm_new_year',
    label: 'Warm New Year',
    headline: 'Happy New Year!',
    message:
      'Wishing you slow cozy mornings, soft snow outside the window, and a bright new chapter filled with quiet joy.\n\nMay every lantern stay warm for you this coming year.',
  },
  {
    id: 'friendship',
    label: 'Cozy Friendship',
    headline: 'A Little Winter Surprise',
    message:
      'Thank you for bringing so much warmth and laughter into my year.\n\nI wrapped a tiny keepsake inside Evermore just for you — open it with a warm cup nearby!',
  },
  {
    id: 'short_sweet',
    label: 'Short & Sweet',
    headline: 'Season’s Greetings',
    message:
      'Thinking of you as the snow settles over Evermore.\n\nHere’s to kindness, good tea, and sparkling new memories together.',
  },
];

export function getCatalogItem(id: string): GiftCatalogItem {
  return GIFT_CATALOG.find((c) => c.id === id) ?? GIFT_CATALOG[0];
}

export function createDefaultItemConfig(catalogId: GiftItemTypeId = 'snow_globe'): GiftItemConfig {
  const meta = getCatalogItem(catalogId);
  return {
    catalogId: meta.id,
    primaryColor: meta.defaultPrimaryColor,
    accentColor: meta.defaultAccentColor,
    secondaryColor: meta.defaultSecondaryColor,
    pattern: meta.defaultPattern,
    accessory: meta.defaultAccessory,
    engraving: '',
    includeMiniCard: true,
    bundleAddon: 'none',
  };
}

export function createDefaultPackagingConfig(): GiftPackagingConfig {
  return {
    boxStyle: 'velvet',
    paperColor: '#6e1c2b',
    paperPattern: 'snowflakes',
    ribbonColor: '#d4a359',
    bowStyle: 'double',
    addon: 'holly',
    waxSeal: 'evermore_star',
    waxSealColor: '#8f1b28',
    tagText: 'For You',
  };
}

export function createDefaultGreetingConfig(defaultYear?: string): GiftGreetingConfig {
  const yr = defaultYear || String(new Date().getFullYear() + (new Date().getMonth() >= 10 ? 1 : 0));
  return {
    cardStyle: 'classic_letter',
    recipientLabel: '',
    yearLabel: yr,
    headline: `Happy New Year ${yr}!`,
    message:
      'I prepared a little personalized keepsake inside Evermore just for you. Wishing you warmth, peace, and bright winter magic in the year ahead!',
    inkColor: '#2c1914',
    accentColor: '#7a1c2b',
    signature: '',
  };
}

export function createDefaultContentPackage(params?: {
  presentationTitle?: string;
  catalogId?: GiftItemTypeId;
  itemName?: string;
}): GiftContentPackage {
  return {
    schemaVersion: 1,
    presentationTitle: params?.presentationTitle || 'A Winter Keepsake from Evermore',
    visualIdentity: {
      theme: 'burgundy_gold',
      accentColor: '#d4a359',
      backdropColor: '#2a0e15',
    },
    objects: params?.catalogId
      ? [
          {
            id: 'obj_primary',
            catalogId: params.catalogId,
            title: params.itemName || getCatalogItem(params.catalogId).name,
            description: getCatalogItem(params.catalogId).description,
            positionSlot: 'center_table',
          },
        ]
      : [],
    letters: [],
    memories: [],
    newYearWishes: ['Warm snow, steady lanterns, and a peaceful year ahead.'],
    hiddenInteractions: [],
    audioRef: null,
    animationRef: 'unbox_velvet_reveal',
    unboxingSequence: ['sealed', 'untie', 'unwrap', 'revealed'],
  };
}

export function createNeutralTestGiftDraft(creatorDisplayName = 'Evermore Studio') {
  const item = createDefaultItemConfig('snow_globe');
  item.engraving = 'TEST KEEPSAKE';
  const packaging = createDefaultPackagingConfig();
  const greeting = createDefaultGreetingConfig();
  greeting.recipientLabel = 'Test Recipient';
  greeting.headline = 'Neutral Infrastructure Test Gift';
  greeting.message =
    'This neutral sample gift verifies secure code generation, redemption, unboxing, and collection persistence without referencing any real person.';
  greeting.signature = creatorDisplayName;
  return {
    recipientMode: 'invite' as const,
    intendedRecipientLabel: 'Test Recipient',
    item,
    packaging,
    greeting,
    contentPackage: createDefaultContentPackage({
      presentationTitle: 'Neutral Test Gift Keepsake',
      catalogId: 'snow_globe',
      itemName: 'Miniature Snow Globe',
    }),
    delivery: 'postman' as DeliveryPresentationId,
  };
}

export function sanitizeHexColor(raw: unknown, fallback: string): string {
  return typeof raw === 'string' && /^#[0-9a-f]{6}$/i.test(raw.trim()) ? raw.trim() : fallback;
}

export function normalizeGiftCodeInput(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.startsWith('EVMR') && cleaned.length === 20) {
    return cleaned.slice(4);
  }
  return cleaned;
}

export function formatGiftCodeForDisplay(normalized16: string): string {
  const c = normalizeGiftCodeInput(normalized16);
  if (c.length !== 16) return normalized16.trim().toUpperCase();
  return `EVMR-${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}-${c.slice(12, 16)}`;
}

export function buildInvitationMessageText(params: {
  recipientLabel?: string;
  creatorDisplayName?: string;
  code: string;
  yearLabel?: string;
}): string {
  const who = params.recipientLabel?.trim() ? `Dear ${params.recipientLabel.trim()},\n\n` : '';
  const from = params.creatorDisplayName?.trim() ? `\n\nWith warmth,\n${params.creatorDisplayName.trim()}` : '';
  const season = params.yearLabel?.trim() ? ` (${params.yearLabel.trim()})` : '';
  return `${who}Your little Evermore surprise${season} is ready! Open Evermore, choose "Redeem a Gift", and enter this personal code:\n\n${params.code}${from}`;
}

export function drawInvitationCardToCanvas(
  canvas: HTMLCanvasElement,
  params: {
    recipientLabel: string;
    senderName: string;
    headline: string;
    message: string;
    yearLabel: string;
    itemName: string;
    paperColor: string;
    ribbonColor: string;
    waxSealColor: string;
    code: string;
    deliveryLabel: string;
    thumbnailDataUrl?: string | null;
  }
): void {
  const w = 1080;
  const h = 680;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Deep burgundy Victorian card backdrop
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#2a0d14');
  bg.addColorStop(0.55, '#1e0b10');
  bg.addColorStop(1, '#12221e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Inner parchment invitation plate
  const pad = 42;
  ctx.fillStyle = '#f6ecd7';
  ctx.fillRect(pad, pad, w - pad * 2, h - pad * 2);

  // Gold double rule frame
  ctx.strokeStyle = '#c99d5a';
  ctx.lineWidth = 4;
  ctx.strokeRect(pad + 14, pad + 14, w - (pad + 14) * 2, h - (pad + 14) * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(122, 28, 43, 0.45)';
  ctx.strokeRect(pad + 24, pad + 24, w - (pad + 24) * 2, h - (pad + 24) * 2);

  // Header ornament
  ctx.fillStyle = '#7a1c2b';
  ctx.font = '600 18px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`✦  EVERMORE PERSONALIZED GIFT INVITATION${params.yearLabel ? ` · ${params.yearLabel}` : ''}  ✦`, w / 2, 110);

  // Recipient heading
  ctx.fillStyle = '#2c1914';
  ctx.font = 'italic 600 44px Georgia, serif';
  const targetName = params.recipientLabel?.trim() || 'Dear Friend';
  ctx.fillText(`For ${targetName}`, w / 2, 174);

  // Decorative divider
  ctx.strokeStyle = '#c99d5a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 140, 198);
  ctx.lineTo(w / 2 + 140, 198);
  ctx.stroke();

  // Left: Stylized wrapped gift parcel badge
  const bx = 135;
  const by = 248;
  const bw = 210;
  const bh = 210;
  ctx.fillStyle = 'rgba(44, 25, 20, 0.08)';
  ctx.fillRect(bx + 8, by + 12, bw, bh);
  ctx.fillStyle = sanitizeHexColor(params.paperColor, '#6e1c2b');
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = sanitizeHexColor(params.ribbonColor, '#d4a359');
  ctx.fillRect(bx + bw / 2 - 16, by, 32, bh);
  ctx.fillRect(bx, by + bh / 2 - 16, bw, 32);
  // Lid rim
  ctx.strokeStyle = 'rgba(255, 240, 205, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(bx + 6, by + 6, bw - 12, bh - 12);
  // Wax seal medallion
  ctx.fillStyle = sanitizeHexColor(params.waxSealColor, '#8f1b28');
  ctx.beginPath();
  ctx.arc(bx + bw / 2, by + bh / 2, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e8c47a';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#fbf0d5';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText('✦', bx + bw / 2, by + bh / 2 + 9);

  // Item subtitle under parcel
  ctx.fillStyle = '#5c3c2e';
  ctx.font = '600 17px Georgia, serif';
  ctx.fillText(params.itemName.slice(0, 28), bx + bw / 2, by + bh + 34);
  ctx.fillStyle = '#7a5a48';
  ctx.font = '14px Georgia, serif';
  ctx.fillText(params.deliveryLabel, bx + bw / 2, by + bh + 56);

  // Right: Headline & wrapped greeting snippet
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7a1c2b';
  ctx.font = '600 28px Georgia, serif';
  ctx.fillText(params.headline.slice(0, 42), 390, 272);

  ctx.fillStyle = '#2c1914';
  ctx.font = '19px Georgia, serif';
  const words = params.message.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let line = '';
  for (const wd of words) {
    const test = line ? `${line} ${wd}` : wd;
    if (ctx.measureText(test).width > 560 && line) {
      lines.push(line);
      line = wd;
      if (lines.length >= 4) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < 4) lines.push(line);
  lines.forEach((ln, i) => {
    const suffix = i === 3 && words.length > 26 ? '…' : '';
    ctx.fillText(`${ln}${suffix}`, 390, 314 + i * 30);
  });

  if (params.senderName?.trim()) {
    ctx.fillStyle = '#6a4834';
    ctx.font = 'italic 18px Georgia, serif';
    ctx.fillText(`— With warmth, ${params.senderName.trim().slice(0, 32)}`, 390, 452);
  }

  // Bottom code ribbon bar (extra breathing room above footer)
  ctx.fillStyle = '#2a0d14';
  ctx.fillRect(390, 466, 560, 82);
  ctx.strokeStyle = '#d4a359';
  ctx.lineWidth = 2;
  ctx.strokeRect(390, 466, 560, 82);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e2bd72';
  ctx.font = '600 13px Georgia, serif';
  ctx.fillText('EVERMORE REDEMPTION CODE · ENTER IN EVERMORE', 670, 493);
  ctx.fillStyle = '#fff5dc';
  ctx.font = 'bold 27px monospace';
  ctx.fillText(params.code, 670, 530);

  // Subtle footer instruction with clear bottom margin
  ctx.fillStyle = '#6d503f';
  ctx.font = '14px Georgia, serif';
  ctx.fillText('Open Evermore  →  Choose “Redeem Code”  →  Enter your code above', w / 2, 594);
}

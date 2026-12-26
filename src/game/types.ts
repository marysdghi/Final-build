export type CameraMode = 'TPP' | 'FPP';

export type AppStage = 'globe' | 'entering' | 'playing';

export type ActiveModal =
  | null
  | 'map'
  | 'cafe'
  | 'postOffice'
  | 'workshop'
  | 'santa'
  | 'treeGift'
  | 'wishMachine'
  | 'mysteryMachine'
  | 'wardrobe'
  | 'journal'
  | 'inventory'
  | 'settings'
  | 'trainSchedule'
  | 'ownerInbox'
  | 'hearthRoom'
  | 'radio'
  | 'bookReader'
  | 'curiosity'
  | 'snowman'
  | 'giftOpen'
  | 'photoBooth'
  | 'danceHall'
  | 'conservatory'
  | 'giftShop'
  | 'noticeBoard'
  | 'cinema'
  | 'wishWall'
  | 'mailbox'
  | 'giftAtelier';

export type HeldItemType =
  | null
  | 'hot_chocolate'
  | 'cinnamon_latte'
  | 'iced_drink'
  | 'yule_log'
  | 'gingerbread'
  | 'pastry'
  | 'gift_box'
  | 'letter'
  | 'book'
  | 'bag'
  | 'map';

export interface HeldItem {
  type: NonNullable<HeldItemType>;
  name: string;
  color: string;
  accent?: string;
  sipsRemaining?: number;
  isFood?: boolean;
  isHot?: boolean;
}

export interface CameraSettings {
  preferredMode: CameraMode;
  toggleKey: string; // KeyboardEvent.code e.g. 'KeyV'
  controllerButton: number; // Gamepad button index, default 11 (R3) or 3 (Y)
  mouseSensitivity: number; // 0.2 - 2.5
  controllerSensitivity: number; // 0.2 - 2.5
  mobileSensitivity: number; // 0.2 - 2.5
  tppDistance: number; // 2.6 - 7.5
  fov: number; // 55 - 88
  headBobIntensity: number; // 0 - 1
  motionIntensity: number; // 0 - 1 (global motion reduction)
  smoothing: number; // 0.1 - 1
  invertY: boolean;
  mobileButtonScale: number; // 0.8 - 1.3
  mobileButtonOffsetY: number; // 0 - 60 px
}

export type RadioChannelId =
  | 'waltz'
  | 'jingle_bells'
  | 'hearth_piano'
  | 'sugarplum_jazz'
  | 'dance_swing'
  | 'winter_ambient';

export type GiftSize = 'small' | 'medium' | 'large';

export type EmoteId =
  | 'wave'
  | 'goodbye'
  | 'handshake'
  | 'thank_you'
  | 'happy_jump'
  | 'clap'
  | 'heart'
  | 'bow'
  | 'shy'
  | 'laugh'
  | 'cheer'
  | 'dance_sway'
  | 'dance_bounce'
  | 'dance_twirl'
  | 'sad'
  | 'come_here'
  | 'point'
  | 'hug'
  | 'merry_christmas'
  | 'happy_new_year';

export type AvatarPresentation = 'female' | 'male';

export interface SnowmanState {
  snowballs: number; // 0..3
  eyes: boolean;
  nose: 'none' | 'carrot' | 'button';
  mouth: boolean;
  arms: boolean;
  scarfColor: string; // '' for none
  hatStyle: 'none' | 'tophat' | 'beanie' | 'bucket';
  hatColor: string;
}

export interface PhotoKeepsake {
  id: string;
  backdrop: 'tree' | 'hearth' | 'snow_window' | 'station';
  pose: string;
  caption: string;
  createdAt: string;
  dataUrl?: string;
}

export interface AudioSettings {
  masterVolume?: number;
  musicVolume: number;
  ambienceVolume: number;
  sfxVolume: number;
  voiceVolume?: number;
  musicEnabled?: boolean;
  ambienceEnabled?: boolean;
  sfxEnabled?: boolean;
  voiceEnabled?: boolean;
  muted: boolean;
}

export type TimeOfDay = 'day' | 'night';

export type WeatherMode = 'gentle' | 'heavy' | 'blizzard' | 'clear';

export interface CanonicalLocation {
  id: string;
  name: string;
  desc: string;
  x: number;
  z: number;
  yaw: number;
  category: 'square' | 'building' | 'station' | 'activity' | 'nature';
  available: boolean;
  enterable?: boolean;
  interiorId?: string;
  stationId?: string;
}

export interface MemoryOrnament {
  id: string;
  label: string;
  note: string;
  sender: string;
  color: string;
  symbol: string;
  visibility: 'public' | 'private';
  createdAt: string;
}

export type SantaPhase =
  | 'flying'
  | 'descending'
  | 'landed'
  | 'walking_to_workshop'
  | 'gathering_presents'
  | 'walking_to_sleigh'
  | 'taking_off';

export interface AvatarAppearance {
  name: string;
  presentation?: AvatarPresentation;
  skinTone: string;
  faceStyle?: 'classic' | 'cheerful' | 'gentle';
  eyeColor?: string;
  hairStyle: 'bob' | 'long' | 'wavy' | 'short' | 'braids';
  hairColor: string;
  coatColor: string;
  trimColor: string;
  scarfColor: string;
  hatStyle: 'beret' | 'beanie' | 'earmuffs' | 'tophat' | 'none';
  hatColor: string;
  gloveColor: string;
  bootColor: string;
}

export interface SavedOutfitSlot {
  id: string;
  label: string;
  appearance: AvatarAppearance;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface BoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  rotationY?: number;
  solidForPlayer: boolean;
  solidForCamera: boolean;
  isDoor?: boolean;
  doorId?: string;
  isFireplace?: boolean;
  label?: string;
}

export interface SeatAnchor {
  id: string;
  label: string;
  location: string;
  x: number;
  y: number;
  z: number;
  yaw: number; // facing direction when seated
  eyeYOffset: number;
  interiorId?: string;
}

export interface InteractableDef {
  id: string;
  kind:
    | 'cafe_counter'
    | 'post_office'
    | 'workshop_bench'
    | 'santa'
    | 'christmas_tree'
    | 'tree_lights'
    | 'square_bell'
    | 'fireplace'
    | 'wish_machine'
    | 'mystery_machine'
    | 'seat'
    | 'door'
    | 'train_board'
    | 'radio'
    | 'collectible'
    | 'hearth_room'
    | 'book_stand'
    | 'curiosity_stand'
    | 'bakery_stall'
    | 'table_place'
    | 'npc'
    | 'snowman_spot'
    | 'photo_booth'
    | 'dance_console'
    | 'conservatory_spot'
    | 'gift_shop'
    | 'notice_board'
    | 'cinema'
    | 'wish_wall'
    | 'postbox'
    | 'pet'
    | 'atelier_door'
    | 'atelier_table'
    | 'atelier_counter'
    | 'atelier_pickup'
    | 'atelier_desk';
  label: string;
  promptAction: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  seatId?: string;
  doorId?: string;
  tableId?: string;
  collectibleId?: string;
  interiorId?: string;
  stationId?: string;
  npcId?: string;
}

export interface BuildingDef {
  id: string;
  name: string;
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  height: number;
  roofHeight: number;
  rotationY: number;
  wallColor: string;
  roofColor: string;
  trimColor: string;
  style: 'victorian' | 'chalet' | 'timber' | 'shop' | 'cafe' | 'post' | 'workshop' | 'hearth' | 'station' | 'clocktower';
  enterable?: boolean;
  interiorId?: string;
  doorSide?: 'north' | 'south' | 'east' | 'west';
  awningColor?: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: 'drink' | 'dessert' | 'craft' | 'gift' | 'keepsake' | 'collectible';
  description: string;
  color: string;
  accent?: string;
  acquiredAt: string;
  giftTag?: string;
  ribbonColor?: string;
  decoration?: string;
  giftSize?: GiftSize;
  opened?: boolean;
  rewardName?: string;
  rewardDescription?: string;
  deliveredToNpc?: string;
  placedUnderTree?: boolean;
  tier?: string;
}

export interface WishEntry {
  id: string;
  text: string;
  date: string;
}

export interface QuestState {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  reward: number;
}

export interface CafeMenuItem {
  id: string;
  name: string;
  category: 'drink' | 'cold' | 'dessert';
  price: number;
  description: string;
  color: string;
  accent: string;
  heldType: NonNullable<HeldItemType>;
  seasonal?: boolean;
  prepSeconds?: number;
}

export interface CafeOrderProgress {
  itemId: string;
  itemName: string;
  category: 'drink' | 'cold' | 'dessert';
  stage: 'received' | 'preparing' | 'plating' | 'serving' | 'ready';
  progress: number; // 0..1
}

export type GiftShopStage =
  | 'acknowledge'
  | 'pick_box'
  | 'paper'
  | 'fold'
  | 'ribbon'
  | 'bow_tag'
  | 'handover'
  | 'complete';

export interface GiftShopWrapOptions {
  size: GiftSize;
  paperColor: string;
  ribbonColor: string;
  hasBow: boolean;
  tagStyle: 'classic' | 'holly' | 'gold';
  message: string;
}

export interface GiftShopOrderProgress {
  stage: GiftShopStage;
  stageLabel: string;
  progress: number; // 0..1
  size: GiftSize;
  itemName: string;
}

export interface NpcDefinition {
  id: string;
  name: string;
  role: string;
  coatColor: string;
  trimColor: string;
  scarfColor: string;
  hatStyle: 'beret' | 'beanie' | 'earmuffs' | 'tophat' | 'none';
  hatColor: string;
  hairColor: string;
  skinTone: string;
  isLongSkirt?: boolean;
  prop?: 'bag' | 'gift_box' | 'hot_chocolate' | 'book' | 'none';
  route: Vec3[];
  speed: number;
  greetings: string[];
  pauseAtIndex?: number;
}

export interface SpeechBubbleState {
  speaker: string;
  text: string;
  screenX: number;
  screenY: number;
  visible: boolean;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  room: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  isGrounded: boolean;
  isSeated: boolean;
  cameraMode: CameraMode; // FYI only; avatar stays fully visible to others
  heldItemType: HeldItemType;
  heldItemColor?: string;
  appearance: AvatarAppearance;
  emote?: string;
  updatedAt: number;
}

export interface OwnerSubmission {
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

export interface GiftCodeInfo {
  codePreview: string;
  type: 'santa' | 'tree';
  recipientName: string;
  giftName: string;
  redeemed: boolean;
  redeemedAt?: string;
  expiresAt?: string;
  revoked: boolean;
}

export interface TrainStation {
  id: string;
  name: string;
  t: number; // spline parameter 0..1
  x: number;
  y: number;
  z: number;
  exitX: number;
  exitY: number;
  exitZ: number;
}

export interface TrainState {
  t: number; // 0..1 along loop
  speed: number;
  status: 'moving' | 'arriving' | 'stopped' | 'departing';
  currentStationId: string | null;
  nextStationId: string;
  dwellTimer: number;
  etaSeconds: number;
  position: Vec3;
  yaw: number;
  pitch: number;
  doorsOpen: boolean;
}

export interface HudSnapshot {
  stage: AppStage;
  cameraMode: CameraMode;
  zoneName: string;
  isSeated: boolean;
  isOnTrain: boolean;
  isOnIce: boolean;
  isRunning: boolean;
  isDrinking: boolean;
  interaction: InteractableDef | null;
  heldItem: HeldItem | null;
  snowflakes: number;
  collectedCount: number;
  totalCollectibles: number;
  onlineCount: number;
  roomId: string;
  trainStatusText: string;
  trainDoorsOpen: boolean;
  trainAtStationName: string | null;
  fireplaceLit: boolean;
  treeLightsOn: boolean;
  santaPhase: SantaPhase;
  presentsRemaining: number;
  radioChannel: RadioChannelId;
  radioPlaying: boolean;
  cafeOrder: CafeOrderProgress | null;
  giftShopOrder?: GiftShopOrderProgress | null;
  activeCarriageIndex?: number;
  activeTrainSeatIndex?: number;
  activeTrainSeatCount?: number;
  activeTrainSeatLabel?: string;
  snowballReady?: boolean;
  snowballCount?: number;
  unreadMailCount?: number;
  trainNextStationName?: string;
  speechBubble: SpeechBubbleState | null;
  doorStates?: Record<string, boolean>;
  tableItems?: Record<string, string>;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  activeEmote?: EmoteId | null;
  timeOfDay?: TimeOfDay;
  consumeLabel?: string | null;
  insideCinema?: boolean;
  insideGiftAtelier?: boolean;
  cinemaPlaying?: boolean;
  cinemaFilmTitle?: string;
  cinemaFilmIndex?: number;
  cinemaFilmCount?: number;
  cinemaProgress?: number;
  trainX?: number;
  trainZ?: number;
  trainYaw?: number;
  toast: string | null;
  connected: boolean;
}

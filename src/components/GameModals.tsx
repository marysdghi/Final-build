import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Coffee,
  Compass,
  Eye,
  Gift,
  Lock,
  Mail,
  Moon,
  Music,
  Pause,
  PersonStanding,
  Play,
  Radio,
  RotateCcw,
  Save,
  Scissors,
  Send,
  Sparkles,
  Sun,
  TrainFront,
  Trash2,
  Volume2,
  Wind,
  X,
} from 'lucide-react';
import {
  ActiveModal,
  AudioSettings,
  AvatarAppearance,
  CameraSettings,
  EmoteId,
  GiftCodeInfo,
  GiftShopWrapOptions,
  GiftSize,
  HudSnapshot,
  InventoryItem,
  MemoryOrnament,
  OwnerSubmission,
  PhotoKeepsake,
  QuestState,
  RadioChannelId,
  SavedOutfitSlot,
  SnowmanState,
  WeatherMode,
  WishEntry,
} from '../game/types';
import {
  AVATAR_PRESETS,
  CAFE_MENU,
  COLLECTIBLES,
  CRAFT_RECIPES,
  CURIOSITY_ITEMS,
  EVERMORE_LOCATIONS,
  GIFT_DECORATIONS,
  LANDMARK_ARRIVALS,
  RADIO_CHANNELS,
  RIBBON_COLORS,
  STORY_BOOKS,
  TRAIN_STATIONS,
  WRAPPING_PAPERS,
} from '../game/worldData';
import { patchAvatarField } from '../game/avatarLogic';
import { EnchantedVillageMap } from './EnchantedVillageMap';
import { ExpansionModals } from './ExpansionModals';
import { CinemaModal, WishWallModal } from './CinemaModal';
import { WardrobePreview } from './WardrobePreview';

const OUTFITS_KEY = 'evermore.outfits.v1';
const LETTERS_KEY = 'evermore.letters.v1';
const MEMORY_ORNAMENTS_KEY = 'evermore.memory.ornaments.v1';
const MEMORY_ORNAMENTS_CAP = 12;

const ORNAMENT_SYMBOLS: Array<{ id: MemoryOrnament['symbol']; glyph: string; label: string }> = [
  { id: 'star', glyph: '★', label: 'Star' },
  { id: 'bell', glyph: '🔔', label: 'Bell' },
  { id: 'heart', glyph: '♥', label: 'Heart' },
  { id: 'snowflake', glyph: '❄', label: 'Snow' },
  { id: 'pine', glyph: '🌲', label: 'Pine' },
];
const ORNAMENT_COLORS = ['#8f1d2c', '#183b32', '#c99d5a', '#263850', '#efe6d5'];

interface SentLetterKeepsake {
  id: string;
  subject: string;
  message: string;
  stationery: string;
  seal: string;
  stamp: string;
  anonymous: boolean;
  sentAt: string;
}

const STATIONERY_STYLES = [
  { id: 'ivory', name: 'Ivory Parchment', bg: '#fbf5e9', border: '#a77a45', ink: '#2b1d17' },
  { id: 'holly', name: 'Holly Cream', bg: '#f4f0e4', border: '#183b32', ink: '#1d322b' },
  { id: 'starlight', name: 'Starlight Blue', bg: '#e8edf4', border: '#263850', ink: '#1e2c40' },
];

const WAX_SEALS = [
  { id: 'burgundy', name: 'Burgundy', color: '#7c202e' },
  { id: 'forest', name: 'Pine Green', color: '#183b32' },
  { id: 'gold', name: 'Antique Gold', color: '#c99d5a' },
];

const STAMP_MARKS = [
  { id: 'snowflake', label: '❄ Snow', name: 'Snowflake Post' },
  { id: 'bell', label: '🔔 Bell', name: 'Square Bell' },
  { id: 'pine', label: '🌲 Pine', name: 'Alpine Pine' },
];

const OUTFIT_PRESETS: Array<{ label: string; patch: Partial<AvatarAppearance> }> = [
  { label: 'Classic Victorian', patch: { coatColor: '#681d2a', trimColor: '#efe6d5', scarfColor: '#183b32', hatStyle: 'beret', hatColor: '#681d2a', gloveColor: '#39251f', bootColor: '#2a1a15' } },
  { label: 'Forest Caroler', patch: { coatColor: '#183b32', trimColor: '#d9c5a0', scarfColor: '#8c2836', hatStyle: 'beanie', hatColor: '#183b32', gloveColor: '#b89b72', bootColor: '#4b2f23' } },
  { label: 'Starlight Gala', patch: { coatColor: '#263850', trimColor: '#efe6d5', scarfColor: '#c99d5a', hatStyle: 'earmuffs', hatColor: '#263850', gloveColor: '#232833', bootColor: '#1c1d22' } },
  { label: 'Cozy Cocoa', patch: { coatColor: '#4f3529', trimColor: '#efe6d5', scarfColor: '#efe6d5', hatStyle: 'beanie', hatColor: '#dfd3bf', gloveColor: '#39251f', bootColor: '#634332' } },
];

function loadSavedOutfits(): SavedOutfitSlot[] {
  try {
    const raw = localStorage.getItem(OUTFITS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadSentLetters(): SentLetterKeepsake[] {
  try {
    const raw = localStorage.getItem(LETTERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadMemoryOrnaments(): MemoryOrnament[] {
  try {
    const raw = localStorage.getItem(MEMORY_ORNAMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MEMORY_ORNAMENTS_CAP) : [];
  } catch {
    return [];
  }
}

function saveMemoryOrnaments(list: MemoryOrnament[]) {
  try {
    localStorage.setItem(MEMORY_ORNAMENTS_KEY, JSON.stringify(list.slice(0, MEMORY_ORNAMENTS_CAP)));
  } catch {
    /* ignore */
  }
}

interface GameModalsProps {
  modal: ActiveModal;
  onClose: () => void;
  hud: HudSnapshot;
  cameraSettings: CameraSettings;
  onUpdateCameraSettings: (s: CameraSettings) => void;
  audioSettings: AudioSettings;
  onUpdateAudioSettings: (s: AudioSettings) => void;
  weather: WeatherMode;
  onUpdateWeather: (w: WeatherMode) => void;
  appearance: AvatarAppearance;
  onUpdateAppearance: (a: AvatarAppearance) => void;
  inventory: InventoryItem[];
  onAddInventory: (item: InventoryItem) => void;
  wishes: WishEntry[];
  onAddWish: (text: string) => void;
  quests: QuestState[];
  onCompleteQuest: (id: string) => void;
  collectedIds: string[];
  onOrderCafe: (menuId: string) => boolean;
  onCraftGift: (recipeId: string, paperColor: string, ribbonColor: string, tag: string, decoration?: string) => void;
  onDrawWish: () => void;
  onSpinMysterySize: (size: GiftSize) => Promise<InventoryItem | null>;
  onOpenGiftItem: (item: InventoryItem) => void;
  onGiveGiftToNpc: (item: InventoryItem) => boolean;
  onPlaceGiftUnderTree: (item: InventoryItem) => void;
  snowman: SnowmanState;
  onUpdateSnowman: (next: SnowmanState) => void;
  photos: PhotoKeepsake[];
  onTakePhoto: (photo: PhotoKeepsake) => void;
  onCaptureSnapshot?: (caption: string, pose: string) => string | undefined;
  onStartGiftShopOrder?: (opts: GiftShopWrapOptions) => Promise<boolean>;
  onTriggerEmote: (emote: EmoteId) => void;
  onTeleport: (x: number, z: number, yaw: number, label: string) => void;
  onBoardTrain: () => boolean;
  onLeaveTrain: () => void;
  getSchedule: () => Array<{ station: { id: string; name: string }; etaSeconds: number; isCurrent: boolean }>;
  onReturnToGlobe: () => void;
  onJoinRoom: (roomId: string) => void;
  chatMessages: Array<{ id: string; sender: string; text: string; at: number }>;
  onSendChat: (text: string) => void;
  onSetRadioChannel: (channel: RadioChannelId, play?: boolean) => void;
  onToggleRadio: () => void;
  onTriggerWrapSound: (step: 'paper' | 'scissors' | 'bow') => void;
  onToggleTimeOfDay?: () => void;
  onCinemaScreeningChange?: (active: boolean) => void;
  onWishPinned?: (text: string) => void;
  onSetWaypoint?: (loc: (typeof EVERMORE_LOCATIONS)[number]) => void;
  onOpenMailbox?: () => void;
}

const formatKey = (code: string) => code.replace(/^Key/, '').replace(/^Digit/, '');

const MAP_LANDMARKS = LANDMARK_ARRIVALS;

export const GameModals: React.FC<GameModalsProps> = ({
  modal,
  onClose,
  hud,
  cameraSettings,
  onUpdateCameraSettings,
  audioSettings,
  onUpdateAudioSettings,
  weather,
  onUpdateWeather,
  appearance,
  onUpdateAppearance,
  inventory,
  onAddInventory,
  wishes,
  quests,
  onCompleteQuest,
  collectedIds,
  onOrderCafe,
  onCraftGift,
  onDrawWish,
  onSpinMysterySize,
  onOpenGiftItem,
  onGiveGiftToNpc,
  onPlaceGiftUnderTree,
  snowman,
  onUpdateSnowman,
  photos,
  onTakePhoto,
  onCaptureSnapshot,
  onStartGiftShopOrder,
  onTriggerEmote,
  onTeleport,
  onBoardTrain,
  onLeaveTrain,
  getSchedule,
  onReturnToGlobe,
  onJoinRoom,
  chatMessages,
  onSendChat,
  onSetRadioChannel,
  onToggleRadio,
  onTriggerWrapSound,
  onToggleTimeOfDay,
  onCinemaScreeningChange,
  onWishPinned,
  onSetWaypoint,
  onOpenMailbox,
}) => {
  // Local form states
  const [rebinding, setRebinding] = useState(false);
  const [selectedMapId, setSelectedMapId] = useState<string>('station');
  const [hoveredMapId, setHoveredMapId] = useState<string | null>(null);
  const [treeTab, setTreeTab] = useState<'ornaments' | 'code'>('ornaments');
  const [ornaments, setOrnaments] = useState<MemoryOrnament[]>(() => loadMemoryOrnaments());
  const [ornNote, setOrnNote] = useState('');
  const [ornSender, setOrnSender] = useState('');
  const [ornSymbol, setOrnSymbol] = useState<MemoryOrnament['symbol']>('star');
  const [ornColor, setOrnColor] = useState(ORNAMENT_COLORS[0]);
  const [ornVisibility, setOrnVisibility] = useState<'public' | 'private'>('public');
  const [ornNotice, setOrnNotice] = useState<string | null>(null);
  const [postRecipient, setPostRecipient] = useState('Evermore Keeper');
  const [giftCode, setGiftCode] = useState('');
  const [giftResult, setGiftResult] = useState<{ ok: boolean; msg: string; giftName?: string; letterText?: string } | null>(null);
  const [cafeTab, setCafeTab] = useState<'drink' | 'cold' | 'dessert'>('drink');
  const [craftRecipe, setCraftRecipe] = useState(CRAFT_RECIPES[0].id);
  const [craftPaper, setCraftPaper] = useState(WRAPPING_PAPERS[0].color);
  const [craftRibbon, setCraftRibbon] = useState(RIBBON_COLORS[0].color);
  const [craftDecoration, setCraftDecoration] = useState(GIFT_DECORATIONS[0].id);
  const [craftTag, setCraftTag] = useState('With love from Evermore');
  const [wrapPhase, setWrapPhase] = useState<'idle' | 'paper' | 'scissors' | 'bow' | 'done'>('idle');
  const wrapTimersRef = useRef<number[]>([]);
  const [postSubject, setPostSubject] = useState('');
  const [postMessage, setPostMessage] = useState('');
  const [postAnon, setPostAnon] = useState(false);
  const [postStationery, setPostStationery] = useState(STATIONERY_STYLES[0].id);
  const [postSeal, setPostSeal] = useState(WAX_SEALS[0].color);
  const [postStamp, setPostStamp] = useState(STAMP_MARKS[0].id);
  const [sentLetters, setSentLetters] = useState<SentLetterKeepsake[]>(() => loadSentLetters());
  const [readingLetter, setReadingLetter] = useState<SentLetterKeepsake | null>(null);
  const [postStatus, setPostStatus] = useState<string | null>(null);
  const [ownerPass, setOwnerPass] = useState('');
  const [ownerToken, setOwnerToken] = useState<string | null>(null);
  const [ownerMail, setOwnerMail] = useState<OwnerSubmission[]>([]);
  const [ownerCodes, setOwnerCodes] = useState<GiftCodeInfo[]>([]);
  const [ownerErr, setOwnerErr] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [newCodeText, setNewCodeText] = useState('');
  const [newCodeGift, setNewCodeGift] = useState('');
  const [newCodeType, setNewCodeType] = useState<'santa' | 'tree'>('santa');
  const [savedOutfits, setSavedOutfits] = useState<SavedOutfitSlot[]>(() => loadSavedOutfits());
  const [outfitSlotName, setOutfitSlotName] = useState('');
  const [selectedBookId, setSelectedBookId] = useState(STORY_BOOKS[0].id);

  useEffect(() => {
    return () => {
      wrapTimersRef.current.forEach((t) => window.clearTimeout(t));
      wrapTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!rebinding) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setRebinding(false);
        return;
      }
      onUpdateCameraSettings({ ...cameraSettings, toggleKey: e.code });
      setRebinding(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [rebinding, cameraSettings, onUpdateCameraSettings]);

  if (!modal || modal === 'giftAtelier' || modal === 'mailbox') return null;

  const redeemGiftCode = async (type: 'santa' | 'tree') => {
    setGiftResult(null);
    try {
      const res = await fetch('/api/gift/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: giftCode, type, playerName: appearance.name }),
      });
      const data = await res.json();
      if (!data.ok) {
        setGiftResult({ ok: false, msg: data.message || 'Could not redeem code.' });
        return;
      }
      const d = data.delivery;
      setGiftResult({ ok: true, msg: `Delivered: ${d.giftName}`, giftName: d.giftName, letterText: d.letterText });
      onAddInventory({
        id: d.id,
        name: d.giftName,
        category: 'gift',
        description: d.giftDescription,
        color: d.giftColor,
        accent: d.ribbonColor,
        acquiredAt: d.acquiredAt,
        giftTag: d.letterText,
      });
    } catch {
      setGiftResult({ ok: false, msg: 'Could not reach the village delivery office.' });
    }
  };

  const submitPostLetter = async () => {
    setPostStatus(null);
    const subjectText = postSubject || 'Winter Greeting';
    const bodyText = postMessage;
    try {
      const res = await fetch('/api/post-office/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: appearance.name,
          anonymous: postAnon,
          kind: 'letter',
          subject: subjectText,
          message: bodyText,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        const entry: SentLetterKeepsake = {
          id: `ltr_${Date.now()}`,
          subject: subjectText,
          message: bodyText,
          stationery: postStationery,
          seal: postSeal,
          stamp: postStamp,
          anonymous: postAnon,
          sentAt: new Date().toLocaleDateString(),
        };
        const next = [entry, ...sentLetters].slice(0, 8);
        setSentLetters(next);
        try { localStorage.setItem(LETTERS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
        setPostStatus(data.message);
        setPostSubject('');
        setPostMessage('');
      } else {
        setPostStatus(data.message);
      }
    } catch {
      setPostStatus('Postal owl could not reach the server.');
    }
  };

  const fetchOwnerInbox = async (token: string) => {
    try {
      const res = await fetch('/api/owner/inbox', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setOwnerMail(data.submissions);
        setOwnerCodes(data.codes);
      } else {
        setOwnerErr(data.message || 'Could not load private mailbox.');
      }
    } catch {
      setOwnerErr('Could not reach the village post server.');
    }
  };

  const loginOwner = async () => {
    setOwnerErr(null);
    try {
      const res = await fetch('/api/owner/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: ownerPass }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setOwnerErr(data.message || 'Invalid passcode');
        return;
      }
      setOwnerToken(data.token);
      await fetchOwnerInbox(data.token);
    } catch {
      setOwnerErr('Could not reach the village post server.');
    }
  };

  const createOwnerCode = async () => {
    if (!ownerToken || !newCodeText.trim() || !newCodeGift.trim()) return;
    setOwnerErr(null);
    try {
      const res = await fetch('/api/owner/codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
          code: newCodeText,
          type: newCodeType,
          giftName: newCodeGift,
          recipientName: 'Dear Guest',
          singleUse: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setOwnerErr(data.message || 'Could not create delivery code.');
        return;
      }
      setNewCodeText('');
      setNewCodeGift('');
      await fetchOwnerInbox(ownerToken);
    } catch {
      setOwnerErr('Could not reach the village post server.');
    }
  };

  const updateMailStatus = async (id: string, status: 'accepted' | 'archived' | 'delete') => {
    if (!ownerToken) return;
    setOwnerErr(null);
    try {
      const res = await fetch('/api/owner/inbox/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ id, status }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setOwnerErr(data.message || 'Could not update mailbox item.');
        return;
      }
      await fetchOwnerInbox(ownerToken);
    } catch {
      setOwnerErr('Could not reach the village post server.');
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4" style={{ background: 'rgba(10, 14, 24, 0.56)' }}>
      <div
        role="dialog"
        aria-modal="true"
        className={`evermore-parchment relative max-h-[93dvh] w-full overflow-y-auto rounded-2xl ${
          modal === 'map'
            ? 'max-w-[min(98vw,1220px)] p-2.5 sm:p-4 md:p-5'
            : modal === 'wardrobe'
              ? 'max-w-[min(96vw,780px)] p-4 sm:p-6 md:p-7'
              : 'max-w-[min(96vw,700px)] p-4 sm:p-6 md:p-7'
        }`}
        style={
          modal === 'map'
            ? { background: '#F7EBD5', border: '2px solid #C5A267', color: '#2B1D17' }
            : undefined
        }
      >
        <button
          type="button"
          aria-label="Close dialog"
          onClick={onClose}
          className="absolute top-3 right-3 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-[#C6A15B]/50 bg-[#F9F8F3]/90 text-[#762536] transition-colors hover:bg-[#762536] hover:text-[#F9F8F3] sm:top-4 sm:right-4"
        >
          <X className="h-5 w-5" />
        </button>

        {/* SETTINGS & DUAL CAMERA CONFIGURATION */}
        {modal === 'settings' && (
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#391c22]">Settings & Perspective</h2>
            <p className="mt-1 text-sm text-[#664b3d]">Tune both first-person and third-person cameras, comfort, audio, and atmosphere.</p>
            <div className="evermore-ornament-rule my-4" />

            {/* Perspective selector */}
            <div className="mb-5">
              <div className="mb-2 text-xs font-semibold tracking-wider text-[#681d2a] uppercase">Active Camera Mode</div>
              <div className="grid grid-cols-2 gap-2.5">
                {(['TPP', 'FPP'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onUpdateCameraSettings({ ...cameraSettings, preferredMode: m })}
                    className={`flex items-center justify-center gap-2 rounded-md border px-4 py-2.5 text-sm font-semibold transition-colors ${
                      hud.cameraMode === m
                        ? 'border-[#a77a45] bg-[#681d2a] text-[#f7eedf]'
                        : 'border-[#a77a45]/40 bg-[#f6ecda] text-[#3a251c] hover:bg-[#eedfc4]'
                    }`}
                  >
                    {m === 'FPP' ? <Eye className="h-4 w-4" /> : <PersonStanding className="h-4 w-4" />}
                    <span>{m === 'FPP' ? 'First-Person (FPP)' : 'Third-Person (TPP)'}</span>
                  </button>
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between text-sm">
                <span>Desktop Toggle Shortcut</span>
                <button
                  type="button"
                  onClick={() => setRebinding(true)}
                  className="rounded border border-[#a77a45]/60 bg-[#f7eedf] px-3 py-1 font-mono text-xs font-semibold text-[#4e212a]"
                >
                  {rebinding ? 'Press any key…' : formatKey(cameraSettings.toggleKey)}
                </button>
              </div>
            </div>

            <div className="grid gap-3.5 md:grid-cols-2">
              <SliderRow label="Field of View (FOV)" value={cameraSettings.fov} min={55} max={88} step={1} unit="°"
                onChange={(v) => onUpdateCameraSettings({ ...cameraSettings, fov: v })} />
              <SliderRow label="TPP Camera Distance" value={cameraSettings.tppDistance} min={2.6} max={7.5} step={0.1} unit="m"
                onChange={(v) => onUpdateCameraSettings({ ...cameraSettings, tppDistance: v })} />
              <SliderRow label="Mouse Sensitivity" value={cameraSettings.mouseSensitivity} min={0.2} max={2.5} step={0.1}
                onChange={(v) => onUpdateCameraSettings({ ...cameraSettings, mouseSensitivity: v })} />
              <SliderRow label="Mobile Sensitivity" value={cameraSettings.mobileSensitivity} min={0.2} max={2.5} step={0.1}
                onChange={(v) => onUpdateCameraSettings({ ...cameraSettings, mobileSensitivity: v })} />
              <SliderRow label="Head Bob Intensity" value={cameraSettings.headBobIntensity} min={0} max={1} step={0.05}
                onChange={(v) => onUpdateCameraSettings({ ...cameraSettings, headBobIntensity: v })} />
              <SliderRow label="Motion Comfort Scale" value={cameraSettings.motionIntensity} min={0} max={1} step={0.05}
                onChange={(v) => onUpdateCameraSettings({ ...cameraSettings, motionIntensity: v })} />
              <SliderRow label="Mobile Button Size" value={cameraSettings.mobileButtonScale} min={0.8} max={1.3} step={0.05}
                onChange={(v) => onUpdateCameraSettings({ ...cameraSettings, mobileButtonScale: v })} />
              <SliderRow label="Mobile Vertical Offset" value={cameraSettings.mobileButtonOffsetY} min={0} max={60} step={2} unit="px"
                onChange={(v) => onUpdateCameraSettings({ ...cameraSettings, mobileButtonOffsetY: v })} />
            </div>

            <label className="mt-3 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={cameraSettings.invertY}
                onChange={(e) => onUpdateCameraSettings({ ...cameraSettings, invertY: e.target.checked })}
              />
              Invert Vertical Camera Look
            </label>

            <div className="evermore-ornament-rule my-4" />

            {/* Consolidated Local Comfort/Audio & World Atmosphere Controls */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-3 rounded-md border border-[#a77a45]/35 bg-[#fbf5e9]/75 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold tracking-wider text-[#681d2a] uppercase">World Atmosphere</span>
                  <span className="rounded-full border border-[#a77a45]/40 bg-[#f7eedf] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#664b3d]">Local view</span>
                </div>
                {onToggleTimeOfDay && (
                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold text-[#5a3d31]">Time of Day</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['day', 'night'] as const).map((tod) => {
                        const current = hud.timeOfDay ?? 'night';
                        const active = current === tod;
                        return (
                          <button
                            key={tod}
                            type="button"
                            onClick={() => { if (!active) onToggleTimeOfDay(); }}
                            className={`flex items-center justify-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-medium capitalize ${
                              active ? 'border-[#a77a45] bg-[#681d2a] text-[#f7eedf]' : 'border-[#a77a45]/40 bg-[#f6ecda] text-[#3a251c]'
                            }`}
                          >
                            {tod === 'day' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                            <span>{tod === 'day' ? 'Winter Day' : 'Festive Night'}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold text-[#5a3d31]">Snowfall</div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {(['clear', 'gentle', 'heavy', 'blizzard'] as WeatherMode[]).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => onUpdateWeather(w)}
                        className={`rounded border px-2 py-1.5 text-xs font-medium capitalize ${
                          weather === w ? 'border-[#a77a45] bg-[#183b32] text-[#f1e8d9]' : 'border-[#a77a45]/40 bg-[#f6ecda] text-[#3a251c]'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => onUpdateAudioSettings({ ...audioSettings, ambienceEnabled: !(audioSettings.ambienceEnabled ?? true) })}
                    className={`flex w-full items-center justify-center gap-1.5 rounded border px-3 py-1.5 text-xs font-semibold ${
                      (audioSettings.ambienceEnabled ?? true)
                        ? 'border-[#a77a45] bg-[#183b32] text-[#f1e8d9]'
                        : 'border-[#a77a45]/40 bg-[#f6ecda] text-[#6e5242]'
                    }`}
                  >
                    <Wind className="h-3.5 w-3.5" /> Wind & Winter Ambience: {(audioSettings.ambienceEnabled ?? true) ? 'On' : 'Off'}
                  </button>
                </div>
              </div>

              <div className="space-y-2.5 rounded-md border border-[#a77a45]/35 bg-[#fbf5e9]/75 p-3">
                <div className="flex items-center justify-between text-xs font-semibold tracking-wider text-[#681d2a] uppercase">
                  <span className="flex items-center gap-1"><Volume2 className="h-3.5 w-3.5" /> Audio & Radio</span>
                  <button type="button" onClick={() => onUpdateAudioSettings({ ...audioSettings, muted: !audioSettings.muted })} className="underline">
                    {audioSettings.muted ? 'Unmute All' : 'Mute All'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateAudioSettings({ ...audioSettings, musicEnabled: !(audioSettings.musicEnabled ?? true) })}
                    className={`flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-semibold ${
                      (audioSettings.musicEnabled ?? true)
                        ? 'border-[#a77a45] bg-[#183b32] text-[#f1e8d9]'
                        : 'border-[#a77a45]/40 bg-[#f6ecda] text-[#6e5242]'
                    }`}
                  >
                    <Music className="h-3 w-3" /> Music: {(audioSettings.musicEnabled ?? true) ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateAudioSettings({ ...audioSettings, sfxVolume: audioSettings.sfxVolume > 0.01 ? 0 : 0.7 })}
                    className={`flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-semibold ${
                      audioSettings.sfxVolume > 0.01
                        ? 'border-[#a77a45] bg-[#183b32] text-[#f1e8d9]'
                        : 'border-[#a77a45]/40 bg-[#f6ecda] text-[#6e5242]'
                    }`}
                  >
                    SFX: {audioSettings.sfxVolume > 0.01 ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateAudioSettings({ ...audioSettings, voiceEnabled: !(audioSettings.voiceEnabled ?? true) })}
                    className={`flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-semibold ${
                      (audioSettings.voiceEnabled ?? true)
                        ? 'border-[#a77a45] bg-[#183b32] text-[#f1e8d9]'
                        : 'border-[#a77a45]/40 bg-[#f6ecda] text-[#6e5242]'
                    }`}
                  >
                    NPC Voice: {(audioSettings.voiceEnabled ?? true) ? 'On' : 'Off'}
                  </button>
                </div>
                <div>
                  <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#5a3d31]">
                    <Radio className="h-3 w-3 text-[#681d2a]" /> Village Radio Channel
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {RADIO_CHANNELS.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => onSetRadioChannel(ch.id, true)}
                        className={`rounded border px-2 py-1 text-[10px] font-semibold ${
                          hud.radioChannel === ch.id
                            ? 'border-[#a77a45] bg-[#681d2a] text-[#f7eedf]'
                            : 'border-[#a77a45]/40 bg-[#f6ecda] text-[#3a251c]'
                        }`}
                      >
                        {ch.name}
                      </button>
                    ))}
                  </div>
                </div>
                <SliderRow label="Master Volume" value={audioSettings.masterVolume ?? 0.9} min={0} max={1} step={0.05}
                  onChange={(v) => onUpdateAudioSettings({ ...audioSettings, masterVolume: v })} />
                <SliderRow label="Background Music" value={audioSettings.musicVolume} min={0} max={1} step={0.05}
                  onChange={(v) => onUpdateAudioSettings({ ...audioSettings, musicVolume: v })} />
                <SliderRow label="Winter Ambience" value={audioSettings.ambienceVolume} min={0} max={1} step={0.05}
                  onChange={(v) => onUpdateAudioSettings({ ...audioSettings, ambienceVolume: v })} />
                <SliderRow label="Sound Effects" value={audioSettings.sfxVolume} min={0} max={1} step={0.05}
                  onChange={(v) => onUpdateAudioSettings({ ...audioSettings, sfxVolume: v })} />
                <SliderRow label="NPC Voices" value={audioSettings.voiceVolume ?? 0.85} min={0} max={1} step={0.05}
                  onChange={(v) => onUpdateAudioSettings({ ...audioSettings, voiceVolume: v })} />
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#a77a45]/30 pt-4">
              <button
                type="button"
                onClick={() => { onReturnToGlobe(); onClose(); }}
                className="flex items-center gap-2 rounded-md border border-[#681d2a]/40 px-4 py-2 text-xs font-semibold text-[#681d2a] hover:bg-[#681d2a]/10"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Return to Exterior Snow Globe
              </button>
              <button type="button" onClick={onClose} className="evermore-btn-burgundy rounded-md px-5 py-2 text-sm font-semibold">
                Save & Resume
              </button>
            </div>
          </div>
        )}

        {/* EVERMORE ENCHANTED VILLAGE MAP — ILLUSTRATED STORYBOOK SVG MAP */}
        {modal === 'map' && (() => {
          const goTo = (lm: (typeof EVERMORE_LOCATIONS)[number]) => {
            setSelectedMapId(lm.id);
            onTeleport(lm.x, lm.z, lm.yaw, lm.name);
            onClose();
          };
          return (
            <EnchantedVillageMap
              hud={hud}
              selectedId={selectedMapId}
              hoveredId={hoveredMapId}
              onSelect={setSelectedMapId}
              onHover={setHoveredMapId}
              onNavigate={goTo}
              onSetWaypoint={onSetWaypoint ? (loc) => { onSetWaypoint(loc); onClose(); } : undefined}
              onOpenMailbox={onOpenMailbox}
            />
          );
        })()}

        {/* SUGARPLUM CAFÉ */}
        {modal === 'cafe' && (
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#391c22]">Sugarplum Café Menu</h2>
            <p className="mt-1 text-sm text-[#664b3d]">Mina prepares every order fresh behind the counter and hands it straight to you. Snowflakes: <strong className="tabular-nums">{hud.snowflakes}</strong></p>
            <div className="evermore-ornament-rule my-4" />

            {/* Live Barista Preparation Progress */}
            {hud.cafeOrder && (
              <div className="mb-4 rounded-md border border-[#a77a45]/60 bg-[#fbf5e9] p-3.5">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#391c22]">
                  <span className="flex items-center gap-1.5">
                    <Coffee className="h-4 w-4 text-[#681d2a]" />
                    Preparing {hud.cafeOrder.itemName}
                  </span>
                  <span className="capitalize text-[#183b32]">
                    {hud.cafeOrder.stage === 'received' && 'Order noted'}
                    {hud.cafeOrder.stage === 'preparing' && (hud.cafeOrder.category === 'cold' ? 'Chilling over ice…' : 'Steaming & pouring…')}
                    {hud.cafeOrder.stage === 'plating' && 'Adding garnish…'}
                    {hud.cafeOrder.stage === 'serving' && 'Sliding across counter…'}
                    {hud.cafeOrder.stage === 'ready' && 'Ready!'}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#e3d2b6]">
                  <div
                    className="h-full rounded-full transition-all duration-150"
                    style={{ width: `${Math.round(hud.cafeOrder.progress * 100)}%`, background: 'linear-gradient(90deg, #681d2a, #c99d5a)' }}
                  />
                </div>
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={onClose}
                    className="text-xs font-semibold text-[#681d2a] underline hover:text-[#48121c]"
                  >
                    Watch Mina at the Counter
                  </button>
                </div>
              </div>
            )}

            {/* Category Tabs */}
            <div className="mb-3 flex flex-wrap gap-2">
              {([
                { id: 'drink', label: 'Hot Drinks' },
                { id: 'cold', label: 'Cold Drinks' },
                { id: 'dessert', label: 'Desserts & Pastries' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCafeTab(tab.id)}
                  className={`rounded-md border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    cafeTab === tab.id
                      ? 'border-[#a77a45] bg-[#681d2a] text-[#f7eedf]'
                      : 'border-[#a77a45]/40 bg-[#f7eedf] text-[#3a251c] hover:bg-[#eadbc0]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {CAFE_MENU.filter((m) => m.category === cafeTab).map((item) => {
                const isBusy = Boolean(hud.cafeOrder);
                const canAfford = hud.snowflakes >= item.price;
                return (
                  <div key={item.id} className="flex flex-col justify-between rounded border border-[#a77a45]/40 bg-[#f7eedf] p-3.5">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15" style={{ backgroundColor: item.color }} />
                          <h3 className="font-semibold text-[#391c22]">{item.name}</h3>
                        </div>
                        <span className="tabular-nums text-xs font-semibold text-[#681d2a]">{item.price} SF</span>
                      </div>
                      <p className="mt-1 text-xs text-[#664b3d]">{item.description}</p>
                      {item.seasonal && (
                        <div className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-[#183b32]">Seasonal Special</div>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={isBusy || !canAfford}
                      onClick={() => { if (onOrderCafe(item.id)) onClose(); }}
                      className="evermore-btn-burgundy mt-3 rounded px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isBusy ? 'Mina is Preparing…' : !canAfford ? `Need ${item.price} SF` : `Order (${item.prepSeconds?.toFixed(1) ?? '2.5'}s)`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* SANTA'S WORKSHOP */}
        {modal === 'workshop' && (() => {
          const selectedRecipe = CRAFT_RECIPES.find((r) => r.id === craftRecipe) ?? CRAFT_RECIPES[0];
          const selectedDeco = GIFT_DECORATIONS.find((d) => d.id === craftDecoration) ?? GIFT_DECORATIONS[0];
          const isWrapping = wrapPhase !== 'idle' && wrapPhase !== 'done';

          const startWrapSequence = () => {
            if (isWrapping) return;
            wrapTimersRef.current.forEach((t) => window.clearTimeout(t));
            wrapTimersRef.current = [];
            setWrapPhase('paper');
            onTriggerWrapSound('paper');
            const t1 = window.setTimeout(() => {
              setWrapPhase('scissors');
              onTriggerWrapSound('scissors');
            }, 680);
            const t2 = window.setTimeout(() => {
              setWrapPhase('bow');
              onTriggerWrapSound('bow');
            }, 1360);
            const t3 = window.setTimeout(() => {
              setWrapPhase('done');
              onCraftGift(craftRecipe, craftPaper, craftRibbon, craftTag, selectedDeco.name);
              const t4 = window.setTimeout(() => {
                setWrapPhase('idle');
                onClose();
              }, 700);
              wrapTimersRef.current.push(t4);
            }, 2050);
            wrapTimersRef.current.push(t1, t2, t3);
          };

          return (
            <div>
              <h2 className="font-display text-3xl font-semibold text-[#391c22]">Santa’s Workshop</h2>
              <p className="mt-1 text-sm text-[#664b3d]">Assemble a handcrafted keepsake, choose paper, ribbon, decoration, and wrap it step by step.</p>
              <div className="evermore-ornament-rule my-4" />
              <div className="space-y-4">
                {/* Live Gift Preview */}
                <div className="flex flex-col items-center gap-3 rounded-md border border-[#a77a45]/45 bg-[#fbf5e9] p-4 sm:flex-row">
                  <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                    <svg viewBox="0 0 100 100" className={`h-24 w-24 transition-transform duration-300 ${isWrapping ? 'scale-105' : ''}`}>
                      <rect x="18" y="34" width="64" height="52" rx="4" fill={craftPaper} stroke="#2b1d17" strokeWidth="2" />
                      <rect x="14" y="24" width="72" height="16" rx="3" fill={craftPaper} stroke="#2b1d17" strokeWidth="2" />
                      {(wrapPhase === 'idle' || wrapPhase === 'scissors' || wrapPhase === 'bow' || wrapPhase === 'done') && (
                        <>
                          <rect x="44" y="24" width="12" height="62" fill={craftRibbon} />
                          <rect x="18" y="54" width="64" height="10" fill={craftRibbon} />
                        </>
                      )}
                      {(wrapPhase === 'idle' || wrapPhase === 'bow' || wrapPhase === 'done') && (
                        <>
                          <ellipse cx="41" cy="20" rx="12" ry="7" transform="rotate(-18 41 20)" fill={craftRibbon} stroke="#2b1d17" strokeWidth="1.2" />
                          <ellipse cx="59" cy="20" rx="12" ry="7" transform="rotate(18 59 20)" fill={craftRibbon} stroke="#2b1d17" strokeWidth="1.2" />
                          <circle cx="50" cy="23" r="5" fill={craftRibbon} stroke="#2b1d17" strokeWidth="1.2" />
                        </>
                      )}
                    </svg>
                    <span className="absolute -right-1 -bottom-1 rounded-full border border-[#a77a45]/60 bg-[#f7eedf] px-1.5 py-0.5 text-sm">
                      {selectedDeco.symbol}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 text-center sm:text-left">
                    <div className="font-display text-xl font-semibold text-[#391c22]">{selectedRecipe.name}</div>
                    <div className="text-xs text-[#664b3d]">{selectedRecipe.description}</div>
                    <div className="mt-1 text-xs italic text-[#681d2a]">
                      “{craftTag || 'With love from Evermore'}” · {selectedDeco.name}
                    </div>
                    {wrapPhase !== 'idle' && (
                      <div className="mt-2 inline-flex items-center gap-1.5 rounded bg-[#183b32] px-2.5 py-1 text-xs font-semibold text-[#f7eedf]">
                        {wrapPhase === 'paper' && <><Gift className="h-3.5 w-3.5" /> Folding wrapping paper…</>}
                        {wrapPhase === 'scissors' && <><Scissors className="h-3.5 w-3.5" /> Trimming silk ribbon…</>}
                        {wrapPhase === 'bow' && <><Sparkles className="h-3.5 w-3.5" /> Tying the bow & seal…</>}
                        {wrapPhase === 'done' && <><Check className="h-3.5 w-3.5" /> Gift ready in your hands!</>}
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-semibold tracking-wider text-[#681d2a] uppercase">1. Choose Toy</div>
                  <div className="grid gap-2 md:grid-cols-2">
                    {CRAFT_RECIPES.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        disabled={isWrapping}
                        onClick={() => setCraftRecipe(r.id)}
                        className={`rounded border p-2.5 text-left text-sm ${craftRecipe === r.id ? 'border-[#681d2a] bg-[#eadbc0]' : 'border-[#a77a45]/35 bg-[#f7eedf]'}`}
                      >
                        <div className="font-semibold">{r.name}</div>
                        <div className="text-xs text-[#664b3d]">{r.description}</div>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <div className="mb-1.5 text-xs font-semibold tracking-wider text-[#681d2a] uppercase">2. Wrapping Paper</div>
                    <div className="flex flex-wrap gap-2">
                      {WRAPPING_PAPERS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          disabled={isWrapping}
                          onClick={() => setCraftPaper(p.color)}
                          className={`flex items-center gap-2 rounded border px-2.5 py-1.5 text-xs ${craftPaper === p.color ? 'border-[#391c22] ring-1 ring-[#681d2a]' : 'border-[#a77a45]/40'}`}
                        >
                          <span className="h-3.5 w-3.5 rounded-full border border-black/20" style={{ backgroundColor: p.color }} />
                          <span>{p.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1.5 text-xs font-semibold tracking-wider text-[#681d2a] uppercase">3. Silk Ribbon</div>
                    <div className="flex flex-wrap gap-2">
                      {RIBBON_COLORS.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          disabled={isWrapping}
                          onClick={() => setCraftRibbon(r.color)}
                          className={`flex items-center gap-2 rounded border px-2.5 py-1.5 text-xs ${craftRibbon === r.color ? 'border-[#391c22] ring-1 ring-[#681d2a]' : 'border-[#a77a45]/40'}`}
                        >
                          <span className="h-3.5 w-3.5 rounded-full border border-black/20" style={{ backgroundColor: r.color }} />
                          <span>{r.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div>
                  <div className="mb-1.5 text-xs font-semibold tracking-wider text-[#681d2a] uppercase">4. Finishing Decoration</div>
                  <div className="flex flex-wrap gap-2">
                    {GIFT_DECORATIONS.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        disabled={isWrapping}
                        onClick={() => setCraftDecoration(d.id)}
                        className={`flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs ${craftDecoration === d.id ? 'border-[#681d2a] bg-[#eadbc0] font-semibold' : 'border-[#a77a45]/40 bg-[#f7eedf]'}`}
                      >
                        <span>{d.symbol}</span>
                        <span>{d.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold tracking-wider text-[#681d2a] uppercase">5. Gift Tag Message</label>
                  <input
                    value={craftTag}
                    disabled={isWrapping}
                    onChange={(e) => setCraftTag(e.target.value)}
                    maxLength={60}
                    className="w-full rounded border border-[#a77a45]/50 bg-[#fbf5e9] px-3 py-2 text-sm text-[#2b1d17]"
                  />
                </div>
                <div className="grid gap-2 sm:grid-cols-[1.25fr_1fr]">
                  <button
                    type="button"
                    disabled={isWrapping}
                    onClick={startWrapSequence}
                    className="evermore-btn-forest flex w-full items-center justify-center gap-2 rounded-md py-2.5 text-sm font-semibold disabled:opacity-60"
                  >
                    <Gift className="h-4 w-4" />
                    {isWrapping ? 'Wrapping Your Gift…' : 'Wrap & Hold Gift Box'}
                  </button>
                  {onOpenMailbox && (
                    <button
                      type="button"
                      onClick={() => onOpenMailbox()}
                      className="evermore-btn-burgundy flex w-full items-center justify-center gap-2 rounded-md px-3 py-2.5 text-xs font-semibold"
                    >
                      <Mail className="h-4 w-4" />
                      Send to a Friend’s Postbox
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* SANTA & GRAND MEMORY TREE (Ornaments + Private Gift Code Redemption) */}
        {(modal === 'santa' || modal === 'treeGift') && (() => {
          const isTree = modal === 'treeGift';
          const addOrnament = () => {
            const cleanNote = ornNote.trim();
            if (!cleanNote) {
              setOrnNotice('Write a short memory or wish first.');
              return;
            }
            if (ornaments.some((o) => o.note.trim().toLowerCase() === cleanNote.toLowerCase())) {
              setOrnNotice('That memory is already hanging on the tree.');
              return;
            }
            if (ornaments.length >= MEMORY_ORNAMENTS_CAP) {
              setOrnNotice(`The display branch holds ${MEMORY_ORNAMENTS_CAP} ornaments — remove one to hang another.`);
              return;
            }
            const symMeta = ORNAMENT_SYMBOLS.find((s) => s.id === ornSymbol) ?? ORNAMENT_SYMBOLS[0];
            const next: MemoryOrnament[] = [
              {
                id: `orn_${Date.now()}`,
                label: `${symMeta.label} Ornament`,
                note: cleanNote.slice(0, 120),
                sender: (ornSender.trim() || appearance.name || 'Traveler').slice(0, 28),
                symbol: ornSymbol,
                color: ornColor,
                visibility: ornVisibility,
                createdAt: new Date().toLocaleDateString(),
              },
              ...ornaments,
            ];
            setOrnaments(next);
            saveMemoryOrnaments(next);
            setOrnNote('');
            setOrnNotice('Hung your ornament on the Grand Memory Tree (saved on this device).');
          };
          const removeOrnament = (id: string) => {
            const next = ornaments.filter((o) => o.id !== id);
            setOrnaments(next);
            saveMemoryOrnaments(next);
          };
          return (
            <div>
              <h2 className="font-display text-3xl font-semibold text-[#391c22]">
                {modal === 'santa' ? 'Santa’s Personal Delivery' : 'Grand Memory Tree'}
              </h2>
              <p className="mt-1 text-sm text-[#664b3d]">
                {isTree
                  ? 'Hang a personal holiday ornament on the village tree or redeem a private gift delivery code.'
                  : 'Enter your personal delivery code. Codes are verified securely on the server so private gifts stay private.'}
              </p>
              {isTree && (
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTreeTab('ornaments')}
                    className={`rounded border px-3 py-1.5 text-xs font-semibold ${treeTab === 'ornaments' ? 'border-[#a77a45] bg-[#183b32] text-[#f7eedf]' : 'border-[#a77a45]/40 bg-[#f6ecda] text-[#3a251c]'}`}
                  >
                    Memory Ornaments ({ornaments.length}/{MEMORY_ORNAMENTS_CAP})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTreeTab('code')}
                    className={`rounded border px-3 py-1.5 text-xs font-semibold ${treeTab === 'code' ? 'border-[#a77a45] bg-[#681d2a] text-[#f7eedf]' : 'border-[#a77a45]/40 bg-[#f6ecda] text-[#3a251c]'}`}
                  >
                    Private Gift Code
                  </button>
                </div>
              )}
              <div className="evermore-ornament-rule my-4" />

              {isTree && treeTab === 'ornaments' ? (
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2.5 rounded-md border border-[#a77a45]/45 bg-[#fbf5e9] p-3.5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#681d2a]">Hang an Ornament</div>
                    <input
                      value={ornSender}
                      onChange={(e) => setOrnSender(e.target.value)}
                      placeholder={`Your name (default: ${appearance.name})`}
                      className="w-full rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs text-[#2b1d17]"
                    />
                    <textarea
                      value={ornNote}
                      onChange={(e) => setOrnNote(e.target.value)}
                      maxLength={120}
                      rows={3}
                      placeholder="Write a favorite memory, wish, or note…"
                      className="w-full resize-none rounded border border-[#a77a45]/50 bg-white px-2.5 py-1.5 text-xs text-[#2b1d17]"
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ORNAMENT_SYMBOLS.map((sym) => (
                        <button
                          key={sym.id}
                          type="button"
                          onClick={() => setOrnSymbol(sym.id)}
                          className={`rounded border px-2 py-1 text-xs ${ornSymbol === sym.id ? 'border-[#681d2a] bg-[#eadbc0] font-semibold' : 'border-[#a77a45]/35 bg-[#f7eedf]'}`}
                        >
                          {sym.glyph} {sym.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {ORNAMENT_COLORS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            aria-label={`Ornament color ${hex}`}
                            onClick={() => setOrnColor(hex)}
                            className={`h-5 w-5 rounded-full border-2 ${ornColor === hex ? 'border-[#2b1d17] scale-110' : 'border-white/70'}`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      <select
                        value={ornVisibility}
                        onChange={(e) => setOrnVisibility(e.target.value as 'public' | 'private')}
                        className="rounded border border-[#a77a45]/50 bg-white px-2 py-1 text-[11px]"
                      >
                        <option value="public">Public (on tree)</option>
                        <option value="private">Private (device only)</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={addOrnament}
                      className="evermore-btn-burgundy flex w-full items-center justify-center gap-1.5 rounded px-3 py-2 text-xs font-semibold"
                    >
                      <Sparkles className="h-3.5 w-3.5" /> Hang Ornament
                    </button>
                    {ornNotice && <div className="rounded bg-[#e2ece7] px-2.5 py-1.5 text-[11px] text-[#183b32]">{ornNotice}</div>}
                    <div className="text-[10px] text-[#6e5242]">
                      Stored locally on this device (`localStorage`). Shared cross-player tree syncing requires a persistent database.
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#681d2a]">Hanging on the Tree</div>
                    {ornaments.length === 0 ? (
                      <div className="rounded border border-dashed border-[#a77a45]/50 bg-[#fbf5e9]/60 p-4 text-xs text-[#6e5242]">
                        No ornaments hung yet. Add the first keepsake memory to light up the branches!
                      </div>
                    ) : (
                      <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                        {ornaments.map((o) => {
                          const sym = ORNAMENT_SYMBOLS.find((s) => s.id === o.symbol) ?? ORNAMENT_SYMBOLS[0];
                          return (
                            <div key={o.id} className="flex items-start gap-2.5 rounded border border-[#a77a45]/40 bg-[#fbf5e9] p-2.5 text-xs">
                              <span
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm text-[#fff9ec] shadow"
                                style={{ backgroundColor: o.color, border: '1px solid #c99d5a' }}
                              >
                                {sym.glyph}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="font-medium text-[#2b1d17]">“{o.note}”</div>
                                <div className="mt-0.5 text-[10px] text-[#6e5242]">
                                  — {o.sender} · {o.visibility === 'private' ? 'Private' : 'Public'} · {o.createdAt}
                                </div>
                              </div>
                              <button
                                type="button"
                                aria-label="Remove ornament"
                                onClick={() => removeOrnament(o.id)}
                                className="rounded p-1 text-[#7c202e] hover:bg-[#f6e4e6]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex gap-2">
                    <input
                      value={giftCode}
                      onChange={(e) => setGiftCode(e.target.value.toUpperCase())}
                      placeholder={modal === 'santa' ? 'Try SANTA-2026' : 'Try EVERMORE-TREE'}
                      className="flex-1 rounded border border-[#a77a45]/60 bg-[#fbf5e9] px-3 py-2.5 font-mono text-sm text-[#2b1d17]"
                    />
                    <button
                      type="button"
                      onClick={() => void redeemGiftCode(modal === 'santa' ? 'santa' : 'tree')}
                      className="evermore-btn-burgundy rounded px-5 py-2 text-sm font-semibold"
                    >
                      Redeem
                    </button>
                  </div>
                  {giftResult && (
                    <div className={`mt-4 rounded border p-4 text-sm ${giftResult.ok ? 'border-[#183b32]/40 bg-[#e2ece7] text-[#14332a]' : 'border-[#7c202e]/40 bg-[#f6e4e6] text-[#5e1822]'}`}>
                      <div className="font-semibold">{giftResult.msg}</div>
                      {giftResult.letterText && <p className="mt-2 italic">“{giftResult.letterText}”</p>}
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })()}

        {/* SECRET POST OFFICE & OWNER INBOX */}
        {(modal === 'postOffice' || modal === 'ownerInbox') && (() => {
          const activeStationery = STATIONERY_STYLES.find((s) => s.id === postStationery) ?? STATIONERY_STYLES[0];
          const activeStamp = STAMP_MARKS.find((s) => s.id === postStamp) ?? STAMP_MARKS[0];
          const recipientName = postRecipient.trim() || 'Evermore Keeper';
          return (
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#391c22]">Secret Post Office</h2>
            <p className="mt-1 text-sm text-[#664b3d]">
              A little secret, just between us. Whatever you leave here is meant for <strong>{recipientName}</strong>&apos;s eyes only.
            </p>
            <p className="mt-1 text-[11px] text-[#7a5a48]">
              Note: This keepsake form stores local copies on-device. For persistent cross-account delivery, redemption codes, and the 3D Gift Atelier, visit the Evermore Post Office &amp; Gift Atelier below.
            </p>
            {onOpenMailbox && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => onOpenMailbox()}
                  className="evermore-btn-primary rounded-lg px-3.5 py-1.5 text-xs font-semibold"
                >
                  Open Post Office &amp; Gift Atelier
                </button>
              </div>
            )}
            <div className="evermore-ornament-rule my-4" />
            <div className="grid gap-5 md:grid-cols-2">
              {/* Public member submission with recipient, stationery & wax seal */}
              <div className="space-y-2.5">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#681d2a]"><Mail className="h-4 w-4" /> Write a Sealed Letter</h3>
                <input
                  value={postRecipient}
                  onChange={(e) => setPostRecipient(e.target.value)}
                  placeholder="Recipient name (e.g., Evermore Keeper)"
                  className="w-full rounded border border-[#a77a45]/45 bg-[#fbf5e9] px-2.5 py-1.5 text-xs text-[#2b1d17]"
                />
                <div className="flex flex-wrap gap-1.5">
                  {STATIONERY_STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setPostStationery(st.id)}
                      className={`rounded border px-2 py-1 text-[11px] font-medium ${postStationery === st.id ? 'border-[#681d2a] ring-1 ring-[#681d2a]' : 'border-[#a77a45]/40'}`}
                      style={{ backgroundColor: st.bg, color: st.ink }}
                    >
                      {st.name}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[#664b3d]">Seal:</span>
                    {WAX_SEALS.map((ws) => (
                      <button
                        key={ws.id}
                        type="button"
                        aria-label={`Wax seal ${ws.name}`}
                        onClick={() => setPostSeal(ws.color)}
                        className={`h-5 w-5 rounded-full border-2 ${postSeal === ws.color ? 'border-[#2b1d17] scale-110' : 'border-white/70'}`}
                        style={{ backgroundColor: ws.color }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    {STAMP_MARKS.map((sm) => (
                      <button
                        key={sm.id}
                        type="button"
                        onClick={() => setPostStamp(sm.id)}
                        className={`rounded border px-1.5 py-0.5 text-[10px] ${postStamp === sm.id ? 'border-[#681d2a] bg-[#eadbc0] font-semibold' : 'border-[#a77a45]/35 bg-[#f7eedf]'}`}
                      >
                        {sm.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div
                  className="rounded-md border p-3 transition-colors"
                  style={{ backgroundColor: activeStationery.bg, borderColor: activeStationery.border, color: activeStationery.ink }}
                >
                  <div className="mb-2 flex items-center justify-between border-b border-black/10 pb-1.5">
                    <input
                      value={postSubject}
                      onChange={(e) => setPostSubject(e.target.value)}
                      placeholder="Letter subject…"
                      className="w-full bg-transparent text-sm font-semibold outline-none"
                    />
                    <span className="ml-2 shrink-0 rounded border border-dashed border-[#681d2a]/45 px-1.5 py-0.5 text-[10px]">{activeStamp.label}</span>
                  </div>
                  <textarea
                    value={postMessage}
                    onChange={(e) => setPostMessage(e.target.value)}
                    placeholder="Write your holiday message…"
                    rows={4}
                    className="w-full resize-none bg-transparent text-sm outline-none"
                  />
                  <div className="mt-1 flex items-center justify-between text-[11px] opacity-80">
                    <span>From: {postAnon ? 'Anonymous' : appearance.name}</span>
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: postSeal }} /> Wax Sealed
                    </span>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={postAnon} onChange={(e) => setPostAnon(e.target.checked)} />
                  Send anonymously
                </label>
                <button type="button" onClick={() => void submitPostLetter()} className="evermore-btn-burgundy flex w-full items-center justify-center gap-2 rounded py-2 text-xs font-semibold">
                  <Send className="h-3.5 w-3.5" /> Seal & Deliver Letter
                </button>
                {postStatus && <div className="rounded bg-[#e2ece7] p-2 text-xs text-[#183b32]">{postStatus}</div>}

                {/* Local Keepsake Copy Viewer */}
                {sentLetters.length > 0 && (
                  <div className="border-t border-[#a77a45]/30 pt-2">
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#681d2a]">Your Keepsake Copies (Local)</div>
                    <div className="flex flex-wrap gap-1.5">
                      {sentLetters.map((ltr) => (
                        <button
                          key={ltr.id}
                          type="button"
                          onClick={() => setReadingLetter(ltr)}
                          className="flex items-center gap-1.5 rounded border border-[#a77a45]/40 bg-[#f7eedf] px-2 py-1 text-[11px] hover:bg-[#eadbc0]"
                        >
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: ltr.seal }} />
                          <span className="max-w-[110px] truncate">{ltr.subject}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {readingLetter && (() => {
                  const st = STATIONERY_STYLES.find((s) => s.id === readingLetter.stationery) ?? STATIONERY_STYLES[0];
                  const sm = STAMP_MARKS.find((s) => s.id === readingLetter.stamp) ?? STAMP_MARKS[0];
                  return (
                    <div className="rounded border p-3 text-xs" style={{ backgroundColor: st.bg, borderColor: st.border, color: st.ink }}>
                      <div className="flex items-center justify-between font-semibold">
                        <span>{readingLetter.subject}</span>
                        <button type="button" onClick={() => setReadingLetter(null)} className="underline">Close</button>
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap italic">“{readingLetter.message}”</p>
                      <div className="mt-2 flex items-center justify-between text-[10px] opacity-75">
                        <span>{sm.name} · {readingLetter.sentAt}</span>
                        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: readingLetter.seal }} />
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Owner-Only Protected Inbox */}
              <div className="space-y-2.5 border-t border-[#a77a45]/30 pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-5">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#183b32]"><Lock className="h-4 w-4" /> Owner Private Inbox</h3>
                {!ownerToken ? (
                  <div className="space-y-2">
                    <p className="text-xs text-[#664b3d]">Protected by server-side authorization. Normal members cannot read private mail.</p>
                    <input
                      type="password"
                      value={ownerPass}
                      onChange={(e) => setOwnerPass(e.target.value)}
                      placeholder="Owner passcode (default: EVERMORE-OWNER)"
                      className="w-full rounded border border-[#a77a45]/50 bg-[#fbf5e9] px-3 py-2 text-sm"
                    />
                    <button type="button" onClick={() => void loginOwner()} className="evermore-btn-forest w-full rounded py-2 text-xs font-semibold">
                      Unlock Private Mailbox
                    </button>
                    {ownerErr && <div className="text-xs text-[#7c202e]">{ownerErr}</div>}
                  </div>
                ) : (
                  <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                    {ownerMail.map((m) => (
                      <div key={m.id} className="rounded border border-[#a77a45]/40 bg-[#fbf5e9] p-2.5 text-xs">
                        <div className="font-semibold text-[#391c22]">{m.subject}</div>
                        <div className="text-[#664b3d]">From {m.senderName} · {m.status}</div>
                        <p className="mt-1">{m.message}</p>
                        <div className="mt-2 flex gap-2">
                          <button type="button" onClick={() => void updateMailStatus(m.id, 'accepted')} className="underline text-[#183b32]">Accept</button>
                          <button type="button" onClick={() => void updateMailStatus(m.id, 'archived')} className="underline text-[#664b3d]">Archive</button>
                          <button type="button" onClick={() => void updateMailStatus(m.id, 'delete')} className="underline text-[#7c202e]">Delete</button>
                        </div>
                      </div>
                    ))}
                    <div className="border-t border-[#a77a45]/30 pt-2">
                      <div className="mb-1 font-semibold text-xs">Issue New Delivery Code</div>
                      <div className="flex gap-1.5">
                        <input value={newCodeText} onChange={(e) => setNewCodeText(e.target.value)} placeholder="CODE" className="w-24 rounded border border-[#a77a45]/40 px-2 py-1 text-xs" />
                        <input value={newCodeGift} onChange={(e) => setNewCodeGift(e.target.value)} placeholder="Gift name" className="flex-1 rounded border border-[#a77a45]/40 px-2 py-1 text-xs" />
                        <select value={newCodeType} onChange={(e) => setNewCodeType(e.target.value as 'santa' | 'tree')} className="rounded border border-[#a77a45]/40 text-xs">
                          <option value="santa">Santa</option>
                          <option value="tree">Tree</option>
                        </select>
                      </div>
                      <button type="button" onClick={() => void createOwnerCode()} className="mt-1.5 w-full rounded bg-[#681d2a] py-1 text-xs font-semibold text-[#f7eedf]">Add Code</button>
                      <div className="mt-2 text-[11px] text-[#664b3d]">{ownerCodes.length} active code(s) registered.</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
          );
        })()}

        {/* WISH MACHINE */}
        {modal === 'wishMachine' && (
          <div className="text-center">
            <h2 className="font-display text-3xl font-semibold text-[#391c22]">Antique Wishing Machine</h2>
            <p className="mt-1 text-sm text-[#664b3d]">Turn the brass crank to draw a gentle New Year wish for your journal. Cost: 2 Snowflakes (you have {hud.snowflakes}).</p>
            <div className="evermore-ornament-rule my-4" />
            <button type="button" onClick={onDrawWish} className="evermore-btn-burgundy inline-flex items-center gap-2 rounded-md px-6 py-2.5 text-sm font-semibold">
              <Sparkles className="h-4 w-4" /> Draw a Wish
            </button>
            {wishes.length > 0 && (
              <div className="mt-5 rounded border border-[#a77a45]/50 bg-[#fbf5e9] p-4 italic text-[#391c22]">
                “{wishes[0].text}”
              </div>
            )}
          </div>
        )}

        {/* EXPANSION MODALS: 3-Size Mystery Machine, Snowman Garden, Dance Hall, Conservatory, Photo Atelier, Gift Shop, Notice Board */}
        {(modal === 'mysteryMachine' ||
          modal === 'snowman' ||
          modal === 'danceHall' ||
          modal === 'conservatory' ||
          modal === 'photoBooth' ||
          modal === 'giftShop' ||
          modal === 'noticeBoard') && (
          <ExpansionModals
            modal={modal}
            snowflakes={hud.snowflakes}
            appearance={appearance}
            snowman={snowman}
            onUpdateSnowman={onUpdateSnowman}
            photos={photos}
            onTakePhoto={onTakePhoto}
            onCaptureSnapshot={onCaptureSnapshot}
            quests={quests}
            onStartGiftShopOrder={onStartGiftShopOrder}
            giftShopBusy={Boolean(hud.giftShopOrder)}
            onTriggerEmote={onTriggerEmote}
            onSelectChannel={onSetRadioChannel}
            onSpinMysterySize={onSpinMysterySize}
            onOpenGiftItem={onOpenGiftItem}
            onGiveGiftToNpc={onGiveGiftToNpc}
            onPlaceGiftUnderTree={onPlaceGiftUnderTree}
            onCompleteQuest={onCompleteQuest}
            onClose={onClose}
          />
        )}

        {modal === 'cinema' && (
          <CinemaModal
            onScreeningChange={(active) => onCinemaScreeningChange?.(active)}
            onClose={onClose}
          />
        )}

        {modal === 'wishWall' && (
          <WishWallModal
            onWishPinned={(text) => onWishPinned?.(text)}
            onClose={onClose}
          />
        )}

        {/* WARDROBE (Live 3D Preview + Outfit Slots + FPP Sleeve/Glove Customization) */}
        {modal === 'wardrobe' && (() => {
          const saveOutfitSlot = () => {
            const label = outfitSlotName.trim() || `${appearance.name || 'Outfit'} ${savedOutfits.length + 1}`;
            const next: SavedOutfitSlot[] = [
              { id: `outfit_${Date.now()}`, label, appearance: { ...appearance } },
              ...savedOutfits,
            ].slice(0, 6);
            setSavedOutfits(next);
            setOutfitSlotName('');
            try { localStorage.setItem(OUTFITS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
          };
          const deleteOutfitSlot = (id: string) => {
            const next = savedOutfits.filter((o) => o.id !== id);
            setSavedOutfits(next);
            try { localStorage.setItem(OUTFITS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
          };
          return (
            <div>
              <h2 className="font-display text-3xl font-semibold text-[#391c22]">Avatar Wardrobe</h2>
              <p className="mt-1 text-sm text-[#664b3d]">Inspect your outfit live in 3D — updates both your village avatar and first-person sleeves & mittens.</p>
              <div className="evermore-ornament-rule my-4" />
              <div className="grid gap-5 md:grid-cols-[240px_1fr]">
                <div className="space-y-4">
                  <WardrobePreview appearance={appearance} />
                  {/* Saved Outfit Slots */}
                  <div className="rounded-md border border-[#a77a45]/40 bg-[#fbf5e9] p-3">
                    <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#681d2a]">Saved Outfits</div>
                    <div className="flex gap-1.5">
                      <input
                        value={outfitSlotName}
                        onChange={(e) => setOutfitSlotName(e.target.value.slice(0, 18))}
                        placeholder="Slot name…"
                        className="min-w-0 flex-1 rounded border border-[#a77a45]/45 bg-white/80 px-2 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={saveOutfitSlot}
                        className="evermore-btn-forest flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold"
                      >
                        <Save className="h-3 w-3" /> Save
                      </button>
                    </div>
                    {savedOutfits.length === 0 ? (
                      <div className="mt-2 text-[11px] italic text-[#664b3d]">No saved looks yet.</div>
                    ) : (
                      <div className="mt-2 space-y-1.5">
                        {savedOutfits.map((slot) => (
                          <div key={slot.id} className="flex items-center justify-between gap-1 rounded border border-[#a77a45]/30 bg-[#f7eedf] px-2 py-1 text-xs">
                            <button
                              type="button"
                              onClick={() => onUpdateAppearance({ ...slot.appearance })}
                              className="flex min-w-0 flex-1 items-center gap-1.5 text-left font-medium text-[#391c22] hover:underline"
                            >
                              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: slot.appearance.coatColor }} />
                              <span className="truncate">{slot.label}</span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${slot.label}`}
                              onClick={() => deleteOutfitSlot(slot.id)}
                              className="p-0.5 text-[#7c202e] hover:opacity-80"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-[#681d2a]">Character Name</label>
                      <input
                        value={appearance.name}
                        onChange={(e) => onUpdateAppearance(patchAvatarField(appearance, 'name', e.target.value.slice(0, 20)))}
                        className="mt-1 w-full rounded border border-[#a77a45]/50 bg-[#fbf5e9] px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#681d2a]">Presentation</div>
                      <div className="flex gap-1.5">
                        {(['female', 'male'] as const).map((pres) => (
                          <button
                            key={pres}
                            type="button"
                            onClick={() => onUpdateAppearance(patchAvatarField(appearance, 'presentation', pres))}
                            className={`flex-1 rounded border px-3 py-1.5 text-xs font-semibold capitalize ${
                              (appearance.presentation ?? 'female') === pres
                                ? 'border-[#a77a45] bg-[#681d2a] text-[#f7eedf]'
                                : 'border-[#a77a45]/40 bg-[#f7eedf] text-[#391c22]'
                            }`}
                          >
                            {pres}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#681d2a]">Curated Outfit Looks</div>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {OUTFIT_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => onUpdateAppearance({ ...appearance, ...preset.patch })}
                          className="flex items-center gap-1.5 rounded border border-[#a77a45]/40 bg-[#f7eedf] px-2 py-1.5 text-left text-[11px] font-medium text-[#391c22] hover:bg-[#eadbc0]"
                        >
                          <span className="flex shrink-0 -space-x-1">
                            <span className="h-3.5 w-3.5 rounded-full border border-white/80" style={{ backgroundColor: preset.patch.coatColor }} />
                            <span className="h-3.5 w-3.5 rounded-full border border-white/80" style={{ backgroundColor: preset.patch.scarfColor }} />
                          </span>
                          <span className="truncate">{preset.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <SwatchRow label="Coat (FPP sleeves)" colors={AVATAR_PRESETS.coatColors} value={appearance.coatColor}
                      onChange={(c) => onUpdateAppearance(patchAvatarField(appearance, 'coatColor', c))} />
                    <SwatchRow label="Fur Trim" colors={AVATAR_PRESETS.trimColors} value={appearance.trimColor}
                      onChange={(c) => onUpdateAppearance(patchAvatarField(appearance, 'trimColor', c))} />
                    <SwatchRow label="Scarf" colors={AVATAR_PRESETS.scarfColors} value={appearance.scarfColor}
                      onChange={(c) => onUpdateAppearance(patchAvatarField(appearance, 'scarfColor', c))} />
                    <SwatchRow label="Hat Color" colors={AVATAR_PRESETS.hatColors} value={appearance.hatColor}
                      onChange={(c) => onUpdateAppearance(patchAvatarField(appearance, 'hatColor', c))} />
                    <SwatchRow label="Mittens (FPP hands)" colors={AVATAR_PRESETS.gloveColors} value={appearance.gloveColor}
                      onChange={(c) => onUpdateAppearance(patchAvatarField(appearance, 'gloveColor', c))} />
                    <SwatchRow label="Winter Boots" colors={AVATAR_PRESETS.bootColors} value={appearance.bootColor}
                      onChange={(c) => onUpdateAppearance(patchAvatarField(appearance, 'bootColor', c))} />
                    <SwatchRow label="Skin Tone" colors={AVATAR_PRESETS.skinTones} value={appearance.skinTone}
                      onChange={(c) => onUpdateAppearance(patchAvatarField(appearance, 'skinTone', c))} />
                    <SwatchRow label="Hair Color" colors={AVATAR_PRESETS.hairColors} value={appearance.hairColor}
                      onChange={(c) => onUpdateAppearance(patchAvatarField(appearance, 'hairColor', c))} />
                    <SwatchRow label="Eye Color" colors={AVATAR_PRESETS.eyeColors} value={appearance.eyeColor ?? '#1b1412'}
                      onChange={(c) => onUpdateAppearance(patchAvatarField(appearance, 'eyeColor', c))} />
                    <div>
                      <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#681d2a]">Face Style</div>
                      <div className="flex flex-wrap gap-1.5">
                        {(['classic', 'cheerful', 'gentle'] as const).map((fs) => (
                          <button
                            key={fs}
                            type="button"
                            onClick={() => onUpdateAppearance(patchAvatarField(appearance, 'faceStyle', fs))}
                            className={`rounded border px-2.5 py-1 text-xs capitalize ${
                              (appearance.faceStyle ?? 'classic') === fs
                                ? 'border-[#a77a45] bg-[#681d2a] text-[#f7eedf]'
                                : 'border-[#a77a45]/40 bg-[#f7eedf]'
                            }`}
                          >
                            {fs}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#681d2a]">Hair Style</div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['wavy', 'long', 'bob', 'braids', 'short'] as const).map((hs) => (
                        <button key={hs} type="button" onClick={() => onUpdateAppearance(patchAvatarField(appearance, 'hairStyle', hs))}
                          className={`rounded border px-3 py-1 text-xs capitalize ${appearance.hairStyle === hs ? 'bg-[#681d2a] text-[#f7eedf] border-[#a77a45]' : 'bg-[#f7eedf] border-[#a77a45]/40'}`}>
                          {hs}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#681d2a]">Winter Hat</div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['beret', 'beanie', 'earmuffs', 'tophat', 'none'] as const).map((h) => (
                        <button key={h} type="button" onClick={() => onUpdateAppearance(patchAvatarField(appearance, 'hatStyle', h))}
                          className={`rounded border px-3 py-1 text-xs capitalize ${appearance.hatStyle === h ? 'bg-[#681d2a] text-[#f7eedf] border-[#a77a45]' : 'bg-[#f7eedf] border-[#a77a45]/40'}`}>
                          {h === 'tophat' ? 'Top Hat' : h}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* JOURNAL & INVENTORY */}
        {(modal === 'journal' || modal === 'inventory') && (
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#391c22]">
              {modal === 'journal' ? 'Village Journal & Wishes' : 'Keepsakes & Inventory'}
            </h2>
            <p className="mt-1 text-sm text-[#664b3d]">Discoveries: {collectedIds.length}/{COLLECTIBLES.length} · Snowflakes: {hud.snowflakes}</p>
            <div className="evermore-ornament-rule my-4" />
            {modal === 'journal' ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  {quests.map((q) => (
                    <div key={q.id} className="flex items-start justify-between gap-3 rounded border border-[#a77a45]/35 bg-[#f7eedf] p-3 text-sm">
                      <div>
                        <div className={`font-semibold ${q.completed ? 'text-[#183b32]' : 'text-[#391c22]'}`}>
                          {q.completed ? '✓ ' : ''}{q.title}
                        </div>
                        <div className="text-xs text-[#664b3d]">{q.description}</div>
                      </div>
                      <span className="tabular-nums text-xs font-semibold text-[#681d2a]">+{q.reward} SF</span>
                    </div>
                  ))}
                </div>
                {wishes.length > 0 && (
                  <div>
                    <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#681d2a]">Saved Wishes</div>
                    <ul className="space-y-1.5 text-sm italic">
                      {wishes.map((w) => <li key={w.id} className="rounded bg-[#fbf5e9] p-2.5">“{w.text}”</li>)}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div>
                {inventory.length === 0 ? (
                  <p className="text-sm text-[#664b3d]">Your satchel is empty. Visit Sugarplum Café, Santa’s Workshop, or explore the square for hidden keepsakes!</p>
                ) : (
                  <div className="grid gap-2.5 md:grid-cols-2">
                    {inventory.map((it) => {
                      const isUnopenedGift =
                        it.category === 'gift' &&
                        !it.opened &&
                        !it.deliveredToNpc &&
                        !it.placedUnderTree;
                      return (
                        <div key={it.id} className="rounded border border-[#a77a45]/40 bg-[#f7eedf] p-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 font-semibold text-[#391c22]">
                              <span className="h-3 w-3 shrink-0 rounded-full border border-black/15" style={{ backgroundColor: it.color }} />
                              <span>{it.opened && it.rewardName ? it.rewardName : it.name}</span>
                            </div>
                            {it.giftSize && (
                              <span className="rounded bg-[#681d2a]/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#681d2a]">
                                {it.giftSize}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-xs text-[#664b3d]">
                            {it.opened && it.rewardDescription ? it.rewardDescription : it.description}
                          </div>
                          {it.giftTag && <div className="mt-1 text-xs italic text-[#681d2a]">“{it.giftTag}”</div>}
                          {it.opened && (
                            <div className="mt-1.5 inline-block rounded bg-[#183b32]/15 px-2 py-0.5 text-[10px] font-semibold text-[#183b32]">
                              Opened{it.tier ? ` · ${it.tier}` : ''}
                            </div>
                          )}
                          {it.deliveredToNpc && (
                            <div className="mt-1.5 inline-block rounded bg-[#681d2a]/15 px-2 py-0.5 text-[10px] font-semibold text-[#681d2a]">
                              Gifted to {it.deliveredToNpc}
                            </div>
                          )}
                          {it.placedUnderTree && (
                            <div className="mt-1.5 inline-block rounded bg-[#183b32]/15 px-2 py-0.5 text-[10px] font-semibold text-[#183b32]">
                              Placed under Grand Tree
                            </div>
                          )}
                          {isUnopenedGift && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => onOpenGiftItem(it)}
                                className="evermore-btn-burgundy rounded px-2.5 py-1 text-[11px] font-semibold"
                              >
                                Open Gift
                              </button>
                              <button
                                type="button"
                                onClick={() => onGiveGiftToNpc(it)}
                                className="rounded border border-[#183b32]/40 bg-[#fbf5e9] px-2 py-1 text-[11px] font-semibold text-[#183b32] hover:bg-[#eadbc0]"
                              >
                                Give to Nearby NPC
                              </button>
                              <button
                                type="button"
                                onClick={() => onPlaceGiftUnderTree(it)}
                                className="rounded border border-[#a77a45]/50 bg-[#fbf5e9] px-2 py-1 text-[11px] font-semibold text-[#391c22] hover:bg-[#eadbc0]"
                              >
                                Place Under Grand Tree
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TRAIN TIMETABLE & BOARDING */}
        {modal === 'trainSchedule' && (
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#391c22]">Alpine Express Timetable</h2>
            <p className="mt-1 text-sm text-[#664b3d]">
              Status: <strong>{hud.trainStatusText}</strong> · Doors: <strong>{hud.trainDoorsOpen ? 'Open for Boarding' : 'Closed (In Transit)'}</strong>
            </p>
            <div className="evermore-ornament-rule my-4" />
            <div className="space-y-2">
              {getSchedule().map((s) => (
                <div key={s.station.id} className="flex items-center justify-between rounded border border-[#a77a45]/35 bg-[#f7eedf] px-3.5 py-2.5 text-sm">
                  <span className="flex items-center gap-2 font-semibold"><TrainFront className="h-4 w-4 text-[#681d2a]" /> {s.station.name}</span>
                  <span className="tabular-nums text-xs font-semibold text-[#183b32]">
                    {s.isCurrent ? (hud.trainDoorsOpen ? 'Doors Open' : 'Stopping…') : `Arriving in ${s.etaSeconds}s`}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#664b3d]">
                For passenger safety, doors only unlock when stopped at a station platform.
              </span>
              {hud.isOnTrain ? (
                <button
                  type="button"
                  disabled={!hud.trainDoorsOpen}
                  onClick={() => { onLeaveTrain(); onClose(); }}
                  className="evermore-btn-burgundy rounded px-5 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {hud.trainDoorsOpen ? `Disembark at ${hud.trainAtStationName ?? 'Station'}` : 'Wait for Next Station'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!hud.trainDoorsOpen}
                  onClick={() => {
                    if (onBoardTrain()) {
                      onCompleteQuest('q_train');
                      onClose();
                    }
                  }}
                  className="evermore-btn-forest rounded px-5 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {hud.trainDoorsOpen ? 'Board Passenger Carriage' : 'Wait for Open Doors'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* SHARED HEARTH GATHERING & ROOM CHAT */}
        {modal === 'hearthRoom' && (
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#391c22]">The Hearth Shared Room</h2>
            <p className="mt-1 text-sm text-[#664b3d]">Active room: <strong className="font-mono">{hud.roomId}</strong> · {hud.onlineCount} guest(s) present. Public chat only; private mail is never broadcast.</p>
            <div className="evermore-ornament-rule my-4" />
            <div className="mb-3 flex gap-2">
              <button type="button" onClick={() => onJoinRoom('village-1')} className={`rounded border px-3 py-1.5 text-xs font-semibold ${hud.roomId === 'village-1' ? 'bg-[#183b32] text-[#f1e8d9]' : 'bg-[#f7eedf]'}`}>Village Square 1</button>
              <button type="button" onClick={() => onJoinRoom('hearth-shared')} className={`rounded border px-3 py-1.5 text-xs font-semibold ${hud.roomId === 'hearth-shared' ? 'bg-[#681d2a] text-[#f1e8d9]' : 'bg-[#f7eedf]'}`}>Shared Hearth</button>
            </div>
            <div className="max-h-48 space-y-1.5 overflow-y-auto rounded border border-[#a77a45]/40 bg-[#fbf5e9] p-3 text-sm">
              {chatMessages.length === 0 ? (
                <div className="text-xs italic text-[#664b3d]">Say hello to guests beside the fireplace…</div>
              ) : (
                chatMessages.map((m) => (
                  <div key={m.id}><strong className="text-[#681d2a]">{m.sender}:</strong> {m.text}</div>
                ))
              )}
            </div>
            <div className="mt-3 flex gap-2">
              <input value={chatInput} onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { onSendChat(chatInput); setChatInput(''); } }}
                placeholder="Write a warm greeting…" className="flex-1 rounded border border-[#a77a45]/50 bg-[#fbf5e9] px-3 py-2 text-sm" />
              <button type="button" onClick={() => { onSendChat(chatInput); setChatInput(''); }} className="evermore-btn-burgundy rounded px-4 py-2 text-xs font-semibold">Send</button>
            </div>
          </div>
        )}

        {/* HOLLY GRAMOPHONE MULTI-CHANNEL RADIO */}
        {modal === 'radio' && (
          <div>
            <h2 className="flex items-center gap-2 font-display text-3xl font-semibold text-[#391c22]">
              <Radio className="h-6 w-6 text-[#681d2a]" /> The Holly Gramophone
            </h2>
            <p className="mt-1 text-sm text-[#664b3d]">Tune between six procedural winter soundscapes crafted for Evermore.</p>
            <div className="evermore-ornament-rule my-4" />
            <div className="grid gap-2.5 sm:grid-cols-2">
              {RADIO_CHANNELS.map((ch) => {
                const active = hud.radioChannel === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onSetRadioChannel(ch.id)}
                    className={`rounded-md border p-3 text-left transition-opacity ${
                      active
                        ? 'border-[#681d2a] bg-[#681d2a] text-[#fffdf7] shadow-sm'
                        : 'border-[#a77a45]/60 bg-[#fffdf7] text-[#2b1d17] hover:bg-[#f4e8d0]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-sm font-semibold">
                      <span>{ch.name}</span>
                      {active && <span className="text-[10px] font-bold uppercase tracking-wider text-[#f6d587]">{hud.radioPlaying ? 'Playing' : 'Paused'}</span>}
                    </div>
                    <div className={`mt-1 text-xs ${active ? 'text-[#f7eedf]' : 'text-[#5a3f32]'}`}>{ch.mood}</div>
                    <div className={`mt-0.5 text-[10px] font-semibold uppercase tracking-wider ${active ? 'text-[#e8c47a]' : 'text-[#762536]/80'}`}>{ch.location}</div>
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onToggleRadio}
                className="evermore-btn-forest flex items-center gap-2 rounded px-4 py-2 text-xs font-semibold sm:text-sm"
              >
                {hud.radioPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {hud.radioPlaying ? 'Pause Record' : 'Play Record'}
              </button>
              <button
                type="button"
                onClick={() => onUpdateAudioSettings({ ...audioSettings, musicEnabled: !(audioSettings.musicEnabled ?? true) })}
                className={`flex items-center gap-1.5 rounded border px-3 py-2 text-xs font-semibold ${
                  (audioSettings.musicEnabled ?? true)
                    ? 'border-[#183b32] bg-[#183b32] text-[#f7eedf]'
                    : 'border-[#a77a45]/50 bg-[#f6ecda] text-[#5c4030]'
                }`}
              >
                <Music className="h-3.5 w-3.5" /> Music: {(audioSettings.musicEnabled ?? true) ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={() => onUpdateAudioSettings({ ...audioSettings, ambienceEnabled: !(audioSettings.ambienceEnabled ?? true) })}
                className={`flex items-center gap-1.5 rounded border px-3 py-2 text-xs font-semibold ${
                  (audioSettings.ambienceEnabled ?? true)
                    ? 'border-[#183b32] bg-[#183b32] text-[#f7eedf]'
                    : 'border-[#a77a45]/50 bg-[#f6ecda] text-[#5c4030]'
                }`}
              >
                <Wind className="h-3.5 w-3.5" /> Ambience: {(audioSettings.ambienceEnabled ?? true) ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={() => onUpdateAudioSettings({ ...audioSettings, voiceEnabled: !(audioSettings.voiceEnabled ?? true) })}
                className={`flex items-center gap-1.5 rounded border px-3 py-2 text-xs font-semibold ${
                  (audioSettings.voiceEnabled ?? true)
                    ? 'border-[#183b32] bg-[#183b32] text-[#f7eedf]'
                    : 'border-[#a77a45]/50 bg-[#f6ecda] text-[#5c4030]'
                }`}
              >
                Voices: {(audioSettings.voiceEnabled ?? true) ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={() => onUpdateAudioSettings({ ...audioSettings, muted: !audioSettings.muted })}
                className="evermore-btn-burgundy flex items-center gap-2 rounded px-4 py-2 text-xs font-semibold sm:text-sm"
              >
                <Volume2 className="h-4 w-4" /> {audioSettings.muted ? 'Unmute All' : 'Mute All'}
              </button>
            </div>
            <div className="mx-auto mt-5 grid max-w-2xl gap-3 sm:grid-cols-2 md:grid-cols-4">
              <SliderRow label="Music" value={audioSettings.musicVolume} min={0} max={1} step={0.05}
                onChange={(v) => onUpdateAudioSettings({ ...audioSettings, musicVolume: v })} />
              <SliderRow label="Ambience" value={audioSettings.ambienceVolume} min={0} max={1} step={0.05}
                onChange={(v) => onUpdateAudioSettings({ ...audioSettings, ambienceVolume: v })} />
              <SliderRow label="SFX" value={audioSettings.sfxVolume} min={0} max={1} step={0.05}
                onChange={(v) => onUpdateAudioSettings({ ...audioSettings, sfxVolume: v })} />
              <SliderRow label="NPC Voices" value={audioSettings.voiceVolume ?? 0.85} min={0} max={1} step={0.05}
                onChange={(v) => onUpdateAudioSettings({ ...audioSettings, voiceVolume: v })} />
            </div>
          </div>
        )}

        {/* OLD BOOKSHOP STORY READER */}
        {modal === 'bookReader' && (() => {
          const activeBook = STORY_BOOKS.find((b) => b.id === selectedBookId) ?? STORY_BOOKS[0];
          return (
            <div>
              <h2 className="flex items-center gap-2 font-display text-3xl font-semibold text-[#391c22]">
                <BookOpen className="h-6 w-6 text-[#681d2a]" /> Old Bookshop Reading Stand
              </h2>
              <p className="mt-1 text-sm text-[#664b3d]">Leather-bound tales resting out of the falling snow.</p>
              <div className="evermore-ornament-rule my-4" />
              <div className="mb-3 flex flex-wrap gap-2">
                {STORY_BOOKS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBookId(b.id)}
                    className={`rounded border px-3 py-1.5 text-xs font-semibold ${
                      selectedBookId === b.id ? 'border-[#a77a45] bg-[#681d2a] text-[#f7eedf]' : 'border-[#a77a45]/40 bg-[#f7eedf] text-[#3a251c]'
                    }`}
                  >
                    {b.title}
                  </button>
                ))}
              </div>
              <div className="rounded-md border border-[#a77a45]/50 bg-[#fbf5e9] p-5">
                <div className="font-display text-2xl font-semibold text-[#391c22]">{activeBook.title}</div>
                <div className="mt-0.5 text-xs italic text-[#681d2a]">{activeBook.author}</div>
                <p className="mt-4 text-sm leading-relaxed text-[#3e2a20]">“{activeBook.excerpt}”</p>
              </div>
            </div>
          );
        })()}

        {/* CURIOSITY TRINKET STALL */}
        {modal === 'curiosity' && (
          <div>
            <h2 className="flex items-center gap-2 font-display text-3xl font-semibold text-[#391c22]">
              <Compass className="h-6 w-6 text-[#681d2a]" /> Curiosity Trinket Stall
            </h2>
            <p className="mt-1 text-sm text-[#664b3d]">Antique odds and ends gathered from across the Alpine valley.</p>
            <div className="evermore-ornament-rule my-4" />
            <div className="grid gap-3 sm:grid-cols-2">
              {CURIOSITY_ITEMS.map((item) => (
                <div key={item.id} className="rounded-md border border-[#a77a45]/40 bg-[#f7eedf] p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-[#391c22]">{item.name}</div>
                    <span className="font-mono text-[10px] text-[#681d2a]">{item.era}</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#664b3d]">{item.note}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, unit = '', onChange }) => (
  <label className="block text-xs">
    <div className="mb-1 flex items-center justify-between text-[#4c3429]">
      <span>{label}</span>
      <span className="tabular-nums font-mono">{Number.isInteger(step) ? value : value.toFixed(2)}{unit}</span>
    </div>
    <input
      type="range"
      className="evermore-range w-full"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
    />
  </label>
);

const SwatchRow: React.FC<{
  label: string;
  colors: string[];
  value: string;
  onChange: (c: string) => void;
}> = ({ label, colors, value, onChange }) => (
  <div>
    <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#681d2a]">{label}</div>
    <div className="flex flex-wrap gap-2">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`${label} ${c}`}
          onClick={() => onChange(c)}
          className={`h-7 w-7 rounded-full border-2 transition-transform hover:scale-105 ${value === c ? 'border-[#391c22] scale-110' : 'border-white/70'}`}
          style={{ backgroundColor: c }}
        />
      ))}
    </div>
  </div>
);

export { TRAIN_STATIONS };

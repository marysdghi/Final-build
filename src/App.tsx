import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Armchair,
  ArrowRight,
  Award,
  Backpack,
  Bell,
  BookOpen,
  Camera,
  ChevronRight,
  Coffee,
  DoorOpen,
  Eye,
  Film,
  Flame,
  Gift,
  Globe,
  Hand,
  Heart,
  HelpCircle,
  LogOut,
  Mail,
  Map as MapIcon,
  Menu,
  MessageCircle,
  Moon,
  Music,
  Pause,
  PersonStanding,
  Play,
  Radio,
  RotateCcw,
  Settings,
  Shirt,
  SkipForward,
  Smile,
  Snowflake,
  Sparkles,
  Sun,
  TrainFront,
  Users,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import { EvermoreEngine } from './game/EvermoreEngine';
import {
  ActiveModal,
  AudioSettings,
  AvatarAppearance,
  CameraMode,
  CameraSettings,
  CanonicalLocation,
  GiftShopWrapOptions,
  GiftSize,
  HudSnapshot,
  InteractableDef,
  InventoryItem,
  PhotoKeepsake,
  QuestState,
  SnowmanState,
  WeatherMode,
  WishEntry,
} from './game/types';
import {
  CAFE_MENU,
  COLLECTIBLES,
  CRAFT_RECIPES,
  DEFAULT_AVATAR,
  INITIAL_QUESTS,
  WISH_BANK,
} from './game/worldData';
import { DEFAULT_SNOWMAN, GIFT_SIZE_META } from './game/avatarLogic';
import { loadCameraSettings, saveCameraSettings } from './game/cameraLogic';
import { EmoteWheel } from './components/EmoteWheel';
import { GameModals } from './components/GameModals';
import { MailboxModal, MailboxSessionState } from './components/MailboxModal';
import { PersonalizedGiftsModal, PersonalizedGiftTab } from './components/PersonalizedGiftsModal';
import { MobileControls } from './components/MobileControls';
import { CINEMA_FILMS } from './game/builders/cinemaAuditorium';

const AVATAR_KEY = 'evermore.avatar.v1';
const SNOWMAN_KEY = 'evermore.snowman.v1';
const PHOTOS_KEY = 'evermore.photos.v1';
const WELCOMED_KEY = 'evermore.welcomed.v1';
const INITIAL_HUD: HudSnapshot = {
  stage: 'globe',
  cameraMode: 'TPP',
  zoneName: 'Grand Christmas Square',
  isSeated: false,
  isOnTrain: false,
  isOnIce: false,
  isRunning: false,
  isDrinking: false,
  interaction: null,
  heldItem: null,
  snowflakes: 18,
  collectedCount: 0,
  totalCollectibles: COLLECTIBLES.length,
  onlineCount: 1,
  roomId: 'village-1',
  trainStatusText: 'At Central Station',
  trainDoorsOpen: true,
  trainAtStationName: 'Central Station',
  fireplaceLit: true,
  treeLightsOn: true,
  santaPhase: 'flying',
  presentsRemaining: 5,
  radioChannel: 'jingle_bells',
  radioPlaying: true,
  timeOfDay: 'night',
  cafeOrder: null,
  speechBubble: null,
  playerX: 0,
  playerZ: 12.2,
  playerYaw: 0,
  toast: null,
  connected: false,
};

function loadAvatar(): AvatarAppearance {
  try {
    const raw = localStorage.getItem(AVATAR_KEY);
    if (!raw) return DEFAULT_AVATAR;
    return { ...DEFAULT_AVATAR, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_AVATAR;
  }
}

function loadSnowman(): SnowmanState {
  try {
    const raw = localStorage.getItem(SNOWMAN_KEY);
    if (!raw) return DEFAULT_SNOWMAN;
    return { ...DEFAULT_SNOWMAN, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SNOWMAN;
  }
}

function loadPhotos(): PhotoKeepsake[] {
  try {
    const raw = localStorage.getItem(PHOTOS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<EvermoreEngine | null>(null);

  const [cameraSettings, setCameraSettings] = useState<CameraSettings>(() => loadCameraSettings());
  const [audioSettings, setAudioSettings] = useState<AudioSettings>({
    masterVolume: 0.9,
    musicVolume: 0.35,
    ambienceVolume: 0.32,
    sfxVolume: 0.55,
    voiceVolume: 0.85,
    musicEnabled: true,
    ambienceEnabled: true,
    sfxEnabled: true,
    voiceEnabled: true,
    muted: false,
  });
  const [weather, setWeather] = useState<WeatherMode>('gentle');
  const [appearance, setAppearance] = useState<AvatarAppearance>(() => loadAvatar());
  const [snowman, setSnowman] = useState<SnowmanState>(() => loadSnowman());
  const [photos, setPhotos] = useState<PhotoKeepsake[]>(() => loadPhotos());
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuSection, setMenuSection] = useState<'main' | 'social' | 'settings' | 'other'>('main');
  const [welcomed, setWelcomed] = useState<boolean>(() => {
    try { return localStorage.getItem(WELCOMED_KEY) === '1'; } catch { return false; }
  });
  const [openingGift, setOpeningGift] = useState<{ item: InventoryItem; step: 'ribbon' | 'paper' | 'lid' | 'reveal' } | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(() => ({ ...INITIAL_HUD, cameraMode: loadCameraSettings().preferredMode }));
  const [modal, setModal] = useState<ActiveModal>(null);
  const [giftModalTab, setGiftModalTab] = useState<PersonalizedGiftTab>('received');
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [wishes, setWishes] = useState<WishEntry[]>([]);
  const [quests, setQuests] = useState<QuestState[]>(INITIAL_QUESTS);
  const [collectedIds, setCollectedIds] = useState<string[]>([]);
  const [chatMessages, setChatMessages] = useState<Array<{ id: string; sender: string; text: string; at: number }>>([]);
  // Kept strictly in React memory (never persisted to localStorage) for account-private mailbox access
  const [mailboxSession, setMailboxSession] = useState<MailboxSessionState | null>(null);
  const [unreadMailCount, setUnreadMailCount] = useState(0);
  const [waypoint, setWaypoint] = useState<CanonicalLocation | null>(null);
  const giftTimersRef = useRef<number[]>([]);

  // Auto-dismiss compact waypoint pin once the player arrives nearby
  useEffect(() => {
    if (!waypoint) return;
    const dist = Math.hypot(waypoint.x - hud.playerX, waypoint.z - hud.playerZ);
    if (dist < 4.2) {
      setWaypoint(null);
      engineRef.current?.showToast(`Arrived at ${waypoint.name}`);
    }
  }, [waypoint, hud.playerX, hud.playerZ]);

  // Refresh unread count whenever the mailbox session authenticates or changes
  useEffect(() => {
    if (!mailboxSession?.token) {
      setUnreadMailCount(0);
      return;
    }
    let cancelled = false;
    const pollUnread = async () => {
      try {
        const res = await fetch('/api/mailbox', {
          headers: { Authorization: `Bearer ${mailboxSession.token}` },
        });
        if (res.status === 401 && !cancelled) {
          setMailboxSession(null);
          setUnreadMailCount(0);
          return;
        }
        const data = await res.json();
        if (!cancelled && res.ok && data.ok && typeof data.unreadCount === 'number') {
          setUnreadMailCount(data.unreadCount);
        }
      } catch {
        // Keep last known count on transient hiccups
      }
    };
    void pollUnread();
    const timer = window.setInterval(() => void pollUnread(), 30000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [mailboxSession?.token]);

  const completeQuest = useCallback((id: string) => {
    setQuests((prev) =>
      prev.map((q) => {
        if (q.id === id && !q.completed) {
          engineRef.current?.addSnowflakes(q.reward);
          engineRef.current?.showToast(`Quest Complete: ${q.title} (+${q.reward} SF)`);
          return { ...q, completed: true };
        }
        return q;
      })
    );
  }, []);

  const dismissWelcome = useCallback(() => {
    setWelcomed(true);
    try { localStorage.setItem(WELCOMED_KEY, '1'); } catch { /* ignore */ }
  }, []);

  const openModal = useCallback((next: ActiveModal) => {
    if (next) setEmoteOpen(false);
    setModal(next);
    engineRef.current?.setModalOpen(Boolean(next), next === 'map');
  }, []);

  // Mount isolated Three.js engine ONCE
  useEffect(() => {
    if (!mountRef.current) return;
    const autostart = new URLSearchParams(window.location.search).get('autostart') === '1';
    const initialCam = loadCameraSettings();
    const initialAv = loadAvatar();

    const engine = new EvermoreEngine(
      mountRef.current,
      initialCam,
      initialAv,
      audioSettings,
      autostart,
      {
        onHudUpdate: (snap) => setHud(snap),
        onInteract: (item: InteractableDef) => {
          if (item.kind === 'cafe_counter') openModal('cafe');
          else if (item.kind === 'post_office') openModal('postOffice');
          else if (item.kind === 'workshop_bench') openModal('workshop');
          else if (item.kind === 'santa') openModal('santa');
          else if (item.kind === 'christmas_tree') openModal('treeGift');
          else if (item.kind === 'wish_machine') openModal('wishMachine');
          else if (item.kind === 'mystery_machine') openModal('mysteryMachine');
          else if (item.kind === 'train_board') openModal('trainSchedule');
          else if (item.kind === 'radio') openModal('radio');
          else if (item.kind === 'hearth_room') openModal('hearthRoom');
          else if (item.kind === 'cinema') openModal('cinema');
          else if (item.kind === 'wish_wall') openModal('wishWall');
          else if (item.kind === 'atelier_table') { setGiftModalTab('atelier'); openModal('giftAtelier'); }
          else if (item.kind === 'atelier_counter') { setGiftModalTab('redeem'); openModal('giftAtelier'); }
          else if (item.kind === 'atelier_pickup') { setGiftModalTab('received'); openModal('giftAtelier'); }
          else if (item.kind === 'atelier_desk') { setGiftModalTab('desk'); openModal('giftAtelier'); }
        },
        onCollect: (collectibleId: string) => {
          const def = COLLECTIBLES.find((c) => c.id === collectibleId);
          if (!def) return;
          setCollectedIds((prev) => {
            if (prev.includes(collectibleId)) return prev;
            const next = [...prev, collectibleId];
            if (next.length >= 3) completeQuest('q_bells');
            return next;
          });
          setInventory((prev) => [
            {
              id: `col_${collectibleId}`,
              name: def.name,
              category: 'collectible',
              description: def.note,
              color: def.color,
              acquiredAt: new Date().toISOString(),
            },
            ...prev,
          ]);
          engine.addSnowflakes(3);
          engine.showToast(`Found ${def.name} (+3 SF)`);
        },
        onPerspectiveSwitched: (mode: CameraMode) => {
          setCameraSettings((prev) => {
            const next = { ...prev, preferredMode: mode };
            saveCameraSettings(next);
            return next;
          });
          completeQuest('q_perspective');
        },
        onRoomChat: (msg) => {
          setChatMessages((prev) => [...prev.slice(-40), msg]);
        },
        onOpenModal: (next) => openModal(next),
      }
    );

    engine.setCafeOrderReadyHandler((item) => {
      setInventory((prev) => [
        {
          id: `cafe_${Date.now()}`,
          name: item.name,
          category: item.category === 'dessert' ? 'dessert' : 'drink',
          description: item.description,
          color: item.color,
          accent: item.accent,
          acquiredAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      completeQuest('q_cafe');
    });

    engine.setGiftShopOrderReadyHandler((reward, opts) => {
      setInventory((prev) => [
        {
          id: `gshop_${Date.now()}`,
          name: reward.name,
          category: 'gift',
          description: reward.description,
          color: opts.paperColor,
          accent: opts.ribbonColor,
          acquiredAt: new Date().toISOString(),
          giftTag: opts.message,
          ribbonColor: opts.ribbonColor,
          decoration: opts.hasBow ? `${opts.tagStyle} bow` : `${opts.tagStyle} tag`,
          giftSize: opts.size,
          opened: false,
          rewardName: reward.name,
          rewardDescription: reward.description,
          tier: reward.tier,
        },
        ...prev,
      ]);
      completeQuest('q_workshop');
    });

    engine.updateSnowman(loadSnowman());
    engineRef.current = engine;
    return () => {
      giftTimersRef.current.forEach((t) => window.clearTimeout(t));
      giftTimersRef.current = [];
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyboard shortcut: G toggles Emote & Dance Wheel during active play; Escape closes menu drawer/emotes before Settings
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (hud.stage !== 'playing' || modal) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'KeyG' && !e.repeat) {
        e.preventDefault();
        setEmoteOpen((prev) => !prev);
      } else if (e.code === 'Escape' && (menuOpen || emoteOpen)) {
        e.preventDefault();
        e.stopPropagation();
        if (menuOpen) setMenuOpen(false);
        else setEmoteOpen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [hud.stage, modal, emoteOpen, menuOpen]);

  // Track Hearth seating quest
  useEffect(() => {
    if (hud.isSeated && hud.zoneName === 'The Hearth') {
      completeQuest('q_hearth');
    }
  }, [hud.isSeated, hud.zoneName, completeQuest]);

  const handleUpdateCameraSettings = (next: CameraSettings) => {
    setCameraSettings(next);
    saveCameraSettings(next);
    engineRef.current?.updateSettings(next);
    if (next.preferredMode !== hud.cameraMode) {
      engineRef.current?.togglePerspective();
    }
  };

  const handleUpdateAudio = (next: AudioSettings) => {
    setAudioSettings(next);
    engineRef.current?.updateAudioSettings(next);
  };

  const handleUpdateWeather = (next: WeatherMode) => {
    setWeather(next);
    engineRef.current?.updateWeather(next);
  };

  const handleUpdateAppearance = (next: AvatarAppearance) => {
    setAppearance(next);
    try { localStorage.setItem(AVATAR_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    engineRef.current?.updateAppearance(next);
  };

  const handleOrderCafe = (menuId: string): boolean => {
    const item = CAFE_MENU.find((m) => m.id === menuId);
    if (!item) return false;
    return engineRef.current?.startCafeOrder(item) ?? false;
  };

  const handleCraftGift = (recipeId: string, paperColor: string, ribbonColor: string, tag: string, decoration?: string) => {
    const rec = CRAFT_RECIPES.find((r) => r.id === recipeId);
    if (!rec) return;
    engineRef.current?.setHeldItem({ type: 'gift_box', name: rec.name, color: paperColor, accent: ribbonColor });
    setInventory((prev) => [
      {
        id: `craft_${Date.now()}`,
        name: rec.name,
        category: 'craft',
        description: rec.description,
        color: paperColor,
        ribbonColor,
        decoration,
        giftTag: tag,
        acquiredAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    engineRef.current?.showToast(`Wrapped ${rec.name}!`);
    completeQuest('q_workshop');
  };

  const handleDrawWish = () => {
    if (!engineRef.current?.spendSnowflakes(2)) return;
    const text = WISH_BANK[Math.floor(Math.random() * WISH_BANK.length)];
    setWishes((prev) => [{ id: `w_${Date.now()}`, text, date: new Date().toISOString() }, ...prev]);
    engineRef.current?.showToast('A wish has been added to your journal.');
  };

  const handleSpinMysterySize = async (size: GiftSize): Promise<InventoryItem | null> => {
    const cost = GIFT_SIZE_META[size].cost;
    if (!engineRef.current?.spendSnowflakes(cost)) return null;
    try {
      const res = await fetch('/api/machines/mystery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ size }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.reward) {
        engineRef.current?.playVendingDispenseSfx();
        setInventory((prev) => [data.reward, ...prev]);
        engineRef.current?.showToast(`Dispensed ${data.reward.name}!`);
        return data.reward;
      }
      engineRef.current?.addSnowflakes(cost);
      engineRef.current?.showToast(data.message || 'Could not dispense gift right now.');
    } catch {
      engineRef.current?.addSnowflakes(cost);
      engineRef.current?.showToast('Could not dispense gift right now.');
    }
    return null;
  };

  const handleStartGiftShopOrder = async (opts: GiftShopWrapOptions): Promise<boolean> => {
    const cost = GIFT_SIZE_META[opts.size].cost;
    if (!engineRef.current?.spendSnowflakes(cost)) return false;
    try {
      const res = await fetch('/api/machines/mystery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ size: opts.size }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.reward) {
        const started = engineRef.current?.startGiftShopOrder(opts, {
          name: data.reward.name,
          description: data.reward.description,
          tier: data.reward.tier || opts.size,
          color: opts.paperColor,
          accent: opts.ribbonColor,
        });
        if (!started) {
          engineRef.current?.addSnowflakes(cost);
          return false;
        }
        return true;
      }
      engineRef.current?.addSnowflakes(cost);
      engineRef.current?.showToast(data.message || 'Could not place gift order right now.');
    } catch {
      engineRef.current?.addSnowflakes(cost);
      engineRef.current?.showToast('Could not place gift order right now.');
    }
    return false;
  };

  const handleOpenGiftItem = (item: InventoryItem) => {
    if (item.opened) return;
    setInventory((prev) => prev.map((it) => (it.id === item.id ? { ...it, opened: true } : it)));
    giftTimersRef.current.forEach((t) => window.clearTimeout(t));
    giftTimersRef.current = [];
    setOpeningGift({ item, step: 'ribbon' });
    engineRef.current?.playGiftOpenSfx();
    giftTimersRef.current.push(window.setTimeout(() => setOpeningGift({ item, step: 'paper' }), 420));
    giftTimersRef.current.push(window.setTimeout(() => setOpeningGift({ item, step: 'lid' }), 860));
    giftTimersRef.current.push(window.setTimeout(() => setOpeningGift({ item, step: 'reveal' }), 1300));
  };

  const handleGiveGiftToNpc = (item: InventoryItem): boolean => {
    if (item.deliveredToNpc || item.placedUnderTree) return false;
    const npcName = engineRef.current?.giveGiftToNearestNpc();
    if (!npcName) {
      engineRef.current?.showToast('Move closer to a villager to give a gift.');
      return false;
    }
    setInventory((prev) => prev.map((it) => (it.id === item.id ? { ...it, deliveredToNpc: npcName } : it)));
    engineRef.current?.showToast(`Gifted ${item.name} to ${npcName}!`);
    return true;
  };

  const handlePlaceGiftUnderTree = (item: InventoryItem) => {
    if (item.placedUnderTree || item.deliveredToNpc) return;
    engineRef.current?.placeGiftUnderTree(item.color, item.ribbonColor || '#e8c47a', item.giftSize || 'medium');
    setInventory((prev) => prev.map((it) => (it.id === item.id ? { ...it, placedUnderTree: true } : it)));
  };

  const handleUpdateSnowman = (next: SnowmanState) => {
    setSnowman(next);
    try { localStorage.setItem(SNOWMAN_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    engineRef.current?.updateSnowman(next);
  };

  const handleTakePhoto = (photo: PhotoKeepsake) => {
    engineRef.current?.playCameraShutterSfx();
    setPhotos((prev) => {
      const next = [photo, ...prev].slice(0, 12);
      try { localStorage.setItem(PHOTOS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
    engineRef.current?.showToast('Postcard saved to your keepsake album!');
  };

  const keyLabel = cameraSettings.toggleKey.replace(/^Key/, '').replace(/^Digit/, '');
  const isFoodHeld =
    hud.heldItem?.type === 'yule_log' ||
    hud.heldItem?.type === 'gingerbread' ||
    hud.heldItem?.type === 'pastry';
  const canDrink =
    hud.heldItem?.type === 'hot_chocolate' ||
    hud.heldItem?.type === 'cinnamon_latte' ||
    hud.heldItem?.type === 'iced_drink';
  const canConsume = canDrink || isFoodHeld;

  const getDynamicPromptAction = (item: InteractableDef) => {
    if (item.kind === 'fireplace') return hud.fireplaceLit ? 'Bank Fire' : 'Light Fire';
    if (item.kind === 'tree_lights') return hud.treeLightsOn ? 'Dim Lights' : 'Light Tree';
    if (item.kind === 'train_board') return hud.trainDoorsOpen ? 'Board Train' : 'En Route';
    if (item.kind === 'square_bell') return 'Ring the Bell';
    if (item.kind === 'postbox' || item.kind === 'post_office') return 'Read Letter';
    if (item.kind === 'christmas_tree') return 'Open Gift';
    if (item.kind === 'gift_shop') return 'Wrap Gift';
    if (item.kind === 'workshop_bench') return 'Craft Gift';
    if (item.kind === 'cafe_counter') return 'Order Treat';
    if (item.kind === 'bakery_stall') return 'Browse Treats';
    if (item.kind === 'radio') return 'Tune Radio';
    if (item.kind === 'photo_booth') return 'Take Postcard';
    if (item.kind === 'dance_console') return 'Dance & Music';
    if (item.kind === 'snowman_spot') return 'Dress Snowman';
    if (item.kind === 'wish_wall') return 'Pin a Wish';
    if (item.kind === 'notice_board') return 'Read Notes';
    if (item.kind === 'wish_machine') return 'Draw Wish';
    if (item.kind === 'mystery_machine') return 'Turn Crank';
    if (item.kind === 'book_stand') return 'Read Story';
    if (item.kind === 'curiosity_stand') return 'Inspect';
    if (item.kind === 'hearth_room') return 'Join Hearth';
    if (item.kind === 'conservatory_spot') return 'Rest Here';
    if (item.kind === 'seat') return 'Sit Down';
    if (item.kind === 'pet') return `Pet ${item.label.replace(/^Pet\s+/i, '') || 'Friend'}`;
    if (item.kind === 'santa') return 'Greet Santa';
    if (item.kind === 'npc') return 'Say Hello';
    if (item.kind === 'collectible') return 'Collect';
    if (item.kind === 'door' && item.doorId) {
      const isOpen = hud.doorStates?.[item.doorId] ?? true;
      return isOpen ? 'Close Door' : 'Open Door';
    }
    if (item.kind === 'cinema') {
      return hud.insideCinema ? 'Leave Cinema' : 'Enter Cinema';
    }
    if (item.kind === 'table_place' && item.tableId) {
      const onTable = hud.tableItems?.[item.tableId];
      if (onTable && !hud.heldItem) return `Pick up ${onTable}`;
      if (!onTable && hud.heldItem) return `Set down ${hud.heldItem.name}`;
      if (onTable) return `Holding ${onTable}`;
      return 'Set Table';
    }
    return item.promptAction;
  };

  const getInteractionMeta = (item: InteractableDef): { icon: React.ReactNode; desc: string } => {
    switch (item.kind) {
      case 'door': {
        const isOpen = item.doorId ? (hud.doorStates?.[item.doorId] ?? true) : true;
        return {
          icon: <DoorOpen className="h-[18px] w-[18px] text-[#762536]" />,
          desc: isOpen ? 'Warm candlelight glows inside' : 'Step indoors out of the snowfall',
        };
      }
      case 'cafe_counter':
      case 'bakery_stall':
        return {
          icon: <Coffee className="h-[18px] w-[18px] text-[#762536]" />,
          desc: 'Hot cocoa, vanilla lattes & pastries',
        };
      case 'train_board':
        return {
          icon: <TrainFront className="h-[18px] w-[18px] text-[#762536]" />,
          desc: hud.trainDoorsOpen ? 'Carriage doors are open now' : 'Currently gliding around the village',
        };
      case 'postbox':
      case 'post_office':
        return {
          icon: <Mail className="h-[18px] w-[18px] text-[#762536]" />,
          desc: 'Letters & wrapped keepsakes inside',
        };
      case 'square_bell':
        return {
          icon: <Bell className="h-[18px] w-[18px] text-[#762536]" />,
          desc: 'Ring chimes across the snowy square',
        };
      case 'gift_shop':
      case 'workshop_bench':
      case 'christmas_tree':
        return {
          icon: <Gift className="h-[18px] w-[18px] text-[#762536]" />,
          desc: 'Ornaments, ribbons & festive gifts',
        };
      case 'cinema':
        return {
          icon: <Film className="h-[18px] w-[18px] text-[#762536]" />,
          desc: 'Cozy Christmas short films inside',
        };
      case 'fireplace':
        return {
          icon: <Flame className="h-[18px] w-[18px] text-[#762536]" />,
          desc: hud.fireplaceLit ? 'Crackling fire warms the parlour' : 'Kindle a warm hearth fire',
        };
      case 'hearth_room':
        return {
          icon: <Flame className="h-[18px] w-[18px] text-[#254B3A]" />,
          desc: 'Gather by the shared fireplace',
        };
      case 'tree_lights':
        return {
          icon: <Sparkles className="h-[18px] w-[18px] text-[#254B3A]" />,
          desc: hud.treeLightsOn ? 'Golden bulbs glow on the pine' : 'Light up the Grand Memory Tree',
        };
      case 'radio':
        return {
          icon: <Radio className="h-[18px] w-[18px] text-[#254B3A]" />,
          desc: 'Vintage carols & crackling vinyl',
        };
      case 'dance_console':
        return {
          icon: <Music className="h-[18px] w-[18px] text-[#762536]" />,
          desc: 'Pick a holiday tune & dance',
        };
      case 'photo_booth':
        return {
          icon: <Camera className="h-[18px] w-[18px] text-[#762536]" />,
          desc: 'Capture a keepsake village postcard',
        };
      case 'seat':
      case 'conservatory_spot':
        return {
          icon: <Armchair className="h-[18px] w-[18px] text-[#254B3A]" />,
          desc: 'Take a cozy pause & watch the snow',
        };
      case 'table_place':
        return {
          icon: <Coffee className="h-[18px] w-[18px] text-[#762536]" />,
          desc: hud.heldItem ? 'Set down or swap your held treat' : 'Check the café table setting',
        };
      case 'pet':
        return {
          icon: <Heart className="h-[18px] w-[18px] text-[#762536]" />,
          desc: 'Give a gentle pat to your friend',
        };
      case 'npc':
      case 'santa':
        return {
          icon: <MessageCircle className="h-[18px] w-[18px] text-[#254B3A]" />,
          desc: 'Hear a warm holiday greeting',
        };
      case 'snowman_spot':
        return {
          icon: <Snowflake className="h-[18px] w-[18px] text-[#254B3A]" />,
          desc: 'Style scarves, hats & carrot nose',
        };
      case 'book_stand':
        return {
          icon: <BookOpen className="h-[18px] w-[18px] text-[#762536]" />,
          desc: 'Browse illustrated winter stories',
        };
      case 'wish_wall':
      case 'notice_board':
      case 'wish_machine':
        return {
          icon: <Sparkles className="h-[18px] w-[18px] text-[#762536]" />,
          desc: 'Village notes & New Year wishes',
        };
      case 'mystery_machine':
      case 'curiosity_stand':
        return {
          icon: <Gift className="h-[18px] w-[18px] text-[#254B3A]" />,
          desc: 'Discover tiny seasonal treasures',
        };
      case 'collectible':
        return {
          icon: <Snowflake className="h-[18px] w-[18px] text-[#254B3A]" />,
          desc: 'Add to your Evermore collection',
        };
      default:
        return {
          icon: <Hand className="h-[18px] w-[18px] text-[#762536]" />,
          desc: item.promptAction,
        };
    }
  };

  return (
    <div
      className="relative h-screen w-screen overflow-hidden"
      style={{ background: 'linear-gradient(180deg, #0b1322 0%, #161822 68%, #261613 100%)' }}
    >
      {/* Single Optimized Victorian Christmas Parlor Backdrop (shown behind live transparent 3D globe) */}
      {hud.stage !== 'playing' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-1000 ease-out"
          style={{ opacity: hud.stage === 'entering' ? 0 : 1 }}
        >
          <img
            src="/assets/evermore-landing-bg.webp"
            alt=""
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center select-none"
          />
          {/* Measured soft edge vignette preserving window & hearth warmth while ensuring crisp title legibility */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 84% 76% at 50% 50%, transparent 46%, rgba(6, 9, 18, 0.34) 100%), linear-gradient(180deg, rgba(7, 11, 22, 0.28) 0%, transparent 28%, transparent 74%, rgba(10, 6, 6, 0.36) 100%)',
            }}
          />
          {/* Whisper-light ambient drifting snow specks (CSS-only, respects prefers-reduced-motion) */}
          <div className="absolute inset-0 overflow-hidden">
            {[
              { left: '14%', size: '3px', dur: '14s', delay: '-2s' },
              { left: '24%', size: '2px', dur: '18s', delay: '-7s' },
              { left: '34%', size: '2.5px', dur: '16s', delay: '-4s' },
              { left: '44%', size: '2px', dur: '19s', delay: '-11s' },
              { left: '58%', size: '2px', dur: '17s', delay: '-5s' },
              { left: '66%', size: '3px', dur: '15s', delay: '-9s' },
              { left: '78%', size: '2px', dur: '20s', delay: '-13s' },
              { left: '86%', size: '2.5px', dur: '16s', delay: '-3s' },
            ].map((s, idx) => (
              <span
                key={idx}
                className="evermore-ambient-speck"
                style={{
                  left: s.left,
                  width: s.size,
                  height: s.size,
                  animationDuration: s.dur,
                  animationDelay: s.delay,
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Isolated Full-Viewport WebGL Canvas Mount (transparent over parlor backdrop during showcase) */}
      <div ref={mountRef} data-testid="evermore-canvas-mount" className="relative z-10 h-full w-full" />

      {/* MINIMAL CINEMATIC TITLE OVERLAY */}
      {hud.stage === 'globe' && (
        <div
          className="pointer-events-none fixed inset-0 z-20 flex h-[100dvh] flex-col items-center justify-between px-4 sm:px-8"
          style={{
            paddingTop: 'max(1.25rem, env(safe-area-inset-top))',
            paddingBottom: 'max(1.65rem, env(safe-area-inset-bottom))',
          }}
        >
          {/* Minimal Circular Corner Medallions: Sound (Left) & Settings (Right) */}
          <button
            type="button"
            aria-label={(audioSettings.musicEnabled ?? true) ? 'Mute background music' : 'Play background music'}
            title={(audioSettings.musicEnabled ?? true) ? 'Mute music' : 'Play music'}
            aria-pressed={audioSettings.musicEnabled ?? true}
            onClick={() => handleUpdateAudio({ ...audioSettings, musicEnabled: !(audioSettings.musicEnabled ?? true) })}
            className="evermore-corner-medallion pointer-events-auto fixed top-4 left-4 z-30 flex h-11 w-11 items-center justify-center sm:top-6 sm:left-6"
          >
            {(audioSettings.musicEnabled ?? true) ? (
              <Music className="h-[18px] w-[18px]" strokeWidth={1.7} />
            ) : (
              <VolumeX className="h-[18px] w-[18px]" strokeWidth={1.7} />
            )}
          </button>

          <button
            type="button"
            aria-label="Open settings"
            title="Settings"
            onClick={() => openModal('settings')}
            className="evermore-corner-medallion pointer-events-auto fixed top-4 right-4 z-30 flex h-11 w-11 items-center justify-center sm:top-6 sm:right-6"
          >
            <Settings className="h-[18px] w-[18px]" strokeWidth={1.7} />
          </button>

          {/* Upper-Center Refined Serif Brand Lockup */}
          <header className="mt-14 flex max-w-xl flex-col items-center text-center sm:mt-0">
            <div className="mb-1 flex items-center gap-2.5 text-[#f0d18d] sm:gap-3.5" aria-hidden="true">
              <span className="h-px w-14 bg-gradient-to-r from-transparent to-[#e8c57b]/85 sm:w-28" />
              <svg viewBox="0 0 36 36" className="h-6 w-6 drop-shadow-[0_0_12px_rgba(248,214,136,0.75)] sm:h-7 sm:w-7">
                <path
                  d="M18 1 L20.1 13.8 L30 9 L22.2 15.9 L35 18 L22.2 20.1 L30 27 L20.1 22.2 L18 35 L15.9 22.2 L6 27 L13.8 20.1 L1 18 L13.8 15.9 L6 9 L15.9 13.8 Z"
                  fill="#fae4ae"
                />
              </svg>
              <span className="h-px w-14 bg-gradient-to-l from-transparent to-[#e8c57b]/85 sm:w-28" />
            </div>
            <h1 className="evermore-title-champagne font-display text-[2.35rem] font-semibold leading-[0.95] tracking-[0.22em] text-balance sm:text-[3.55rem] sm:tracking-[0.26em] md:text-[4rem]">
              EVERMORE
            </h1>
            <p
              className="mt-1.5 flex items-center gap-2.5 font-display text-[15px] italic tracking-[0.07em] text-[#f5e7cb] sm:mt-2 sm:text-[19px] sm:tracking-[0.08em]"
              style={{ textShadow: '0 2px 14px rgba(4, 7, 16, 0.94)' }}
            >
              <span className="h-px w-5 bg-gradient-to-r from-transparent to-[#e3be76]/85 sm:w-8" aria-hidden="true" />
              <span>A Little World of Christmas Magic</span>
              <span className="h-px w-5 bg-gradient-to-l from-transparent to-[#e3be76]/85 sm:w-8" aria-hidden="true" />
            </p>
          </header>

          {/* Bottom Minimal Action Pair: Enter Evermore (Primary) & Shake Globe (Secondary) */}
          <div className="pointer-events-auto flex flex-col items-center gap-3.5 sm:gap-4">
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-4">
              <div className="relative flex items-center">
                <span className="hidden pr-1.5 text-[#e6c278] sm:inline" aria-hidden="true">
                  <svg viewBox="0 0 18 22" className="h-5 w-4 drop-shadow-[0_0_6px_rgba(232,190,104,0.45)]">
                    <path d="M18 11 L10 5.5 L6 11 L10 16.5 Z M6 11 L1 11" fill="none" stroke="currentColor" strokeWidth="1.25" />
                    <circle cx="10" cy="11" r="1.4" fill="currentColor" />
                  </svg>
                </span>
                <button
                  type="button"
                  data-start="true"
                  onClick={() => engineRef.current?.enterVillage()}
                  className="evermore-cta-burgundy flex min-h-[50px] items-center gap-3 px-9 py-2.5 font-display text-[22px] font-semibold tracking-[0.07em] whitespace-nowrap shrink-0 sm:px-11 sm:py-2.5"
                >
                  <span>Enter Evermore</span>
                  <ArrowRight className="h-4 w-4 text-[#f6dfaa]" strokeWidth={1.85} />
                </button>
                <span className="hidden pl-1.5 text-[#e6c278] sm:inline" aria-hidden="true">
                  <svg viewBox="0 0 18 22" className="h-5 w-4 drop-shadow-[0_0_6px_rgba(232,190,104,0.45)]">
                    <path d="M0 11 L8 5.5 L12 11 L8 16.5 Z M12 11 L17 11" fill="none" stroke="currentColor" strokeWidth="1.25" />
                    <circle cx="8" cy="11" r="1.4" fill="currentColor" />
                  </svg>
                </span>
              </div>

              <button
                type="button"
                onClick={() => engineRef.current?.shakeGlobe()}
                className="evermore-cta-ghost group flex min-h-[44px] items-center gap-2 px-5 py-2 font-display text-[17px] font-medium tracking-[0.05em] whitespace-nowrap shrink-0"
              >
                <Snowflake className="h-4 w-4 text-[#e9c882] transition-transform duration-300 group-hover:rotate-45" strokeWidth={1.65} />
                <span>Shake Globe</span>
              </button>
            </div>

            {/* Delicate Centered Snowflake Divider */}
            <div className="flex items-center gap-3 text-[#eccb84]" aria-hidden="true">
              <span className="h-px w-16 bg-gradient-to-r from-transparent to-[#d6ae62]/72 sm:w-28" />
              <Snowflake className="h-4 w-4 opacity-90 drop-shadow-[0_0_8px_rgba(238,200,120,0.45)]" strokeWidth={1.4} />
              <span className="h-px w-16 bg-gradient-to-l from-transparent to-[#d6ae62]/72 sm:w-28" />
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE GAMEPLAY MINIMAL HUD */}
      {hud.stage === 'playing' && (
        <div className="pointer-events-none fixed inset-0 z-20">
          {/* Responsive Top HUD Bar (safe-area aware, zero overlap from 320px phones to desktop) */}
          <div
            className="absolute flex items-center justify-between gap-2"
            style={{
              top: 'max(10px, env(safe-area-inset-top))',
              left: 'max(12px, env(safe-area-inset-left))',
              right: 'max(12px, env(safe-area-inset-right))',
            }}
          >
            {/* Top-Left Compact Frosted-Parchment Location Panel */}
            <div
              data-testid="hud-location-pill"
              className="evermore-hud-glass-parchment relative min-w-0 flex-1 overflow-hidden rounded-2xl px-3 py-1.5 lg:flex-initial lg:rounded-lg lg:px-3.5 lg:py-2"
              style={{ maxWidth: 'min(260px, 100%)' }}
            >
              <HollyCornerAccent className="pointer-events-none absolute -top-0.5 -left-0.5 h-4 w-4 opacity-90" />
              <div className="truncate pl-1.5 font-display text-[15px] font-semibold leading-tight text-[#762536] sm:text-base lg:text-lg">
                {hud.zoneName}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 pl-1.5 text-[10px] font-semibold leading-none text-[#254B3A] tabular-nums sm:text-[11px]">
                <span className="flex items-center gap-1 whitespace-nowrap">
                  <Snowflake className="h-3 w-3 shrink-0 text-[#C6A15B]" strokeWidth={2.2} />
                  <span>{hud.snowflakes}</span>
                </span>
                <span aria-hidden="true" className="text-[#C6A15B]">·</span>
                <span className="whitespace-nowrap text-[#4A3429]">{hud.collectedCount}/{hud.totalCollectibles}</span>
                <span className="hidden sm:inline text-[#C6A15B]" aria-hidden="true">·</span>
                <span className="hidden sm:inline whitespace-nowrap text-[#4A3429]">{hud.onlineCount} online</span>
              </div>
            </div>

            {/* Top-Right Responsive Navigation: Desktop Labeled Bar + Mobile Equal-Height 3-Control Bar */}
            <div className="pointer-events-auto flex shrink-0 items-center justify-end gap-1.5">
              {/* Desktop Simplified 6-Control Bar */}
              <div className="hidden items-center gap-1.5 lg:flex">
                <button
                  type="button"
                  data-testid="camera-toggle-btn"
                  aria-label={`Switch perspective (${hud.cameraMode === 'FPP' ? 'First-Person' : 'Third-Person'})`}
                  onClick={(e) => { e.currentTarget.blur(); engineRef.current?.togglePerspective(); }}
                  className="flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0"
                  style={{
                    background: hud.cameraMode === 'FPP' ? '#762536' : '#254B3A',
                    color: '#F9F8F3',
                    border: '1px solid #C6A15B',
                  }}
                >
                  {hud.cameraMode === 'FPP' ? <Eye className="h-3.5 w-3.5" /> : <PersonStanding className="h-3.5 w-3.5" />}
                  <span>{hud.cameraMode}</span>
                  <span className="font-mono text-[10px] opacity-80">({keyLabel})</span>
                </button>
                <HudLabelBtn label="Map" title="Village Map (M)" onClick={() => { setMenuOpen(false); openModal('map'); }}>
                  <MapIcon className="h-3.5 w-3.5" />
                </HudLabelBtn>
                <button
                  type="button"
                  data-testid="hud-postbox-btn"
                  title={unreadMailCount > 0 ? `Post Office & 3 Postboxes (${unreadMailCount} unread)` : 'Post Office & 3 Victorian Postboxes'}
                  aria-label="Open Post Office and Victorian Postboxes"
                  onClick={(e) => { e.currentTarget.blur(); setMenuOpen(false); setEmoteOpen(false); openModal('mailbox'); }}
                  className="relative flex h-9 items-center gap-1 rounded-md px-2.5 text-[11px] font-medium text-[#fbf2de] transition-colors hover:brightness-110"
                  style={{
                    background: unreadMailCount > 0 ? '#762536' : 'rgba(92, 24, 37, 0.88)',
                    border: '1px solid rgba(212, 163, 89, 0.62)',
                  }}
                >
                  <Mail className="h-3.5 w-3.5 text-[#f4dcaa]" />
                  <span className="hidden xl:inline">Post</span>
                  {unreadMailCount > 0 && (
                    <span className="ml-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#e8c47a] px-1 text-[9px] font-bold text-[#2b1016]">
                      {unreadMailCount}
                    </span>
                  )}
                </button>
                <HudLabelBtn label="Emotes" title="Emotes & Dances (G)" active={emoteOpen} onClick={() => { setMenuOpen(false); setEmoteOpen((prev) => !prev); }}>
                  <Smile className="h-3.5 w-3.5" />
                </HudLabelBtn>
                <HudLabelBtn label="Wardrobe" title="Wardrobe & Clothing" onClick={() => { setMenuOpen(false); openModal('wardrobe'); }}>
                  <Shirt className="h-3.5 w-3.5" />
                </HudLabelBtn>
                <HudLabelBtn label={unreadMailCount > 0 ? `Menu (${unreadMailCount})` : 'Menu'} title="Post Office, Journal, Satchel, Memory Tree, Radio & More" active={menuOpen} onClick={() => { setEmoteOpen(false); setMenuOpen((prev) => !prev); }}>
                  {menuOpen ? <X className="h-3.5 w-3.5" /> : <Menu className="h-3.5 w-3.5" />}
                </HudLabelBtn>
                <HudLabelBtn label="Settings" title="World Atmosphere, Audio & Camera Settings" onClick={() => { setMenuOpen(false); openModal('settings'); }}>
                  <Settings className="h-3.5 w-3.5" />
                </HudLabelBtn>
              </div>

              {/* Mobile & Tablet Uniform 44px 3-Control Quick Bar: TPP/FPP | MAP | MENU */}
              <div className="flex items-center gap-1.5 lg:hidden" data-testid="mobile-top-controls">
                <button
                  type="button"
                  data-testid="mobile-camera-toggle"
                  aria-label={`Switch perspective (${hud.cameraMode === 'FPP' ? 'First-Person' : 'Third-Person'})`}
                  onClick={(e) => { e.currentTarget.blur(); engineRef.current?.togglePerspective(); }}
                  className="flex h-11 min-w-[60px] items-center justify-center gap-1 rounded-xl px-2.5 text-[11px] font-bold tracking-wide shadow-md transition-transform duration-150 active:scale-95 whitespace-nowrap shrink-0"
                  style={{
                    background: hud.cameraMode === 'FPP'
                      ? 'linear-gradient(160deg, #88293C 0%, #641B29 100%)'
                      : 'linear-gradient(160deg, #2D5A46 0%, #1E3E30 100%)',
                    color: '#F9F8F3',
                    border: '1.5px solid #C6A15B',
                    boxShadow: '0 4px 12px rgba(24, 15, 11, 0.28), inset 0 1px 0 rgba(255, 248, 234, 0.22)',
                  }}
                >
                  {hud.cameraMode === 'FPP' ? <Eye className="h-3.5 w-3.5 shrink-0" /> : <PersonStanding className="h-3.5 w-3.5 shrink-0" />}
                  <span>{hud.cameraMode}</span>
                </button>
                <button
                  type="button"
                  data-testid="mobile-map-btn"
                  aria-label="Open Village Map"
                  onClick={(e) => { e.currentTarget.blur(); setMenuOpen(false); openModal('map'); }}
                  className="evermore-hud-glass-parchment flex h-11 min-w-[60px] items-center justify-center gap-1 rounded-xl px-2.5 text-[11px] font-bold tracking-wide transition-transform duration-150 active:scale-95 whitespace-nowrap shrink-0"
                >
                  <MapIcon className="h-3.5 w-3.5 shrink-0 text-[#762536]" />
                  <span>Map</span>
                </button>
                <button
                  type="button"
                  data-testid="mobile-menu-btn"
                  aria-label="Open full feature menu"
                  aria-expanded={menuOpen}
                  onClick={(e) => { e.currentTarget.blur(); setEmoteOpen(false); setMenuOpen((prev) => !prev); }}
                  className="relative flex h-11 min-w-[64px] items-center justify-center gap-1 rounded-xl px-2.5 text-[11px] font-bold tracking-wide shadow-md transition-transform duration-150 active:scale-95 whitespace-nowrap shrink-0"
                  style={{
                    background: menuOpen
                      ? 'linear-gradient(160deg, #88293C 0%, #641B29 100%)'
                      : 'linear-gradient(155deg, rgba(249, 248, 243, 0.93) 0%, rgba(244, 232, 208, 0.90) 100%)',
                    color: menuOpen ? '#F9F8F3' : '#762536',
                    border: '1.5px solid #C6A15B',
                    boxShadow: '0 4px 12px rgba(24, 15, 11, 0.28), inset 0 1px 0 rgba(255, 250, 240, 0.65)',
                  }}
                >
                  {menuOpen ? <X className="h-3.5 w-3.5 shrink-0" /> : <Menu className="h-3.5 w-3.5 shrink-0" />}
                  <span>Menu</span>
                  {unreadMailCount > 0 && (
                    <span
                      className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#762536] px-1 text-[9px] font-bold text-[#F9F8F3]"
                      style={{ border: '1px solid #C6A15B' }}
                    >
                      {unreadMailCount}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Compact On-Screen Waypoint Compass Pill (walk to destinations without reopening full map) */}
          {waypoint && !modal && !menuOpen && (() => {
            const dx = waypoint.x - hud.playerX;
            const dz = waypoint.z - hud.playerZ;
            const dist = Math.round(Math.hypot(dx, dz));
            const targetAngle = Math.atan2(-dx, -dz);
            const relDeg = ((hud.playerYaw - targetAngle) * 180) / Math.PI;
            return (
              <div
                data-testid="waypoint-compass-pill"
                className="evermore-hud-glass-parchment pointer-events-auto absolute flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-semibold text-[#254B3A]"
                style={{
                  top: 'calc(max(10px, env(safe-area-inset-top)) + 60px)',
                  left: 'max(12px, env(safe-area-inset-left))',
                  maxWidth: 'min(260px, 78vw)',
                }}
              >
                <span
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#762536] text-[11px] font-bold text-[#F6D587]"
                  style={{ transform: `rotate(${relDeg.toFixed(0)}deg)` }}
                  aria-hidden="true"
                >
                  ↑
                </span>
                <span className="truncate font-display text-[14px] font-semibold text-[#762536]">
                  {waypoint.name}
                </span>
                <span className="shrink-0 tabular-nums text-[10px] font-bold text-[#254B3A]">
                  {dist}m
                </span>
                <button
                  type="button"
                  aria-label="Clear waypoint"
                  onClick={() => setWaypoint(null)}
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[#762536]/80 hover:bg-black/10 hover:text-[#762536]"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })()}

          {/* Categorized Storybook Parchment Drawer (Desktop + Mobile/Tablet — zero backdrop blur, one section visible at a time) */}
          {menuOpen && !modal && (
            <div
              className="pointer-events-auto fixed inset-0 z-40 flex items-end justify-center p-2 sm:items-start sm:justify-end sm:p-3 sm:pt-16"
              style={{ background: 'rgba(18, 22, 30, 0.54)' }}
              onClick={() => setMenuOpen(false)}
            >
              <div
                className="flex max-h-[82dvh] w-full max-w-[360px] flex-col overflow-hidden rounded-xl shadow-2xl sm:max-h-[calc(100dvh-5.5rem)]"
                style={{
                  background: '#F4E8D0',
                  color: '#2B1D17',
                  border: '2px solid #C6A15B',
                }}
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-label="Evermore Menu"
              >
                {/* Header */}
                <div
                  className="flex items-center justify-between px-4 py-3"
                  style={{ background: '#762536', borderBottom: '1px solid #C6A15B' }}
                >
                  <div>
                    <div className="font-display text-lg font-semibold leading-tight text-[#F9F8F3]">Evermore</div>
                    <div className="text-[11px] text-[#F4E8D0]/85">
                      {hud.zoneName} · {hud.onlineCount} online
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Close menu"
                    onClick={() => setMenuOpen(false)}
                    className="flex h-11 w-11 items-center justify-center rounded-lg text-[#F9F8F3] transition hover:bg-white/10"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Single-row Category Tabs — strictly shows ONE category at a time */}
                <div
                  className="grid grid-cols-4 gap-1 p-2"
                  style={{ background: '#F9F8F3', borderBottom: '1px solid rgba(198, 161, 91, 0.45)' }}
                  role="tablist"
                  aria-label="Menu categories"
                >
                  {(
                    [
                      { id: 'main', label: 'Main Menu' },
                      { id: 'social', label: unreadMailCount > 0 ? `Social (${unreadMailCount})` : 'Social' },
                      { id: 'settings', label: 'Settings' },
                      { id: 'other', label: 'Other' },
                    ] as const
                  ).map((tab) => {
                    const active = menuSection === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setMenuSection(tab.id)}
                        className="min-h-[44px] rounded-lg px-1.5 py-2 text-[11px] font-semibold leading-tight transition"
                        style={{
                          background: active ? '#254B3A' : 'transparent',
                          color: active ? '#F9F8F3' : '#3B2820',
                          border: active ? '1px solid #C6A15B' : '1px solid transparent',
                        }}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Active Category Body (Scrollable for compact landscape phones) */}
                <div className="flex-1 space-y-2 overflow-y-auto p-3">
                  {menuSection === 'main' && (
                    <>
                      <DrawerBtn icon={<Play className="h-4 w-4" />} label="Resume Game" accent="green" onClick={() => setMenuOpen(false)} />
                      <DrawerBtn icon={<MapIcon className="h-4 w-4" />} label="Village Map" onClick={() => { setMenuOpen(false); openModal('map'); }} />
                      <DrawerBtn
                        icon={<Mail className="h-4 w-4" />}
                        label={unreadMailCount > 0 ? `Postbox & Mail (${unreadMailCount})` : 'Postbox & Mail'}
                        accent={unreadMailCount > 0 ? 'crimson' : undefined}
                        onClick={() => { setMenuOpen(false); openModal('mailbox'); }}
                      />
                      <DrawerBtn icon={<Shirt className="h-4 w-4" />} label="Character" onClick={() => { setMenuOpen(false); openModal('wardrobe'); }} />
                      <DrawerBtn icon={<Backpack className="h-4 w-4" />} label="Inventory" onClick={() => { setMenuOpen(false); openModal('inventory'); }} />
                      <DrawerBtn icon={<BookOpen className="h-4 w-4" />} label="Quests" onClick={() => { setMenuOpen(false); openModal('journal'); }} />
                      <div className="my-1 border-t border-[#C6A15B]/45 pt-2">
                        <div className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-widest text-[#6B4E3F]">Village Attractions</div>
                        <div className="space-y-1.5">
                          <DrawerBtn icon={<Sparkles className="h-4 w-4" />} label="Memory Tree" onClick={() => { setMenuOpen(false); openModal('treeGift'); }} />
                          <DrawerBtn icon={<Music className="h-4 w-4" />} label="Radio Room" onClick={() => { setMenuOpen(false); openModal('radio'); }} />
                          <DrawerBtn
                            icon={<Film className="h-4 w-4" />}
                            label={hud.insideCinema ? 'Leave 3D Cinema' : '3D Cinema'}
                            active={Boolean(hud.insideCinema)}
                            onClick={() => {
                              setMenuOpen(false);
                              if (hud.insideCinema) engineRef.current?.leaveCinema();
                              else engineRef.current?.enterCinema();
                            }}
                          />
                          <DrawerBtn
                            icon={<Gift className="h-4 w-4" />}
                            label="Gift Atelier & Gifts"
                            onClick={() => {
                              setMenuOpen(false);
                              setGiftModalTab('atelier');
                              openModal('giftAtelier');
                            }}
                          />
                          <DrawerBtn
                            icon={<Sparkles className="h-4 w-4" />}
                            label="Redeem a Gift Code"
                            onClick={() => {
                              setMenuOpen(false);
                              setGiftModalTab('redeem');
                              openModal('giftAtelier');
                            }}
                          />
                          <DrawerBtn
                            icon={<DoorOpen className="h-4 w-4" />}
                            label={hud.insideGiftAtelier ? 'Leave 3D Gift Atelier' : 'Enter 3D Gift Atelier'}
                            active={Boolean(hud.insideGiftAtelier)}
                            onClick={() => {
                              setMenuOpen(false);
                              if (hud.insideGiftAtelier) engineRef.current?.leaveGiftAtelier();
                              else engineRef.current?.enterGiftAtelier();
                            }}
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {menuSection === 'social' && (
                    <>
                      <DrawerBtn icon={<Users className="h-4 w-4" />} label="Friends" onClick={() => { setMenuOpen(false); openModal('hearthRoom'); }} />
                      <DrawerBtn icon={<Smile className="h-4 w-4" />} label="NPC Interactions" onClick={() => { setMenuOpen(false); setEmoteOpen(true); }} />
                      <DrawerBtn
                        icon={<Mail className="h-4 w-4" />}
                        label={unreadMailCount > 0 ? `Post Office (${unreadMailCount})` : 'Post Office'}
                        accent={unreadMailCount > 0 ? 'crimson' : undefined}
                        onClick={() => { setMenuOpen(false); openModal('mailbox'); }}
                      />
                    </>
                  )}

                  {menuSection === 'settings' && (
                    <div className="space-y-2.5">
                      <div className="rounded-lg border border-[#C6A15B]/55 bg-[#F9F8F3] p-2.5">
                        <div className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-[#762536]">Audio</div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleUpdateAudio({ ...audioSettings, musicEnabled: !(audioSettings.musicEnabled ?? true) })}
                            className="flex min-h-[44px] flex-col items-center justify-center rounded-md border px-2 py-1 text-[11px] font-semibold transition"
                            style={{
                              background: (audioSettings.musicEnabled ?? true) ? '#254B3A' : '#F4E8D0',
                              color: (audioSettings.musicEnabled ?? true) ? '#F9F8F3' : '#5C4030',
                              borderColor: '#C6A15B',
                            }}
                          >
                            <Music className="mb-0.5 h-3.5 w-3.5" />
                            <span>Music</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateAudio({ ...audioSettings, ambienceEnabled: !(audioSettings.ambienceEnabled ?? true) })}
                            className="flex min-h-[44px] flex-col items-center justify-center rounded-md border px-2 py-1 text-[11px] font-semibold transition"
                            style={{
                              background: (audioSettings.ambienceEnabled ?? true) ? '#254B3A' : '#F4E8D0',
                              color: (audioSettings.ambienceEnabled ?? true) ? '#F9F8F3' : '#5C4030',
                              borderColor: '#C6A15B',
                            }}
                          >
                            <Wind className="mb-0.5 h-3.5 w-3.5" />
                            <span>Ambience</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateAudio({ ...audioSettings, voiceEnabled: !(audioSettings.voiceEnabled ?? true) })}
                            className="flex min-h-[44px] flex-col items-center justify-center rounded-md border px-2 py-1 text-[11px] font-semibold transition"
                            style={{
                              background: (audioSettings.voiceEnabled ?? true) ? '#254B3A' : '#F4E8D0',
                              color: (audioSettings.voiceEnabled ?? true) ? '#F9F8F3' : '#5C4030',
                              borderColor: '#C6A15B',
                            }}
                          >
                            <MessageCircle className="mb-0.5 h-3.5 w-3.5" />
                            <span>Voices</span>
                          </button>
                        </div>
                        <label className="mt-2 block text-[11px] font-semibold text-[#4E352A]">
                          Voice Volume · {Math.round((audioSettings.voiceVolume ?? 0.85) * 100)}%
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={audioSettings.voiceVolume ?? 0.85}
                            onChange={(e) => handleUpdateAudio({ ...audioSettings, voiceVolume: Number(e.target.value) })}
                            className="mt-1 h-2 w-full accent-[#762536]"
                          />
                        </label>
                      </div>

                      <div className="rounded-lg border border-[#C6A15B]/55 bg-[#F9F8F3] p-2.5">
                        <div className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-[#762536]">Camera & Graphics</div>
                        <div className="space-y-1.5">
                          <DrawerBtn
                            icon={hud.cameraMode === 'FPP' ? <Eye className="h-4 w-4" /> : <PersonStanding className="h-4 w-4" />}
                            label={`Camera: ${hud.cameraMode === 'FPP' ? 'First-Person' : 'Third-Person'}`}
                            onClick={() => engineRef.current?.togglePerspective()}
                          />
                          <DrawerBtn
                            icon={(hud.timeOfDay ?? 'night') === 'night' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                            label={(hud.timeOfDay ?? 'night') === 'night' ? 'Lighting: Switch to Day' : 'Lighting: Switch to Night'}
                            onClick={() => engineRef.current?.toggleTimeOfDay()}
                          />
                        </div>
                        <div className="mt-2 text-[10px] font-semibold uppercase tracking-widest text-[#6B4E3F]">Snowfall</div>
                        <div className="mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                          {(['clear', 'gentle', 'heavy', 'blizzard'] as WeatherMode[]).map((w) => (
                            <button
                              key={w}
                              type="button"
                              onClick={() => handleUpdateWeather(w)}
                              className="min-h-[44px] rounded-md border px-2 text-xs font-semibold capitalize transition"
                              style={{
                                background: weather === w ? '#762536' : '#F4E8D0',
                                color: weather === w ? '#F9F8F3' : '#3B2820',
                                borderColor: '#C6A15B',
                              }}
                            >
                              {w}
                            </button>
                          ))}
                        </div>
                      </div>

                      <DrawerBtn icon={<Settings className="h-4 w-4" />} label="Controls & All Settings" onClick={() => { setMenuOpen(false); openModal('settings'); }} />
                    </div>
                  )}

                  {menuSection === 'other' && (
                    <>
                      <DrawerBtn icon={<Award className="h-4 w-4" />} label="Achievements" onClick={() => { setMenuOpen(false); openModal('journal'); }} />
                      <DrawerBtn icon={<HelpCircle className="h-4 w-4" />} label="Help & Controls" onClick={() => { setMenuOpen(false); openModal('settings'); }} />
                      <DrawerBtn
                        icon={<LogOut className="h-4 w-4" />}
                        label="Exit to Snow Globe"
                        accent="crimson"
                        onClick={() => { setMenuOpen(false); engineRef.current?.returnToGlobe(); }}
                      />
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Subtle Antique Brass Center Reticle (First-Person Perspective Only!) */}
          {hud.cameraMode === 'FPP' && !modal && (
            <div
              className="pointer-events-none fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
              aria-hidden="true"
            >
              <div
                className="rounded-full transition-transform duration-150"
                style={{
                  width: hud.interaction ? '10px' : '5px',
                  height: hud.interaction ? '10px' : '5px',
                  border: hud.interaction ? '1.5px solid #e8c47a' : '1px solid rgba(241, 232, 217, 0.72)',
                  background: hud.interaction ? 'rgba(232, 196, 122, 0.35)' : 'rgba(241, 232, 217, 0.5)',
                }}
              />
            </div>
          )}

          {/* Transient Projected NPC / Santa Speech Bubble */}
          {hud.speechBubble?.visible && !modal && (
            <div
              className="pointer-events-none fixed z-30 max-w-[240px] -translate-x-1/2 -translate-y-full rounded-md px-3 py-2 text-xs shadow-lg"
              style={{
                left: `clamp(132px, ${hud.speechBubble.screenX}px, calc(100vw - 132px))`,
                top: `clamp(96px, ${hud.speechBubble.screenY}px, calc(100vh - 120px))`,
                background: 'rgba(247, 238, 223, 0.96)',
                color: '#2b1d17',
                border: '1px solid rgba(167, 122, 69, 0.72)',
              }}
            >
              <div className="font-display text-[11px] font-semibold tracking-wide text-[#681d2a]">{hud.speechBubble.speaker}</div>
              <div className="mt-0.5 leading-snug">{hud.speechBubble.text}</div>
            </div>
          )}

          {/* Compact Live Café Order Indicator (only while Mina is preparing) */}
          {hud.cafeOrder && !modal && (
            <div
              className="evermore-hud-glass-parchment pointer-events-none absolute z-20 w-48 rounded-xl px-3 py-1.5 text-xs"
              style={{
                top: 'calc(66px + env(safe-area-inset-top))',
                left: 'max(12px, env(safe-area-inset-left))',
              }}
            >
              <div className="flex items-center justify-between gap-2 text-[#762536]">
                <span className="truncate font-semibold">{hud.cafeOrder.itemName}</span>
                <span className="shrink-0 tabular-nums text-[10px] font-bold text-[#254B3A]">{Math.round(hud.cafeOrder.progress * 100)}%</span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#2B1D17]/12">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{ width: `${Math.round(hud.cafeOrder.progress * 100)}%`, background: '#762536' }}
                />
              </div>
            </div>
          )}

          {/* Compact Live Gift Shop Wrapping Progress (only while Greta is wrapping) */}
          {hud.giftShopOrder && !modal && (
            <div
              className="evermore-hud-glass-parchment pointer-events-none absolute z-20 w-56 rounded-xl px-3 py-1.5 text-xs"
              style={{
                top: `calc(${hud.cafeOrder ? 120 : 66}px + env(safe-area-inset-top))`,
                left: 'max(12px, env(safe-area-inset-left))',
              }}
            >
              <div className="flex items-center justify-between gap-2 text-[#762536]">
                <span className="truncate font-semibold">Greta · {hud.giftShopOrder.size} gift</span>
                <span className="shrink-0 tabular-nums text-[10px] font-bold text-[#254B3A]">{Math.round(hud.giftShopOrder.progress * 100)}%</span>
              </div>
              <div className="mt-0.5 truncate text-[10px] text-[#4A3429]">{hud.giftShopOrder.stageLabel}</div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#2B1D17]/12">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{ width: `${Math.round(hud.giftShopOrder.progress * 100)}%`, background: '#C6A15B' }}
                />
              </div>
            </div>
          )}

          {/* Toast Feedback Banner */}
          {hud.toast && !modal && (
            <div
              className="evermore-hud-glass-parchment pointer-events-none absolute left-1/2 max-w-[90vw] -translate-x-1/2 truncate rounded-full px-4 py-1.5 text-xs font-semibold tracking-wide text-[#762536]"
              style={{ top: 'calc(66px + env(safe-area-inset-top))' }}
            >
              {hud.toast}
            </div>
          )}

          {/* First-Time Welcome Invitation (compact, non-blocking, stays clear of mobile joystick!) */}
          {!welcomed && !modal && !emoteOpen && (
            <div
              className="evermore-parchment evermore-welcome-card pointer-events-auto fixed z-30 rounded-2xl p-3.5 shadow-2xl"
              role="region"
              aria-label="Welcome to Evermore"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#681d2a]">
                    Welcome to Evermore
                  </div>
                  <p className="mt-0.5 text-xs leading-snug text-[#462d24]">
                    Pick a cozy first stop or wander the square at your own pace.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={dismissWelcome}
                  className="shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold text-[#5b3d30] hover:bg-black/10"
                >
                  Explore
                </button>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[11px]">
                {[
                  { label: 'Sugarplum Café', x: -6.4, z: 3.0, yaw: Math.PI / 2 },
                  { label: 'Gift Shop', x: -3.5, z: 8.6, yaw: 1.12 },
                  { label: 'Central Station', x: 22.1, z: -9.0, yaw: -Math.PI / 2 },
                  { label: 'Snowman Garden', x: -3.2, z: 14.1, yaw: Math.PI },
                ].map((dest) => (
                  <button
                    key={dest.label}
                    type="button"
                    onClick={() => {
                      engineRef.current?.teleportToLandmark(dest.x, dest.z, dest.yaw, dest.label);
                      dismissWelcome();
                    }}
                    className="rounded border border-[#a77a45]/45 bg-[#fbf5e9]/85 px-2.5 py-1.5 text-left font-medium text-[#391c22] transition-colors hover:border-[#681d2a] hover:bg-[#f2e2c6]"
                  >
                    {dest.label}
                  </button>
                ))}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-[#a77a45]/25 pt-2 text-[10px] text-[#5c4033]">
                <span><strong className="font-mono text-[#391c22]">WASD</strong> Move</span>
                <span><strong className="font-mono text-[#391c22]">E</strong> Interact</span>
                <span><strong className="font-mono text-[#391c22]">M</strong> Map</span>
                <span><strong className="font-mono text-[#391c22]">{keyLabel}</strong> View</span>
                <span><strong className="font-mono text-[#391c22]">G</strong> Emotes</span>
              </div>
            </div>
          )}

          {/* Compact 3D Cinema Auditorium Control Bar */}
          {hud.insideCinema && !modal && (
            <div
              className="pointer-events-auto fixed left-1/2 z-30 w-[min(94vw,480px)] -translate-x-1/2 rounded-xl px-3 py-2 text-xs text-[#f7eedf] shadow-xl"
              style={{
                top: 'calc(66px + env(safe-area-inset-top))',
                background: 'rgba(18, 12, 16, 0.9)',
                border: '1px solid rgba(201, 157, 90, 0.6)',
              }}
              role="region"
              aria-label="Cinema playback controls"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-display text-sm font-semibold text-[#f3dfb8]">
                    {hud.cinemaFilmTitle || 'Christmas Short Film'}
                  </div>
                  <div className="text-[10px] text-[#d5c3a4]">
                    Reel {(hud.cinemaFilmIndex ?? 0) + 1}/{hud.cinemaFilmCount ?? CINEMA_FILMS.length} · {hud.cinemaPlaying ? 'Now Playing' : 'Paused'}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label={hud.cinemaPlaying ? 'Pause film' : 'Play film'}
                    onClick={(e) => { e.currentTarget.blur(); engineRef.current?.toggleCinemaPlay(); }}
                    className="flex h-8 items-center gap-1 rounded border border-[#c99d5a]/50 bg-[#681d2a] px-2 text-[11px] font-semibold hover:bg-[#7c2534]"
                  >
                    {hud.cinemaPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span className="hidden sm:inline">{hud.cinemaPlaying ? 'Pause' : 'Play'}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Replay film"
                    onClick={(e) => { e.currentTarget.blur(); engineRef.current?.replayCinema(); }}
                    className="flex h-8 w-8 items-center justify-center rounded border border-[#c99d5a]/40 bg-white/10 hover:bg-white/20"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next film"
                    onClick={(e) => { e.currentTarget.blur(); engineRef.current?.nextCinemaFilm(); }}
                    className="flex h-8 items-center gap-1 rounded border border-[#c99d5a]/40 bg-white/10 px-2 text-[11px] font-semibold hover:bg-white/20"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Next</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Leave Cinema"
                    onClick={(e) => { e.currentTarget.blur(); engineRef.current?.leaveCinema(); }}
                    className="flex h-8 items-center rounded border border-[#c99d5a]/50 bg-[#183b32] px-2 text-[11px] font-semibold hover:bg-[#225044]"
                  >
                    Exit
                  </button>
                </div>
              </div>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{ width: `${Math.round((hud.cinemaProgress ?? 0) * 100)}%`, background: '#e8c47a' }}
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {CINEMA_FILMS.map((film, idx) => {
                  const active = (hud.cinemaFilmIndex ?? 0) === idx;
                  return (
                    <button
                      key={film.id}
                      type="button"
                      onClick={(e) => { e.currentTarget.blur(); engineRef.current?.selectCinemaFilm(idx); }}
                      className={`rounded px-2 py-0.5 text-[10px] font-medium border transition ${
                        active
                          ? 'bg-[#c99d5a] text-[#1a100c] border-[#f0cc75] font-semibold'
                          : 'bg-white/5 text-[#eadcc2]/80 border-[#c99d5a]/25 hover:bg-white/15'
                      }`}
                    >
                      {idx + 1}. {film.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Single Unified Contextual Interaction Card (warm parchment & champagne gold, safe above mobile controls) */}
          {(hud.interaction || hud.isSeated || hud.isOnTrain || canConsume || (hud.snowballReady && !hud.isSeated)) && !modal && (() => {
            const activeMeta = hud.interaction ? getInteractionMeta(hud.interaction) : null;
            const snowballLabel = (hud.snowballCount ?? 0) > 0 ? `Throw Snowball (${hud.snowballCount})` : 'Pack Snowball';
            const consumeLabel = `${isFoodHeld ? 'Eat' : 'Sip'} ${hud.heldItem?.name}`;

            // Determine single primary prompt headline when no world interactable is focused
            let primaryIcon: React.ReactNode = <Sparkles className="h-4 w-4 text-[#762536]" />;
            let primaryTitle = '';
            let primaryDesc = '';
            let primaryActionText = '';
            let primaryDisabled = false;
            let primaryKeyHint = '';
            let onPrimaryAction: (() => void) | null = null;

            if (hud.isOnTrain) {
              primaryIcon = <TrainFront className="h-4 w-4 text-[#762536]" />;
              primaryTitle = `Alpine Express · Car ${(hud.activeCarriageIndex ?? 0) + 1}`;
              primaryDesc = hud.trainDoorsOpen
                ? `Stopped at ${hud.trainAtStationName ?? 'Central Station'} · doors open`
                : `Next stop: ${hud.trainNextStationName ?? 'Central Station'}`;
              primaryActionText = hud.trainDoorsOpen ? 'Disembark' : 'En Route';
              primaryDisabled = !hud.trainDoorsOpen;
              primaryKeyHint = 'Space';
              onPrimaryAction = () => engineRef.current?.leaveTrain();
            } else if (hud.interaction && activeMeta) {
              primaryIcon = activeMeta.icon;
              primaryTitle = hud.interaction.label;
              primaryDesc = activeMeta.desc;
              primaryActionText = getDynamicPromptAction(hud.interaction);
              primaryKeyHint = 'E';
              onPrimaryAction = () => engineRef.current?.triggerPrimaryInteract();
            } else if (hud.isSeated) {
              primaryIcon = <PersonStanding className="h-4 w-4 text-[#254B3A]" />;
              primaryTitle = 'Resting in Evermore';
              primaryDesc = 'Enjoy the cozy view or return to exploring';
              primaryActionText = 'Stand Up';
              primaryKeyHint = 'Space';
              onPrimaryAction = () => engineRef.current?.standUp();
            } else if (canConsume && hud.heldItem) {
              primaryIcon = <Coffee className="h-4 w-4 text-[#762536]" />;
              primaryTitle = hud.heldItem.name;
              primaryDesc = hud.consumeLabel ?? `${hud.heldItem.sipsRemaining ?? 3}/3 left`;
              primaryActionText = consumeLabel;
              primaryDisabled = hud.isDrinking;
              onPrimaryAction = () => engineRef.current?.takeSip();
            } else if (hud.snowballReady) {
              primaryIcon = <Snowflake className="h-4 w-4 text-[#254B3A]" />;
              primaryTitle = (hud.snowballCount ?? 0) > 0 ? 'Snowball Ready' : 'Fresh Powder';
              primaryDesc = (hud.snowballCount ?? 0) > 0 ? `${hud.snowballCount} packed in hand` : 'Scoop fresh village snow';
              primaryActionText = snowballLabel;
              primaryKeyHint = 'F';
              onPrimaryAction = () => {
                if ((hud.snowballCount ?? 0) > 0) engineRef.current?.throwSnowball();
                else engineRef.current?.scoopSnowball();
              };
            }

            // Secondary compact actions shown neatly inside the same unified card (no scattered floating pills!)
            const showSecondaryConsume = canConsume && hud.heldItem && (hud.isOnTrain || Boolean(hud.interaction) || hud.isSeated);
            const showSecondarySnowball = hud.snowballReady && !hud.isSeated && !hud.isOnTrain && (Boolean(hud.interaction) || canConsume);
            const showSecondaryStand = hud.isSeated && !hud.isOnTrain && Boolean(hud.interaction);

            const portraitClearancePx = Math.round(116 * cameraSettings.mobileButtonScale) + 28 + cameraSettings.mobileButtonOffsetY;

            return (
              <div
                data-testid="contextual-interaction-card"
                className="evermore-hud-glass-parchment evermore-mobile-context-card pointer-events-auto absolute left-1/2 -translate-x-1/2 overflow-hidden rounded-2xl p-2.5"
                style={{ '--evermore-portrait-bottom': `${portraitClearancePx}px` } as React.CSSProperties}
                role="region"
                aria-label="Contextual interaction"
              >
                <HollyCornerAccent className="pointer-events-none absolute -top-0.5 -right-0.5 h-4 w-4 -scale-x-100 opacity-75" />
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      background: 'linear-gradient(155deg, #F9F8F3 0%, #EFE2C8 100%)',
                      border: '1px solid rgba(198, 161, 91, 0.78)',
                      boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.7)',
                    }}
                  >
                    {primaryIcon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-[16px] font-semibold leading-tight text-[#762536]">
                      {primaryTitle}
                    </div>
                    <div className="truncate text-[11px] leading-snug text-[#4F392E]">
                      {primaryDesc}
                    </div>
                  </div>
                  {onPrimaryAction && (
                    <button
                      type="button"
                      disabled={primaryDisabled}
                      onClick={(e) => { e.currentTarget.blur(); onPrimaryAction!(); }}
                      className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold tracking-wide transition-transform duration-150 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
                      style={{
                        background: primaryDisabled
                          ? '#8C7A6B'
                          : 'linear-gradient(180deg, #8A2A3E 0%, #681D2B 100%)',
                        color: '#F9F8F3',
                        border: '1px solid #C6A15B',
                        boxShadow: primaryDisabled
                          ? 'none'
                          : '0 4px 12px rgba(56, 14, 24, 0.35), inset 0 1px 0 rgba(255, 244, 224, 0.3)',
                      }}
                    >
                      <span className="max-w-[144px] truncate">{primaryActionText}</span>
                      {primaryKeyHint && (
                        <span className="hidden rounded bg-black/25 px-1.5 py-0.5 font-mono text-[10px] text-[#F4E8D0] md:inline">
                          {primaryKeyHint}
                        </span>
                      )}
                    </button>
                  )}
                </div>

                {/* Train Carriage & Window Seat Controls inside the same unified card */}
                {hud.isOnTrain && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-[#C6A15B]/45 pt-2 text-[11px]">
                    <div className="flex items-center gap-1">
                      {['Parlour', 'Observation', 'Dining'].map((label, idx) => {
                        const active = (hud.activeCarriageIndex ?? 0) === idx;
                        return (
                          <button
                            key={label}
                            type="button"
                            onClick={(e) => { e.currentTarget.blur(); engineRef.current?.switchCarriage(idx); }}
                            className="rounded-lg px-2 py-1 text-[10px] font-bold transition whitespace-nowrap"
                            style={{
                              background: active ? '#254B3A' : '#F9F8F3',
                              color: active ? '#F9F8F3' : '#2B1D17',
                              border: `1px solid ${active ? '#C6A15B' : 'rgba(198, 161, 91, 0.5)'}`,
                            }}
                          >
                            Car {idx + 1} · {label}
                          </button>
                        );
                      })}
                    </div>
                    <div
                      className="flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[10px] font-semibold text-[#2B1D17]"
                      style={{ background: '#F9F8F3', border: '1px solid rgba(198, 161, 91, 0.5)' }}
                    >
                      <button
                        type="button"
                        onClick={(e) => { e.currentTarget.blur(); engineRef.current?.stepTrainSeat(-1); }}
                        className="rounded px-1.5 py-0.5 text-[#762536] hover:bg-[#F4E8D0]"
                        aria-label="Previous window seat"
                      >
                        ‹
                      </button>
                      <span className="max-w-[116px] truncate">
                        {hud.activeTrainSeatLabel ?? `Seat ${(hud.activeTrainSeatIndex ?? 0) + 1}/${hud.activeTrainSeatCount ?? 12}`}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => { e.currentTarget.blur(); engineRef.current?.stepTrainSeat(1); }}
                        className="rounded px-1.5 py-0.5 text-[#762536] hover:bg-[#F4E8D0]"
                        aria-label="Next window seat"
                      >
                        ›
                      </button>
                    </div>
                  </div>
                )}

                {/* Secondary quick actions grouped cleanly inside the unified card */}
                {(showSecondaryConsume || showSecondarySnowball || showSecondaryStand) && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#C6A15B]/40 pt-1.5">
                    {showSecondaryConsume && hud.heldItem && (
                      <button
                        type="button"
                        disabled={hud.isDrinking}
                        onClick={(e) => { e.currentTarget.blur(); engineRef.current?.takeSip(); }}
                        className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[#762536] transition active:scale-95 disabled:opacity-60 whitespace-nowrap"
                        style={{ background: '#F9F8F3', border: '1px solid rgba(198, 161, 91, 0.8)' }}
                      >
                        <Coffee className="h-3 w-3 shrink-0" />
                        <span className="max-w-[152px] truncate">{consumeLabel}</span>
                      </button>
                    )}
                    {showSecondarySnowball && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          if ((hud.snowballCount ?? 0) > 0) engineRef.current?.throwSnowball();
                          else engineRef.current?.scoopSnowball();
                        }}
                        className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[#254B3A] transition active:scale-95 whitespace-nowrap"
                        style={{ background: '#F9F8F3', border: '1px solid rgba(198, 161, 91, 0.8)' }}
                      >
                        <Snowflake className="h-3 w-3 shrink-0" />
                        <span>{snowballLabel}</span>
                      </button>
                    )}
                    {showSecondaryStand && (
                      <button
                        type="button"
                        onClick={(e) => { e.currentTarget.blur(); engineRef.current?.standUp(); }}
                        className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[#254B3A] transition active:scale-95 whitespace-nowrap"
                        style={{ background: '#F9F8F3', border: '1px solid rgba(198, 161, 91, 0.8)' }}
                      >
                        <span>Stand Up</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Subtle Desktop Control Hint Strip (hidden when train ride card occupies lower center) */}
          {!hud.isOnTrain && (
            <div
              className="pointer-events-none absolute bottom-3 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-md px-3.5 py-1 text-[11px] tracking-wide text-[#f0e4ce] md:block"
              style={{ background: 'rgba(14, 20, 32, 0.72)', border: '1px solid rgba(201, 157, 90, 0.25)' }}
            >
              WASD Move · Shift Run · Space Jump · Drag Look · {keyLabel} Switch FPP/TPP · E Interact · M Map · Esc Settings
            </div>
          )}

          {/* Mobile Responsive Touch Controls */}
          {!modal && (
            <MobileControls
              hud={hud}
              settings={cameraSettings}
              onMove={(f, r, run) => engineRef.current?.setTouchMove(f, r, run)}
              onLook={(dx, dy) => engineRef.current?.applyLookDelta(dx, dy)}
              onToggleCamera={() => engineRef.current?.togglePerspective()}
              onJump={() => engineRef.current?.triggerJump()}
              onInteract={() => engineRef.current?.triggerPrimaryInteract()}
              onSip={() => engineRef.current?.takeSip()}
            />
          )}
        </div>
      )}

      {/* EMOTE & DANCE WHEEL */}
      <EmoteWheel
        open={hud.stage === 'playing' && !modal && emoteOpen}
        activeEmote={hud.activeEmote ?? null}
        onSelect={(id) => engineRef.current?.triggerEmote(id)}
        onStop={() => engineRef.current?.stopEmote()}
        onClose={() => setEmoteOpen(false)}
      />

      {/* STEPPED GIFT UNWRAPPING REVEAL OVERLAY */}
      {openingGift && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(10, 14, 24, 0.62)' }}
        >
          <div className="evermore-parchment w-full max-w-sm rounded-lg p-6 text-center shadow-2xl">
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-[#681d2a]">
              {openingGift.step === 'ribbon' && 'Untying silk ribbon…'}
              {openingGift.step === 'paper' && 'Peeling festive paper…'}
              {openingGift.step === 'lid' && 'Lifting the lid…'}
              {openingGift.step === 'reveal' && (openingGift.item.tier || 'Holiday Keepsake')}
            </div>
            <div className="mx-auto my-4 flex h-24 w-24 items-center justify-center">
              <svg
                viewBox="0 0 100 100"
                className={`h-24 w-24 transition-transform duration-300 ${
                  openingGift.step === 'reveal' ? 'scale-110' : 'scale-100'
                }`}
              >
                <rect x="18" y="38" width="64" height="48" rx="4" fill={openingGift.item.color} stroke="#2b1d17" strokeWidth="2" />
                <g
                  style={{
                    transform:
                      openingGift.step === 'lid' || openingGift.step === 'reveal'
                        ? 'translateY(-16px) rotate(-8deg)'
                        : 'translateY(0)',
                    transformOrigin: '50px 32px',
                    transition: 'transform 320ms ease',
                  }}
                >
                  <rect x="14" y="26" width="72" height="16" rx="3" fill={openingGift.item.color} stroke="#2b1d17" strokeWidth="2" />
                </g>
                {openingGift.step === 'ribbon' && (
                  <>
                    <rect x="44" y="26" width="12" height="60" fill={openingGift.item.ribbonColor || '#e8c47a'} />
                    <rect x="18" y="56" width="64" height="10" fill={openingGift.item.ribbonColor || '#e8c47a'} />
                  </>
                )}
              </svg>
            </div>
            {openingGift.step === 'reveal' ? (
              <>
                <h3 className="font-display text-2xl font-semibold text-[#391c22]">
                  {openingGift.item.rewardName || openingGift.item.name}
                </h3>
                <p className="mt-2 text-sm text-[#573c30]">
                  {openingGift.item.rewardDescription || openingGift.item.description}
                </p>
                <button
                  type="button"
                  onClick={() => setOpeningGift(null)}
                  className="evermore-btn-forest mt-5 w-full rounded-md py-2 text-sm font-semibold"
                >
                  Keep in Satchel
                </button>
              </>
            ) : (
              <div className="font-display text-xl italic text-[#391c22]">A surprise from Evermore…</div>
            )}
          </div>
        </div>
      )}

      {/* VICTORIAN PARCHMENT MODALS */}
      <GameModals
        modal={modal}
        onClose={() => openModal(null)}
        hud={hud}
        cameraSettings={cameraSettings}
        onUpdateCameraSettings={handleUpdateCameraSettings}
        audioSettings={audioSettings}
        onUpdateAudioSettings={handleUpdateAudio}
        weather={weather}
        onUpdateWeather={handleUpdateWeather}
        appearance={appearance}
        onUpdateAppearance={handleUpdateAppearance}
        inventory={inventory}
        onAddInventory={(it) => setInventory((prev) => [it, ...prev])}
        wishes={wishes}
        onAddWish={(text) => setWishes((prev) => [{ id: `w_${Date.now()}`, text, date: new Date().toISOString() }, ...prev])}
        quests={quests}
        onCompleteQuest={completeQuest}
        collectedIds={collectedIds}
        onOrderCafe={handleOrderCafe}
        onCraftGift={handleCraftGift}
        onDrawWish={handleDrawWish}
        onSpinMysterySize={handleSpinMysterySize}
        onOpenGiftItem={handleOpenGiftItem}
        onGiveGiftToNpc={handleGiveGiftToNpc}
        onPlaceGiftUnderTree={handlePlaceGiftUnderTree}
        snowman={snowman}
        onUpdateSnowman={handleUpdateSnowman}
        photos={photos}
        onTakePhoto={handleTakePhoto}
        onCaptureSnapshot={(cap, pose) => engineRef.current?.capturePostcardDataUrl(cap, pose)}
        onStartGiftShopOrder={handleStartGiftShopOrder}
        onTriggerEmote={(em) => engineRef.current?.triggerEmote(em)}
        onTeleport={(x, z, yaw, label) => engineRef.current?.teleportToLandmark(x, z, yaw, label)}
        onBoardTrain={() => engineRef.current?.boardTrain(false) ?? false}
        onLeaveTrain={() => engineRef.current?.leaveTrain()}
        getSchedule={() => engineRef.current?.getTrainScheduleNow() ?? []}
        onReturnToGlobe={() => engineRef.current?.returnToGlobe()}
        onJoinRoom={(id) => engineRef.current?.joinRoom(id)}
        chatMessages={chatMessages}
        onSendChat={(text) => engineRef.current?.sendChat(text)}
        onSetRadioChannel={(ch, play) => {
          engineRef.current?.playRadioTuneSfx();
          engineRef.current?.setRadioChannel(ch);
          if (play && !hud.radioPlaying) engineRef.current?.toggleRadioPlaying();
        }}
        onToggleRadio={() => engineRef.current?.toggleRadioPlaying()}
        onTriggerWrapSound={(step) => engineRef.current?.triggerGiftWrapSound(step)}
        onToggleTimeOfDay={() => engineRef.current?.toggleTimeOfDay()}
        onCinemaScreeningChange={(active) => engineRef.current?.setCinemaScreening(active)}
        onWishPinned={(text) => {
          setWishes((prev) => [{ id: `ny_${Date.now()}`, text, date: new Date().toISOString() }, ...prev]);
          engineRef.current?.showToast('Wish pinned to Evermore Old Hall!');
        }}
        onSetWaypoint={(loc) => {
          setWaypoint(loc);
          engineRef.current?.showToast(`Compass pinned to ${loc.name}`);
        }}
        onOpenMailbox={() => openModal('mailbox')}
      />
      {modal === 'mailbox' && (
        <MailboxModal
          playerName={appearance.name}
          session={mailboxSession}
          onSessionChange={setMailboxSession}
          onUnreadCountChange={setUnreadMailCount}
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          onLocatePostbox={(pb) => {
            setWaypoint({
              id: pb.id,
              name: pb.label,
              x: pb.x,
              z: pb.z,
              yaw: pb.yaw,
              desc: 'Victorian Royal Pillar Postbox',
              category: 'activity',
              available: true,
            });
            openModal(null);
            engineRef.current?.showToast(`Compass pinned to ${pb.label}`);
          }}
          onVisitPostbox={(pb) => {
            engineRef.current?.teleportToLandmark(pb.visitX, pb.visitZ, pb.visitYaw, pb.label);
            openModal(null);
          }}
          onClaimGift={(item) => {
            setInventory((prev) => (prev.some((i) => i.id === item.id) ? prev : [item, ...prev]));
            engineRef.current?.showToast(`Claimed keepsake: ${item.name}!`);
          }}
          onOpenPersonalizedGifts={(tab) => {
            setGiftModalTab(tab);
            openModal('giftAtelier');
          }}
          onEnterAtelier={() => {
            openModal(null);
            engineRef.current?.enterGiftAtelier();
          }}
          onClose={() => openModal(null)}
        />
      )}
      {modal === 'giftAtelier' && (
        <PersonalizedGiftsModal
          initialTab={giftModalTab}
          playerName={appearance.name}
          session={mailboxSession}
          onSessionChange={setMailboxSession}
          onUnreadCountChange={setUnreadMailCount}
          insideGiftAtelier={hud.insideGiftAtelier}
          onEnterAtelier={() => engineRef.current?.enterGiftAtelier()}
          onClose={() => openModal(null)}
        />
      )}
      {hud.stage === 'playing' && hud.insideGiftAtelier && !modal && (
        <div className="pointer-events-auto fixed top-14 sm:top-16 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-[#d4a359]/60 bg-[#260e15]/90 px-3 py-2 text-xs text-[#f7ecd5] shadow-xl backdrop-blur-sm">
          <span className="hidden sm:inline font-display text-sm text-[#f3d494]">Gift Atelier &amp; Post Office</span>
          <button
            type="button"
            onClick={(e) => { e.currentTarget.blur(); setGiftModalTab('atelier'); openModal('giftAtelier'); }}
            className="rounded border border-[#d4a359]/50 bg-[#4b1722] px-2.5 py-1 font-semibold hover:bg-[#611e2d]"
          >
            Wrap Gift
          </button>
          <button
            type="button"
            onClick={(e) => { e.currentTarget.blur(); setGiftModalTab('redeem'); openModal('giftAtelier'); }}
            className="rounded border border-[#d4a359]/50 bg-[#4b1722] px-2.5 py-1 font-semibold hover:bg-[#611e2d]"
          >
            Redeem
          </button>
          <button
            type="button"
            onClick={(e) => { e.currentTarget.blur(); setGiftModalTab('received'); openModal('giftAtelier'); }}
            className="rounded border border-[#d4a359]/50 bg-[#4b1722] px-2.5 py-1 font-semibold hover:bg-[#611e2d]"
          >
            Parcels
          </button>
          <button
            type="button"
            onClick={(e) => { e.currentTarget.blur(); engineRef.current?.leaveGiftAtelier(); }}
            className="rounded border border-[#3d7c64]/65 bg-[#183b32] px-2.5 py-1 font-semibold hover:bg-[#225044]"
          >
            Exit
          </button>
        </div>
      )}
    </div>
  );
}

const HudLabelBtn: React.FC<{
  label: string;
  title: string;
  onClick: () => void;
  active?: boolean;
  children: React.ReactNode;
}> = ({ label, title, onClick, active, children }) => (
  <button
    type="button"
    title={title}
    aria-label={title}
    aria-pressed={active}
    onClick={(e) => { e.currentTarget.blur(); onClick(); }}
    className="flex h-9 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[#f1e8d9] transition-colors hover:border-[#c99d5a]"
    style={{
      background: active === true ? 'rgba(104, 29, 42, 0.9)' : active === false ? 'rgba(18, 25, 38, 0.58)' : 'rgba(18, 25, 38, 0.8)',
      border: active === true ? '1px solid rgba(232, 196, 122, 0.72)' : active === false ? '1px solid rgba(201, 157, 90, 0.22)' : '1px solid rgba(201, 157, 90, 0.36)',
    }}
  >
    {children}
    <span className="hidden xl:inline">{label}</span>
  </button>
);

const DrawerBtn: React.FC<{
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  accent?: 'green' | 'crimson';
  onClick: () => void;
}> = ({ icon, label, active, accent, onClick }) => {
  const isGreen = accent === 'green';
  const isCrimson = accent === 'crimson' || active;
  return (
    <button
      type="button"
      onClick={(e) => { e.currentTarget.blur(); onClick(); }}
      className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition active:scale-[0.99]"
      style={{
        background: isGreen ? '#254B3A' : isCrimson ? '#762536' : '#F9F8F3',
        color: isGreen || isCrimson ? '#F9F8F3' : '#2B1D17',
        borderColor: isGreen || isCrimson ? '#C6A15B' : 'rgba(198, 161, 91, 0.55)',
      }}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span className="shrink-0" style={{ color: isGreen || isCrimson ? '#F4E8D0' : '#762536' }}>
          {icon}
        </span>
        <span className="truncate">{label}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 opacity-65" />
    </button>
  );
};

const HollyCornerAccent: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path d="M2 14 C3 9, 8 6, 12 7 C10 10, 7 13, 2 14 Z" fill="#254B3A" opacity="0.9" />
    <path d="M11 2 C8 5, 6 8, 7 12 C11 10, 14 7, 11 2 Z" fill="#2F5E48" opacity="0.9" />
    <circle cx="8" cy="8" r="2.1" fill="#762536" stroke="#C6A15B" strokeWidth="0.55" />
    <circle cx="11.2" cy="9.2" r="1.6" fill="#8C2B3E" />
  </svg>
);



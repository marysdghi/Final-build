import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ActiveModal,
  AppStage,
  AudioSettings,
  AvatarAppearance,
  BoxCollider,
  CafeMenuItem,
  CafeOrderProgress,
  CameraMode,
  CameraSettings,
  EmoteId,
  GiftShopOrderProgress,
  GiftShopStage,
  GiftShopWrapOptions,
  GiftSize,
  HeldItem,
  HudSnapshot,
  InteractableDef,
  NpcDefinition,
  RadioChannelId,
  RemotePlayerState,
  SantaPhase,
  SnowmanState,
  SpeechBubbleState,
  TimeOfDay,
  Vec3,
  WeatherMode,
} from './types';
import { EMOTE_LIST, NPC_GIFT_RESPONSES } from './avatarLogic';
import {
  buildInteractables,
  buildWorldColliders,
  COLLECTIBLES,
  getNearestSnowZoneName,
  getTrainSchedule,
  getZoneNameAt,
  isInSnowCollectionZone,
  isPointInBuildingInterior,
  NPC_DEFINITIONS,
  NPC_VOICE_PROFILES,
  SANTA_DIALOGUES,
  SANTA_LANDING_POS,
  SEAT_ANCHORS,
  TRAIN_STATIONS,
} from './worldData';
import {
  clampPitchForMode,
  computeDualCameraFrame,
  createCameraRigState,
  dampValue,
  toggleCameraMode,
} from './cameraLogic';
import {
  createPlayerState,
  getSurfaceTypeAt,
  pushOutOfMovingTrain,
  resolveHorizontalCollisions,
  resolveSafeArrival,
  stepPlayerPhysics,
} from './physics';
import { createTextureBundle, TextureBundle } from './textures';
import {
  ActionPose,
  createCharacterRig,
  createFirstPersonArms,
  createHeldItemMesh,
  createSantaNPC,
  createTownspersonNPC,
  CharacterRig,
  FirstPersonRig,
} from './builders/avatarBuilder';
import { createSnowGlobeAssembly, GlobeAssembly } from './builders/globeBuilder';
import { buildVillageScene, VillageSceneHandles } from './builders/villageBuilder';
import { EvermoreAudio } from './audio';

interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onInteract: (item: InteractableDef) => void;
  onCollect: (collectibleId: string) => void;
  onPerspectiveSwitched: (mode: CameraMode) => void;
  onRoomChat: (msg: { id: string; sender: string; text: string; at: number }) => void;
  onOpenModal: (modal: ActiveModal) => void;
}

const SNOW_COUNT = 520;
const _tmpVec = new THREE.Vector3();
const _tmpTarget = new THREE.Vector3();
const _outPos: Vec3 = { x: 0, y: 0, z: 0 };
const _outLook: Vec3 = { x: 0, y: 0, z: 0 };

export class EvermoreEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: TextureBundle;
  private globe: GlobeAssembly;
  private globeShakePivot = new THREE.Group();
  private reducedMotion = false;
  private village: VillageSceneHandles;
  private localAvatar: CharacterRig;
  private fpArms: FirstPersonRig;
  private santa: { group: THREE.Group; sack: THREE.Mesh; armL: THREE.Group; armR: THREE.Group };
  private santaGift: THREE.Group;
  private audio = new EvermoreAudio();

  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private hudTimer = 0;
  private netTimer = 0;

  // World data
  private colliders: BoxCollider[];
  private interactables: InteractableDef[];
  private collectedIds = new Set<string>();

  // State
  private stage: AppStage = 'globe';
  private entryProgress = 0;
  private settings: CameraSettings;
  private weather: WeatherMode = 'gentle';
  private appearance: AvatarAppearance;
  private roomId = 'village-1';
  private heldItem: HeldItem | null = null;
  private isDrinking = false;
  private consumeLabel: string | null = null;
  private isOnTrain = false;
  private insideCinema = false;
  private insideGiftAtelier = false;
  private modalOpen = false;
  private snowflakesCurrency = 18;
  private toastMessage: string | null = null;
  private toastTimer = 0;

  // Globe inspection orbit (seats the heirloom globe squarely on the photographed walnut table)
  private globeYaw = 0.02;
  private globePitch = 0.12;
  private globeDist = 146;
  private snowSwirl = 0;
  private globeShakeAmp = 0;
  private globeShakePhase = 0;
  private activeEmote: EmoteId | null = null;
  private emoteTimer = 0;
  private actionPose: ActionPose = null;
  private actionPoseTimer = 0;
  private pendingSnowballThrow: { timer: number; dirX: number; dirY: number; dirZ: number } | null = null;

  // Shared player controller + Dual camera rig
  private player = createPlayerState(0, 0, 12.2, 0);
  private rig;
  private prevZone = 'Grand Christmas Square';
  private stepDistAccum = 0;
  private footprints: Array<{ mesh: THREE.Mesh; age: number }> = [];
  private skateAudioTimer = 0;
  private npcChatCooldown = 6;

  // Living Railway (all 4 stations, smooth stop, doors open, strict exit lock while moving!)
  private trainT = 0.2;
  private trainSpeed = 0.016;
  private trainDwell = 0;
  private trainDoorsOpen = false;
  private trainDoorAnim = 0;
  private trainCurrentStationId: string | null = null;
  private trainChugTimer = 0;
  private lastPassedStationId = '';

  // Living Santa Sleigh-to-Workshop Routine
  private santaPhase: SantaPhase = 'flying';
  private santaTimer = 0;
  private santaSkyAngle = 0;
  private presentsRemaining = 5;
  private sleighTakeoffYaw = Math.PI * 0.5;

  // Living World Interactive States
  private fireplaceLit = true;
  private fireplaceLevel = 1;
  private treeLightsOn = true;
  private bellSwing = 0;
  private bellVel = 0;
  private radioChannel: RadioChannelId = 'jingle_bells';
  private timeOfDay: TimeOfDay = 'night';
  private nightBlend = 1;
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private treeGlowLight!: THREE.PointLight;
  private gazeboGlowLight!: THREE.PointLight;
  private clockGlowLight!: THREE.PointLight;
  private cafeGlowLight!: THREE.PointLight;
  private starPoints!: THREE.Points;
  private readonly _daySky = new THREE.Color('#b6d0e8');
  private readonly _nightSky = new THREE.Color('#0c1220');
  private readonly _dayFog = new THREE.Color('#d2e2f0');
  private readonly _nightFog = new THREE.Color('#10192b');
  private readonly _dayHemiTop = new THREE.Color('#eef5ff');
  private readonly _nightHemiTop = new THREE.Color('#4765ad');
  private readonly _dayHemiBot = new THREE.Color('#8e9aa8');
  private readonly _nightHemiBot = new THREE.Color('#281812');
  private readonly _dayKeyCol = new THREE.Color('#fff1da');
  private readonly _nightKeyCol = new THREE.Color('#93b8ee');
  private radioPlaying = true;
  private cafeOrder: CafeOrderProgress | null = null;
  private cafeOrderItem: CafeMenuItem | null = null;
  private cafeOrderTimer = 0;
  private cafeOrderDuration = 2.6;
  private onCafeOrderReady?: (item: CafeMenuItem) => void;
  private giftShopOrder: GiftShopOrderProgress | null = null;
  private giftShopOpts: GiftShopWrapOptions | null = null;
  private giftShopReward: { name: string; description: string; tier: string; color: string; accent?: string } | null = null;
  private giftShopTimer = 0;
  private giftShopDuration = 7.2;
  private giftShopLastStage: GiftShopStage | null = null;
  private onGiftShopOrderReady?: (reward: { name: string; description: string; tier: string; color: string; accent?: string }, opts: GiftShopWrapOptions) => void;
  private activeCarriageIndex = 0;
  private activeTrainSeatIndex = 0;
  private snowballCount = 0;
  private snowballCooldown = 0;
  private snowballGeo = new THREE.SphereGeometry(0.11, 10, 8);
  private snowballMat = new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.72, metalness: 0.02 });
  private snowBurstGeo = new THREE.SphereGeometry(0.055, 6, 5);
  private snowballs: Array<{
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    age: number;
    fromNpcId?: string;
  }> = [];
  private snowBursts: Array<{
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    age: number;
    maxAge: number;
  }> = [];
  private doorStates = new Map<string, { open: boolean; anim: number }>();
  private tableItems = new Map<string, { item: HeldItem; mesh: THREE.Group }>();

  // Diverse Townsfolk NPCs
  private npcs: Array<{
    def: NpcDefinition;
    rig: CharacterRig;
    routeIdx: number;
    pauseTimer: number;
    greetCooldown: number;
    emote?: EmoteId | null;
    emoteTimer?: number;
    x: number;
    y: number;
    z: number;
    yaw: number;
  }> = [];
  private activeBubble: { speaker: string; text: string; worldPos: THREE.Vector3; timer: number } | null = null;

  // Snow particle buffers
  private snowGeo: THREE.BufferGeometry;
  private snowPoints: THREE.Points;
  private snowPositions: Float32Array;
  private snowVel: Float32Array;

  // Input state
  private keys = new Set<string>();
  private jumpQueued = false;
  private touchMove = { forward: 0, right: 0, run: false };
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Multiplayer WebSocket
  private ws: WebSocket | null = null;
  private wsConnected = false;
  private wsReconnectTimer = 0;
  private wsReconnectAttempts = 0;
  private sipTimers: number[] = [];
  private myId = '';
  private remotePlayers = new Map<string, { state: RemotePlayerState; rig: CharacterRig }>();

  // Pre-start quick autostart support
  constructor(
    container: HTMLElement,
    initialSettings: CameraSettings,
    initialAppearance: AvatarAppearance,
    initialAudio: AudioSettings,
    autostart: boolean,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.appearance = { ...initialAppearance };
    this.callbacks = callbacks;
    this.colliders = buildWorldColliders();
    this.interactables = buildInteractables();
    this.rig = createCameraRigState(initialSettings.preferredMode, 0);
    this.audio.applySettings(initialAudio);

    // Detect software WebGL (SwiftShader / llvmpipe) to pace frames safely
    this.isSoftwareGl = (() => {
      try {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl2') || c.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setClearColor(0x000000, autostart ? 1 : 0);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = autostart ? new THREE.Color('#0c1220') : null;
    this.scene.fog = autostart ? new THREE.FogExp2('#10192b', 0.0138) : null;

    // Mandatory studio environment map for realistic brass/glass highlights
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.45;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      initialSettings.fov,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.08,
      900
    );
    this.scene.add(this.camera);

    // Dramatic Day/Night winter lighting rig: crisp daylight sun vs glowing twilight village!
    const hemi = new THREE.HemisphereLight('#4765ad', '#281812', 0.4);
    this.hemiLight = hemi;
    this.scene.add(hemi);

    const moonKey = new THREE.DirectionalLight('#93b8ee', 0.82);
    this.keyLight = moonKey;
    moonKey.position.set(-28, 52, 34);
    if (!this.isSoftwareGl) {
      moonKey.castShadow = true;
      moonKey.shadow.mapSize.set(1024, 1024);
      moonKey.shadow.camera.left = -42;
      moonKey.shadow.camera.right = 42;
      moonKey.shadow.camera.top = 42;
      moonKey.shadow.camera.bottom = -42;
      moonKey.shadow.camera.near = 5;
      moonKey.shadow.camera.far = 140;
      moonKey.shadow.bias = -0.0005;
      moonKey.shadow.normalBias = 0.02;
    }
    this.scene.add(moonKey);

    // Rich warm golden heart-of-village pools
    const treeGlow = new THREE.PointLight('#ffaa38', 110, 50, 1.32);
    treeGlow.position.set(0, 6.4, 0.8);
    this.treeGlowLight = treeGlow;
    this.scene.add(treeGlow);

    const gazeboGlow = new THREE.PointLight('#ffb448', 46, 24, 1.42);
    gazeboGlow.position.set(11.2, 2.8, 2.2);
    this.gazeboGlowLight = gazeboGlow;
    this.scene.add(gazeboGlow);

    const clockGlow = new THREE.PointLight('#ffbc56', 38, 26, 1.4);
    clockGlow.position.set(12.2, 12.2, -13.0);
    this.clockGlowLight = clockGlow;
    this.scene.add(clockGlow);

    const hearthGlow = new THREE.PointLight('#ff8426', 38, 20, 1.45);
    hearthGlow.position.set(-10.8, 2.2, 15.6);
    this.scene.add(hearthGlow);

    const cafeGlow = new THREE.PointLight('#ffac44', 44, 22, 1.4);
    cafeGlow.position.set(-11.8, 2.6, 3.0);
    this.cafeGlowLight = cafeGlow;
    this.scene.add(cafeGlow);

    const rimWarm = new THREE.DirectionalLight('#f0a84c', 0.36);
    rimWarm.position.set(34, 18, -28);
    this.rimLight = rimWarm;
    this.scene.add(rimWarm);

    // Textures & 3D World
    this.textures = createTextureBundle();
    this.globeShakePivot.name = 'evermore_globe_shake_pivot';
    this.scene.add(this.globeShakePivot);

    this.village = buildVillageScene(this.textures);
    this.globeShakePivot.add(this.village.root);
    // Keep the isolated 3D Cinema Auditorium & Gift Atelier stationary outside globeShakePivot
    this.scene.add(this.village.cinema.root);
    this.scene.add(this.village.giftAtelier.root);
    // Hide detached interior rooms during title/entering so nothing strays into the globe backdrop!
    this.village.cinema.root.visible = Boolean(autostart);
    this.village.giftAtelier.root.visible = Boolean(autostart);

    this.globe = createSnowGlobeAssembly(this.textures, this.isSoftwareGl);
    this.globeShakePivot.add(this.globe.root);
    // Keep contact shadow anchored on the tabletop beneath the globe
    this.scene.add(this.globe.parlorGroup);

    this.reducedMotion = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    // Local Player Avatar (visible in TPP & hidden automatically in FPP)
    this.localAvatar = createCharacterRig(this.appearance, this.textures);
    this.scene.add(this.localAvatar.root);

    // First-Person Arms & Held Objects attached to local camera
    this.fpArms = createFirstPersonArms(this.appearance, this.textures);
    this.fpArms.root.visible = false;
    this.camera.add(this.fpArms.root);

    // Santa Claus (starts seated on sleigh flying overhead, then lands near Workshop!)
    this.santa = createSantaNPC();
    this.santaGift = createHeldItemMesh('gift_box', '#7c202e', this.textures, '#c99d5a');
    this.santaGift.position.set(0, -0.45, -0.2);
    this.santaGift.visible = false;
    this.santa.armR.add(this.santaGift);
    this.santa.group.position.set(SANTA_LANDING_POS.x, 0, SANTA_LANDING_POS.z);
    this.santa.group.visible = false;
    this.scene.add(this.santa.group);

    // Initialize physical hinged doors CLOSED by default (matching solid door colliders in buildWorldColliders)
    ['sugarplum_cafe', 'the_hearth', 'secret_post', 'santas_workshop'].forEach((doorId) => {
      this.doorStates.set(doorId, { open: false, anim: 0 });
      this.village.setDoorOpen(doorId, 0);
    });

    // Spawn 8 charming diverse Victorian townsfolk NPCs across the village
    NPC_DEFINITIONS.forEach((def, idx) => {
      const rig = createTownspersonNPC(def, this.textures);
      const start = def.route[0];
      rig.root.position.set(start.x, start.y, start.z);
      this.scene.add(rig.root);
      this.npcs.push({
        def,
        rig,
        routeIdx: 1 % def.route.length,
        pauseTimer: idx % 2 === 0 ? 0.5 : 0,
        greetCooldown: 0,
        x: start.x,
        y: start.y,
        z: start.z,
        yaw: 0,
      });
    });

    // Starlight sky dome points (radius 235 keeps stars safely behind exterior globe camera!)
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(260 * 3);
    for (let i = 0; i < 260; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = 0.08 + Math.random() * Math.PI * 0.42;
      const r = 235;
      starPos[i * 3] = Math.cos(th) * Math.cos(ph) * r;
      starPos[i * 3 + 1] = Math.sin(ph) * r + 15;
      starPos[i * 3 + 2] = Math.sin(th) * Math.cos(ph) * r;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        map: this.textures.snowflakeSprite,
        color: '#e8effa',
        size: 2.2,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    );
    this.starPoints = stars;
    this.scene.add(stars);

    // Inertial swirling snow particle simulation inside the globe!
    this.snowPositions = new Float32Array(SNOW_COUNT * 3);
    this.snowVel = new Float32Array(SNOW_COUNT * 3);
    for (let i = 0; i < SNOW_COUNT; i++) {
      const r = Math.random() * 36;
      const a = Math.random() * Math.PI * 2;
      this.snowPositions[i * 3] = Math.cos(a) * r;
      this.snowPositions[i * 3 + 1] = Math.random() * 38;
      this.snowPositions[i * 3 + 2] = Math.sin(a) * r;
      this.snowVel[i * 3] = (Math.random() - 0.5) * 0.6;
      this.snowVel[i * 3 + 1] = -0.8 - Math.random() * 1.4;
      this.snowVel[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
    }
    this.snowGeo = new THREE.BufferGeometry();
    this.snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    this.snowPoints = new THREE.Points(
      this.snowGeo,
      new THREE.PointsMaterial({
        map: this.textures.snowflakeSprite,
        color: '#f2f6fc',
        size: 0.58,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    this.globeShakePivot.add(this.snowPoints);

    if (autostart) {
      this.stage = 'playing';
      this.entryProgress = 1;
      this.globe.setExteriorOpacity(0);
      this.village.cinema.root.visible = true;
      this.village.giftAtelier.root.visible = true;
      this.renderer.setClearColor('#0c1220', 1);
      this.scene.background = new THREE.Color('#0c1220');
      this.scene.fog = new THREE.FogExp2('#10192b', 0.0138);
    }
    this.syncBodyState();

    this.bindEvents();
    this.connectMultiplayer();
    this.lastTime = performance.now();
    this.emitHud();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.tick();
  }

  private syncBodyState() {
    document.body.dataset.state = this.stage === 'playing' ? 'playing' : 'title';
    document.body.dataset.cameraMode = this.rig.mode;
    document.body.dataset.zone = this.prevZone;
    document.body.dataset.seated = String(this.player.isSeated);
    document.body.dataset.onTrain = String(this.isOnTrain);
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    el.addEventListener('wheel', this.handleWheel, { passive: true });
    el.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleBlur = () => {
    this.keys.clear();
    this.isDragging = false;
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;

    if (this.stage === 'globe' && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      this.enterVillage();
      return;
    }

    if (this.stage !== 'playing') return;

    // Dedicated perspective toggle (default KeyV, customizable!)
    if (e.code === this.settings.toggleKey && !e.repeat && !this.modalOpen) {
      e.preventDefault();
      this.togglePerspective();
      return;
    }

    if (e.code === 'KeyE' && !e.repeat && !this.modalOpen) {
      this.triggerPrimaryInteract();
      return;
    }
    if (e.code === 'KeyF' && !e.repeat && !this.modalOpen && !this.isOnTrain && !this.insideCinema && !this.insideGiftAtelier) {
      if (this.snowballCount > 0) this.throwSnowball();
      else this.scoopSnowball();
      return;
    }
    if (e.code === 'KeyM' && !e.repeat) {
      this.callbacks.onOpenModal(this.modalOpen ? null : 'map');
      return;
    }
    if (e.code === 'KeyI' && !e.repeat) {
      this.callbacks.onOpenModal(this.modalOpen ? null : 'inventory');
      return;
    }
    if (e.code === 'KeyJ' && !e.repeat) {
      this.callbacks.onOpenModal(this.modalOpen ? null : 'journal');
      return;
    }
    if (e.code === 'Escape' && !e.repeat) {
      if (this.modalOpen) this.callbacks.onOpenModal(null);
      else if (this.isOnTrain) this.leaveTrain();
      else if (this.player.isSeated) this.standUp();
      else this.callbacks.onOpenModal('settings');
      return;
    }
    if (e.code === 'Space' && !e.repeat && !this.modalOpen) {
      if (this.player.isSeated) this.standUp();
      else if (this.isOnTrain) this.leaveTrain();
      else this.jumpQueued = true;
    }

    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (this.modalOpen) return;
    this.audio.unlock();
    this.isDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.isDragging || this.modalOpen) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (this.stage === 'globe') {
      this.globeYaw -= dx * 0.006;
      this.globePitch = Math.max(0.08, Math.min(0.68, this.globePitch + dy * 0.004));
      return;
    }
    if (this.stage === 'playing') {
      this.applyLookDelta(dx, dy, this.settings.mouseSensitivity);
    }
  };

  private handlePointerUp = () => {
    this.isDragging = false;
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.modalOpen) return;
    if (this.stage === 'globe') {
      this.globeDist = Math.max(82, Math.min(200, this.globeDist + e.deltaY * 0.05));
    } else if (this.stage === 'playing' && this.rig.mode === 'TPP') {
      this.settings.tppDistance = Math.max(2.6, Math.min(7.5, this.settings.tppDistance + e.deltaY * 0.004));
    }
  };

  // Public Controls API for React HUD & Mobile Touch Controls
  public applyLookDelta(dx: number, dy: number, sensitivity = this.settings.mobileSensitivity) {
    const dirY = this.settings.invertY ? 1 : -1;
    this.rig.yaw -= dx * 0.0048 * sensitivity;
    this.rig.pitch = clampPitchForMode(this.rig.pitch + dy * 0.0042 * sensitivity * dirY, this.rig.mode);
  }

  public setTouchMove(forward: number, right: number, run = false) {
    this.touchMove.forward = forward;
    this.touchMove.right = right;
    this.touchMove.run = run;
  }

  public triggerJump() {
    this.audio.unlock();
    if (this.player.isSeated) this.standUp();
    else if (this.isOnTrain) this.leaveTrain();
    else this.jumpQueued = true;
  }

  public togglePerspective(): CameraMode {
    this.audio.unlock();
    this.rig.mode = toggleCameraMode(this.rig.mode);
    this.rig.pitch = clampPitchForMode(this.rig.pitch, this.rig.mode);
    this.settings.preferredMode = this.rig.mode;
    this.audio.playCameraSwitch(this.rig.mode === 'FPP');
    this.showToast(this.rig.mode === 'FPP' ? 'First-Person View' : 'Third-Person View');
    this.syncBodyState();
    this.callbacks.onPerspectiveSwitched(this.rig.mode);
    this.emitHud();
    return this.rig.mode;
  }

  public shakeGlobe() {
    this.audio.unlock();
    this.snowSwirl = 1.0;
    this.globeShakeAmp = 0.085;
    this.globeShakePhase = 0;
    this.audio.playGlobeShake();
    for (let i = 0; i < SNOW_COUNT; i++) {
      this.snowVel[i * 3] += (Math.random() - 0.5) * 16;
      this.snowVel[i * 3 + 1] += 5 + Math.random() * 12;
      this.snowVel[i * 3 + 2] += (Math.random() - 0.5) * 16;
    }
    this.showToast('Snow swirls inside the globe…');
  }

  public triggerEmote(emote: EmoteId) {
    if (this.player.isSeated) {
      this.showToast('Stand up first to perform an emote.');
      return;
    }
    if (!this.player.isGrounded || this.isOnTrain) {
      this.showToast('Emotes work while standing steadily.');
      return;
    }
    const def = EMOTE_LIST.find((e) => e.id === emote);
    this.activeEmote = emote;
    this.emoteTimer = def?.duration ?? 2.0;
    this.audio.playEmoteChime();
    if (emote === 'happy_jump') {
      this.jumpQueued = true;
      this.audio.playSleighBells();
    } else if (emote === 'cheer') {
      this.audio.playSleighBells();
    }
    if (def?.bubble) {
      this.activeBubble = {
        speaker: this.appearance.name || 'You',
        text: def.bubble,
        worldPos: new THREE.Vector3(this.player.x, this.player.y + 2.15, this.player.z),
        timer: 2.8,
      };
    }
    // Nearby NPC turns face-to-face with the player and plays a synchronized reciprocal body animation!
    const nearNpc = this.npcs.find((n) => Math.hypot(n.x - this.player.x, n.z - this.player.z) < 4.5);
    const isSocialFaceToFace =
      def && (def.category === 'greeting' || def.category === 'seasonal' || emote === 'handshake' || emote === 'hug' || emote === 'thank_you');
    if (nearNpc && isSocialFaceToFace) {
      // Gently step into natural close greeting range for handshake/hug so hands meet in front
      if (emote === 'handshake' || emote === 'hug') {
        const dx = nearNpc.x - this.player.x;
        const dz = nearNpc.z - this.player.z;
        const dist = Math.hypot(dx, dz);
        const targetDist = emote === 'hug' ? 0.92 : 1.08;
        if (dist > targetDist + 0.15 && dist < 4.5) {
          const step = dist - targetDist;
          const res = resolveHorizontalCollisions(
            this.player.x + (dx / dist) * step,
            this.player.y,
            this.player.z + (dz / dist) * step,
            0.34,
            this.colliders
          );
          this.player.x = res.x;
          this.player.z = res.z;
        }
      }
      // Align BOTH characters face-to-face (forward vector is (-sin(yaw), 0, -cos(yaw)))
      const faceNpcYaw = Math.atan2(-(nearNpc.x - this.player.x), -(nearNpc.z - this.player.z));
      const facePlayerYaw = Math.atan2(-(this.player.x - nearNpc.x), -(this.player.z - nearNpc.z));
      this.player.yaw = faceNpcYaw;
      this.rig.yaw = faceNpcYaw;
      nearNpc.yaw = facePlayerYaw;
      nearNpc.rig.root.rotation.y = facePlayerYaw;
      nearNpc.pauseTimer = Math.max(nearNpc.pauseTimer, def?.duration ?? 2.8);
      nearNpc.emote =
        emote === 'handshake'
          ? 'handshake'
          : emote === 'hug'
            ? 'hug'
            : emote === 'thank_you'
              ? 'bow'
              : emote === 'cheer' || emote === 'happy_new_year'
                ? 'cheer'
                : 'wave';
      nearNpc.emoteTimer = Math.max(2.2, def?.duration ?? 2.6);

      const reply =
        emote === 'merry_christmas'
          ? 'Merry Christmas to you too!'
          : emote === 'happy_new_year'
            ? 'Happy New Year! May it sparkle!'
            : emote === 'handshake'
              ? 'Pleased to greet you on this snowy evening!'
              : emote === 'hug'
                ? 'Sending warm holiday cheer right back!'
                : 'Warm greetings, neighbor!';
      this.activeBubble = {
        speaker: nearNpc.def.name,
        text: reply,
        worldPos: new THREE.Vector3(nearNpc.x, nearNpc.y + 2.15, nearNpc.z),
        timer: 3.4,
      };
      this.audio.speakDialogue(nearNpc.def.id, reply, NPC_VOICE_PROFILES[nearNpc.def.id]);
    }
    this.emitHud();
  }

  public stopEmote() {
    this.activeEmote = null;
    this.emoteTimer = 0;
    this.emitHud();
  }

  public updateSnowman(state: SnowmanState) {
    this.village.updateSnowman(state);
    this.audio.playSnowPack();
  }

  public placeGiftUnderTree(color: string, ribbonColor: string, size: GiftSize = 'medium') {
    this.village.addUnderTreeGift(color, ribbonColor, size);
    this.audio.playTablePlace();
    this.showToast('Placed your wrapped gift beneath the Grand Tree!');
  }

  public giveGiftToNearestNpc(): string | null {
    const nearNpc = this.npcs.find((n) => Math.hypot(n.x - this.player.x, n.z - this.player.z) < 4.8);
    if (!nearNpc) return null;
    const faceNpcYaw = Math.atan2(-(nearNpc.x - this.player.x), -(nearNpc.z - this.player.z));
    const facePlayerYaw = Math.atan2(-(this.player.x - nearNpc.x), -(this.player.z - nearNpc.z));
    this.player.yaw = faceNpcYaw;
    this.rig.yaw = faceNpcYaw;
    nearNpc.yaw = facePlayerYaw;
    nearNpc.rig.root.rotation.y = facePlayerYaw;
    nearNpc.pauseTimer = 4.2;
    nearNpc.emote = 'thank_you';
    nearNpc.emoteTimer = 3.2;
    const pool = NPC_GIFT_RESPONSES[nearNpc.def.id] || NPC_GIFT_RESPONSES.default;
    const line = pool[Math.floor(Math.random() * pool.length)];
    this.activeBubble = {
      speaker: nearNpc.def.name,
      text: line,
      worldPos: new THREE.Vector3(nearNpc.x, nearNpc.y + 2.15, nearNpc.z),
      timer: 4.5,
    };
    this.audio.playSleighBells();
    this.triggerEmote('thank_you');
    return nearNpc.def.name;
  }

  public playGiftOpenSfx() {
    this.audio.playGiftOpen();
  }

  public playCameraShutterSfx() {
    this.audio.playCameraShutter();
  }

  public playVendingDispenseSfx() {
    this.audio.playVendingDispense();
  }

  public playRadioTuneSfx() {
    this.audio.playRadioTune();
  }

  public enterVillage() {
    this.audio.unlock();
    if (this.stage === 'playing') return;
    this.stage = 'entering';
    this.entryProgress = 0;
    this.audio.playChime(659.25);
    this.syncBodyState();
    this.emitHud();
  }

  public returnToGlobe() {
    this.stage = 'globe';
    this.isOnTrain = false;
    this.insideCinema = false;
    this.insideGiftAtelier = false;
    this.village.cinema.setActive(false);
    this.village.giftAtelier.setActive(false);
    this.audio.setCinemaActive(false);
    this.player.isSeated = false;
    this.globe.setExteriorOpacity(1);
    this.village.cinema.root.visible = false;
    this.village.giftAtelier.root.visible = false;
    this.renderer.setClearColor(0x000000, 0);
    this.scene.background = null;
    this.scene.fog = null;
    this.fpArms.root.visible = false;
    this.localAvatar.root.visible = true;
    this.syncBodyState();
    this.emitHud();
  }

  public setModalOpen(open: boolean, showMapInHands = false) {
    this.modalOpen = open;
    if (open) this.keys.clear();
    if (showMapInHands) {
      this.fpArms.setHeldItem('map');
      this.localAvatar.setHeldItem('map');
    } else {
      const rem = this.heldItem?.sipsRemaining ?? 3;
      this.fpArms.setHeldItem(this.heldItem?.type ?? null, this.heldItem?.color, this.heldItem?.accent, rem);
      this.localAvatar.setHeldItem(this.heldItem?.type ?? null, this.heldItem?.color, this.heldItem?.accent, rem);
    }
  }

  public updateSettings(next: CameraSettings) {
    this.settings = { ...next };
  }

  public updateAudioSettings(next: AudioSettings) {
    this.audio.applySettings(next);
  }

  public setCinemaScreening(active: boolean) {
    this.audio.setCinemaActive(active);
  }

  public setTimeOfDay(next: TimeOfDay) {
    this.timeOfDay = next;
    this.showToast(next === 'day' ? 'Crisp Snowy Winter Day' : 'Magical Christmas Night');
    this.emitHud();
  }

  public toggleTimeOfDay() {
    this.setTimeOfDay(this.timeOfDay === 'night' ? 'day' : 'night');
  }

  public updateWeather(next: WeatherMode) {
    this.weather = next;
    this.snowPoints.visible = next !== 'clear';
    const mat = this.snowPoints.material as THREE.PointsMaterial;
    mat.size = next === 'blizzard' ? 0.96 : next === 'heavy' ? 0.85 : 0.58;
    mat.opacity = next === 'blizzard' ? 0.95 : next === 'heavy' ? 0.88 : 0.78;
  }

  public updateAppearance(next: AvatarAppearance) {
    this.appearance = { ...next };
    this.localAvatar.updateAppearance(next);
    this.fpArms.updateAppearance(next);
  }

  private clearSipTimers() {
    this.sipTimers.forEach((id) => window.clearTimeout(id));
    this.sipTimers = [];
  }

  private disposeHeldGroup(group: THREE.Group) {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material?.dispose();
      }
    });
  }

  public setHeldItem(item: HeldItem | null) {
    this.clearSipTimers();
    this.heldItem = item;
    this.isDrinking = false;
    this.consumeLabel = null;
    const rem = item?.sipsRemaining ?? 3;
    this.localAvatar.setHeldItem(item?.type ?? null, item?.color, item?.accent, rem);
    this.fpArms.setHeldItem(item?.type ?? null, item?.color, item?.accent, rem);
    this.localAvatar.setDrinking(false);
    this.fpArms.setDrinking(false);
    this.emitHud();
  }

  public setCafeOrderReadyHandler(cb: (item: CafeMenuItem) => void) {
    this.onCafeOrderReady = cb;
  }

  public startCafeOrder(item: CafeMenuItem): boolean {
    if (this.cafeOrder) {
      this.showToast('Mina is still preparing your current order…');
      return false;
    }
    if (!this.spendSnowflakes(item.price)) return false;
    this.audio.unlock();
    this.audio.playCafeSteam();
    this.cafeOrderItem = item;
    this.cafeOrderTimer = 0;
    this.cafeOrderDuration = item.prepSeconds ?? 2.8;
    this.cafeOrder = {
      itemId: item.id,
      itemName: item.name,
      category: item.category,
      stage: 'received',
      progress: 0,
    };
    this.village.setCafeServedItem(item.heldType, item.color, item.accent);
    this.village.cafeServedCup.visible = false; // revealed once plated!
    this.village.cafeSteamSprite.visible = false;
    this.showToast(`Mina: "Coming right up — one ${item.name}!"`);
    this.emitHud();
    return true;
  }

  public setGiftShopOrderReadyHandler(
    cb: (reward: { name: string; description: string; tier: string; color: string; accent?: string }, opts: GiftShopWrapOptions) => void
  ) {
    this.onGiftShopOrderReady = cb;
  }

  public startGiftShopOrder(
    opts: GiftShopWrapOptions,
    reward: { name: string; description: string; tier: string; color: string; accent?: string }
  ): boolean {
    if (this.giftShopOrder) {
      this.showToast('Greta is still wrapping your current gift…');
      return false;
    }
    this.audio.unlock();
    this.audio.playChime(587.33);
    this.giftShopOpts = { ...opts };
    this.giftShopReward = { ...reward };
    this.giftShopTimer = 0;
    this.giftShopLastStage = 'acknowledge';
    this.giftShopOrder = {
      stage: 'acknowledge',
      stageLabel: 'Greta accepts your order',
      progress: 0,
      size: opts.size,
      itemName: reward.name,
    };
    this.showToast(`Greta: "Right away! One ${opts.size} gift, wrapped with care."`);
    this.emitHud();
    return true;
  }

  public switchCarriage(index: number) {
    if (!this.isOnTrain) return;
    const count = Math.max(1, this.village.carriageAnchors.length);
    const next = ((index % count) + count) % count;
    const seatIdx = this.village.carriageSeatAnchors.findIndex((s) => s.carriageIndex === next);
    if (seatIdx >= 0) {
      this.selectTrainSeat(seatIdx);
      return;
    }
    if (next === this.activeCarriageIndex) return;
    this.activeCarriageIndex = next;
    const names = ['Car 1 · Parlour', 'Car 2 · Observation', 'Car 3 · Dining'];
    this.audio.playDoorToggle(true);
    this.showToast(`Moved to ${names[next] ?? `Car ${next + 1}`}`);
    this.emitHud();
  }

  public selectTrainSeat(seatIdx: number) {
    if (!this.isOnTrain) return;
    const seats = this.village.carriageSeatAnchors;
    if (!seats.length) return;
    const next = ((seatIdx % seats.length) + seats.length) % seats.length;
    const seat = seats[next];
    this.activeTrainSeatIndex = next;
    this.activeCarriageIndex = seat.carriageIndex;
    this.rig.yaw = seat.lookYawLocal;
    this.rig.pitch = -0.04;
    this.audio.playDoorToggle(true);
    this.showToast(`Seated: ${seat.label}`);
    this.emitHud();
  }

  public stepTrainSeat(delta: number) {
    this.selectTrainSeat(this.activeTrainSeatIndex + delta);
  }

  public scoopSnowball(): boolean {
    if (this.stage !== 'playing' || this.isOnTrain || this.insideCinema) return false;
    const insideId = isPointInBuildingInterior(this.player.x, this.player.z);
    if (insideId) {
      this.showToast('Step outside to a snowy clearing to pack a snowball.');
      return false;
    }
    if (this.player.isSeated) {
      this.showToast('Stand up first to gather snow.');
      return false;
    }
    const zone = isInSnowCollectionZone(this.player.x, this.player.z);
    if (!zone) {
      const nearest = getNearestSnowZoneName(this.player.x, this.player.z);
      this.showToast(`Find soft snow at ${nearest} to scoop a snowball.`);
      return false;
    }
    if (this.snowballCount >= 5) {
      this.showToast('Snowball pocket full (5/5) · Press F to throw!');
      return false;
    }
    this.snowballCount += 1;
    this.actionPose = 'scoop';
    this.actionPoseTimer = 0.52;
    this.fpArms.triggerReach();
    this.audio.playSnowPack();
    this.spawnSnowBurst(this.player.x, this.player.y + 0.16, this.player.z, 6);
    this.showToast(`Packed snowball at ${zone.name} (${this.snowballCount}/5) · Press F to throw`);
    this.emitHud();
    return true;
  }

  private spawnSnowBurst(x: number, y: number, z: number, count = 10) {
    for (let i = 0; i < count; i++) {
      if (this.snowBursts.length > 90) break;
      const mat = new THREE.MeshBasicMaterial({ color: '#eef4ff', transparent: true, opacity: 0.92 });
      const mesh = new THREE.Mesh(this.snowBurstGeo, mat);
      mesh.position.set(x, y, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.1 + Math.random() * 2.8;
      this.scene.add(mesh);
      this.snowBursts.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 1.4 + Math.random() * 2.6,
        vz: Math.sin(ang) * spd,
        age: 0,
        maxAge: 0.42 + Math.random() * 0.25,
      });
    }
  }

  private spawnThrownSnowball(dirX: number, dirY: number, dirZ: number) {
    const speed = 16.5;
    const mesh = new THREE.Mesh(this.snowballGeo, this.snowballMat);
    mesh.position.set(
      this.player.x + dirX * 0.58,
      this.player.y + (this.player.isSeated ? 1.05 : 1.45) + dirY * 0.32,
      this.player.z + dirZ * 0.58
    );
    this.scene.add(mesh);
    this.snowballs.push({
      mesh,
      vx: dirX * speed,
      vy: dirY * speed + 2.2,
      vz: dirZ * speed,
      age: 0,
    });
    this.audio.playSnowPack();
  }

  public throwSnowball(): boolean {
    if (this.stage !== 'playing' || this.isOnTrain || this.insideCinema || this.snowballCooldown > 0 || this.pendingSnowballThrow) return false;
    if (this.snowballCount <= 0) {
      return this.scoopSnowball();
    }
    this.snowballCount -= 1;
    this.snowballCooldown = 0.46;
    const pitchBoost = Math.max(-0.25, Math.min(0.65, this.rig.pitch + 0.14));
    const cosP = Math.cos(pitchBoost);
    const dirX = -Math.sin(this.rig.yaw) * cosP;
    const dirY = Math.sin(pitchBoost);
    const dirZ = -Math.cos(this.rig.yaw) * cosP;
    // Brief windup before forward throw release so arm & trajectory match naturally in both FPP and TPP
    this.player.yaw = this.rig.yaw;
    this.actionPose = 'throw_windup';
    this.actionPoseTimer = 0.14;
    this.pendingSnowballThrow = { timer: 0.13, dirX, dirY, dirZ };
    this.emitHud();
    return true;
  }

  private launchNpcReturnSnowball(npc: { def: NpcDefinition; x: number; y: number; z: number }) {
    const dx = this.player.x - npc.x;
    const dy = (this.player.y + 1.25) - (npc.y + 1.35);
    const dz = this.player.z - npc.z;
    const horiz = Math.max(1.5, Math.hypot(dx, dz));
    const speed = Math.min(13.5, Math.max(7.5, horiz * 1.15));
    const flightTime = horiz / speed;
    const mesh = new THREE.Mesh(this.snowballGeo, this.snowballMat);
    mesh.position.set(npc.x, npc.y + 1.35, npc.z);
    this.scene.add(mesh);
    this.snowballs.push({
      mesh,
      vx: (dx / horiz) * speed + (Math.random() - 0.5) * 0.65,
      vy: dy / Math.max(0.25, flightTime) + 0.5 * 11.5 * flightTime,
      vz: (dz / horiz) * speed + (Math.random() - 0.5) * 0.65,
      age: 0,
      fromNpcId: npc.def.id,
    });
  }

  private triggerNpcSnowballReaction(
    npc: { def: NpcDefinition; x: number; y: number; z: number; yaw: number; pauseTimer: number; emote?: EmoteId | null; emoteTimer?: number },
    directHit: boolean
  ) {
    const roll = Math.random();
    npc.yaw = Math.atan2(-(this.player.x - npc.x), -(this.player.z - npc.z));
    npc.pauseTimer = 2.6;
    if (roll < 0.34) {
      npc.emote = 'laugh';
      npc.emoteTimer = 2.6;
      const quips = ['Ha! What a toss!', 'Missed me by a snowflake!', 'Oh! Right on the scarf!'];
      this.activeBubble = {
        speaker: npc.def.name,
        text: directHit ? quips[2] : quips[1],
        worldPos: new THREE.Vector3(npc.x, npc.y + 2.15, npc.z),
        timer: 3.2,
      };
      this.launchNpcReturnSnowball(npc);
    } else if (roll < 0.62) {
      npc.emote = 'happy_jump';
      npc.emoteTimer = 1.6;
      this.activeBubble = {
        speaker: npc.def.name,
        text: directHit ? 'Whoa! Cold one! Watch out—incoming!' : 'Sneaky! Now it is my turn!',
        worldPos: new THREE.Vector3(npc.x, npc.y + 2.15, npc.z),
        timer: 3.2,
      };
      this.launchNpcReturnSnowball(npc);
    } else if (roll < 0.84) {
      npc.emote = 'clap';
      npc.emoteTimer = 2.2;
      this.activeBubble = {
        speaker: npc.def.name,
        text: 'Splendid aim! Happy Christmas snowball fight!',
        worldPos: new THREE.Vector3(npc.x, npc.y + 2.15, npc.z),
        timer: 3.0,
      };
    } else {
      npc.emote = 'wave';
      npc.emoteTimer = 2.0;
      this.activeBubble = {
        speaker: npc.def.name,
        text: 'Hee-hee! Let it snow!',
        worldPos: new THREE.Vector3(npc.x, npc.y + 2.15, npc.z),
        timer: 2.8,
      };
    }
    if (this.activeBubble) {
      this.audio.speakDialogue(npc.def.id, this.activeBubble.text, NPC_VOICE_PROFILES[npc.def.id]);
    }
    this.audio.playChime(directHit ? 783.99 : 659.25);
  }

  private stepSnowballs(dt: number) {
    this.snowballCooldown = Math.max(0, this.snowballCooldown - dt);
    const GRAV = 11.5;
    for (let i = this.snowballs.length - 1; i >= 0; i--) {
      const sb = this.snowballs[i];
      sb.age += dt;
      sb.vy -= GRAV * dt;
      sb.mesh.position.x += sb.vx * dt;
      sb.mesh.position.y += sb.vy * dt;
      sb.mesh.position.z += sb.vz * dt;
      const sx = sb.mesh.position.x;
      const sy = sb.mesh.position.y;
      const sz = sb.mesh.position.z;

      let hit = false;
      if (sy <= 0.1 || sb.age > 3.2) {
        this.spawnSnowBurst(sx, Math.max(0.12, sy), sz, 9);
        hit = true;
      } else if (!sb.fromNpcId) {
        // Player snowball -> check NPC hits or playful close dodges!
        for (const npc of this.npcs) {
          const distXZ = Math.hypot(sx - npc.x, sz - npc.z);
          if (distXZ < 0.72 && sy >= npc.y && sy <= npc.y + 2.05) {
            this.spawnSnowBurst(sx, sy, sz, 14);
            this.triggerNpcSnowballReaction(npc, true);
            hit = true;
            break;
          }
          if (distXZ < 1.35 && sy >= npc.y && sy <= npc.y + 1.8 && !npc.emote) {
            // Playful dodge reaction when snowball whizzes right past!
            this.triggerNpcSnowballReaction(npc, false);
          }
        }
      } else {
        // Return snowball from NPC -> gentle playful puff when reaching player
        const pDist = Math.hypot(sx - this.player.x, sz - this.player.z);
        if (pDist < 0.65 && sy >= this.player.y && sy <= this.player.y + 1.9) {
          this.spawnSnowBurst(sx, sy, sz, 14);
          this.audio.playSnowPack();
          this.showToast('Boop! A friendly snowball puff landed on your coat!');
          hit = true;
        }
      }

      // Check solid building/prop collision
      if (!hit) {
        for (const box of this.colliders) {
          if (!box.solidForCamera) continue;
          if (sy < box.minY || sy > box.maxY) continue;
          if (sx > box.minX - 0.08 && sx < box.maxX + 0.08 && sz > box.minZ - 0.08 && sz < box.maxZ + 0.08) {
            this.spawnSnowBurst(sx, sy, sz, 8);
            hit = true;
            break;
          }
        }
      }

      if (hit) {
        this.scene.remove(sb.mesh);
        this.snowballs.splice(i, 1);
      }
    }

    for (let i = this.snowBursts.length - 1; i >= 0; i--) {
      const bp = this.snowBursts[i];
      bp.age += dt;
      bp.vy -= 7.5 * dt;
      bp.mesh.position.x += bp.vx * dt;
      bp.mesh.position.y += bp.vy * dt;
      bp.mesh.position.z += bp.vz * dt;
      const mat = bp.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 0.92 * (1 - bp.age / bp.maxAge));
      const sc = 1 + (bp.age / bp.maxAge) * 0.85;
      bp.mesh.scale.set(sc, sc, sc);
      if (bp.age >= bp.maxAge) {
        this.scene.remove(bp.mesh);
        mat.dispose();
        this.snowBursts.splice(i, 1);
      }
    }
  }

  public capturePostcardDataUrl(caption: string, pose: string): string | undefined {
    try {
      this.renderer.render(this.scene, this.camera);
      const out = document.createElement('canvas');
      out.width = 640;
      out.height = 480;
      const ctx = out.getContext('2d');
      if (!ctx) return undefined;

      // Ivory heirloom postcard backing
      ctx.fillStyle = '#f6eedc';
      ctx.fillRect(0, 0, out.width, out.height);

      // Draw live WebGL viewport centered inside frame
      const pad = 22;
      const imgW = out.width - pad * 2;
      const imgH = 374;
      const src = this.renderer.domElement;
      const srcAspect = src.width / Math.max(1, src.height);
      const dstAspect = imgW / imgH;
      let sx = 0, sy = 0, sw = src.width, sh = src.height;
      if (srcAspect > dstAspect) {
        sw = Math.floor(src.height * dstAspect);
        sx = Math.floor((src.width - sw) / 2);
      } else {
        sh = Math.floor(src.width / dstAspect);
        sy = Math.floor((src.height - sh) / 2);
      }
      ctx.drawImage(src, sx, sy, sw, sh, pad, pad, imgW, imgH);

      // Gilded inner border
      ctx.strokeStyle = '#c4984a';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(pad, pad, imgW, imgH);

      // Postcard stamp & date line
      ctx.fillStyle = '#3b2416';
      ctx.font = 'italic 20px Georgia, serif';
      ctx.textAlign = 'left';
      ctx.fillText((caption || 'Greetings from Evermore').slice(0, 42), pad + 4, 434);
      ctx.font = '12px Georgia, serif';
      ctx.fillStyle = '#755336';
      ctx.fillText(`${pose || 'Village Snapshot'} · ${new Date().toLocaleDateString()}`, pad + 4, 456);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#7e2230';
      ctx.font = 'bold 13px Georgia, serif';
      ctx.fillText('EVERMORE POST', out.width - pad - 4, 444);

      return out.toDataURL('image/png', 0.9);
    } catch {
      return undefined;
    }
  }

  public toggleDoor(doorId: string) {
    const st = this.doorStates.get(doorId);
    if (!st) return;
    this.audio.unlock();
    st.open = !st.open;
    this.colliders.forEach((col) => {
      if (col.isDoor && col.doorId === doorId) {
        col.solidForPlayer = !st.open;
        col.solidForCamera = !st.open;
      }
    });
    this.fpArms.triggerReach();
    this.audio.playDoorToggle(st.open);
    this.showToast(st.open ? 'Door opened.' : 'Door closed.');
    this.emitHud();
  }

  private handleTablePlace(tableId: string) {
    const TABLE_POS: Record<string, { x: number; y: number; z: number }> = {
      cafe_table_1: { x: -10.8, y: 0.88, z: 1.2 },
      cafe_table_2: { x: -10.8, y: 0.88, z: 4.8 },
      hearth_table: { x: -10.8, y: 0.50, z: 14.75 },
    };
    const pos = TABLE_POS[tableId];
    if (!pos) return;
    const existing = this.tableItems.get(tableId);
    if (existing && !this.heldItem) {
      // Pick item back up from table
      this.scene.remove(existing.mesh);
      this.disposeHeldGroup(existing.mesh);
      this.tableItems.delete(tableId);
      this.setHeldItem(existing.item);
      this.audio.playCupClink();
      this.showToast(`Picked up ${existing.item.name}`);
      return;
    }
    if (!existing && this.heldItem) {
      // Place held item physically onto the table
      const itemToPlace = { ...this.heldItem };
      const mesh = createHeldItemMesh(itemToPlace.type, itemToPlace.color, this.textures, itemToPlace.accent);
      mesh.position.set(pos.x, pos.y, pos.z);
      this.scene.add(mesh);
      this.tableItems.set(tableId, { item: itemToPlace, mesh });
      this.setHeldItem(null);
      this.audio.playTablePlace();
      this.showToast(`Placed ${itemToPlace.name} on the table`);
      return;
    }
    if (existing && this.heldItem) {
      this.showToast('Clear this table first before setting down another item.');
      return;
    }
    this.showToast('Nothing in your hands to place here.');
  }

  public toggleFireplace() {
    this.audio.unlock();
    this.fireplaceLit = !this.fireplaceLit;
    if (this.fireplaceLit) {
      this.audio.playFireIgnite();
      this.showToast('You lit the Hearth fireplace.');
    } else {
      this.audio.playToggleSwitch();
      this.showToast('The embers softly settle down.');
    }
    this.audio.setZoneAtmosphere({
      insideHearth: this.prevZone === 'The Hearth',
      inForest: this.prevZone === 'Whispering Pines',
      fireplaceLit: this.fireplaceLit,
      indoors: Boolean(isPointInBuildingInterior(this.player.x, this.player.z)),
    });
    this.emitHud();
  }

  public toggleTreeLights() {
    this.audio.unlock();
    this.treeLightsOn = !this.treeLightsOn;
    this.village.setTreeLightsOn(this.treeLightsOn);
    this.audio.playToggleSwitch();
    this.showToast(this.treeLightsOn ? 'Grand Tree lights glowing!' : 'Grand Tree lights dimmed.');
    this.emitHud();
  }

  public ringSquareBell() {
    this.audio.unlock();
    this.bellVel = 5.4;
    this.audio.playSquareBell();
    this.showToast('The Evermore bell rings across the square!');
  }

  public setRadioChannel(channel: RadioChannelId) {
    this.audio.unlock();
    this.radioChannel = channel;
    this.radioPlaying = true;
    this.audio.setChannel(channel, true);
    this.emitHud();
  }

  public toggleRadioPlaying() {
    this.audio.unlock();
    this.radioPlaying = !this.radioPlaying;
    this.audio.setRadioPlaying(this.radioPlaying);
    this.emitHud();
  }

  public triggerGiftWrapSound(step: 'paper' | 'scissors' | 'bow') {
    this.audio.unlock();
    this.audio.playGiftWrap(step);
  }

  public takeSip() {
    if (!this.heldItem || this.isDrinking) return;
    const isConsumable =
      this.heldItem.type === 'hot_chocolate' ||
      this.heldItem.type === 'cinnamon_latte' ||
      this.heldItem.type === 'iced_drink' ||
      this.heldItem.type === 'yule_log' ||
      this.heldItem.type === 'gingerbread' ||
      this.heldItem.type === 'pastry';
    if (!isConsumable) return;
    const currentRem = this.heldItem.sipsRemaining ?? 3;
    if (currentRem <= 0) return;

    this.audio.unlock();
    const isFood = this.heldItem.isFood || this.heldItem.type === 'yule_log' || this.heldItem.type === 'gingerbread' || this.heldItem.type === 'pastry';
    if (isFood) this.audio.playEatCrunch();
    else this.audio.playSip();

    this.clearSipTimers();
    this.isDrinking = true;
    this.localAvatar.setDrinking(true);
    this.fpArms.setDrinking(true);

    const nextSips = Math.max(0, currentRem - 1);
    const stageNum = Math.min(3, Math.max(1, 3 - nextSips));
    const actionWord = isFood ? 'Bite' : 'Sip';
    this.consumeLabel = `${actionWord} ${stageNum}/3`;
    this.heldItem = { ...this.heldItem, sipsRemaining: nextSips };
    this.localAvatar.setConsumeRemaining(nextSips);
    this.fpArms.setConsumeRemaining(nextSips);

    this.sipTimers.push(window.setTimeout(() => {
      if (this.disposed) return;
      this.isDrinking = false;
      this.localAvatar.setDrinking(false);
      this.fpArms.setDrinking(false);
      this.emitHud();
    }, 1050));

    if (nextSips <= 0) {
      this.showToast(`You finished your ${this.heldItem.name} (${actionWord} 3/3).`);
      this.sipTimers.push(window.setTimeout(() => {
        if (this.disposed) return;
        this.setHeldItem(null);
      }, 1100));
    } else {
      this.showToast(`${actionWord} ${stageNum}/3 of ${this.heldItem.name} (${nextSips} left)`);
    }
    this.emitHud();
  }

  public sitAtSeat(seatId: string) {
    const anchor = SEAT_ANCHORS.find((s) => s.id === seatId);
    if (!anchor) return;
    this.isOnTrain = false;
    this.player.isSeated = true;
    this.player.activeSeatId = anchor.id;
    this.player.x = anchor.x;
    this.player.y = anchor.y;
    this.player.z = anchor.z;
    this.player.yaw = anchor.yaw;
    this.rig.yaw = anchor.yaw;
    this.rig.pitch = -0.05;
    this.showToast(`Seated at ${anchor.label} · Press Space to stand`);
    this.syncBodyState();
    this.emitHud();
  }

  public standUp() {
    if (!this.player.isSeated) return;
    this.player.isSeated = false;
    this.player.activeSeatId = null;
    // Step cleanly backward behind the chair (never forward into the table/screen)
    const res = resolveHorizontalCollisions(
      this.player.x + Math.sin(this.player.yaw) * 0.62,
      this.player.y,
      this.player.z + Math.cos(this.player.yaw) * 0.62,
      0.34,
      this.colliders
    );
    this.player.x = res.x;
    this.player.z = res.z;
    this.syncBodyState();
    this.emitHud();
  }

  public boardTrain(allowAnytimeFromSchedule = false): boolean {
    if (!allowAnytimeFromSchedule && !this.trainDoorsOpen) {
      this.showToast('Wait for the Alpine Express to stop & open its doors.');
      return false;
    }
    this.player.isSeated = false;
    this.isOnTrain = true;
    this.activeTrainSeatIndex = 0;
    this.activeCarriageIndex = 0;
    const seat = this.village.carriageSeatAnchors[0];
    this.rig.yaw = seat ? seat.lookYawLocal : Math.PI * 0.44;
    this.rig.pitch = -0.04;
    this.audio.playTrainBell();
    this.showToast(
      seat
        ? `Seated at ${seat.label} · Switch window seats anytime`
        : 'Aboard the Alpine Express · Exit unlocks when stopped at a station'
    );
    this.syncBodyState();
    this.emitHud();
    return true;
  }

  public leaveTrain() {
    if (!this.isOnTrain) return;
    // STRICT RULE: Never allow exiting a moving train!
    if (!this.trainDoorsOpen || !this.trainCurrentStationId) {
      this.showToast('Hold on! Wait until the train stops at a station with open doors.');
      return;
    }
    const station = TRAIN_STATIONS.find((s) => s.id === this.trainCurrentStationId) ?? TRAIN_STATIONS[0];
    this.isOnTrain = false;
    this.player.isSeated = false;
    this.player.x = station.exitX;
    this.player.y = station.exitY;
    this.player.z = station.exitZ;
    this.player.yaw = Math.PI * 0.5;
    this.rig.yaw = Math.PI * 0.5;
    this.audio.playTrainDoors(true);
    this.showToast(`Stepped off at ${station.name}`);
    this.syncBodyState();
    this.emitHud();
  }

  public enterCinema() {
    this.audio.unlock();
    this.isOnTrain = false;
    this.player.isSeated = false;
    this.player.activeSeatId = null;
    this.insideCinema = true;
    this.player.x = 120;
    this.player.y = 0;
    this.player.z = 7.2;
    this.player.vx = 0;
    this.player.vz = 0;
    this.player.yaw = 0;
    this.rig.yaw = 0;
    this.rig.pitch = 0.04;
    this.village.cinema.setActive(true);
    this.audio.playDoorToggle(true);
    this.audio.setCinemaActive(true);
    this.snowPoints.visible = false;
    const cs = this.village.cinema.getState();
    this.showToast(`Now playing: ${cs.filmTitle}`);
    this.syncBodyState();
    this.emitHud();
  }

  public leaveCinema() {
    this.insideCinema = false;
    this.player.isSeated = false;
    this.player.activeSeatId = null;
    this.village.cinema.setActive(false);
    this.audio.setCinemaActive(false);
    this.audio.playDoorToggle(true);
    const safe = resolveSafeArrival(4.6, -7.1, -0.52, this.colliders);
    this.player.x = safe.x;
    this.player.y = 0;
    this.player.z = safe.z;
    this.player.vx = 0;
    this.player.vz = 0;
    this.player.yaw = safe.yaw;
    this.rig.yaw = safe.yaw;
    this.rig.pitch = -0.06;
    if (this.weather !== 'clear') this.snowPoints.visible = true;
    this.showToast('Stepped out to Grand Square');
    this.syncBodyState();
    this.emitHud();
  }

  public toggleCinemaPlay() {
    const cs = this.village.cinema.getState();
    this.village.cinema.setPlaying(!cs.playing);
    this.audio.setCinemaActive(!cs.playing && this.insideCinema);
    this.emitHud();
  }

  public replayCinema() {
    this.village.cinema.replay();
    this.village.cinema.setPlaying(true);
    this.emitHud();
  }

  public nextCinemaFilm() {
    this.village.cinema.nextFilm();
    const cs = this.village.cinema.getState();
    this.showToast(`Screening: ${cs.filmTitle}`);
    this.emitHud();
  }

  public selectCinemaFilm(index: number) {
    this.village.cinema.selectFilm(index);
    const cs = this.village.cinema.getState();
    this.showToast(`Screening: ${cs.filmTitle}`);
    this.emitHud();
  }

  public enterGiftAtelier() {
    this.audio.unlock();
    this.isOnTrain = false;
    this.insideCinema = false;
    this.village.cinema.setActive(false);
    this.audio.setCinemaActive(false);
    this.player.isSeated = false;
    this.player.activeSeatId = null;
    this.insideGiftAtelier = true;
    this.village.giftAtelier.setActive(true);
    this.player.x = -122.6;
    this.player.y = 0;
    this.player.z = 1.8;
    this.player.vx = 0;
    this.player.vz = 0;
    this.player.yaw = 0.45;
    this.rig.yaw = 0.45;
    this.rig.pitch = -0.02;
    this.snowPoints.visible = false;
    this.audio.playDoorToggle(true);
    this.showToast('Welcome to the Gift Atelier & Post Office Wing');
    this.syncBodyState();
    this.emitHud();
  }

  public leaveGiftAtelier() {
    this.insideGiftAtelier = false;
    this.village.giftAtelier.setActive(false);
    this.player.isSeated = false;
    this.player.activeSeatId = null;
    this.audio.playDoorToggle(true);
    const safe = resolveSafeArrival(-14.2, -9.8, 0, this.colliders);
    this.player.x = safe.x;
    this.player.y = 0;
    this.player.z = safe.z;
    this.player.vx = 0;
    this.player.vz = 0;
    this.player.yaw = safe.yaw;
    this.rig.yaw = safe.yaw;
    this.rig.pitch = -0.06;
    this.showToast('Returned to Secret Post Office');
    this.syncBodyState();
    this.emitHud();
  }

  public teleportToLandmark(x: number, z: number, yaw = 0, label?: string) {
    if (this.insideCinema) {
      this.insideCinema = false;
      this.village.cinema.setActive(false);
      this.audio.setCinemaActive(false);
    }
    if (this.insideGiftAtelier) {
      this.insideGiftAtelier = false;
      this.village.giftAtelier.setActive(false);
    }
    this.isOnTrain = false;
    this.player.isSeated = false;
    this.player.activeSeatId = null;
    const safe = resolveSafeArrival(x, z, yaw, this.colliders);
    this.player.x = safe.x;
    this.player.z = safe.z;
    this.player.y = 0;
    this.player.vx = 0;
    this.player.vz = 0;
    this.player.yaw = safe.yaw;
    this.rig.yaw = safe.yaw;
    this.rig.pitch = -0.08;
    if (label) this.showToast(`Arrived at ${label}`);
    this.syncBodyState();
    this.emitHud();
  }

  public addSnowflakes(amount: number) {
    this.snowflakesCurrency = Math.max(0, this.snowflakesCurrency + amount);
    this.emitHud();
  }

  public spendSnowflakes(amount: number): boolean {
    if (this.snowflakesCurrency < amount) {
      this.showToast(`Need ${amount} Snowflakes for that.`);
      return false;
    }
    this.snowflakesCurrency -= amount;
    this.emitHud();
    return true;
  }

  public markCollected(id: string) {
    this.collectedIds.add(id);
    const mesh = this.village.collectibleMeshes.get(id);
    if (mesh) mesh.visible = false;
    this.audio.playChime(987.77);
    this.emitHud();
  }

  public joinRoom(roomId: string) {
    this.roomId = roomId;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'join', room: roomId }));
    }
    // Clear remote avatars from previous room
    this.remotePlayers.forEach((rp) => this.scene.remove(rp.rig.root));
    this.remotePlayers.clear();
    this.showToast(roomId === 'hearth-shared' ? 'Joined Shared Hearth Room' : `Joined ${roomId}`);
    this.emitHud();
  }

  public sendChat(text: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && text.trim()) {
      this.ws.send(JSON.stringify({ type: 'chat', text }));
    }
  }

  public showToast(msg: string) {
    this.toastMessage = msg;
    this.toastTimer = 2.8;
    this.emitHud();
  }

  public getTrainScheduleNow() {
    return getTrainSchedule(this.trainT, 0.016);
  }

  private getNearestInteractable(): InteractableDef | null {
    if (this.stage !== 'playing' || this.isOnTrain) return null;
    let best: InteractableDef | null = null;
    let bestDist = Infinity;

    const playerInterior = isPointInBuildingInterior(this.player.x, this.player.z);
    for (const item of this.interactables) {
      if (item.kind === 'collectible' && item.collectibleId && this.collectedIds.has(item.collectibleId)) continue;
      // Prevent reaching through solid exterior walls into indoor furniture/props (doors have no interiorId so remain usable from both sides)
      if (item.interiorId && item.interiorId !== playerInterior) continue;
      const d = Math.hypot(this.player.x - item.x, this.player.z - item.z);
      if (d <= item.radius && d < bestDist) {
        best = item;
        bestDist = d;
      }
    }

    // Dynamic Santa NPC interaction when landed / walking!
    if (this.santa.group.visible) {
      const santaDist = Math.hypot(this.player.x - this.santa.group.position.x, this.player.z - this.santa.group.position.z);
      if (santaDist <= 3.4 && santaDist < bestDist) {
        return {
          id: 'i_santa_live',
          kind: 'santa',
          label: 'Santa Claus',
          promptAction: 'Greet Santa or enter gift code',
          x: this.santa.group.position.x,
          y: 1.4,
          z: this.santa.group.position.z,
          radius: 3.4,
        };
      }
    }

    // Nearby Townsfolk NPC greeting interaction
    for (const npc of this.npcs) {
      const nd = Math.hypot(this.player.x - npc.x, this.player.z - npc.z);
      if (nd <= 2.4 && nd < bestDist) {
        best = {
          id: `i_npc_${npc.def.id}`,
          kind: 'npc',
          label: `${npc.def.name} (${npc.def.role})`,
          promptAction: 'Wave & say hello',
          x: npc.x,
          y: 1.2,
          z: npc.z,
          radius: 2.4,
          npcId: npc.def.id,
        };
        bestDist = nd;
      }
    }

    return best;
  }

  public triggerPrimaryInteract() {
    if (this.isOnTrain) {
      this.leaveTrain();
      return;
    }
    if (this.player.isSeated) {
      this.standUp();
      return;
    }
    const target = this.getNearestInteractable();
    if (!target) {
      if (this.heldItem) this.takeSip();
      return;
    }
    this.fpArms.triggerReach();
    if (target.kind === 'collectible' && target.collectibleId) {
      this.markCollected(target.collectibleId);
      this.callbacks.onCollect(target.collectibleId);
      return;
    }
    if (target.kind === 'seat' && target.seatId) {
      this.sitAtSeat(target.seatId);
      return;
    }
    if (target.kind === 'fireplace') {
      this.toggleFireplace();
      return;
    }
    if (target.kind === 'tree_lights') {
      this.toggleTreeLights();
      return;
    }
    if (target.kind === 'square_bell') {
      this.ringSquareBell();
      return;
    }
    if (target.kind === 'door' && target.doorId) {
      this.toggleDoor(target.doorId);
      return;
    }
    if (target.kind === 'table_place' && target.tableId) {
      this.handleTablePlace(target.tableId);
      return;
    }
    if (target.kind === 'book_stand') {
      this.callbacks.onOpenModal('bookReader');
      return;
    }
    if (target.kind === 'curiosity_stand') {
      this.callbacks.onOpenModal('curiosity');
      return;
    }
    if (target.kind === 'bakery_stall') {
      this.callbacks.onOpenModal('cafe');
      return;
    }
    if (target.kind === 'snowman_spot') {
      this.callbacks.onOpenModal('snowman');
      return;
    }
    if (target.kind === 'photo_booth') {
      this.callbacks.onOpenModal('photoBooth');
      return;
    }
    if (target.kind === 'dance_console') {
      this.callbacks.onOpenModal('danceHall');
      return;
    }
    if (target.kind === 'conservatory_spot') {
      this.callbacks.onOpenModal('conservatory');
      return;
    }
    if (target.kind === 'gift_shop') {
      this.callbacks.onOpenModal('giftShop');
      return;
    }
    if (target.kind === 'notice_board') {
      this.callbacks.onOpenModal('noticeBoard');
      return;
    }
    if (target.kind === 'cinema') {
      if (this.insideCinema) this.leaveCinema();
      else this.enterCinema();
      return;
    }
    if (target.kind === 'wish_wall') {
      this.callbacks.onOpenModal('wishWall');
      return;
    }
    if (target.kind === 'postbox') {
      this.callbacks.onOpenModal('mailbox');
      return;
    }
    if (target.kind === 'atelier_door') {
      if (this.insideGiftAtelier) this.leaveGiftAtelier();
      else this.enterGiftAtelier();
      return;
    }
    if (target.kind === 'pet') {
      const petId = (target.npcId || 'barnaby') as 'barnaby' | 'mittens' | 'tilly' | 'snowdrop';
      const dx = target.x - this.player.x;
      const dz = target.z - this.player.z;
      const d = Math.hypot(dx, dz);
      // Gently step within natural petting reach while honoring colliders
      if (d > 1.18 && d < 3.6 && !this.player.isSeated) {
        const move = Math.min(d - 1.05, 0.95);
        const step = resolveHorizontalCollisions(
          this.player.x + (dx / d) * move,
          this.player.y,
          this.player.z + (dz / d) * move,
          0.34,
          this.colliders
        );
        this.player.x = step.x;
        this.player.z = step.z;
      }
      const faceYaw = Math.atan2(-(target.x - this.player.x), -(target.z - this.player.z));
      this.player.yaw = faceYaw;
      this.rig.yaw = faceYaw;
      this.actionPose = 'pet';
      this.actionPoseTimer = 1.65;
      this.village.triggerPetReaction(petId, this.elapsed);
      this.audio.playPetReaction(petId === 'barnaby' ? 'dog' : 'cat');
      const lines: Record<'barnaby' | 'mittens' | 'tilly' | 'snowdrop', { name: string; text: string }> = {
        barnaby: { name: 'Barnaby', text: 'Barnaby wags happily and leans right into your hand!' },
        mittens: { name: 'Mittens', text: 'Mittens tilts gently, closes her eyes, and purrs warm by the Hearth.' },
        tilly: { name: 'Tilly', text: 'Tilly leans into your hand with sleepy eyes and a soft purr.' },
        snowdrop: { name: 'Snowdrop', text: 'Snowdrop closes his eyes happily and raises his head into your scritches.' },
      };
      const entry = lines[petId] ?? lines.barnaby;
      this.activeBubble = {
        speaker: entry.name,
        text: entry.text,
        worldPos: new THREE.Vector3(target.x, target.y + 0.95, target.z),
        timer: 3.8,
      };
      this.showToast(`Petted ${entry.name}!`);
      this.emitHud();
      return;
    }
    if (target.kind === 'santa') {
      const line = SANTA_DIALOGUES[Math.floor(Math.random() * SANTA_DIALOGUES.length)];
      this.activeBubble = {
        speaker: 'Santa Claus',
        text: line,
        worldPos: new THREE.Vector3(this.santa.group.position.x, 2.75, this.santa.group.position.z),
        timer: 4.5,
      };
      this.audio.playSleighBells();
      this.audio.speakDialogue('santa', line, NPC_VOICE_PROFILES.santa);
      this.callbacks.onInteract(target);
      return;
    }
    if (target.kind === 'npc' && target.npcId) {
      const npc = this.npcs.find((n) => n.def.id === target.npcId);
      if (npc) {
        const line = npc.def.greetings[Math.floor(Math.random() * npc.def.greetings.length)];
        npc.pauseTimer = 3.2;
        npc.yaw = Math.atan2(-(this.player.x - npc.x), -(this.player.z - npc.z));
        npc.rig.root.rotation.y = npc.yaw;
        this.player.yaw = Math.atan2(-(npc.x - this.player.x), -(npc.z - this.player.z));
        this.rig.yaw = this.player.yaw;
        this.activeBubble = {
          speaker: npc.def.name,
          text: line,
          worldPos: new THREE.Vector3(npc.x, npc.y + 2.1, npc.z),
          timer: 4.0,
        };
        this.audio.playChime(659.25);
        this.audio.speakDialogue(npc.def.id, line, NPC_VOICE_PROFILES[npc.def.id]);
        this.emitHud();
      }
      return;
    }
    this.callbacks.onInteract(target);
  }

  private connectMultiplayer() {
    if (this.disposed) return;
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      this.ws = ws;

      ws.onopen = () => {
        if (this.disposed) {
          ws.close();
          return;
        }
        this.wsConnected = true;
        this.wsReconnectAttempts = 0;
        this.remotePlayers.forEach((rp) => this.scene.remove(rp.rig.root));
        this.remotePlayers.clear();
        ws.send(JSON.stringify({ type: 'join', room: this.roomId }));
        this.emitHud();
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'welcome') {
            this.myId = msg.id;
          } else if (msg.type === 'room:init' && Array.isArray(msg.players)) {
            msg.players.forEach((p: RemotePlayerState) => this.upsertRemotePlayer(p));
          } else if (msg.type === 'player:update' && msg.player) {
            this.upsertRemotePlayer(msg.player as RemotePlayerState);
          } else if (msg.type === 'player:leave') {
            const existing = this.remotePlayers.get(msg.id);
            if (existing) {
              this.scene.remove(existing.rig.root);
              this.remotePlayers.delete(msg.id);
            }
          } else if (msg.type === 'chat:message') {
            this.callbacks.onRoomChat({ id: msg.id, sender: msg.sender, text: msg.text, at: msg.at });
          }
        } catch {
          // ignore bad packets
        }
      };

      ws.onclose = () => {
        this.wsConnected = false;
        if (!this.disposed) {
          this.emitHud();
          const delay = Math.min(15000, 1500 * Math.pow(1.6, this.wsReconnectAttempts++));
          window.clearTimeout(this.wsReconnectTimer);
          this.wsReconnectTimer = window.setTimeout(() => this.connectMultiplayer(), delay);
        }
      };
    } catch {
      this.wsConnected = false;
    }
  }

  private upsertRemotePlayer(p: RemotePlayerState) {
    if (!p.id || p.id === this.myId) return;
    let entry = this.remotePlayers.get(p.id);
    if (!entry) {
      const rig = createCharacterRig(p.appearance || this.appearance, this.textures);
      this.scene.add(rig.root);
      entry = { state: p, rig };
      this.remotePlayers.set(p.id, entry);
    } else {
      entry.state = p;
      if (p.appearance) entry.rig.updateAppearance(p.appearance);
    }
    entry.rig.setHeldItem(p.heldItemType, p.heldItemColor);
    entry.rig.root.position.set(p.x, p.y, p.z);
    entry.rig.root.rotation.y = p.yaw;
    entry.rig.root.visible = true; // ALWAYS visible in multiplayer even if remote player uses FPP!
  }

  private pollGamepad(dt: number) {
    const pads = navigator.getGamepads?.();
    if (!pads || !pads[0]) return;
    const gp = pads[0];
    // Right stick look
    const rx = Math.abs(gp.axes[2] || 0) > 0.14 ? gp.axes[2] : 0;
    const ry = Math.abs(gp.axes[3] || 0) > 0.14 ? gp.axes[3] : 0;
    if (rx || ry) {
      this.applyLookDelta(rx * 260 * dt, ry * 210 * dt, this.settings.controllerSensitivity);
    }
  }

  private emitHud() {
    const scheduleAll = getTrainSchedule(this.trainT, 0.016);
    const sched = scheduleAll[0];
    const currentStation = this.trainCurrentStationId
      ? TRAIN_STATIONS.find((s) => s.id === this.trainCurrentStationId)?.name ?? null
      : null;
    const trainText = this.trainDoorsOpen && currentStation
      ? `Stopped at ${currentStation} · Doors Open`
      : sched.isCurrent
        ? `Arriving at ${sched.station.name}`
        : `${sched.station.name} · ${sched.etaSeconds}s`;

    // Drive Central Station's live 3D CanvasTexture arrival/departure board from real train state!
    this.village.updateStationBoard(
      scheduleAll.slice(0, 4).map((entry) => ({
        name: entry.station.name,
        etaText: entry.isCurrent && this.trainDoorsOpen ? 'BOARDING' : entry.isCurrent ? 'ARRIVING' : `${entry.etaSeconds}s`,
        isCurrent: entry.isCurrent,
      })),
      trainText
    );

    let projectedBubble: SpeechBubbleState | null = null;
    if (this.activeBubble && this.activeBubble.timer > 0) {
      _tmpVec.copy(this.activeBubble.worldPos).project(this.camera);
      if (_tmpVec.z < 1) {
        projectedBubble = {
          speaker: this.activeBubble.speaker,
          text: this.activeBubble.text,
          screenX: (_tmpVec.x * 0.5 + 0.5) * window.innerWidth,
          screenY: (-_tmpVec.y * 0.5 + 0.5) * window.innerHeight,
          visible: true,
        };
      }
    }

    const cinemaState = this.village.cinema.getState();
    this.callbacks.onHudUpdate({
      stage: this.stage,
      cameraMode: this.rig.mode,
      zoneName: this.insideCinema
        ? 'Cinema Auditorium'
        : this.insideGiftAtelier
        ? 'Gift Atelier & Post Office'
        : this.isOnTrain
        ? 'Alpine Express Carriage'
        : this.prevZone,
      isSeated: this.player.isSeated,
      isOnTrain: this.isOnTrain,
      isOnIce: this.player.isOnIce,
      isRunning: this.player.isRunning,
      isDrinking: this.isDrinking,
      consumeLabel: this.consumeLabel,
      insideCinema: this.insideCinema,
      insideGiftAtelier: this.insideGiftAtelier,
      cinemaPlaying: cinemaState.playing,
      cinemaFilmTitle: cinemaState.filmTitle,
      cinemaFilmIndex: cinemaState.filmIndex,
      cinemaFilmCount: cinemaState.filmCount,
      cinemaProgress: cinemaState.progress,
      interaction: this.getNearestInteractable(),
      heldItem: this.heldItem,
      snowflakes: this.snowflakesCurrency,
      collectedCount: this.collectedIds.size,
      totalCollectibles: COLLECTIBLES.length,
      onlineCount: this.remotePlayers.size + 1,
      roomId: this.roomId,
      trainStatusText: trainText,
      trainDoorsOpen: this.trainDoorsOpen,
      trainAtStationName: currentStation,
      trainX: this.village.trainGroup.position.x,
      trainZ: this.village.trainGroup.position.z,
      trainYaw: this.village.trainGroup.rotation.y,
      fireplaceLit: this.fireplaceLit,
      treeLightsOn: this.treeLightsOn,
      santaPhase: this.santaPhase,
      presentsRemaining: this.presentsRemaining,
      radioChannel: this.radioChannel,
      radioPlaying: this.radioPlaying,
      cafeOrder: this.cafeOrder ? { ...this.cafeOrder } : null,
      giftShopOrder: this.giftShopOrder ? { ...this.giftShopOrder } : null,
      activeCarriageIndex: this.activeCarriageIndex,
      activeTrainSeatIndex: this.activeTrainSeatIndex,
      activeTrainSeatCount: this.village.carriageSeatAnchors.length,
      activeTrainSeatLabel: this.village.carriageSeatAnchors[this.activeTrainSeatIndex]?.label,
      snowballReady: !this.isOnTrain && !this.insideCinema && !this.insideGiftAtelier,
      snowballCount: this.snowballCount,
      trainNextStationName: sched.station.name,
      speechBubble: projectedBubble,
      doorStates: Object.fromEntries(Array.from(this.doorStates.entries()).map(([k, v]) => [k, v.open])),
      tableItems: Object.fromEntries(Array.from(this.tableItems.entries()).map(([k, v]) => [k, v.item.name])),
      playerX: this.player.x,
      playerZ: this.player.z,
      playerYaw: this.player.yaw,
      activeEmote: this.activeEmote,
      timeOfDay: this.timeOfDay,
      toast: this.toastMessage,
      connected: this.wsConnected,
    });
  }

  private stepSnow(dt: number) {
    if (this.weather === 'clear') return;
    const speedMult = this.weather === 'blizzard' ? 2.95 : this.weather === 'heavy' ? 1.85 : 1.0;
    const windBiasX = this.weather === 'blizzard' ? 4.2 : this.weather === 'heavy' ? 1.15 : 0.25;
    const windBiasZ = this.weather === 'blizzard' ? -2.4 : this.weather === 'heavy' ? -0.5 : 0;
    const arr = this.snowGeo.attributes.position.array as Float32Array;
    this.snowSwirl = Math.max(0, this.snowSwirl - dt * 0.28);

    for (let i = 0; i < SNOW_COUNT; i++) {
      const ix = i * 3;
      let px = arr[ix];
      let py = arr[ix + 1];
      let pz = arr[ix + 2];

      if (this.snowSwirl > 0.02) {
        // Circular vortex swirl when shaking the snow globe!
        const r = Math.hypot(px, pz) + 0.1;
        this.snowVel[ix] += (-pz / r) * this.snowSwirl * 10 * dt;
        this.snowVel[ix + 2] += (px / r) * this.snowSwirl * 10 * dt;
        this.snowVel[ix + 1] += (Math.sin(this.elapsed * 3 + i) * 2.5 - 0.8) * dt;
      }

      // Air drag toward gentle falling or wind-driven blizzard velocity
      this.snowVel[ix] += (windBiasX + Math.sin(this.elapsed * (this.weather === 'blizzard' ? 2.1 : 0.7) + i * 0.1) * (this.weather === 'blizzard' ? 2.6 : 0.75) - this.snowVel[ix]) * Math.min(1, dt * 1.4);
      this.snowVel[ix + 1] += (-1.35 * speedMult - this.snowVel[ix + 1]) * Math.min(1, dt * 1.1);
      this.snowVel[ix + 2] += (windBiasZ + Math.cos(this.elapsed * (this.weather === 'blizzard' ? 1.8 : 0.5) + i * 0.13) * (this.weather === 'blizzard' ? 2.0 : 0.75) - this.snowVel[ix + 2]) * Math.min(1, dt * 1.4);

      px += this.snowVel[ix] * dt;
      py += this.snowVel[ix + 1] * dt;
      pz += this.snowVel[ix + 2] * dt;

      if (py < 0.1) {
        py = 36 + Math.random() * 6;
        const rr = Math.random() * 35;
        const aa = Math.random() * Math.PI * 2;
        px = Math.cos(aa) * rr;
        pz = Math.sin(aa) * rr;
      }
      const rad = Math.hypot(px, pz);
      if (rad > 37.5) {
        px *= 36 / rad;
        pz *= 36 / rad;
      }
      arr[ix] = px;
      arr[ix + 1] = py;
      arr[ix + 2] = pz;
    }
    this.snowGeo.attributes.position.needsUpdate = true;
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 85);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.elapsed += dt;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastMessage = null;
    }

    // 1. Multi-Station Railway Loop with Smooth Stops, Sliding Doors & Audio
    if (this.trainDwell > 0) {
      this.trainDwell -= dt;
      this.trainSpeed = dampValue(this.trainSpeed, 0, 8, dt);
      if (this.trainDwell < 0.7 && this.trainDoorsOpen) {
        this.trainDoorsOpen = false;
        this.audio.playTrainDoors(false);
        this.audio.playTrainWhistle();
      }
      if (this.trainDwell <= 0) {
        this.trainCurrentStationId = null;
      }
    } else {
      const prevT = this.trainT;
      this.trainSpeed = dampValue(this.trainSpeed, 0.016, 2.2, dt);
      this.trainT = (this.trainT + dt * this.trainSpeed) % 1;
      for (const st of TRAIN_STATIONS) {
        const crossed = prevT < st.t && this.trainT >= st.t;
        if (crossed && this.lastPassedStationId !== st.id) {
          this.lastPassedStationId = st.id;
          this.trainT = st.t;
          this.trainDwell = 6.2;
          this.trainCurrentStationId = st.id;
          this.trainDoorsOpen = true;
          this.audio.playTrainBell();
          this.audio.playTrainDoors(true);
          if (this.isOnTrain) {
            this.showToast(`Arrived at ${st.name} · Doors Open (Space to exit)`);
          }
          break;
        }
      }
      if (this.isOnTrain && this.trainSpeed > 0.004) {
        this.trainChugTimer += dt;
        if (this.trainChugTimer >= 0.42) {
          this.trainChugTimer = 0;
          this.audio.playTrainChug();
        }
      }
    }
    this.trainDoorAnim = dampValue(this.trainDoorAnim, this.trainDoorsOpen ? 1 : 0, 6.5, dt);
    this.village.setTrainDoors(this.trainDoorAnim);

    // 2. Santa's Recurring Sleigh-to-Workshop Delivery Routine!
    this.santaTimer += dt;
    const sleigh = this.village.sleighGroup;
    if (this.santaPhase === 'flying') {
      this.santaSkyAngle += dt * 0.14;
      sleigh.position.set(
        Math.sin(this.santaSkyAngle) * 27,
        21 + Math.sin(this.santaSkyAngle * 2) * 2.2,
        Math.cos(this.santaSkyAngle) * 17 - 6
      );
      sleigh.rotation.set(0, Math.atan2(Math.cos(this.santaSkyAngle) * 27, -Math.sin(this.santaSkyAngle) * 17) + Math.PI, 0);
      this.santa.group.visible = false;
      if (this.santaTimer > 22) {
        this.santaPhase = 'descending';
        this.santaTimer = 0;
        this.audio.playSleighBells();
      }
    } else if (this.santaPhase === 'descending') {
      const p = Math.min(1, this.santaTimer / 5.5);
      const ease = 1 - Math.pow(1 - p, 2);
      sleigh.position.lerpVectors(
        new THREE.Vector3(Math.sin(this.santaSkyAngle) * 27, 21, Math.cos(this.santaSkyAngle) * 17 - 6),
        new THREE.Vector3(SANTA_LANDING_POS.x, 0.72, SANTA_LANDING_POS.z),
        ease
      );
      sleigh.rotation.x = THREE.MathUtils.lerp(-0.14, 0, ease);
      const landYawDiff = Math.atan2(Math.sin(Math.PI * 0.5 - sleigh.rotation.y), Math.cos(Math.PI * 0.5 - sleigh.rotation.y));
      sleigh.rotation.y += landYawDiff * (1 - Math.exp(-3.5 * dt));
      this.santaGift.visible = false;
      if (p >= 1) {
        this.santaPhase = 'landed';
        this.santaTimer = 0;
        sleigh.rotation.x = 0;
        sleigh.rotation.y = Math.PI * 0.5;
        this.santa.group.visible = true;
        this.santa.group.position.set(SANTA_LANDING_POS.x - 1.2, 0, SANTA_LANDING_POS.z);
        this.snowSwirl = Math.max(this.snowSwirl, 0.35);
      }
    } else if (this.santaPhase === 'landed') {
      const distPlayer = Math.hypot(this.player.x - this.santa.group.position.x, this.player.z - this.santa.group.position.z);
      this.santa.armR.rotation.x = distPlayer < 5.5 ? 2.0 + Math.sin(this.elapsed * 7.5) * 0.25 : 0;
      this.santa.armL.rotation.x = 0;
      if (this.santaTimer > 2.2) {
        this.santaPhase = 'walking_to_workshop';
        this.santaTimer = 0;
      }
    } else if (this.santaPhase === 'walking_to_workshop') {
      const p = Math.min(1, this.santaTimer / 4.2);
      const x = THREE.MathUtils.lerp(SANTA_LANDING_POS.x - 1.2, 3.6, p);
      const z = THREE.MathUtils.lerp(SANTA_LANDING_POS.z, -12.6, p);
      this.santa.group.position.set(x, Math.abs(Math.sin(this.elapsed * 5.2)) * 0.04, z);
      this.santa.group.rotation.y = Math.atan2(-(3.6 - (SANTA_LANDING_POS.x - 1.2)), -(-12.6 - SANTA_LANDING_POS.z));
      this.santa.armL.rotation.x = Math.sin(this.elapsed * 5.2) * 0.28;
      this.santa.armR.rotation.x = -Math.sin(this.elapsed * 5.2) * 0.28;
      this.santaGift.visible = false;
      if (p >= 1) {
        this.santaPhase = 'gathering_presents';
        this.santaTimer = 0;
        this.presentsRemaining = this.presentsRemaining > 1 ? this.presentsRemaining - 1 : 5;
        this.village.presentStack.forEach((box, idx) => { box.visible = idx < this.presentsRemaining; });
      }
    } else if (this.santaPhase === 'gathering_presents') {
      this.santaGift.visible = this.santaTimer > 3.2;
      this.santa.armR.rotation.x = this.santaTimer > 3.2 ? 0.72 : 1.55 + Math.sin(this.elapsed * 6.5) * 0.28;
      this.santa.armL.rotation.x = this.santaTimer > 3.2 ? 0.48 : Math.sin(this.elapsed * 2.5) * 0.1;
      if (this.santaTimer > 7.5) {
        this.santaPhase = 'walking_to_sleigh';
        this.santaTimer = 0;
      }
    } else if (this.santaPhase === 'walking_to_sleigh') {
      const p = Math.min(1, this.santaTimer / 4.0);
      const x = THREE.MathUtils.lerp(3.6, SANTA_LANDING_POS.x - 1.2, p);
      const z = THREE.MathUtils.lerp(-12.6, SANTA_LANDING_POS.z, p);
      this.santa.group.position.set(x, Math.abs(Math.sin(this.elapsed * 5.2)) * 0.04, z);
      this.santa.group.rotation.y = Math.atan2(-((SANTA_LANDING_POS.x - 1.2) - 3.6), -(SANTA_LANDING_POS.z - (-12.6)));
      this.santa.armL.rotation.x = Math.sin(this.elapsed * 5.2) * 0.22;
      this.santa.armR.rotation.x = 0.68 + Math.sin(this.elapsed * 5.2) * 0.08;
      this.santaGift.visible = true;
      if (p >= 1) {
        this.santaGift.visible = false;
        this.santa.group.visible = false;
        this.santaPhase = 'taking_off';
        this.santaTimer = 0;
        this.sleighTakeoffYaw = Math.atan2(Math.cos(this.santaSkyAngle) * 27, -Math.sin(this.santaSkyAngle) * 17) + Math.PI;
        this.audio.playSleighBells();
        this.snowSwirl = Math.max(this.snowSwirl, 0.25);
      }
    } else if (this.santaPhase === 'taking_off') {
      const p = Math.min(1, this.santaTimer / 5.5);
      const ease = p * p;
      sleigh.position.set(
        THREE.MathUtils.lerp(SANTA_LANDING_POS.x, Math.sin(this.santaSkyAngle) * 27, ease),
        THREE.MathUtils.lerp(0.72, 21, ease),
        THREE.MathUtils.lerp(SANTA_LANDING_POS.z, Math.cos(this.santaSkyAngle) * 17 - 6, ease)
      );
      sleigh.rotation.x = THREE.MathUtils.lerp(0, 0.16, Math.sin(p * Math.PI));
      const takeYawDiff = Math.atan2(Math.sin(this.sleighTakeoffYaw - sleigh.rotation.y), Math.cos(this.sleighTakeoffYaw - sleigh.rotation.y));
      sleigh.rotation.y += takeYawDiff * (1 - Math.exp(-3.2 * dt));
      if (p >= 1) {
        sleigh.rotation.x = 0;
        this.santaPhase = 'flying';
        this.santaTimer = 0;
      }
    }

    // 2b. Lively Workshop Elves working beside the toys
    this.village.workshopElves.forEach((elf, i) => {
      elf.position.y = Math.abs(Math.sin(this.elapsed * 3.6 + i * 1.4)) * 0.04;
      elf.rotation.y += Math.sin(this.elapsed * 1.8 + i * 2.1) * dt * 0.25;
    });

    // 3. Living Village NPCs (walking, pausing, waving, spontaneous conversations!)
    this.npcChatCooldown = Math.max(0, this.npcChatCooldown - dt);
    this.npcs.forEach((npc, idx) => {
      npc.greetCooldown = Math.max(0, npc.greetCooldown - dt);
      const playerDist = Math.hypot(this.player.x - npc.x, this.player.z - npc.z);
      const wavingAtPlayer = this.stage === 'playing' && playerDist < 3.0;

      // Spontaneous friendly chat when two strolling townsfolk pass near each other
      if (this.npcChatCooldown <= 0 && npc.pauseTimer <= 0 && !this.activeBubble) {
        for (let j = idx + 1; j < this.npcs.length; j++) {
          const other = this.npcs[j];
          if (other.pauseTimer > 0) continue;
          const dPair = Math.hypot(other.x - npc.x, other.z - npc.z);
          if (dPair < 2.15 && dPair > 0.4) {
            npc.pauseTimer = 3.2;
            other.pauseTimer = 3.2;
            npc.yaw = Math.atan2(-(other.x - npc.x), -(other.z - npc.z));
            other.yaw = Math.atan2(-(npc.x - other.x), -(npc.z - other.z));
            this.npcChatCooldown = 14;
            if (this.stage === 'playing' && playerDist < 11) {
              const line = npc.def.greetings[Math.floor(Math.random() * npc.def.greetings.length)];
              this.activeBubble = {
                speaker: npc.def.name,
                text: line,
                worldPos: new THREE.Vector3(npc.x, 2.18, npc.z),
                timer: 3.6,
              };
            }
            break;
          }
        }
      }

      if (npc.emoteTimer && npc.emoteTimer > 0) {
        npc.emoteTimer -= dt;
        if (npc.emoteTimer <= 0) {
          npc.emote = null;
          npc.emoteTimer = 0;
        }
      }

      if (npc.pauseTimer > 0) {
        npc.pauseTimer -= dt;
        if (wavingAtPlayer && !npc.emote) {
          npc.yaw = Math.atan2(-(this.player.x - npc.x), -(this.player.z - npc.z));
        }
        npc.rig.root.rotation.y = npc.yaw;
        npc.rig.animate(this.elapsed, 0, false, true, false, wavingAtPlayer && !npc.emote, npc.emote ?? null);
        return;
      }

      const tgt = npc.def.route[npc.routeIdx];
      const dx = tgt.x - npc.x;
      const dz = tgt.z - npc.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.25) {
        if (npc.def.pauseAtIndex === npc.routeIdx) npc.pauseTimer = 3.6;
        npc.routeIdx = (npc.routeIdx + 1) % npc.def.route.length;
      } else {
        const step = Math.min(dist, npc.def.speed * dt);
        let nx = npc.x + (dx / dist) * step;
        let nz = npc.z + (dz / dist) * step;
        // Soft separation from other NPCs so characters never overlap or walk inside each other
        for (let k = 0; k < this.npcs.length; k++) {
          if (k === idx) continue;
          const other = this.npcs[k];
          const sx = nx - other.x;
          const sz = nz - other.z;
          const sd = Math.hypot(sx, sz);
          if (sd > 0.001 && sd < 0.92) {
            const push = (0.92 - sd) * 0.5;
            nx += (sx / sd) * push;
            nz += (sz / sd) * push;
          }
        }
        // Soft separation from standing player during close encounters
        if (this.stage === 'playing' && !this.isOnTrain) {
          const px = nx - this.player.x;
          const pz = nz - this.player.z;
          const pd = Math.hypot(px, pz);
          if (pd > 0.001 && pd < 0.88) {
            const push = (0.88 - pd) * 0.65;
            nx += (px / pd) * push;
            nz += (pz / pd) * push;
          }
        }
        // NPCs obey the exact same solid world colliders (Grand Tree fence, pond fence, walls, closed doors, trees!)
        const resolved = resolveHorizontalCollisions(nx, tgt.y, nz, 0.38, this.colliders);
        npc.x = resolved.x;
        npc.z = resolved.z;
        npc.y = tgt.y;
        const targetYaw = Math.atan2(-dx, -dz);
        let diff = targetYaw - npc.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        npc.yaw += diff * (1 - Math.exp(-8 * dt));
      }
      npc.rig.root.position.set(npc.x, npc.y, npc.z);
      npc.rig.root.rotation.y = npc.yaw;
      npc.rig.animate(this.elapsed, npc.def.speed, false, true, npc.def.id === 'npc_beatrice', wavingAtPlayer);
    });

    // 4. Sugarplum Café Barista Workstation Movement, Preparation & Serving
    if (this.village.cafeBarista) {
      const barista = this.village.cafeBarista;
      if (this.cafeOrder && this.cafeOrderItem) {
        this.cafeOrderTimer += dt;
        const p = Math.min(1, this.cafeOrderTimer / this.cafeOrderDuration);
        this.cafeOrder.progress = p;
        this.cafeOrder.stage = p < 0.2 ? 'received' : p < 0.62 ? 'preparing' : p < 0.85 ? 'plating' : p < 0.99 ? 'serving' : 'ready';
        // Walk Mina to espresso machine (z=1.38) for drinks or pastry display case (z=-0.58) for desserts!
        const prepZ = this.cafeOrderItem.category === 'dessert' ? -0.58 : 1.38;
        const targetZ = p < 0.18 ? 0 : p < 0.65 ? prepZ : 0.7;
        const prevZ = barista.root.position.z;
        barista.root.position.z = dampValue(prevZ, targetZ, 4.2, dt);
        const moveSpeed = Math.abs(barista.root.position.z - prevZ) / Math.max(dt, 0.008);
        barista.animate(this.elapsed, Math.max(moveSpeed * 0.6, p > 0.18 && p < 0.85 ? 1.1 : 0), false, true, false, p < 0.15);

        const plated = p >= 0.62;
        this.village.cafeServedCup.visible = plated;
        this.village.cafeSteamSprite.visible = plated && this.cafeOrderItem.category === 'drink';
        this.village.cafeServedCup.position.x = THREE.MathUtils.lerp(-3.1, -2.35, Math.min(1, Math.max(0, (p - 0.62) / 0.34)));
        this.village.cafeSteamSprite.position.x = this.village.cafeServedCup.position.x;
        this.village.cafeSteamSprite.position.y = 1.25 + ((this.elapsed * 0.4) % 0.45);
        (this.village.cafeSteamSprite.material as THREE.SpriteMaterial).opacity = 0.45 * (1 - ((this.elapsed * 0.4) % 0.45) / 0.45);
        if (p >= 1) {
          const doneItem = this.cafeOrderItem;
          this.cafeOrder = null;
          this.cafeOrderItem = null;
          this.village.cafeServedCup.visible = false;
          this.village.cafeSteamSprite.visible = false;
          this.audio.playCupClink();
          this.setHeldItem({
            type: doneItem.heldType,
            name: doneItem.name,
            color: doneItem.color,
            accent: doneItem.accent,
            sipsRemaining: 3,
            isFood: doneItem.category === 'dessert',
            isHot: doneItem.category === 'drink',
          });
          this.onCafeOrderReady?.(doneItem);
          this.showToast(`Mina handed you ${doneItem.name}!`);
        }
      } else {
        barista.root.position.z = dampValue(barista.root.position.z, 0, 3.0, dt);
        barista.animate(this.elapsed, 0, false, true, false, false);
      }
    }

    // 4a. Evermore Gift Shop Counter Wrapping Sequence (Greta turns to shelf, picks box size, wraps paper, ribbon, bow & tag, hands across counter!)
    if (this.giftShopOrder && this.giftShopOpts && this.giftShopReward) {
      this.giftShopTimer += dt;
      const p = Math.min(1, this.giftShopTimer / this.giftShopDuration);
      let stage: GiftShopStage = 'acknowledge';
      let stageLabel = 'Greta accepts your order';
      let stageP = 0;
      if (p < 0.12) {
        stage = 'acknowledge';
        stageLabel = 'Greta accepts your order';
        stageP = p / 0.12;
      } else if (p < 0.30) {
        stage = 'pick_box';
        stageLabel = `Selecting ${this.giftShopOpts.size} box from shelf`;
        stageP = (p - 0.12) / 0.18;
      } else if (p < 0.44) {
        stage = 'paper';
        stageLabel = 'Unrolling chosen wrapping paper';
        stageP = (p - 0.30) / 0.14;
      } else if (p < 0.58) {
        stage = 'fold';
        stageLabel = 'Folding edges neatly';
        stageP = (p - 0.44) / 0.14;
      } else if (p < 0.72) {
        stage = 'ribbon';
        stageLabel = 'Wrapping silk ribbon';
        stageP = (p - 0.58) / 0.14;
      } else if (p < 0.85) {
        stage = 'bow_tag';
        stageLabel = this.giftShopOpts.hasBow ? 'Tying bow & writing gift tag' : 'Attaching gift tag';
        stageP = (p - 0.72) / 0.13;
      } else {
        stage = 'handover';
        stageLabel = 'Handing wrapped gift across counter';
        stageP = (p - 0.85) / 0.15;
      }
      if (stage !== this.giftShopLastStage) {
        this.giftShopLastStage = stage;
        if (stage === 'pick_box') this.audio.playTablePlace();
        else if (stage === 'paper' || stage === 'fold') this.audio.playSnowPack();
        else if (stage === 'ribbon' || stage === 'bow_tag') this.audio.playChime(783.99);
        else if (stage === 'handover') this.audio.playSleighBells();
      }
      this.giftShopOrder = {
        ...this.giftShopOrder,
        stage,
        stageLabel,
        progress: p,
      };
      this.village.setGiftShopSequence(stage, this.giftShopOpts, Math.min(1, Math.max(0, stageP)), this.elapsed);

      if (p >= 1) {
        const doneReward = this.giftShopReward;
        const doneOpts = this.giftShopOpts;
        this.giftShopOrder = null;
        this.giftShopOpts = null;
        this.giftShopReward = null;
        this.giftShopLastStage = null;
        this.village.setGiftShopSequence(null, null, 0, this.elapsed);
        this.audio.playGiftOpen();
        this.setHeldItem({
          type: 'gift_box',
          name: `${doneOpts.size[0].toUpperCase() + doneOpts.size.slice(1)} Wrapped Gift`,
          color: doneOpts.paperColor,
          accent: doneOpts.ribbonColor,
        });
        this.onGiftShopOrderReady?.(doneReward, doneOpts);
        this.showToast(`Greta handed you your wrapped ${doneOpts.size} gift!`);
        this.emitHud();
      }
    } else {
      this.village.setGiftShopSequence(null, null, 0, this.elapsed);
    }

    // 4b. Smooth hinged door swing animations
    this.doorStates.forEach((st, doorId) => {
      st.anim = dampValue(st.anim, st.open ? 1 : 0, 7.5, dt);
      this.village.setDoorOpen(doorId, st.anim);
    });

    // 5. Swinging Square Bell Pendulum & Fireplace Ramp
    this.bellVel += (-18 * this.bellSwing - 2.1 * this.bellVel) * dt;
    this.bellSwing += this.bellVel * dt;
    this.village.bellPivot.rotation.z = this.bellSwing;
    this.fireplaceLevel = dampValue(this.fireplaceLevel, this.fireplaceLit ? 1 : 0, 2.4, dt);
    this.village.setFireplaceLevel(this.fireplaceLevel, this.elapsed);

    // 6. Active speech bubble countdown & fading snow footprints
    if (this.activeBubble) {
      this.activeBubble.timer -= dt;
      if (this.activeBubble.timer <= 0) this.activeBubble = null;
    }
    for (let i = this.footprints.length - 1; i >= 0; i--) {
      const fp = this.footprints[i];
      fp.age += dt;
      const mat = fp.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 0.28 * (1 - fp.age / 9.0));
      if (fp.age >= 9.0) {
        this.scene.remove(fp.mesh);
        fp.mesh.geometry.dispose();
        mat.dispose();
        this.footprints.splice(i, 1);
      }
    }

    // Emote timer & auto-cancel when walking
    if (this.activeEmote) {
      if (this.player.speed > 0.45 || this.player.isSeated) {
        this.activeEmote = null;
        this.emoteTimer = 0;
      } else if (this.emoteTimer > 0) {
        this.emoteTimer -= dt;
        if (this.emoteTimer <= 0) {
          this.activeEmote = null;
          this.emoteTimer = 0;
        }
      }
    }

    // Physical interaction poses (scoop, throw windup -> release, pet) & handheld snowball visibility
    if (this.pendingSnowballThrow) {
      this.pendingSnowballThrow.timer -= dt;
      if (this.pendingSnowballThrow.timer <= 0) {
        const pending = this.pendingSnowballThrow;
        this.pendingSnowballThrow = null;
        this.spawnThrownSnowball(pending.dirX, pending.dirY, pending.dirZ);
        this.actionPose = 'throw_release';
        this.actionPoseTimer = 0.28;
      }
    }
    if (this.actionPoseTimer > 0) {
      this.actionPoseTimer -= dt;
      if (this.actionPoseTimer <= 0) {
        this.actionPose = null;
        this.actionPoseTimer = 0;
      }
    }
    const showSnowballInHand =
      !this.heldItem &&
      !this.isOnTrain &&
      !this.insideCinema &&
      (this.snowballCount > 0 || this.actionPose === 'throw_windup' || (this.actionPose === 'scoop' && this.actionPoseTimer < 0.28));
    this.localAvatar.setActionPose(this.actionPose);
    this.fpArms.setActionPose(this.actionPose);
    this.localAvatar.setSnowballVisible(showSnowballInHand);
    this.fpArms.setSnowballVisible(showSnowballInHand);

    // Smooth real Day / Night lighting transition (zero flash, zero state reset!)
    const targetNight = this.timeOfDay === 'night' ? 1 : 0;
    this.nightBlend += (targetNight - this.nightBlend) * (1 - Math.exp(-3.2 * Math.min(dt, 0.05)));
    const nb = this.nightBlend;
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerpColors(this._daySky, this._nightSky, nb);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.lerpColors(this._dayFog, this._nightFog, nb);
    }
    this.hemiLight.color.lerpColors(this._dayHemiTop, this._nightHemiTop, nb);
    this.hemiLight.groundColor.lerpColors(this._dayHemiBot, this._nightHemiBot, nb);
    this.hemiLight.intensity = THREE.MathUtils.lerp(1.18, 0.4, nb);
    this.keyLight.color.lerpColors(this._dayKeyCol, this._nightKeyCol, nb);
    this.keyLight.intensity = THREE.MathUtils.lerp(1.85, 0.82, nb);
    this.rimLight.intensity = THREE.MathUtils.lerp(0.28, 0.36, nb);
    this.treeGlowLight.intensity = this.treeLightsOn ? THREE.MathUtils.lerp(18, 110, nb) : 0;
    this.gazeboGlowLight.intensity = THREE.MathUtils.lerp(4, 46, nb);
    this.clockGlowLight.intensity = THREE.MathUtils.lerp(4, 38, nb);
    this.cafeGlowLight.intensity = THREE.MathUtils.lerp(8, 44, nb);
    (this.starPoints.material as THREE.PointsMaterial).opacity = nb * 0.82;
    this.starPoints.visible = nb > 0.06;
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.72, 0.45, nb);
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(0.96, 1.04, nb);
    this.village.setDayNightLevel(nb);

    this.village.updateAnimations(this.elapsed, this.trainT, this.treeLightsOn, false, this.radioPlaying);
    this.village.updateSleighGait(
      this.elapsed,
      this.santaPhase === 'flying' || this.santaPhase === 'descending' || this.santaPhase === 'taking_off'
    );
    this.village.cinema.update(dt, this.elapsed);
    this.village.giftAtelier.update(this.elapsed);
    this.globe.animateParlor(this.elapsed);
    this.stepSnow(dt);
    this.stepSnowballs(dt);

    // Animate remote multiplayer avatars
    this.remotePlayers.forEach((rp) => {
      rp.rig.animate(this.elapsed, rp.state.speed, rp.state.isSeated, rp.state.isGrounded);
    });

    if (this.stage === 'globe') {
      // Keep canvas fully transparent with zero fog so the photographic parlor shows cleanly behind the globe
      this.scene.fog = null;
      this.scene.background = null;
      this.starPoints.visible = false;
      // STRICT SEPARATION: Only the snow globe + miniature village move; parlor photo & shadow stay grounded!
      if (this.globeShakeAmp > 0.0005) {
        this.globeShakePhase += dt * 34;
        this.globeShakeAmp *= Math.exp(-3.2 * dt);
        this.globeShakePivot.rotation.z = Math.sin(this.globeShakePhase) * this.globeShakeAmp;
        this.globeShakePivot.rotation.x = Math.cos(this.globeShakePhase * 0.7) * this.globeShakeAmp * 0.45;
      } else {
        this.globeShakePivot.rotation.z = dampValue(this.globeShakePivot.rotation.z, 0, 8, dt);
        this.globeShakePivot.rotation.x = dampValue(this.globeShakePivot.rotation.x, 0, 8, dt);
      }
      // Subtle living showcase drift (paused when reduced motion is enabled)
      if (!this.reducedMotion) {
        this.globeYaw += Math.sin(this.elapsed * 0.14) * dt * 0.01;
      }
      // Seat the pedestal cleanly onto the polished walnut table surface across desktop, tablet & mobile
      const aspect = this.camera.aspect || 1;
      const responsiveDist = aspect < 0.7
        ? Math.min(280, this.globeDist * 1.72)
        : aspect < 1
          ? Math.min(265, this.globeDist * (1 + (1 - aspect) * 0.92))
          : this.globeDist;
      const focusY = aspect < 0.7 ? 40.0 : aspect < 1 ? 13.4 : 12.6;
      const camLiftY = aspect < 0.7 ? 40.4 : 13.0;
      const cx = Math.sin(this.globeYaw) * Math.cos(this.globePitch) * responsiveDist;
      const cy = Math.sin(this.globePitch) * responsiveDist + camLiftY;
      const cz = Math.cos(this.globeYaw) * Math.cos(this.globePitch) * responsiveDist;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(0, focusY, 0);
      this.camera.fov = dampValue(this.camera.fov, aspect < 1 ? 45 : 41, 6, dt);
      this.camera.updateProjectionMatrix();
      this.fpArms.root.visible = false;
      this.localAvatar.root.visible = true;
      this.localAvatar.root.position.set(this.player.x, this.player.y, this.player.z);
    } else if (this.stage === 'entering') {
      this.globeShakePivot.rotation.set(0, 0, 0);
      // Smooth magical zoom through the glass dome right into Grand Christmas Square!
      this.entryProgress = Math.min(1, this.entryProgress + dt * 0.85);
      const ease = 1 - Math.pow(1 - this.entryProgress, 3);
      const aspect = this.camera.aspect || 1;
      const responsiveDist = aspect < 0.7
        ? Math.min(280, this.globeDist * 1.72)
        : aspect < 1
          ? Math.min(265, this.globeDist * (1 + (1 - aspect) * 0.92))
          : this.globeDist;
      const focusY = aspect < 0.7 ? 40.0 : aspect < 1 ? 13.4 : 12.6;
      const camLiftY = aspect < 0.7 ? 40.4 : 13.0;
      const startX = Math.sin(this.globeYaw) * Math.cos(this.globePitch) * responsiveDist;
      const startY = Math.sin(this.globePitch) * responsiveDist + camLiftY;
      const startZ = Math.cos(this.globeYaw) * Math.cos(this.globePitch) * responsiveDist;

      this.camera.position.set(
        THREE.MathUtils.lerp(startX, this.player.x, ease),
        THREE.MathUtils.lerp(startY, this.player.y + 3.1, ease),
        THREE.MathUtils.lerp(startZ, this.player.z + 4.8, ease)
      );
      this.camera.lookAt(0, THREE.MathUtils.lerp(focusY, 2.2, ease), 0);
      this.globe.setExteriorOpacity(1 - ease);
      this.camera.fov = THREE.MathUtils.lerp(aspect < 1 ? 45 : 41, this.settings.fov, ease);
      this.camera.updateProjectionMatrix();
      if (this.entryProgress >= 1) {
        this.stage = 'playing';
        this.village.cinema.root.visible = true;
        this.village.giftAtelier.root.visible = true;
        this.renderer.setClearColor('#0c1220', 1);
        this.scene.background = new THREE.Color('#0c1220');
        this.scene.fog = new THREE.FogExp2('#10192b', 0.0138);
        this.syncBodyState();
        this.emitHud();
      }
    } else {
      // Active Gameplay (Single Shared Character Controller + Dual FPP/TPP Camera!)
      this.pollGamepad(dt);

      if (this.isOnTrain) {
        this.globeShakePivot.rotation.set(0, 0, 0);
        // Real window-side seating inside independently articulated moving carriages!
        const seatEntry = this.village.carriageSeatAnchors[this.activeTrainSeatIndex];
        const rideAnchor = seatEntry?.anchor ?? this.village.carriageAnchors[this.activeCarriageIndex] ?? this.village.carriageRideAnchor;
        rideAnchor.getWorldPosition(_tmpVec);
        this.player.x = _tmpVec.x;
        this.player.y = _tmpVec.y - 1.48;
        this.player.z = _tmpVec.z;
        this.player.isSeated = true;
        const trainYaw = this.village.carriageGroups[seatEntry?.carriageIndex ?? this.activeCarriageIndex]?.rotation.y ?? this.village.trainGroup.rotation.y;
        const seatWorldPos = { x: _tmpVec.x, y: _tmpVec.y, z: _tmpVec.z };
        if (this.rig.mode === 'FPP') {
          this.camera.position.set(seatWorldPos.x, seatWorldPos.y + 0.04, seatWorldPos.z);
          this.camera.lookAt(
            seatWorldPos.x - Math.sin(this.rig.yaw + trainYaw) * 12,
            seatWorldPos.y + Math.sin(this.rig.pitch) * 10,
            seatWorldPos.z - Math.cos(this.rig.yaw + trainYaw) * 12
          );
        } else {
          const camFrame = computeDualCameraFrame(
            this.rig,
            { x: seatWorldPos.x, y: seatWorldPos.y + 0.55, z: seatWorldPos.z },
            0,
            true,
            true,
            false,
            { ...this.settings, tppDistance: Math.min(this.settings.tppDistance, 3.8) },
            this.colliders,
            dt,
            _outPos,
            _outLook,
            false
          );
          this.camera.position.set(camFrame.position.x, Math.max(seatWorldPos.y + 0.9, camFrame.position.y), camFrame.position.z);
          this.camera.lookAt(seatWorldPos.x, seatWorldPos.y + 0.15, seatWorldPos.z);
        }
        this.localAvatar.root.visible = false;
        this.fpArms.root.visible = this.rig.mode === 'FPP';
        this.fpArms.animate(this.elapsed, dt, 0, false, this.settings.motionIntensity, this.activeEmote);
      } else {
        // Normal foot / skating movement
        let forward = 0;
        let right = 0;
        if (!this.modalOpen) {
          if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
          if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
          if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
          if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;
          forward += this.touchMove.forward;
          right += this.touchMove.right;
        }
        const run = !this.modalOpen && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchMove.run);

        const prevDist = this.player.walkDistance;
        stepPlayerPhysics(
          this.player,
          { forward, right, run, jumpPressed: this.jumpQueued },
          this.rig.yaw,
          this.colliders,
          dt
        );
        this.jumpQueued = false;

        if (!this.insideCinema && this.stage === 'playing') {
          const segments = [
            { pos: this.village.trainGroup.position, yaw: this.village.trainGroup.rotation.y, halfWidth: 1.28, minLz: -2.95, maxLz: 2.55 },
            ...this.village.carriageGroups.map((cg) => ({
              pos: cg.position,
              yaw: cg.rotation.y,
              halfWidth: 1.28,
              minLz: -2.35,
              maxLz: 2.35,
            })),
          ];
          pushOutOfMovingTrain(this.player, this.village.trainGroup.position, this.village.trainGroup.rotation.y, 0.42, segments);
        }

        if (this.player.justLandedStrength > 0) {
          this.rig.landingDip = Math.min(0.22, this.player.justLandedStrength * 0.2 * this.settings.motionIntensity);
        }

        // Align character facing smoothly with movement direction in TPP, or camera yaw in FPP!
        if (this.rig.mode === 'FPP' && !this.player.isSeated) {
          this.player.yaw = this.rig.yaw;
        } else if (Math.hypot(this.player.vx, this.player.vz) > 0.35 && !this.player.isSeated) {
          const targetYaw = Math.atan2(-this.player.vx, -this.player.vz);
          let diff = targetYaw - this.player.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.player.yaw += diff * (1 - Math.exp(-12 * dt));
        }

        // Footstep audio, ice skating scrape & soft snow footprints!
        this.stepDistAccum += this.player.walkDistance - prevDist;
        const stride = this.player.isRunning ? 1.85 : 1.45;
        const insideId = isPointInBuildingInterior(this.player.x, this.player.z);
        const surf = getSurfaceTypeAt(this.player.x, this.player.z, insideId);

        if (this.player.isOnIce && this.player.speed > 1.2 && this.player.isGrounded) {
          this.skateAudioTimer += dt;
          if (this.skateAudioTimer > 0.55) {
            this.skateAudioTimer = 0;
            this.audio.playIceSkateScrape();
          }
        }

        if (this.stepDistAccum >= stride && this.player.isGrounded && !this.player.isSeated) {
          this.stepDistAccum = 0;
          this.audio.playFootstep(surf);
          if (surf === 'snow' && this.footprints.length < 28) {
            const fpMesh = new THREE.Mesh(
              new THREE.CircleGeometry(0.16, 10),
              new THREE.MeshBasicMaterial({ color: '#8fa1ba', transparent: true, opacity: 0.28, depthWrite: false })
            );
            fpMesh.rotation.x = -Math.PI / 2;
            fpMesh.position.set(this.player.x, this.player.y + 0.025, this.player.z);
            this.scene.add(fpMesh);
            this.footprints.push({ mesh: fpMesh, age: 0 });
          }
        }

        // Hide outdoor snow particles when comfortably inside a roofed interior or 3D Cinema!
        if (this.weather !== 'clear') {
          this.snowPoints.visible = !insideId && !this.insideCinema && !this.insideGiftAtelier;
        }

        const camFrame = computeDualCameraFrame(
          this.rig,
          this.player,
          this.player.speed,
          this.player.isGrounded,
          this.player.isSeated,
          this.player.isRunning,
          this.settings,
          this.colliders,
          dt,
          _outPos,
          _outLook,
          Boolean(insideId || this.insideCinema || this.insideGiftAtelier)
        );

        this.camera.position.set(camFrame.position.x, camFrame.position.y, camFrame.position.z);
        _tmpTarget.set(camFrame.lookTarget.x, camFrame.lookTarget.y, camFrame.lookTarget.z);
        this.camera.lookAt(_tmpTarget);
        if (Math.abs(this.camera.fov - camFrame.fov) > 0.05) {
          this.camera.fov = camFrame.fov;
          this.camera.updateProjectionMatrix();
        }

        // Update local avatar (hidden in FPP so face/hair never obstruct camera!)
        this.localAvatar.root.visible = !camFrame.hideLocalBody;
        this.localAvatar.root.position.set(this.player.x, this.player.y, this.player.z);
        this.localAvatar.root.rotation.y = this.player.yaw;
        this.localAvatar.animate(
          this.elapsed,
          this.player.speed,
          this.player.isSeated,
          this.player.isGrounded,
          this.player.isOnIce,
          false,
          this.activeEmote
        );

        // Update first-person arms & held objects
        this.fpArms.root.visible = camFrame.showFirstPersonArms;
        if (camFrame.showFirstPersonArms) {
          this.fpArms.animate(this.elapsed, dt, this.player.speed, this.player.isRunning, this.settings.motionIntensity, this.activeEmote);
        }

        // Zone change & multi-zone ambience audio
        const zone = getZoneNameAt(this.player.x, this.player.z);
        if (zone !== this.prevZone) {
          this.prevZone = zone;
          this.audio.setZoneAtmosphere({
            insideHearth: zone === 'The Hearth',
            inForest: zone === 'Whispering Pines',
            fireplaceLit: this.fireplaceLit,
            indoors: Boolean(insideId),
            zoneName: zone,
          });
          this.syncBodyState();
        }
      }
    }

    this.renderer.render(this.scene, this.camera);

    // Throttled HUD snapshot updates (~8 Hz, zero React thrash)
    this.hudTimer += dt;
    if (this.hudTimer >= 0.12) {
      this.hudTimer = 0;
      this.emitHud();
    }

    // Multiplayer presence sync (~10 Hz)
    this.netTimer += dt;
    if (this.netTimer >= 0.1 && this.stage === 'playing' && this.ws?.readyState === WebSocket.OPEN) {
      this.netTimer = 0;
      this.ws.send(JSON.stringify({
        type: 'state',
        state: {
          name: this.appearance.name,
          x: this.player.x,
          y: this.player.y,
          z: this.player.z,
          yaw: this.player.yaw,
          speed: this.player.speed,
          isGrounded: this.player.isGrounded,
          isSeated: this.player.isSeated,
          cameraMode: this.rig.mode,
          heldItemType: this.heldItem?.type ?? null,
          heldItemColor: this.heldItem?.color,
          appearance: this.appearance,
        },
      }));
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheel);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.footprints.forEach((fp) => {
      this.scene.remove(fp.mesh);
      fp.mesh.geometry.dispose();
      (fp.mesh.material as THREE.Material).dispose();
    });
    this.footprints = [];
    this.clearSipTimers();
    window.clearTimeout(this.wsReconnectTimer);
    this.tableItems.forEach(({ mesh }) => {
      this.scene.remove(mesh);
      this.disposeHeldGroup(mesh);
    });
    this.tableItems.clear();
    this.snowballs.forEach((sb) => this.scene.remove(sb.mesh));
    this.snowballs = [];
    this.snowBursts.forEach((bp) => {
      this.scene.remove(bp.mesh);
      (bp.mesh.material as THREE.Material).dispose();
    });
    this.snowBursts = [];
    this.snowballGeo.dispose();
    this.snowballMat.dispose();
    this.snowBurstGeo.dispose();
    this.ws?.close();
    this.village.cinema.dispose();
    this.village.giftAtelier.dispose();
    this.audio.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Coffee,
  Compass,
  Film,
  Flame,
  Flower2,
  Gift,
  Mail,
  MapPin,
  Minus,
  Music,
  Plus,
  Radio,
  RotateCcw,
  ScrollText,
  Search,
  Snowflake,
  Sparkles,
  TrainFront,
  Trees,
  X,
} from 'lucide-react';
import { CanonicalLocation, HudSnapshot } from '../game/types';
import {
  BUILDINGS,
  EVERMORE_LOCATIONS,
  getVillageTreePositions,
  POND_CENTER,
  POSTBOX_LOCATIONS,
  TRAIN_WAYPOINTS,
} from '../game/worldData';

interface EnchantedVillageMapProps {
  hud: HudSnapshot;
  selectedId: string;
  hoveredId: string | null;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onNavigate: (loc: CanonicalLocation) => void;
  onSetWaypoint?: (loc: CanonicalLocation) => void;
  onOpenMailbox?: () => void;
}

const BASE_VIEW_SPAN = 82;

// Gentle visual-only nudge offsets so clustered pins never overlap each other or building crests.
// Real navigation & golden route lines ALWAYS target exact canonical (lm.x, lm.z)!
const MARKER_OFFSETS: Record<string, [number, number]> = {
  square: [0, 6.8],
  cafe: [-6.4, 3.0],
  hearth: [-6.2, -1.0],
  post: [-5.6, -4.4],
  workshop: [1.4, -5.2],
  station: [2.2, 2.0],
  pond: [5.4, 2.4],
  gift_shop: [-4.6, 5.2],
  radio_room: [4.2, -1.8],
  notice: [3.2, 4.8],
  dance: [5.2, -4.4],
  conservatory: [-4.2, -4.6],
  photo: [2.4, 5.4],
  snowman: [-2.2, 5.4],
  cinema: [5.2, -3.4],
  old_hall: [-3.4, -4.8],
};

function getLocationIcon(id: string) {
  switch (id) {
    case 'square':
      return Trees;
    case 'cafe':
      return Coffee;
    case 'hearth':
      return Flame;
    case 'post':
      return Mail;
    case 'workshop':
      return Gift;
    case 'station':
      return TrainFront;
    case 'pond':
      return Snowflake;
    case 'gift_shop':
      return Gift;
    case 'radio_room':
      return Radio;
    case 'notice':
      return ClipboardList;
    case 'dance':
      return Music;
    case 'conservatory':
      return Flower2;
    case 'photo':
      return Camera;
    case 'snowman':
      return Snowflake;
    case 'cinema':
      return Film;
    case 'old_hall':
      return ScrollText;
    default:
      return Sparkles;
  }
}

function getRoofColor(style: string, id: string): string {
  if (id === 'sugarplum_cafe' || style === 'station' || id === 'secret_post') return '#762638';
  if (id === 'santas_workshop' || id === 'house_nw1' || id === 'house_s1') return '#244A38';
  if (id === 'the_hearth' || id === 'house_w2' || id === 'house_e1') return '#6C4A3A';
  return '#384D61';
}

// Hand-illustrated miniature SVG postcard preview unique to each of the 16 destinations
const LocationThumbnail: React.FC<{ id: string }> = ({ id }) => {
  const sky =
    id === 'pond' || id === 'conservatory'
      ? '#A8C6D5'
      : id === 'cinema' || id === 'radio_room' || id === 'dance'
        ? '#2B3B4E'
        : '#375166';
  return (
    <svg
      viewBox="0 0 120 74"
      className="h-[62px] w-[96px] shrink-0 overflow-hidden rounded-lg border border-[#C5A267]/85 shadow-inner sm:h-[68px] sm:w-[104px]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`thumbSky_${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={sky} />
          <stop offset="100%" stopColor="#F7EBD5" />
        </linearGradient>
      </defs>
      <rect width="120" height="74" fill={`url(#thumbSky_${id})`} />
      <path d="M0 56 Q34 40 68 52 Q98 42 120 50 L120 74 L0 74 Z" fill="#DFEAF0" />
      <path d="M0 62 Q48 54 120 62 L120 74 L0 74 Z" fill="#FFFDF7" />
      <circle cx="18" cy="14" r="1.4" fill="#FFFDF7" opacity="0.92" />
      <circle cx="96" cy="12" r="1.2" fill="#FFFDF7" opacity="0.88" />
      <circle cx="44" cy="20" r="1.0" fill="#FFFDF7" opacity="0.82" />
      <circle cx="78" cy="24" r="1.3" fill="#FFFDF7" opacity="0.86" />
      <circle cx="106" cy="30" r="1.1" fill="#FFFDF7" opacity="0.78" />

      {id === 'square' && (
        <g transform="translate(60,54)">
          <rect x="-4" y="-6" width="8" height="10" fill="#5A3A28" />
          <polygon points="0,-42 -21,-8 21,-8" fill="#244A38" />
          <polygon points="0,-44 -16,-18 16,-18" fill="#2F5E49" />
          <polygon points="0,-46 -11,-28 11,-28" fill="#3C735A" />
          <circle cx="0" cy="-46" r="4" fill="#F6D587" />
          <circle cx="-7" cy="-19" r="2.2" fill="#762638" />
          <circle cx="6" cy="-13" r="2.2" fill="#C5A267" />
          <circle cx="4" cy="-27" r="1.8" fill="#FFFDF7" />
          <rect x="-12" y="2" width="7" height="5" fill="#762638" />
          <rect x="6" y="2" width="7" height="5" fill="#C5A267" />
        </g>
      )}
      {id === 'cafe' && (
        <g transform="translate(60,58)">
          <rect x="-28" y="-26" width="56" height="28" rx="2" fill="#F7EBD5" stroke="#5B3A29" strokeWidth="1.5" />
          <polygon points="-33,-26 0,-45 33,-26" fill="#762638" />
          <path d="M-33,-26 L0,-45 L33,-26 L26,-22 L0,-37 L-26,-22 Z" fill="#FFFDF7" />
          <rect x="-24" y="-18" width="48" height="6" fill="#762638" />
          <rect x="-18" y="-11" width="12" height="9" fill="#F6CA70" />
          <rect x="6" y="-11" width="12" height="9" fill="#F6CA70" />
          <rect x="-3" y="-12" width="6" height="14" fill="#4E3124" />
        </g>
      )}
      {id === 'hearth' && (
        <g transform="translate(60,58)">
          <rect x="-26" y="-28" width="52" height="30" rx="2" fill="#D8C3A5" stroke="#5B3A29" strokeWidth="1.5" />
          <rect x="-11" y="-14" width="22" height="16" rx="4" fill="#3A2218" />
          <path d="M-6,-2 Q0,-15 6,-2 Z" fill="#F09A3E" />
          <polygon points="-30,-28 0,-44 30,-28" fill="#6C4A3A" />
          <rect x="14" y="-44" width="8" height="16" fill="#8C6D56" />
          <circle cx="19" cy="-48" r="3.5" fill="#FFFDF7" opacity="0.72" />
        </g>
      )}
      {id === 'post' && (
        <g transform="translate(60,56)">
          <rect x="-24" y="-26" width="48" height="28" fill="#F7EBD5" stroke="#5B3A29" strokeWidth="1.4" />
          <polygon points="-28,-26 0,-42 28,-26" fill="#762638" />
          <rect x="-14" y="-14" width="28" height="16" fill="#FFFDF7" stroke="#C5A267" strokeWidth="1.2" />
          <path d="M-14,-14 L0,-4 L14,-14" fill="none" stroke="#762638" strokeWidth="1.4" />
          <circle cx="0" cy="-4" r="3" fill="#762638" />
        </g>
      )}
      {(id === 'workshop' || id === 'gift_shop') && (
        <g transform="translate(60,58)">
          <rect x="-26" y="-24" width="52" height="26" fill="#EFE2CB" stroke="#4D3326" strokeWidth="1.4" />
          <polygon points="-30,-24 0,-42 30,-24" fill={id === 'workshop' ? '#244A38' : '#762638'} />
          <rect x="-14" y="-12" width="14" height="14" fill="#762638" />
          <rect x="-9" y="-12" width="4" height="14" fill="#C5A267" />
          <rect x="-14" y="-7" width="14" height="4" fill="#C5A267" />
          <rect x="4" y="-10" width="12" height="12" fill="#244A38" />
          <rect x="8.5" y="-10" width="3" height="12" fill="#F6D587" />
        </g>
      )}
      {id === 'station' && (
        <g transform="translate(60,56)">
          <rect x="-44" y="-4" width="88" height="4" fill="#5A3A28" />
          <rect x="-32" y="-22" width="46" height="18" rx="3" fill="#762638" stroke="#C5A267" strokeWidth="1.2" />
          <rect x="14" y="-26" width="18" height="22" fill="#244A38" stroke="#C5A267" strokeWidth="1.2" />
          <rect x="20" y="-34" width="5" height="9" fill="#3B3E45" />
          <circle cx="-22" cy="-2" r="4.5" fill="#222" stroke="#C5A267" strokeWidth="1" />
          <circle cx="0" cy="-2" r="4.5" fill="#222" stroke="#C5A267" strokeWidth="1" />
          <circle cx="22" cy="-2" r="4.5" fill="#222" stroke="#C5A267" strokeWidth="1" />
          <rect x="-26" y="-16" width="9" height="7" fill="#F6CA70" />
          <rect x="-13" y="-16" width="9" height="7" fill="#F6CA70" />
          <rect x="0" y="-16" width="9" height="7" fill="#F6CA70" />
        </g>
      )}
      {id === 'pond' && (
        <g transform="translate(60,56)">
          <ellipse cx="0" cy="-6" rx="44" ry="15" fill="#A8C6D5" stroke="#FFFDF7" strokeWidth="2.5" />
          <path d="M-24,-6 Q-4,-15 16,-4 Q28,0 12,4" fill="none" stroke="#FFFDF7" strokeWidth="1.4" opacity="0.88" />
          <rect x="-42" y="-14" width="22" height="5" fill="#6C4A3A" />
          <circle cx="26" cy="-16" r="5" fill="#FFFDF7" />
          <circle cx="26" cy="-24" r="3.6" fill="#FFFDF7" />
        </g>
      )}
      {id === 'radio_room' && (
        <g transform="translate(60,56)">
          <rect x="-18" y="-10" width="36" height="14" rx="2" fill="#6B3D24" stroke="#C5A267" strokeWidth="1.4" />
          <ellipse cx="0" cy="-11" rx="14" ry="4" fill="#1D1A18" />
          <path d="M0,-12 L10,-28 L22,-32 L14,-19 Z" fill="#C5A267" />
          <circle cx="-22" cy="-26" r="2.2" fill="#F6D587" />
          <circle cx="26" cy="-38" r="2" fill="#F6D587" />
        </g>
      )}
      {id === 'notice' && (
        <g transform="translate(60,58)">
          <rect x="-24" y="-32" width="48" height="28" rx="2" fill="#5A3A28" stroke="#C5A267" strokeWidth="1.4" />
          <rect x="-18" y="-27" width="14" height="16" fill="#F7EBD5" />
          <rect x="0" y="-26" width="16" height="10" fill="#FFFDF7" />
          <rect x="3" y="-13" width="12" height="7" fill="#EBD7B4" />
          <rect x="-16" y="-4" width="5" height="10" fill="#472D20" />
          <rect x="11" y="-4" width="5" height="10" fill="#472D20" />
        </g>
      )}
      {id === 'dance' && (
        <g transform="translate(60,56)">
          <path d="M-28,-22 Q0,-40 28,-22 Z" fill="#244A38" stroke="#C5A267" strokeWidth="1.4" />
          <line x1="-22" y1="-22" x2="-22" y2="2" stroke="#C5A267" strokeWidth="2.4" />
          <line x1="22" y1="-22" x2="22" y2="2" stroke="#C5A267" strokeWidth="2.4" />
          <circle cx="-12" cy="-18" r="2.2" fill="#F6D587" />
          <circle cx="0" cy="-20" r="2.2" fill="#F6D587" />
          <circle cx="12" cy="-18" r="2.2" fill="#F6D587" />
          <rect x="-28" y="0" width="56" height="5" fill="#6C4A3A" />
        </g>
      )}
      {id === 'conservatory' && (
        <g transform="translate(60,58)">
          <path d="M-28,0 L-28,-18 Q0,-46 28,-18 L28,0 Z" fill="#DDF0F7" fillOpacity="0.88" stroke="#C5A267" strokeWidth="1.8" />
          <line x1="0" y1="-34" x2="0" y2="0" stroke="#C5A267" strokeWidth="1.2" />
          <line x1="-14" y1="-27" x2="-14" y2="0" stroke="#C5A267" strokeWidth="1" />
          <line x1="14" y1="-27" x2="14" y2="0" stroke="#C5A267" strokeWidth="1" />
          <circle cx="-8" cy="-10" r="5" fill="#244A38" />
          <circle cx="8" cy="-12" r="6" fill="#2F664D" />
          <circle cx="0" cy="-18" r="3" fill="#762638" />
        </g>
      )}
      {id === 'photo' && (
        <g transform="translate(60,54)">
          <rect x="-26" y="-22" width="52" height="32" rx="2" fill="#FFFDF7" stroke="#C5A267" strokeWidth="2" />
          <rect x="-20" y="-17" width="40" height="20" fill="#A8C6D5" />
          <polygon points="-10,3 0,-12 10,3" fill="#244A38" />
          <circle cx="11" cy="-11" r="3" fill="#F6D587" />
        </g>
      )}
      {id === 'snowman' && (
        <g transform="translate(60,58)">
          <circle cx="0" cy="-6" r="12" fill="#FFFDF7" stroke="#A8C6D5" strokeWidth="1.4" />
          <circle cx="0" cy="-21" r="9" fill="#FFFDF7" stroke="#A8C6D5" strokeWidth="1.4" />
          <circle cx="0" cy="-33" r="6.5" fill="#FFFDF7" stroke="#A8C6D5" strokeWidth="1.4" />
          <rect x="-7" y="-27" width="14" height="3.5" rx="1.5" fill="#762638" />
          <rect x="-6" y="-44" width="12" height="6" fill="#2B2F3A" />
          <rect x="-8" y="-39" width="16" height="2" fill="#2B2F3A" />
          <polygon points="1,-33 9,-31.5 1,-30" fill="#E37C30" />
        </g>
      )}
      {id === 'cinema' && (
        <g transform="translate(60,58)">
          <rect x="-28" y="-28" width="56" height="30" rx="2" fill="#5A1C28" stroke="#C5A267" strokeWidth="1.5" />
          <rect x="-24" y="-34" width="48" height="10" rx="2" fill="#762638" stroke="#C5A267" strokeWidth="1.4" />
          {[-18, -9, 0, 9, 18].map((bx) => (
            <circle key={bx} cx={bx} cy="-29" r="1.5" fill="#F8DC8E" />
          ))}
          <rect x="-12" y="-15" width="24" height="16" fill="#F6CA70" />
          <polygon points="-3,-10 5,-7 -3,-4" fill="#762638" />
        </g>
      )}
      {id === 'old_hall' && (
        <g transform="translate(60,58)">
          <rect x="-26" y="-24" width="44" height="26" fill="#CFC4B2" stroke="#4D423A" strokeWidth="1.4" />
          <polygon points="-28,-24 -4,-40 20,-24" fill="#3B4D5C" />
          <rect x="14" y="-34" width="14" height="36" fill="#B5AB9A" stroke="#4D423A" strokeWidth="1.2" />
          <polygon points="12,-34 21,-48 30,-34" fill="#2E3F4D" />
          <rect x="-15" y="-14" width="20" height="12" fill="#F7EBD5" stroke="#C5A267" strokeWidth="1.2" />
        </g>
      )}
    </svg>
  );
};

// Lightweight precomputed ambient snowflake specks across the atlas
const MAP_SNOW_SPECKS = Array.from({ length: 26 }, (_, i) => {
  const angle = (i * 2.39996) % (Math.PI * 2);
  const rad = 4 + ((i * 11) % 29);
  return {
    x: Number((Math.cos(angle) * rad).toFixed(1)),
    y: Number((Math.sin(angle) * rad - 4).toFixed(1)),
    r: i % 3 === 0 ? 0.4 : 0.26,
    dur: 5.8 + (i % 5) * 1.15,
    delay: -(i * 0.48),
  };
});

// Subtle atlas medallion degree tick marks around the circular perimeter
const MEDALLION_TICKS = Array.from({ length: 48 }, (_, i) => {
  const ang = (i / 48) * Math.PI * 2;
  const isMajor = i % 6 === 0;
  const r1 = isMajor ? 34.4 : 34.65;
  const r2 = isMajor ? 35.55 : 35.15;
  return {
    x1: Math.cos(ang) * r1,
    y1: Math.sin(ang) * r1,
    x2: Math.cos(ang) * r2,
    y2: Math.sin(ang) * r2,
    isMajor,
  };
});

// Warm glowing street lamps nestled softly along the cobblestone lanes
const STREET_LAMPS: Array<[number, number]> = [
  [-5.2, 5.4],
  [5.4, 5.2],
  [-7.2, -2.5],
  [7.6, 2.2],
  [-2.6, 12.2],
  [3.8, 12.2],
  [14.2, -5.8],
  [18.8, -8.5],
  [-3.8, -10.5],
  [2.5, -10.2],
];

// Delicate corner filigree SVG used on the vintage atlas border
const AtlasCornerFiligree: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
    <path d="M2 26V10C2 5.6 5.6 2 10 2H26" stroke="#C5A267" strokeWidth="1.2" opacity="0.88" />
    <path d="M6 22V11C6 8.2 8.2 6 11 6H22" stroke="#762638" strokeWidth="0.9" opacity="0.58" />
    <circle cx="9.5" cy="9.5" r="2.1" fill="#C5A267" opacity="0.85" />
    <circle cx="9.5" cy="9.5" r="0.9" fill="#FFFDF7" />
  </svg>
);

export const EnchantedVillageMap: React.FC<EnchantedVillageMapProps> = ({
  hud,
  selectedId,
  hoveredId,
  onSelect,
  onHover,
  onNavigate,
  onSetWaypoint,
  onOpenMailbox,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [searchQuery, setSearchQuery] = useState('');
  const [infoCardOpen, setInfoCardOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [transitionLoc, setTransitionLoc] = useState<CanonicalLocation | null>(null);

  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number; moved: boolean } | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);
  const travelTimerRef = useRef<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    return () => {
      if (travelTimerRef.current !== null) window.clearTimeout(travelTimerRef.current);
    };
  }, []);

  const treePositions = useMemo(() => getVillageTreePositions(), []);
  const railPath = useMemo(
    () => TRAIN_WAYPOINTS.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.z.toFixed(1)}`).join(' ') + ' Z',
    []
  );

  const activeId = hoveredId ?? selectedId;
  const preview = useMemo(
    () => EVERMORE_LOCATIONS.find((l) => l.id === activeId) ?? EVERMORE_LOCATIONS[0],
    [activeId]
  );
  const previewIndex = EVERMORE_LOCATIONS.findIndex((l) => l.id === preview.id) + 1;
  const PreviewIcon = getLocationIcon(preview.id);

  const filteredLocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return EVERMORE_LOCATIONS.map((loc, idx) => ({ loc, num: idx + 1 })).filter(({ loc, num }) => {
      if (!q) return true;
      return (
        loc.name.toLowerCase().includes(q) ||
        loc.desc.toLowerCase().includes(q) ||
        loc.category.toLowerCase().includes(q) ||
        String(num) === q
      );
    });
  }, [searchQuery]);

  const clampPan = (px: number, py: number, z: number) => {
    const maxPan = z <= 1.02 ? 0 : (1 - 1 / z) * (BASE_VIEW_SPAN * 0.48);
    return {
      x: Math.max(-maxPan, Math.min(maxPan, px)),
      y: Math.max(-maxPan, Math.min(maxPan, py)),
    };
  };

  const applyZoom = (nextZoom: number) => {
    const z = Math.max(1, Math.min(2.6, Number(nextZoom.toFixed(2))));
    setZoom(z);
    setPan((prev) => clampPan(prev.x, prev.y, z));
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const selectAndFocus = (lm: CanonicalLocation) => {
    onSelect(lm.id);
    setInfoCardOpen(true);
    if (zoom > 1.04) {
      setPan(clampPan(lm.x, lm.z, zoom));
    }
  };

  // Real navigation handler with smooth golden zoom + snow veil transition before entering 3D world
  const handleTravel = (lm: CanonicalLocation) => {
    if (travelTimerRef.current !== null) return;
    onSelect(lm.id);
    setDrawerOpen(false);
    setInfoCardOpen(true);
    setTransitionLoc(lm);
    setZoom(2.15);
    setPan(clampPan(lm.x, lm.z, 2.15));
    travelTimerRef.current = window.setTimeout(() => {
      travelTimerRef.current = null;
      onNavigate(lm);
    }, 360);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const target = e.target as Element | null;
    if (target?.closest?.('[data-map-interactive="true"]')) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      pinchStartDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartZoomRef.current = zoom;
      dragRef.current = null;
    } else if (pointersRef.current.size === 1) {
      dragRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y, moved: false };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pointersRef.current.size === 2 && pinchStartDistRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (dist > 10) {
        applyZoom(pinchStartZoomRef.current * (dist / pinchStartDistRef.current));
      }
      return;
    }
    if (!dragRef.current || !svgRef.current) return;
    const dxPx = e.clientX - dragRef.current.x;
    const dyPx = e.clientY - dragRef.current.y;
    if (Math.hypot(dxPx, dyPx) > 3) dragRef.current.moved = true;
    if (zoom <= 1.01) return;
    const rect = svgRef.current.getBoundingClientRect();
    const viewSpan = BASE_VIEW_SPAN / zoom;
    const nx = dragRef.current.panX - (dxPx / Math.max(1, rect.width)) * viewSpan;
    const ny = dragRef.current.panY - (dyPx / Math.max(1, rect.height)) * viewSpan;
    setPan(clampPan(nx, ny, zoom));
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchStartDistRef.current = null;
    if (pointersRef.current.size === 0) dragRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    applyZoom(zoom + (e.deltaY < 0 ? 0.25 : -0.25));
  };

  const viewSize = BASE_VIEW_SPAN / zoom;
  const vx = pan.x - viewSize / 2;
  const vz = pan.y - viewSize / 2;
  const markerScale = 1 / Math.pow(zoom, 0.54);
  const hasLiveTrain = typeof hud.trainX === 'number' && typeof hud.trainZ === 'number';

  const renderDirectoryList = (compact = false) => (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {/* Search Filter */}
      <div className="relative shrink-0">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#7A5946]" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search 16 destinations or #1–16…"
          aria-label="Search village destinations"
          className="h-9 w-full rounded-full border border-[#C5A267]/80 bg-[#FFFDF7] pr-8 pl-8 text-xs text-[#2B1D17] shadow-inner placeholder:text-[#8E7361] focus:border-[#762638] focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            aria-label="Clear destination search"
            onClick={() => setSearchQuery('')}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1 text-[#762638] hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Scrollable Directory Entries with refined hairline separators */}
      <div
        className={`divide-y divide-[#C5A267]/35 overflow-y-auto rounded-xl border border-[#C5A267]/60 bg-[#FFFDF7]/92 shadow-inner ${
          compact ? 'max-h-[42dvh]' : 'min-h-0 flex-1 lg:max-h-[456px]'
        }`}
      >
        {filteredLocations.length === 0 ? (
          <div className="p-4 text-center text-xs text-[#6B4E3F]">
            No destinations match “{searchQuery}”.
          </div>
        ) : (
          filteredLocations.map(({ loc, num }) => {
            const active = loc.id === preview.id;
            const Icon = getLocationIcon(loc.id);
            return (
              <div
                key={loc.id}
                onMouseEnter={() => onHover(loc.id)}
                onMouseLeave={() => onHover(null)}
                className="flex min-h-[46px] items-center gap-1 pr-1.5 transition-colors"
                style={{
                  background: active ? 'linear-gradient(90deg, rgba(36, 74, 56, 0.96) 0%, rgba(44, 88, 67, 0.92) 100%)' : 'transparent',
                  color: active ? '#FFFDF7' : '#3A221C',
                }}
              >
                <button
                  type="button"
                  onFocus={() => selectAndFocus(loc)}
                  onClick={() => selectAndFocus(loc)}
                  onDoubleClick={() => handleTravel(loc)}
                  className="flex min-h-[46px] min-w-0 flex-1 items-center gap-2.5 px-2.5 py-1.5 text-left"
                >
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-display text-xs font-bold shadow-sm"
                    style={{
                      background: active ? '#F6D587' : '#762638',
                      borderColor: active ? '#FFFDF7' : '#C5A267',
                      color: active ? '#2B1D17' : '#FFFDF7',
                    }}
                  >
                    {num}
                  </span>
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#F6D587]' : 'text-[#762638]/80'}`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-[15px] font-semibold leading-tight">
                      {loc.name}
                    </span>
                    <span
                      className={`block truncate text-[10px] leading-snug ${
                        active ? 'text-[#F7EBD5]/85' : 'text-[#6B4E3F]'
                      }`}
                    >
                      {loc.desc}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`${loc.enterable ? 'Enter' : 'Visit'} ${loc.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleTravel(loc);
                  }}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition active:scale-95 ${
                    active
                      ? 'border-[#F6D587]/80 bg-[#762638] text-[#FFFDF7] hover:brightness-110'
                      : 'border-[#C5A267]/55 bg-[#F7EBD5] text-[#762638] hover:bg-[#762638] hover:text-[#FFFDF7]'
                  }`}
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-2.5 sm:space-y-3" data-testid="enchanted-village-atlas">
      {/* Editorial Atlas Header — pr-11 keeps clear of GameModals close X button */}
      <div className="evermore-map-header flex flex-wrap items-end justify-between gap-2 pr-10 sm:pr-12">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="hidden h-px w-5 bg-[#C5A267] sm:inline-block" aria-hidden="true" />
            <span className="text-[9px] font-semibold uppercase tracking-[0.28em] text-[#762638]/85 sm:text-[10px]">
              Royal Alpine Cartography
            </span>
          </div>
          <h2 className="font-display text-[22px] font-semibold uppercase tracking-[0.06em] leading-tight text-[#762638] sm:text-[28px] lg:text-[31px]">
            ENCHANTED VILLAGE MAP
          </h2>
          <p className="font-body text-[11px] italic text-[#5C4134] sm:text-xs">
            Discover the magic of Evermore.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Compact Current Player Location Status Indicator */}
          <div
            className="flex h-8 max-w-[190px] items-center gap-1.5 rounded-full border border-[#C5A267]/85 px-2.5 text-[10px] font-medium text-[#244A38] shadow-sm sm:h-9 sm:max-w-[230px] sm:px-3 sm:text-[11px]"
            style={{ background: 'rgba(255, 253, 247, 0.92)' }}
            title={`You are currently in ${hud.zoneName}`}
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#762638]" />
            <span className="truncate">
              <span className="font-semibold text-[#762638]">Now:</span> {hud.zoneName}
            </span>
          </div>

          {/* Zoom & Reset Controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Zoom out map"
              onClick={() => applyZoom(zoom - 0.35)}
              disabled={zoom <= 1.01}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#C5A267] bg-[#FFFDF7] text-[#762638] shadow-sm transition hover:bg-[#F7EBD5] disabled:opacity-40 sm:h-9 sm:w-9"
            >
              <Minus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            <span className="min-w-[38px] text-center text-[11px] font-semibold tabular-nums text-[#3A251C]">
              {zoom.toFixed(1)}×
            </span>
            <button
              type="button"
              aria-label="Zoom in map"
              onClick={() => applyZoom(zoom + 0.35)}
              disabled={zoom >= 2.55}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#C5A267] bg-[#FFFDF7] text-[#762638] shadow-sm transition hover:bg-[#F7EBD5] disabled:opacity-40 sm:h-9 sm:w-9"
            >
              <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            <button
              type="button"
              aria-label="Reset map view to full village"
              onClick={resetView}
              className="flex h-8 items-center gap-1 rounded-full border border-[#C5A267] bg-[#244A38] px-2.5 text-[11px] font-semibold text-[#FFFDF7] shadow-sm transition hover:brightness-110 sm:h-9 sm:px-3"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          </div>
        </div>
      </div>

      {/* Subtle gold filigree divider rule */}
      <div className="flex items-center gap-2" aria-hidden="true">
        <div className="evermore-ornament-rule flex-1" />
        <Sparkles className="h-3 w-3 text-[#C5A267]" />
        <div className="evermore-ornament-rule flex-1" />
      </div>

      {/* Main Atlas Stage: Expansive Map + Refined Desktop Directory Side Panel */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-stretch lg:gap-4">
        {/* PRIMARY: Vintage Illustrated Interactive SVG Village Atlas */}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div
            className="evermore-map-canvas-frame relative w-full overflow-hidden rounded-2xl border-2 border-[#C5A267] shadow-md"
            style={{
              background:
                'radial-gradient(circle at 50% 45%, #FFFDF7 0%, #F7EBD5 64%, #DFC9A1 100%)',
            }}
          >
            {/* Inner Double-Gold Vintage Border Frame */}
            <div className="pointer-events-none absolute inset-1.5 rounded-xl border border-[#C5A267]/55" />
            <AtlasCornerFiligree className="pointer-events-none absolute top-1 left-1 z-10 h-6 w-6 sm:h-7 sm:w-7" />
            <AtlasCornerFiligree className="pointer-events-none absolute top-1 right-1 z-10 h-6 w-6 rotate-90 sm:h-7 sm:w-7" />
            <AtlasCornerFiligree className="pointer-events-none absolute bottom-1 right-1 z-10 h-6 w-6 rotate-180 sm:h-7 sm:w-7" />
            <AtlasCornerFiligree className="pointer-events-none absolute bottom-1 left-1 z-10 h-6 w-6 -rotate-90 sm:h-7 sm:w-7" />

            <svg
              ref={svgRef}
              viewBox={`${vx.toFixed(2)} ${vz.toFixed(2)} ${viewSize.toFixed(2)} ${viewSize.toFixed(2)}`}
              className={`block h-full w-full touch-none select-none transition-all duration-300 ${
                zoom > 1.01 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
              }`}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheel}
              role="img"
              aria-label="Interactive illustrated storybook map of Evermore Christmas Village"
            >
              <defs>
                {/* Delicate antique parchment paper grain texture */}
                <pattern id="atlasPaperGrain" width="4.5" height="4.5" patternUnits="userSpaceOnUse">
                  <circle cx="1.0" cy="1.1" r="0.16" fill="#8C6E4A" opacity="0.13" />
                  <circle cx="3.1" cy="2.6" r="0.14" fill="#762638" opacity="0.06" />
                  <circle cx="2.2" cy="3.9" r="0.12" fill="#244A38" opacity="0.06" />
                </pattern>
                <radialGradient id="sbParchment" cx="50%" cy="45%" r="58%">
                  <stop offset="0%" stopColor="#FFFDF7" />
                  <stop offset="60%" stopColor="#F7EBD5" />
                  <stop offset="100%" stopColor="#D7BE94" />
                </radialGradient>
                <radialGradient id="sbTreeGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#F8DC8E" stopOpacity="0.82" />
                  <stop offset="55%" stopColor="#C5A267" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#C5A267" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="sbPondIce" cx="44%" cy="38%" r="60%">
                  <stop offset="0%" stopColor="#FFFDF7" />
                  <stop offset="40%" stopColor="#C8E0EC" />
                  <stop offset="100%" stopColor="#8DB4CA" />
                </radialGradient>
                <radialGradient id="sbLampHalo" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FFE4A3" stopOpacity="0.86" />
                  <stop offset="100%" stopColor="#FFE4A3" stopOpacity="0" />
                </radialGradient>
                <filter id="sbSoftShadow" x="-28%" y="-28%" width="156%" height="156%">
                  <feDropShadow dx="0.4" dy="0.65" stdDeviation="0.52" floodColor="#2F2119" floodOpacity="0.26" />
                </filter>
                <filter id="sbMarkerShadow" x="-40%" y="-40%" width="180%" height="180%">
                  <feDropShadow dx="0" dy="0.42" stdDeviation="0.38" floodColor="#2A1612" floodOpacity="0.36" />
                </filter>
                <clipPath id="sbMedallionClip">
                  <circle cx="0" cy="0" r="34.15" />
                </clipPath>
              </defs>

              {/* Soft antique paper texture over the entire atlas parchment */}
              <rect x="-50" y="-50" width="100" height="100" fill="url(#atlasPaperGrain)" pointerEvents="none" />

              {/* Outer Vintage Medallion Degree Ring & Flourishes */}
              <circle cx="0" cy="0" r="36.2" fill="none" stroke="#C5A267" strokeWidth="0.28" opacity="0.72" />
              <circle cx="0" cy="0" r="35.3" fill="#762638" opacity="0.1" />
              {MEDALLION_TICKS.map((t, i) => (
                <line
                  key={i}
                  x1={t.x1.toFixed(2)}
                  y1={t.y1.toFixed(2)}
                  x2={t.x2.toFixed(2)}
                  y2={t.y2.toFixed(2)}
                  stroke={t.isMajor ? '#762638' : '#C5A267'}
                  strokeWidth={t.isMajor ? '0.36' : '0.2'}
                  opacity={t.isMajor ? '0.78' : '0.58'}
                />
              ))}
              <circle cx="0" cy="0" r="34.45" fill="url(#sbParchment)" stroke="#762638" strokeWidth="0.68" />
              <circle cx="0" cy="0" r="33.65" fill="none" stroke="#C5A267" strokeWidth="0.34" strokeDasharray="1.4 0.9" />

              {/* Cardinal Direction Labels tucked along medallion rim */}
              <text x="0" y="-36.9" textAnchor="middle" fontSize="1.9" fontWeight="bold" fill="#762638" fontFamily="Georgia, serif" letterSpacing="0.18">N</text>
              <text x="0" y="38.2" textAnchor="middle" fontSize="1.7" fill="#5C4134" fontFamily="Georgia, serif" opacity="0.8">S</text>
              <text x="37.4" y="0.65" textAnchor="middle" fontSize="1.7" fill="#5C4134" fontFamily="Georgia, serif" opacity="0.8">E</text>
              <text x="-37.4" y="0.65" textAnchor="middle" fontSize="1.7" fill="#5C4134" fontFamily="Georgia, serif" opacity="0.8">W</text>

              <g clipPath="url(#sbMedallionClip)">
                {/* Distant Alpine Mountain Watercolor Silhouettes along North Rim */}
                <g opacity="0.78">
                  <path
                    d="M-35,-19 L-25,-33 L-15,-20.5 L-6,-34.5 L4.5,-21.5 L15,-33.5 L25,-20 L35,-29 L35,-36 L-35,-36 Z"
                    fill="#A8C6D5"
                  />
                  <path d="M-28.5,-28.5 L-25,-33 L-21.2,-27.8 L-23.4,-26.5 L-25,-29.2 Z" fill="#FFFDF7" />
                  <path d="M-9.3,-29.5 L-6,-34.5 L-2.2,-28.6 L-4.5,-27.2 L-6,-29.8 Z" fill="#FFFDF7" />
                  <path d="M11.6,-29.2 L15,-33.5 L18.6,-28.3 L16.5,-27.2 L15,-29.4 Z" fill="#FFFDF7" />
                </g>

                {/* Soft Snow Drifts & Subtle Elevation Contours */}
                <ellipse cx="-14" cy="14" rx="14" ry="8" fill="#FFFDF7" opacity="0.7" />
                <ellipse cx="14" cy="-12" rx="12.5" ry="7" fill="#FFFDF7" opacity="0.62" />
                <ellipse cx="-10" cy="-15" rx="11" ry="6" fill="#FFFDF7" opacity="0.6" />
                <ellipse cx="0" cy="0" rx="22" ry="18" fill="none" stroke="#C5A267" strokeWidth="0.18" strokeDasharray="1.2 2.4" opacity="0.32" />

                {/* Decorative Snow-Dusted Wooden Fences along meadows */}
                {[
                  { x1: -10.5, y1: 18.2, x2: -4.2, y2: 19.2 },
                  { x1: 1.5, y1: 18.8, x2: 5.2, y2: 18.5 },
                ].map((f, i) => (
                  <g key={i} stroke="#7A563E" strokeWidth="0.36" opacity="0.72">
                    <line x1={f.x1} y1={f.y1} x2={f.x2} y2={f.y2} />
                    <line x1={f.x1} y1={f.y1 - 0.5} x2={f.x2} y2={f.y2 - 0.5} stroke="#FFFDF7" strokeWidth="0.22" />
                  </g>
                ))}

                {/* Winding Cobblestone Pedestrian Paths */}
                <g fill="none" strokeLinecap="round">
                  <path d="M0,0 Q-1,-7 0,-13.5" stroke="#DECCB0" strokeWidth="3.1" />
                  <path d="M0,0 Q-6,1.5 -12.5,3" stroke="#DECCB0" strokeWidth="3.1" />
                  <path d="M0,0 Q-4,7.5 -10.2,14" stroke="#DECCB0" strokeWidth="2.9" />
                  <path d="M0,0 Q5.5,3.5 11,7" stroke="#DECCB0" strokeWidth="2.7" />
                  <path d="M0,0 Q11,-3.5 21.5,-9" stroke="#DECCB0" strokeWidth="2.9" />
                  <path d="M0,0 Q1,8 2.4,15.5" stroke="#DECCB0" strokeWidth="2.8" />
                  {/* Inner cream cobblestone highlight dashes */}
                  <path d="M0,0 Q11,-3.5 21.5,-9" stroke="#F7EBD5" strokeWidth="0.75" strokeDasharray="0.9 1.3" opacity="0.85" />
                  <path d="M0,0 Q-6,1.5 -12.5,3" stroke="#F7EBD5" strokeWidth="0.75" strokeDasharray="0.9 1.3" opacity="0.85" />
                  <path d="M0,0 Q-4,7.5 -10.2,14" stroke="#F7EBD5" strokeWidth="0.7" strokeDasharray="0.85 1.3" opacity="0.8" />
                </g>

                {/* Festive Central Square Cobblestone Plaza */}
                <circle cx="0" cy="0" r="10.4" fill="#EFE0C6" stroke="#C5A267" strokeWidth="0.46" />
                <circle cx="0" cy="0" r="8.8" fill="#F7EBD5" stroke="#B79E7B" strokeWidth="0.24" strokeDasharray="1.1 0.85" />
                <circle cx="0" cy="0" r="6.9" fill="none" stroke="#C5A267" strokeWidth="0.28" opacity="0.68" />

                {/* Frostbell Frozen Skating Pond */}
                <g>
                  <ellipse cx={POND_CENTER.x} cy={POND_CENTER.z} rx={POND_CENTER.rx + 0.55} ry={POND_CENTER.rz + 0.45} fill="#FFFDF7" opacity="0.92" />
                  <ellipse
                    cx={POND_CENTER.x}
                    cy={POND_CENTER.z}
                    rx={POND_CENTER.rx}
                    ry={POND_CENTER.rz}
                    fill="url(#sbPondIce)"
                    stroke="#6D97B0"
                    strokeWidth="0.4"
                  />
                  {/* Figure-eight skating blade trails */}
                  <path
                    d={`M ${POND_CENTER.x - 3.6} ${POND_CENTER.z - 0.6} Q ${POND_CENTER.x - 1} ${POND_CENTER.z - 3.2} ${POND_CENTER.x + 1.2} ${POND_CENTER.z} T ${POND_CENTER.x + 4.0} ${POND_CENTER.z + 1.4}`}
                    fill="none"
                    stroke="#FFFDF7"
                    strokeWidth="0.28"
                    opacity="0.9"
                  />
                  <path
                    d={`M ${POND_CENTER.x - 2.6} ${POND_CENTER.z + 1.5} Q ${POND_CENTER.x + 0.2} ${POND_CENTER.z + 3.0} ${POND_CENTER.x + 3.0} ${POND_CENTER.z - 1.5}`}
                    fill="none"
                    stroke="#FFFDF7"
                    strokeWidth="0.22"
                    opacity="0.74"
                  />
                  <rect
                    x={POND_CENTER.x - POND_CENTER.rx - 0.6}
                    y={POND_CENTER.z - 0.9}
                    width="2.4"
                    height="1.8"
                    rx="0.25"
                    fill="#7D563C"
                    stroke="#472E1E"
                    strokeWidth="0.18"
                  />
                  <g transform={`translate(${POND_CENTER.x + 5.6}, ${POND_CENTER.z - 3.5}) rotate(35)`}>
                    <rect x="-1.6" y="-0.9" width="3.2" height="1.8" rx="0.4" fill="#8C6244" stroke="#FFFDF7" strokeWidth="0.22" />
                  </g>
                  {Array.from({ length: 10 }, (_, fi) => {
                    const ang = -Math.PI * 0.25 + (fi / 9) * Math.PI * 1.1;
                    return (
                      <circle
                        key={fi}
                        cx={POND_CENTER.x + Math.cos(ang) * (POND_CENTER.rx + 0.25)}
                        cy={POND_CENTER.z + Math.sin(ang) * (POND_CENTER.rz + 0.25)}
                        r="0.26"
                        fill="#6C4A3A"
                      />
                    );
                  })}
                  <text
                    x={POND_CENTER.x}
                    y={POND_CENTER.z + 0.55}
                    textAnchor="middle"
                    fontSize="1.5"
                    fill="#2B4B61"
                    fontFamily="Georgia, serif"
                    fontStyle="italic"
                  >
                    Frostbell Pond
                  </text>
                </g>

                {/* Alpine Express Railway Loop (Ballast, Timber Ties & Twin Rails) */}
                <path d={railPath} fill="none" stroke="#6E4A36" strokeWidth="1.28" opacity="0.92" />
                <path d={railPath} fill="none" stroke="#F7EBD5" strokeWidth="0.72" strokeDasharray="0.42 0.72" opacity="0.9" />
                <path d={railPath} fill="none" stroke="#762638" strokeWidth="0.4" />

                {/* Central Station Platform Canopy */}
                <g transform="translate(22.9,-9.0)">
                  <rect x="-2.2" y="-4.8" width="4.4" height="9.6" rx="0.5" fill="#762638" opacity="0.25" stroke="#C5A267" strokeWidth="0.3" />
                  <rect x="-1.7" y="-4.3" width="3.4" height="8.6" rx="0.35" fill="#F7EBD5" stroke="#762638" strokeWidth="0.28" />
                </g>

                {/* Decorated Lit Evergreen Pines */}
                {treePositions.slice(0, 48).map(([tx, tz, sc], idx) => {
                  if (Math.hypot(tx, tz) > 32.8) return null;
                  const r = 1.42 * Math.min(1.14, Math.max(0.78, sc));
                  return (
                    <g key={idx} transform={`translate(${tx.toFixed(1)},${tz.toFixed(1)})`}>
                      <circle cy="0.32" r={r * 0.9} fill="#244A38" opacity="0.22" />
                      <circle r={r} fill="#244A38" />
                      <circle cx={-r * 0.24} cy={-r * 0.22} r={r * 0.56} fill="#346850" />
                      <circle cx={-r * 0.28} cy={-r * 0.34} r={r * 0.24} fill="#FFFDF7" opacity="0.88" />
                      {idx % 3 === 0 && (
                        <circle
                          cx={r * 0.28}
                          cy={r * 0.16}
                          r="0.23"
                          fill={idx % 6 === 0 ? '#F6D587' : '#D94B5B'}
                          className="evermore-map-twinkle"
                          style={{ animationDelay: `${-(idx * 0.3)}s` }}
                        />
                      )}
                    </g>
                  );
                })}

                {/* Illustrated European Snow-Covered Rooftops (slightly scaled for airy readability) */}
                {BUILDINGS.map((b) => {
                  const roof = getRoofColor(b.style, b.id);
                  const w = b.width * 0.91;
                  const d = b.depth * 0.91;
                  const showSmoke = b.id === 'sugarplum_cafe' || b.id === 'the_hearth' || b.id === 'santas_workshop';
                  return (
                    <g
                      key={b.id}
                      transform={`translate(${b.centerX},${b.centerZ}) rotate(${(-b.rotationY * 180) / Math.PI})`}
                      filter="url(#sbSoftShadow)"
                    >
                      {/* Snow apron */}
                      <rect x={-w / 2 - 0.32} y={-d / 2 - 0.28} width={w + 0.64} height={d + 0.56} rx="0.52" fill="#FFFDF7" opacity="0.9" />
                      {/* Pitched roof base */}
                      <rect x={-w / 2} y={-d / 2} width={w} height={d} rx="0.42" fill={roof} stroke="#2E2019" strokeWidth="0.26" />
                      {/* Snow-laden north gable slope */}
                      <rect x={-w / 2 + 0.26} y={-d / 2 + 0.22} width={w - 0.52} height={d * 0.43} rx="0.26" fill="#FFFDF7" opacity="0.86" />
                      {/* Antique gold gable ridge line */}
                      <line x1={-w / 2 + 0.14} y1="0" x2={w / 2 - 0.14} y2="0" stroke="#C5A267" strokeWidth="0.25" opacity="0.92" />
                      {/* Warm glowing amber windows */}
                      <rect x={-w * 0.29} y={d / 2 - 0.52} width="0.7" height="0.4" rx="0.08" fill="#F7C96B" />
                      <rect x={w * 0.12} y={d / 2 - 0.52} width="0.7" height="0.4" rx="0.08" fill="#F7C96B" />
                      {/* Festive wreath on enterable cottages */}
                      {b.enterable && (
                        <g transform={`translate(0, ${d / 2 - 0.05})`}>
                          <circle r="0.33" fill="#244A38" stroke="#C5A267" strokeWidth="0.11" />
                          <circle cy="0.2" r="0.13" fill="#762638" />
                        </g>
                      )}
                      {showSmoke && (
                        <g transform={`translate(${w * 0.25}, ${-d * 0.18})`}>
                          <rect x="-0.42" y="-0.42" width="0.84" height="0.84" rx="0.14" fill="#5B4A42" stroke="#FFFDF7" strokeWidth="0.11" />
                          <circle cy="-0.4" r="0.4" fill="#FFFDF7" className="evermore-map-smoke" />
                          <circle cy="-0.4" r="0.32" fill="#F7EBD5" className="evermore-map-smoke" style={{ animationDelay: '-2.2s' }} />
                        </g>
                      )}
                    </g>
                  );
                })}

                {/* Specialty Architectural Miniatures (Conservatory, Cinema Marquee, Snowman) */}
                <g transform="translate(-2.2,-11.0)" filter="url(#sbSoftShadow)">
                  <ellipse rx="2.35" ry="1.75" fill="#C8E4EE" stroke="#C5A267" strokeWidth="0.3" />
                  <ellipse cx="-0.4" cy="-0.3" rx="1.15" ry="0.68" fill="#FFFDF7" opacity="0.68" />
                </g>
                <g transform="translate(6.6,-9.6)" filter="url(#sbSoftShadow)">
                  <rect x="-2.1" y="-1.65" width="4.2" height="3.3" rx="0.38" fill="#762638" stroke="#C5A267" strokeWidth="0.28" />
                  <rect x="-1.5" y="-1.15" width="3.0" height="1.15" rx="0.18" fill="#F6D587" />
                </g>
                <g transform="translate(-3.2,16.5)">
                  <circle r="0.9" fill="#FFFDF7" stroke="#A8C6D5" strokeWidth="0.18" />
                  <circle cy="-0.85" r="0.58" fill="#FFFDF7" stroke="#A8C6D5" strokeWidth="0.15" />
                  <circle cy="-0.85" r="0.2" fill="#762638" />
                </g>

                {/* Glowing Street Lamps */}
                {STREET_LAMPS.map(([lx, lz], i) => (
                  <g key={i} transform={`translate(${lx},${lz})`}>
                    <circle r="1.75" fill="url(#sbLampHalo)" className="evermore-map-lamp" style={{ animationDelay: `${-(i * 0.4)}s` }} />
                    <circle r="0.33" fill="#FFF0BF" stroke="#C5A267" strokeWidth="0.1" />
                  </g>
                ))}

                {/* GRAND MEMORY TREE CENTERPIECE */}
                <g transform="translate(0,0)">
                  <circle r="7.4" fill="url(#sbTreeGlow)" className="evermore-map-pulse" />
                  <circle r="4.35" fill="none" stroke="#C5A267" strokeWidth="0.36" />
                  <circle r="4.05" fill="#FFFDF7" opacity="0.94" />
                  <rect x="-1.9" y="1.1" width="1.1" height="0.9" rx="0.12" fill="#762638" />
                  <rect x="0.9" y="1.2" width="1.0" height="0.85" rx="0.12" fill="#C5A267" />
                  <rect x="-0.5" y="1.7" width="0.95" height="0.8" rx="0.12" fill="#244A38" />
                  <circle r="2.9" fill="#244A38" stroke="#183428" strokeWidth="0.25" />
                  <circle r="2.1" fill="#2F5E49" />
                  <circle r="1.35" fill="#3B7259" />
                  <circle cx="-1.3" cy="-0.8" r="0.28" fill="#D94B5B" className="evermore-map-twinkle" />
                  <circle cx="1.2" cy="-0.6" r="0.28" fill="#F6D587" className="evermore-map-twinkle" style={{ animationDelay: '-1.1s' }} />
                  <circle cx="-0.9" cy="1.1" r="0.26" fill="#FFFDF7" className="evermore-map-twinkle" style={{ animationDelay: '-2.0s' }} />
                  <circle cx="1.0" cy="1.0" r="0.26" fill="#D94B5B" className="evermore-map-twinkle" style={{ animationDelay: '-0.6s' }} />
                  <polygon
                    points="0,-1.45 0.4,-0.4 1.45,-0.4 0.6,0.28 0.9,1.3 0,0.68 -0.9,1.3 -0.6,0.28 -1.45,-0.4 -0.4,-0.4"
                    fill="#FBE29D"
                    stroke="#C5A267"
                    strokeWidth="0.16"
                  />
                </g>

                {/* Dashed Antique Gold Route Line from Player to Selected Destination */}
                <line
                  x1={hud.playerX}
                  y1={hud.playerZ}
                  x2={preview.x}
                  y2={preview.z}
                  stroke="#C5A267"
                  strokeWidth={0.58 * markerScale}
                  strokeDasharray={`${1.15 * markerScale} ${0.9 * markerScale}`}
                  opacity="0.92"
                />

                {/* Live Moving Alpine Express Train */}
                {hasLiveTrain && (
                  <g
                    transform={`translate(${hud.trainX!.toFixed(2)}, ${hud.trainZ!.toFixed(2)}) rotate(${(-(hud.trainYaw ?? 0) * 180) / Math.PI})`}
                  >
                    <circle r="2.65" fill="#F7CE78" opacity="0.34" />
                    <rect x="-1.02" y="-2.2" width="2.04" height="4.4" rx="0.52" fill="#762638" stroke="#FFFDF7" strokeWidth="0.28" />
                    <rect x="-0.72" y="-0.58" width="1.44" height="2.15" rx="0.22" fill="#244A38" />
                    <circle cx="0" cy="-1.35" r="0.44" fill="#FBE29D" />
                  </g>
                )}

                {/* Clickable Royal Pillar Postboxes */}
                {POSTBOX_LOCATIONS.map((pb) => (
                  <g
                    key={pb.id}
                    data-map-interactive="true"
                    transform={`translate(${pb.x}, ${pb.z}) scale(${markerScale.toFixed(3)})`}
                    className="cursor-pointer"
                    role="button"
                    aria-label={`Open ${pb.label}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onOpenMailbox) onOpenMailbox();
                    }}
                  >
                    <title>{pb.label} — click to open private mailbox</title>
                    <circle r="2.0" fill="#762638" opacity="0.2" />
                    <rect x="-0.8" y="-0.68" width="1.6" height="1.86" rx="0.26" fill="#762638" stroke="#FFFDF7" strokeWidth="0.24" />
                    <ellipse cx="0" cy="-0.72" rx="0.88" ry="0.46" fill="#9E2538" stroke="#C5A267" strokeWidth="0.2" />
                    <line x1="-0.42" y1="-0.14" x2="0.42" y2="-0.14" stroke="#240D10" strokeWidth="0.22" />
                    <circle cx="0" cy="0.4" r="0.24" fill="#C5A267" />
                  </g>
                ))}

                {/* Ambient Falling Snow Specks */}
                <g pointerEvents="none">
                  {MAP_SNOW_SPECKS.map((s, i) => (
                    <circle
                      key={i}
                      cx={s.x}
                      cy={s.y}
                      r={s.r}
                      fill="#FFFDF7"
                      className="evermore-map-snow"
                      style={{ animationDuration: `${s.dur}s`, animationDelay: `${s.delay}s` }}
                    />
                  ))}
                </g>

                {/* Live Player Position Directional Arrow */}
                <g transform={`translate(${hud.playerX}, ${hud.playerZ}) rotate(${(-hud.playerYaw * 180) / Math.PI}) scale(${markerScale.toFixed(3)})`}>
                  <circle r="2.28" fill="#C5A267" opacity="0.34" className="evermore-map-pulse" />
                  <polygon points="0,-2.48 1.4,1.4 0,0.48 -1.4,1.4" fill="#F6D587" stroke="#2B1D17" strokeWidth="0.34" />
                </g>

                {/* 16 Interactive Numbered Cranberry-Red & Antique-Gold Location Markers */}
                {EVERMORE_LOCATIONS.map((lm, i) => {
                  const isSel = lm.id === preview.id;
                  const [ox, oy] = MARKER_OFFSETS[lm.id] ?? [0, 0];
                  const mx = lm.x + ox * (zoom > 1.7 ? 0.34 : 0.78);
                  const my = lm.z + oy * (zoom > 1.7 ? 0.34 : 0.78);
                  return (
                    <g
                      key={lm.id}
                      data-map-interactive="true"
                      transform={`translate(${mx.toFixed(2)}, ${my.toFixed(2)}) scale(${(markerScale * (isSel ? 1.16 : 1)).toFixed(3)})`}
                      className="evermore-map-marker cursor-pointer"
                      filter="url(#sbMarkerShadow)"
                      role="button"
                      aria-label={`${i + 1}. Select ${lm.name}`}
                      onMouseEnter={() => onHover(lm.id)}
                      onMouseLeave={() => onHover(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        selectAndFocus(lm);
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        handleTravel(lm);
                      }}
                    >
                      <title>{`${i + 1}. ${lm.name} — click to inspect, double-click to visit`}</title>
                      {isSel && <circle r="2.95" fill="#F6D587" opacity="0.46" className="evermore-map-pulse" />}
                      <polygon
                        points="-0.62,1.28 0.62,1.28 0,2.24"
                        fill={isSel ? '#244A38' : '#762638'}
                        stroke="#C5A267"
                        strokeWidth="0.2"
                      />
                      <circle
                        r="1.58"
                        fill={isSel ? '#244A38' : '#762638'}
                        stroke="#C5A267"
                        strokeWidth="0.34"
                      />
                      <circle r="1.24" fill="none" stroke="#FFFDF7" strokeWidth="0.11" opacity="0.72" />
                      <text
                        y="0.52"
                        textAnchor="middle"
                        fontSize="1.36"
                        fontWeight="bold"
                        fill="#FFFDF7"
                        fontFamily="Georgia, serif"
                      >
                        {i + 1}
                      </text>
                    </g>
                  );
                })}
              </g>

              {/* Ornate Compass Rose Pinned Top-Right During Pan/Zoom */}
              <g
                transform={`translate(${(vx + viewSize - 7.8 / zoom).toFixed(2)}, ${(vz + 7.8 / zoom).toFixed(2)}) scale(${(1 / zoom).toFixed(3)})`}
                pointerEvents="none"
              >
                <circle r="4.05" fill="#F7EBD5" stroke="#C5A267" strokeWidth="0.44" opacity="0.96" />
                <circle r="3.45" fill="none" stroke="#762638" strokeWidth="0.16" opacity="0.45" />
                <polygon points="0,-3.0 0.78,0 0,0.78 -0.78,0" fill="#762638" />
                <polygon points="0,3.0 0.78,0 0,-0.78 -0.78,0" fill="#244A38" />
                <polygon points="-2.5,0 0,-0.5 0,0.5" fill="#C5A267" opacity="0.8" />
                <polygon points="2.5,0 0,-0.5 0,0.5" fill="#C5A267" opacity="0.8" />
                <text y="-4.55" textAnchor="middle" fontSize="2.0" fontWeight="bold" fill="#762638" fontFamily="Georgia, serif">
                  N
                </text>
              </g>
            </svg>

            {/* Floating Parchment Location Information Card (Desktop anchored bottom-left inside atlas) */}
            {infoCardOpen && !transitionLoc && (
              <div
                data-testid="map-floating-card"
                className="evermore-map-float-card hidden lg:block absolute bottom-3 left-3 z-10 w-[292px] rounded-xl border-2 border-[#C5A267] p-2.5 shadow-xl"
                style={{
                  background: 'linear-gradient(155deg, rgba(255, 253, 247, 0.96) 0%, rgba(247, 235, 213, 0.94) 100%)',
                }}
              >
                <button
                  type="button"
                  aria-label="Hide location card"
                  onClick={() => setInfoCardOpen(false)}
                  className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full text-[#762638]/75 transition hover:bg-[#762638]/10 hover:text-[#762638]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                <div className="flex items-start gap-2.5 pr-4">
                  <LocationThumbnail id={preview.id} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#762638] px-1.5 py-0.5 text-[10px] font-bold text-[#FFFDF7]">
                        #{previewIndex}
                        <PreviewIcon className="h-2.5 w-2.5 text-[#F6D587]" />
                      </span>
                      <span className="text-[10px] font-semibold capitalize text-[#244A38]">
                        {preview.category}
                      </span>
                    </div>
                    <h3 className="mt-0.5 truncate font-display text-[19px] font-semibold leading-tight text-[#762638]">
                      {preview.name}
                    </h3>
                    <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-[#5A3F32]">
                      {preview.desc}
                    </p>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-1.5 border-t border-[#C5A267]/45 pt-2">
                  <span className="truncate text-[10px] font-medium text-[#244A38]">
                    {hud.trainDoorsOpen ? 'Express doors open' : `Train: ${hud.trainNextStationName ?? 'Central Station'}`}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {onSetWaypoint && (
                      <button
                        type="button"
                        onClick={() => onSetWaypoint(preview)}
                        title="Walk there with a compact compass pin"
                        className="flex min-h-[34px] items-center gap-1 rounded-full border border-[#C5A267] bg-[#F7EBD5] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#244A38] transition hover:bg-[#244A38] hover:text-[#FFFDF7]"
                      >
                        <Compass className="h-3 w-3" />
                        <span>Guide</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleTravel(preview)}
                      className="flex min-h-[34px] items-center gap-1 rounded-full border border-[#C5A267] bg-[#762638] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#FFFDF7] shadow-sm transition hover:brightness-110 active:scale-95"
                    >
                      <span>{preview.enterable ? 'Enter' : 'Visit'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Golden Snow Transition Veil while traveling */}
            {transitionLoc && (
              <div
                className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center p-4 text-center transition-opacity duration-300"
                style={{
                  background:
                    'radial-gradient(circle, rgba(255,253,247,0.94) 0%, rgba(247,235,213,0.84) 56%, rgba(197,162,103,0.6) 100%)',
                }}
              >
                <Sparkles className="mb-1 h-7 w-7 text-[#C5A267]" />
                <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#762638]">
                  Traveling to
                </div>
                <div className="font-display text-2xl font-semibold text-[#244A38]">
                  {transitionLoc.name}
                </div>
              </div>
            )}
          </div>

          {/* Mobile / Tablet Compact Selected Location Info Card (below map, never covering village) */}
          {infoCardOpen && !transitionLoc && (
            <div
              className="evermore-map-float-card lg:hidden rounded-xl border-2 border-[#C5A267] p-2.5 shadow-sm"
              style={{
                background: 'linear-gradient(155deg, #FFFDF7 0%, #F7EBD5 100%)',
              }}
            >
              <div className="flex items-center gap-2.5">
                <LocationThumbnail id={preview.id} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#762638] px-1.5 py-0.5 text-[10px] font-bold text-[#FFFDF7]">
                      #{previewIndex}
                      <PreviewIcon className="h-2.5 w-2.5 text-[#F6D587]" />
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      {onSetWaypoint && (
                        <button
                          type="button"
                          onClick={() => onSetWaypoint(preview)}
                          aria-label={`Guide me to ${preview.name}`}
                          className="flex min-h-[34px] items-center gap-1 rounded-full border border-[#C5A267] bg-[#F7EBD5] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#244A38] active:scale-95"
                        >
                          <Compass className="h-3 w-3" />
                          <span>Guide</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleTravel(preview)}
                        className="flex min-h-[34px] shrink-0 items-center gap-1 rounded-full border border-[#C5A267] bg-[#762638] px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#FFFDF7] shadow-sm active:scale-95"
                      >
                        <span>{preview.enterable ? 'Enter' : 'Visit'}</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-1 truncate font-display text-[18px] font-semibold leading-tight text-[#762638]">
                    {preview.name}
                  </div>
                  <p className="truncate text-[10.5px] text-[#5A3F32]">{preview.desc}</p>
                </div>
              </div>
            </div>
          )}

          {/* Redesigned Compact Bottom Legend Bar */}
          <div
            className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-[#C5A267]/65 px-3 py-1.5 text-[10px] font-medium text-[#3B261C] sm:text-[10.5px]"
            style={{ background: 'rgba(255, 253, 247, 0.86)' }}
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden="true">
                  <polygon points="6,1 10.5,10.5 6,8 1.5,10.5" fill="#F6D587" stroke="#2B1D17" strokeWidth="1" />
                </svg>
                Player
              </span>
              <span className="inline-flex items-center gap-1">
                <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden="true">
                  <rect x="3" y="3" width="6" height="7.5" rx="1" fill="#762638" stroke="#C5A267" strokeWidth="0.9" />
                  <ellipse cx="6" cy="2.6" rx="3.4" ry="1.6" fill="#9E2538" stroke="#C5A267" strokeWidth="0.7" />
                </svg>
                Postboxes
              </span>
              <span className="inline-flex items-center gap-1">
                <svg viewBox="0 0 14 10" className="h-2.5 w-3.5" aria-hidden="true">
                  <rect x="1" y="2" width="12" height="6" rx="1.5" fill="#762638" stroke="#FFFDF7" strokeWidth="0.9" />
                  <rect x="5" y="3" width="4.5" height="4" rx="0.6" fill="#244A38" />
                </svg>
                Train
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-full border border-[#C5A267] bg-[#762638]" />
                Destinations
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-[#C5A267] bg-[#244A38] ring-1 ring-[#F6D587]" />
                Selected
              </span>
            </div>
            <span className="text-[10px] italic text-[#6B4E3F]">
              Drag to explore · Pinch to zoom
            </span>
          </div>

          {/* Mobile / Tablet Collapsible Location Directory Drawer */}
          <div className="lg:hidden">
            <button
              type="button"
              data-testid="map-drawer-toggle"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((v) => !v)}
              className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-[#C5A267] px-3.5 py-2 text-left shadow-sm transition active:scale-[0.99]"
              style={{
                background: drawerOpen ? '#244A38' : '#FFFDF7',
                color: drawerOpen ? '#FFFDF7' : '#762638',
              }}
            >
              <span className="flex items-center gap-2 text-xs font-semibold">
                <Compass className={`h-4 w-4 ${drawerOpen ? 'text-[#F6D587]' : 'text-[#C5A267]'}`} />
                <span>Locations Directory ({EVERMORE_LOCATIONS.length})</span>
              </span>
              <span className="flex items-center gap-1.5 text-[11px] font-medium opacity-85">
                <span className="hidden sm:inline">{drawerOpen ? 'Hide list' : 'Browse all'}</span>
                {drawerOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </span>
            </button>

            {drawerOpen && (
              <div className="mt-2 rounded-xl border border-[#C5A267]/80 bg-[#F7EBD5] p-2 shadow-md">
                {renderDirectoryList(true)}
              </div>
            )}
          </div>
        </div>

        {/* Desktop Well-Spaced Directory Side Panel */}
        <aside
          aria-label="Village locations directory"
          className="hidden lg:flex lg:w-[306px] xl:w-[324px] lg:shrink-0 lg:flex-col lg:gap-2 rounded-2xl border border-[#C5A267]/75 p-3 shadow-inner"
          style={{
            background: 'linear-gradient(175deg, rgba(255, 253, 247, 0.72) 0%, rgba(247, 235, 213, 0.88) 100%)',
          }}
        >
          <div className="flex items-center justify-between border-b border-[#C5A267]/45 pb-2">
            <div className="flex items-center gap-1.5">
              <Compass className="h-4 w-4 text-[#762638]" />
              <h3 className="font-display text-lg font-semibold leading-none text-[#762638]">
                Directory
              </h3>
            </div>
            <span className="rounded-full border border-[#C5A267]/60 bg-[#FFFDF7] px-2 py-0.5 text-[10px] font-semibold text-[#244A38]">
              {filteredLocations.length} / {EVERMORE_LOCATIONS.length}
            </span>
          </div>
          {renderDirectoryList(false)}
          <div className="truncate border-t border-[#C5A267]/40 pt-1.5 text-center text-[10px] italic text-[#6B4E3F]">
            {hud.trainStatusText}
          </div>
        </aside>
      </div>
    </div>
  );
};

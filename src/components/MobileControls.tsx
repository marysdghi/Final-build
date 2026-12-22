import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, Coffee, Footprints, Hand } from 'lucide-react';
import { CameraSettings, HudSnapshot } from '../game/types';

interface MobileControlsProps {
  hud: HudSnapshot;
  settings: CameraSettings;
  onMove: (forward: number, right: number, run: boolean) => void;
  onLook: (dx: number, dy: number) => void;
  onToggleCamera?: () => void;
  onJump: () => void;
  onInteract: () => void;
  onSip: () => void;
}

const DEAD_ZONE = 0.12;

export const MobileControls: React.FC<MobileControlsProps> = ({
  hud,
  settings,
  onMove,
  onLook,
  onJump,
  onInteract,
  onSip,
}) => {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [isActive, setIsActive] = useState(false);
  const [running, setRunning] = useState(false);
  const [isCompactLandscape, setIsCompactLandscape] = useState(false);
  const runningRef = useRef(false);
  const lastVecRef = useRef<{ forward: number; right: number }>({ forward: 0, right: 0 });
  const joyOrigin = useRef<{ x: number; y: number; id: number; maxR: number } | null>(null);
  const joyElRef = useRef<HTMLDivElement | null>(null);
  const lookLast = useRef<{ x: number; y: number; id: number } | null>(null);

  useEffect(() => {
    const checkViewport = () => {
      setIsCompactLandscape(window.innerWidth > window.innerHeight && window.innerHeight <= 520);
    };
    checkViewport();
    window.addEventListener('resize', checkViewport);
    window.addEventListener('orientationchange', checkViewport);
    return () => {
      window.removeEventListener('resize', checkViewport);
      window.removeEventListener('orientationchange', checkViewport);
    };
  }, []);

  const scale = settings.mobileButtonScale;
  const bottomPx = (isCompactLandscape ? 12 : 18) + settings.mobileButtonOffsetY;
  const padSize = Math.round((isCompactLandscape ? 100 : 116) * scale);
  const maxR = Math.round((isCompactLandscape ? 32 : 39) * scale);
  const knobSize = Math.round((isCompactLandscape ? 42 : 46) * scale);
  const canDrink =
    hud.heldItem?.type === 'hot_chocolate' ||
    hud.heldItem?.type === 'cinnamon_latte' ||
    hud.heldItem?.type === 'iced_drink' ||
    hud.heldItem?.type === 'yule_log' ||
    hud.heldItem?.type === 'gingerbread' ||
    hud.heldItem?.type === 'pastry';

  const resetJoystick = useCallback(() => {
    const activeId = joyOrigin.current?.id;
    joyOrigin.current = null;
    lastVecRef.current = { forward: 0, right: 0 };
    setIsActive(false);
    setKnob({ x: 0, y: 0 });
    onMove(0, 0, runningRef.current);
    if (activeId !== undefined && joyElRef.current?.hasPointerCapture?.(activeId)) {
      try {
        joyElRef.current.releasePointerCapture(activeId);
      } catch {
        // ignore if already released
      }
    }
  }, [onMove]);

  // Safety reset on viewport rotation, resize, window blur, or stray touch cancellation
  useEffect(() => {
    const onGlobalCancel = (e: PointerEvent) => {
      if (joyOrigin.current && e.pointerId === joyOrigin.current.id) resetJoystick();
      if (lookLast.current && e.pointerId === lookLast.current.id) lookLast.current = null;
    };
    const onBlurOrResize = () => {
      if (joyOrigin.current) resetJoystick();
      lookLast.current = null;
    };
    window.addEventListener('pointerup', onGlobalCancel);
    window.addEventListener('pointercancel', onGlobalCancel);
    window.addEventListener('blur', onBlurOrResize);
    window.addEventListener('resize', onBlurOrResize);
    window.addEventListener('orientationchange', onBlurOrResize);
    return () => {
      window.removeEventListener('pointerup', onGlobalCancel);
      window.removeEventListener('pointercancel', onGlobalCancel);
      window.removeEventListener('blur', onBlurOrResize);
      window.removeEventListener('resize', onBlurOrResize);
      window.removeEventListener('orientationchange', onBlurOrResize);
      lastVecRef.current = { forward: 0, right: 0 };
      onMove(0, 0, false);
    };
  }, [resetJoystick, onMove]);

  const applyStickPosition = (clientX: number, clientY: number) => {
    const origin = joyOrigin.current;
    if (!origin) return;
    const dx = clientX - origin.x;
    const dy = clientY - origin.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(origin.maxR, dist);
    const nx = dist > 0.5 ? (dx / dist) * (clamped / origin.maxR) : 0;
    const ny = dist > 0.5 ? (dy / dist) * (clamped / origin.maxR) : 0;
    setKnob({ x: nx * origin.maxR, y: ny * origin.maxR });

    const mag = Math.hypot(nx, ny);
    if (mag < DEAD_ZONE) {
      lastVecRef.current = { forward: 0, right: 0 };
      onMove(0, 0, runningRef.current);
      return;
    }

    // Smooth analog remap from dead-zone to 1.0, clamped to unit circle so diagonals are never faster
    const scaledMag = Math.min(1, (mag - DEAD_ZONE) / (1 - DEAD_ZONE));
    const ux = nx / mag;
    const uy = ny / mag;
    const forward = -uy * scaledMag;
    const right = ux * scaledMag;
    lastVecRef.current = { forward, right };
    onMove(forward, right, runningRef.current);
  };

  const handleJoyStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (joyOrigin.current && joyOrigin.current.id !== e.pointerId) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // safe fallback: window listeners still track release
    }
    const rect = e.currentTarget.getBoundingClientRect();
    joyOrigin.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      id: e.pointerId,
      maxR,
    };
    setIsActive(true);
    applyStickPosition(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyOrigin.current || joyOrigin.current.id !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    applyStickPosition(e.clientX, e.clientY);
  };

  const handleJoyEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyOrigin.current || joyOrigin.current.id !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    resetJoystick();
  };

  const handleLookStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    lookLast.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lookLast.current || lookLast.current.id !== e.pointerId) return;
    e.preventDefault();
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    onLook(dx * 1.4, dy * 1.4);
  };

  const handleLookEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookLast.current?.id === e.pointerId) lookLast.current = null;
  };

  const stickActiveAngle = Math.atan2(knob.y, knob.x) * (180 / Math.PI) + 90;
  const stickMagRatio = maxR > 0 ? Math.min(1, Math.hypot(knob.x, knob.y) / maxR) : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none md:hidden">
      {/* Right-side invisible touch camera drag region above controls (touch-none prevents browser panning) */}
      <div
        className="pointer-events-auto touch-none absolute right-0 left-[38%]"
        style={{
          top: 'calc(64px + env(safe-area-inset-top))',
          bottom: `calc(${bottomPx + (isCompactLandscape ? 116 : 132)}px + env(safe-area-inset-bottom))`,
        }}
        onPointerDown={handleLookStart}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookEnd}
        onPointerCancel={handleLookEnd}
        aria-label="Camera look area"
      />

      {/* Bottom-Left Virtual Movement Joystick — Semi-Transparent Cream & Antique Gold */}
      <div
        ref={joyElRef}
        data-testid="mobile-joystick"
        role="application"
        aria-label="Movement joystick"
        className="pointer-events-auto touch-none absolute flex items-center justify-center rounded-full"
        style={{
          left: 'max(14px, env(safe-area-inset-left))',
          bottom: `calc(${bottomPx}px + env(safe-area-inset-bottom))`,
          width: `${padSize}px`,
          height: `${padSize}px`,
          background: isActive
            ? 'radial-gradient(circle, rgba(249, 248, 243, 0.40) 0%, rgba(244, 232, 208, 0.22) 66%, rgba(198, 161, 91, 0.16) 100%)'
            : 'radial-gradient(circle, rgba(249, 248, 243, 0.26) 0%, rgba(244, 232, 208, 0.14) 70%, rgba(36, 26, 20, 0.18) 100%)',
          border: isActive
            ? '1.5px solid rgba(198, 161, 91, 0.96)'
            : '1.5px solid rgba(198, 161, 91, 0.68)',
          boxShadow: isActive
            ? '0 0 0 4px rgba(198, 161, 91, 0.18), inset 0 1px 0 rgba(249, 248, 243, 0.56), 0 8px 20px rgba(24, 16, 12, 0.34)'
            : 'inset 0 1px 0 rgba(249, 248, 243, 0.42), 0 6px 16px rgba(24, 16, 12, 0.26)',
          transition: 'box-shadow 160ms ease, border-color 160ms ease',
        }}
        onPointerDown={handleJoyStart}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyEnd}
        onPointerCancel={handleJoyEnd}
        onLostPointerCapture={() => {
          if (joyOrigin.current) resetJoystick();
        }}
      >
        {/* Outer double-hairline antique-gold compass bezel */}
        <span
          className="pointer-events-none absolute inset-[5px] rounded-full border border-[#F9F8F3]/35"
        />

        {/* Directional gold halo pointing toward thumb drag */}
        {isActive && stickMagRatio > 0.12 && (
          <span
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              background: 'conic-gradient(from -28deg at 50% 50%, rgba(198, 161, 91, 0.42) 0deg, rgba(249, 248, 243, 0.28) 28deg, transparent 58deg, transparent 360deg)',
              transform: `rotate(${stickActiveAngle}deg)`,
              opacity: Math.min(0.95, 0.35 + stickMagRatio * 0.6),
            }}
          />
        )}

        {/* Delicate cardinal diamond ticks */}
        <span className="pointer-events-none absolute top-2 h-1.5 w-1.5 rotate-45 bg-[#F9F8F3]/85" />
        <span className="pointer-events-none absolute bottom-2 h-1.5 w-1.5 rotate-45 bg-[#F9F8F3]/75" />
        <span className="pointer-events-none absolute left-2 h-1.5 w-1.5 rotate-45 bg-[#F9F8F3]/75" />
        <span className="pointer-events-none absolute right-2 h-1.5 w-1.5 rotate-45 bg-[#F9F8F3]/75" />

        {/* Inner neutral compass ring */}
        <span
          className="pointer-events-none absolute rounded-full border border-[#C6A15B]/45"
          style={{ width: `${Math.round(padSize * 0.48)}px`, height: `${Math.round(padSize * 0.48)}px` }}
        />

        {/* Circular Cream & Antique Gold Thumb Knob (zero drag lag, smooth spring settle) */}
        <div
          className="pointer-events-none flex items-center justify-center rounded-full"
          style={{
            width: `${knobSize}px`,
            height: `${knobSize}px`,
            transform: `translate(${knob.x}px, ${knob.y}px) scale(${isActive ? 1.06 : 1})`,
            transition: isActive ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 160ms ease',
            background: 'radial-gradient(circle at 32% 28%, #F9F8F3 0%, #F4E8D0 38%, #C6A15B 84%, #9E7837 100%)',
            border: '2px solid rgba(249, 248, 243, 0.96)',
            boxShadow: isActive
              ? '0 6px 18px rgba(32, 20, 14, 0.48), 0 0 12px rgba(198, 161, 91, 0.45)'
              : '0 4px 12px rgba(32, 20, 14, 0.34)',
          }}
        >
          <span className="pointer-events-none h-2 w-2 rounded-full bg-[#762536]/75" />
        </div>
      </div>

      {/* Bottom-Right Secondary Action Cluster — Fixed Muscle-Memory 2x2 Thumb Arc (48x48px icons, 12px gap) */}
      <div
        className="pointer-events-auto touch-none absolute grid grid-cols-2 items-end gap-3"
        style={{
          right: 'max(14px, env(safe-area-inset-right))',
          bottom: `calc(${bottomPx}px + env(safe-area-inset-bottom))`,
          transform: `scale(${scale})`,
          transformOrigin: 'bottom right',
        }}
      >
        {/* Top-Left Slot: Sip/Eat when holding consumable */}
        <div className="flex h-12 w-12 items-center justify-center">
          {canDrink && (
            <button
              type="button"
              data-testid="mobile-sip-btn"
              aria-label="Enjoy held treat or beverage"
              onClick={(e) => { e.stopPropagation(); onSip(); }}
              className="flex h-12 w-12 items-center justify-center rounded-full transition-transform duration-150 active:scale-95"
              style={{
                background: 'linear-gradient(160deg, rgba(138, 43, 62, 0.94) 0%, rgba(92, 24, 38, 0.94) 100%)',
                color: '#F9F8F3',
                border: '1.5px solid #C6A15B',
                boxShadow: '0 5px 14px rgba(24, 16, 12, 0.38), inset 0 1px 0 rgba(255, 246, 230, 0.28)',
              }}
            >
              <Coffee className="h-5 w-5" strokeWidth={2} />
            </button>
          )}
        </div>

        {/* Top-Right Slot: Quick Interact when near object / seated / on train */}
        <div className="flex h-12 w-12 items-center justify-center">
          {(hud.interaction || hud.isSeated || hud.isOnTrain) && (
            <button
              type="button"
              data-testid="mobile-interact-btn"
              aria-label={hud.interaction?.promptAction || 'Interact'}
              onClick={(e) => { e.stopPropagation(); onInteract(); }}
              className="flex h-12 w-12 items-center justify-center rounded-full transition-transform duration-150 active:scale-95"
              style={{
                background: 'linear-gradient(160deg, rgba(138, 43, 62, 0.96) 0%, rgba(102, 28, 44, 0.96) 100%)',
                color: '#F9F8F3',
                border: '2px solid #E2BC76',
                boxShadow: '0 6px 16px rgba(24, 16, 12, 0.42), 0 0 10px rgba(198, 161, 91, 0.32), inset 0 1px 0 rgba(255, 248, 234, 0.32)',
              }}
            >
              <Hand className="h-5 w-5" strokeWidth={2} />
            </button>
          )}
        </div>

        {/* Bottom-Left Slot (Fixed): Run/Walk Toggle */}
        <button
          type="button"
          data-testid="mobile-run-btn"
          aria-label={running ? 'Switch to walk' : 'Switch to run'}
          aria-pressed={running}
          onClick={(e) => {
            e.stopPropagation();
            const next = !runningRef.current;
            runningRef.current = next;
            setRunning(next);
            // Keep active joystick vector intact when toggling Run mid-walk
            onMove(lastVecRef.current.forward, lastVecRef.current.right, next);
          }}
          className="flex h-12 w-12 items-center justify-center rounded-full transition-transform duration-150 active:scale-95"
          style={{
            background: running
              ? 'linear-gradient(160deg, #E8CA8C 0%, #C6A15B 100%)'
              : 'linear-gradient(160deg, rgba(249, 248, 243, 0.92) 0%, rgba(244, 232, 208, 0.88) 100%)',
            color: running ? '#2B1D17' : '#254B3A',
            border: running ? '2px solid #F9F8F3' : '1.5px solid rgba(198, 161, 91, 0.92)',
            boxShadow: running
              ? '0 5px 16px rgba(24, 16, 12, 0.38), 0 0 10px rgba(232, 202, 140, 0.38)'
              : '0 5px 14px rgba(24, 16, 12, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.65)',
          }}
        >
          <Footprints className="h-5 w-5" strokeWidth={2} />
        </button>

        {/* Bottom-Right Slot (Fixed): Jump */}
        <button
          type="button"
          data-testid="mobile-jump-btn"
          aria-label="Jump"
          onClick={(e) => { e.stopPropagation(); onJump(); }}
          className="flex h-12 w-12 items-center justify-center rounded-full transition-transform duration-150 active:scale-95"
          style={{
            background: 'linear-gradient(160deg, rgba(46, 92, 71, 0.94) 0%, rgba(28, 59, 45, 0.94) 100%)',
            color: '#F9F8F3',
            border: '1.5px solid #C6A15B',
            boxShadow: '0 5px 14px rgba(24, 16, 12, 0.34), inset 0 1px 0 rgba(255, 248, 234, 0.22)',
          }}
        >
          <ArrowUp className="h-5 w-5" strokeWidth={2.2} />
        </button>
      </div>
    </div>
  );
};

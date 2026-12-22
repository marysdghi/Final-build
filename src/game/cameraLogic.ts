import { BoxCollider, CameraMode, CameraSettings, Vec3 } from './types';
import { DEFAULT_CAMERA_SETTINGS, EYE_HEIGHT_SEATED, EYE_HEIGHT_STANDING } from './worldData';

const STORAGE_KEY = 'evermore.camera.settings.v1';

export function clampCameraSettings(raw: Partial<CameraSettings>): CameraSettings {
  const num = (v: unknown, fallback: number, min: number, max: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

  return {
    preferredMode: raw.preferredMode === 'FPP' ? 'FPP' : 'TPP',
    toggleKey: typeof raw.toggleKey === 'string' && raw.toggleKey.length > 0 ? raw.toggleKey : DEFAULT_CAMERA_SETTINGS.toggleKey,
    controllerButton: num(raw.controllerButton, DEFAULT_CAMERA_SETTINGS.controllerButton, 0, 16),
    mouseSensitivity: num(raw.mouseSensitivity, DEFAULT_CAMERA_SETTINGS.mouseSensitivity, 0.2, 2.5),
    controllerSensitivity: num(raw.controllerSensitivity, DEFAULT_CAMERA_SETTINGS.controllerSensitivity, 0.2, 2.5),
    mobileSensitivity: num(raw.mobileSensitivity, DEFAULT_CAMERA_SETTINGS.mobileSensitivity, 0.2, 2.5),
    tppDistance: num(raw.tppDistance, DEFAULT_CAMERA_SETTINGS.tppDistance, 2.6, 7.5),
    fov: num(raw.fov, DEFAULT_CAMERA_SETTINGS.fov, 55, 88),
    headBobIntensity: num(raw.headBobIntensity, DEFAULT_CAMERA_SETTINGS.headBobIntensity, 0, 1),
    motionIntensity: num(raw.motionIntensity, DEFAULT_CAMERA_SETTINGS.motionIntensity, 0, 1),
    smoothing: num(raw.smoothing, DEFAULT_CAMERA_SETTINGS.smoothing, 0.1, 1),
    invertY: Boolean(raw.invertY),
    mobileButtonScale: num(raw.mobileButtonScale, DEFAULT_CAMERA_SETTINGS.mobileButtonScale, 0.8, 1.3),
    mobileButtonOffsetY: num(raw.mobileButtonOffsetY, DEFAULT_CAMERA_SETTINGS.mobileButtonOffsetY, 0, 60),
  };
}

export function loadCameraSettings(): CameraSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CAMERA_SETTINGS };
    return clampCameraSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_CAMERA_SETTINGS };
  }
}

export function saveCameraSettings(settings: CameraSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clampCameraSettings(settings)));
  } catch {
    // ignore storage errors in restricted contexts
  }
}

export function toggleCameraMode(current: CameraMode): CameraMode {
  return current === 'TPP' ? 'FPP' : 'TPP';
}

export interface CameraRigState {
  mode: CameraMode;
  blend: number; // 0 = TPP, 1 = FPP (smoothly damped)
  yaw: number; // radians, 0 faces -Z
  pitch: number; // radians, positive looks up, negative looks down
  currentEyeHeight: number;
  currentDistance: number;
  pivotX: number;
  pivotY: number;
  pivotZ: number;
  pivotInitialized: boolean;
  bobPhase: number;
  bobOffsetY: number;
  bobOffsetX: number;
  landingDip: number;
  fovCurrent: number;
}

export function createCameraRigState(mode: CameraMode, initialYaw = 0): CameraRigState {
  return {
    mode,
    blend: mode === 'FPP' ? 1 : 0,
    yaw: initialYaw,
    pitch: mode === 'FPP' ? -0.01 : -0.04,
    currentEyeHeight: EYE_HEIGHT_STANDING,
    currentDistance: DEFAULT_CAMERA_SETTINGS.tppDistance,
    pivotX: 0,
    pivotY: 0,
    pivotZ: 0,
    pivotInitialized: false,
    bobPhase: 0,
    bobOffsetY: 0,
    bobOffsetX: 0,
    landingDip: 0,
    fovCurrent: DEFAULT_CAMERA_SETTINGS.fov,
  };
}

export function dampValue(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * Math.max(dt, 0)));
}

export function clampPitchForMode(pitch: number, mode: CameraMode): number {
  if (mode === 'FPP') {
    return Math.max(-1.32, Math.min(1.26, pitch));
  }
  return Math.max(-0.85, Math.min(0.62, pitch));
}

/**
 * Ray-vs-AABB slab intersection returning distance t in [0, maxDist] or null.
 * Used to pull TPP camera forward and constrain FPP camera inside walls/ceilings.
 */
export function rayIntersectBox(
  origin: Vec3,
  dir: Vec3,
  maxDist: number,
  box: BoxCollider,
  padding = 0.22
): number | null {
  const minX = box.minX - padding;
  const maxX = box.maxX + padding;
  const minY = box.minY - padding * 0.5;
  const maxY = box.maxY + padding * 0.5;
  const minZ = box.minZ - padding;
  const maxZ = box.maxZ + padding;

  let tMin = 0;
  let tMax = maxDist;

  const axes: Array<[number, number, number, number]> = [
    [origin.x, dir.x, minX, maxX],
    [origin.y, dir.y, minY, maxY],
    [origin.z, dir.z, minZ, maxZ],
  ];

  for (const [o, d, bMin, bMax] of axes) {
    if (Math.abs(d) < 1e-6) {
      if (o < bMin || o > bMax) return null;
    } else {
      let t1 = (bMin - o) / d;
      let t2 = (bMax - o) / d;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }
  }
  return tMin >= 0 && tMin <= maxDist ? tMin : null;
}

export function resolveCameraObstruction(
  anchor: Vec3,
  desiredPos: Vec3,
  colliders: BoxCollider[],
  padding = 0.34,
  minClearDist = 0.35
): Vec3 {
  const dx = desiredPos.x - anchor.x;
  const dy = desiredPos.y - anchor.y;
  const dz = desiredPos.z - anchor.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-4) return { ...anchor };

  const dir: Vec3 = { x: dx / dist, y: dy / dist, z: dz / dist };

  // Build orthonormal right/up basis for 4 near-plane frustum corner whiskers
  const upRefY = Math.abs(dir.y) > 0.92 ? 0 : 1;
  const upRefZ = Math.abs(dir.y) > 0.92 ? 1 : 0;
  let rx = dir.y * upRefZ - dir.z * upRefY;
  let ry = dir.z * 0 - dir.x * upRefZ;
  let rz = dir.x * upRefY - dir.y * 0;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen;
  ry /= rLen;
  rz /= rLen;
  const ux = ry * dir.z - rz * dir.y;
  const uy = rz * dir.x - rx * dir.z;
  const uz = rx * dir.y - ry * dir.x;

  const whisker = 0.2;
  const sampleOffsets: Array<[number, number]> = [
    [0, 0],
    [whisker, whisker * 0.65],
    [-whisker, whisker * 0.65],
    [whisker, -whisker * 0.65],
    [-whisker, -whisker * 0.65],
  ];

  let closest = dist;

  for (const [ox, oy] of sampleOffsets) {
    const rayOrigin: Vec3 = {
      x: anchor.x + rx * ox + ux * oy,
      y: anchor.y + ry * ox + uy * oy,
      z: anchor.z + rz * ox + uz * oy,
    };
    for (const box of colliders) {
      if (!box.solidForCamera) continue;
      const hit = rayIntersectBox(rayOrigin, dir, closest, box, ox === 0 && oy === 0 ? padding : padding * 0.72);
      if (hit !== null && hit < closest) {
        closest = Math.max(minClearDist, hit - 0.12);
      }
    }
  }

  const out: Vec3 = {
    x: anchor.x + dir.x * closest,
    y: Math.max(0.5, anchor.y + dir.y * closest),
    z: anchor.z + dir.z * closest,
  };

  // Final point-in-AABB safety ejection: never return a camera position inside a solidForCamera box
  for (let pass = 0; pass < 3; pass++) {
    let pushed = false;
    for (const box of colliders) {
      if (!box.solidForCamera) continue;
      if (
        out.x > box.minX - 0.04 &&
        out.x < box.maxX + 0.04 &&
        out.y > box.minY - 0.04 &&
        out.y < box.maxY + 0.04 &&
        out.z > box.minZ - 0.04 &&
        out.z < box.maxZ + 0.04
      ) {
        out.x = out.x + (anchor.x - out.x) * 0.55;
        out.y = Math.max(0.5, out.y + (anchor.y - out.y) * 0.55);
        out.z = out.z + (anchor.z - out.z) * 0.55;
        pushed = true;
      }
    }
    if (!pushed) break;
  }

  return out;
}

export interface CameraFrameResult {
  position: Vec3;
  lookTarget: Vec3;
  fov: number;
  hideLocalBody: boolean;
  showFirstPersonArms: boolean;
}

export function computeDualCameraFrame(
  rig: CameraRigState,
  playerPos: Vec3,
  playerSpeed: number,
  isGrounded: boolean,
  isSeated: boolean,
  isRunning: boolean,
  settings: CameraSettings,
  colliders: BoxCollider[],
  dt: number,
  outPos?: Vec3,
  outLook?: Vec3,
  isIndoors = false
): CameraFrameResult {
  const safeDt = Math.min(Math.max(dt, 0), 0.05);

  // Smooth perspective transition (crisp blend without teleporting)
  const targetBlend = rig.mode === 'FPP' ? 1 : 0;
  rig.blend = dampValue(rig.blend, targetBlend, 14, safeDt);
  if (Math.abs(rig.blend - targetBlend) < 0.002) rig.blend = targetBlend;

  // Smooth standing <-> seated eye height transition
  const targetEye = isSeated ? EYE_HEIGHT_SEATED : EYE_HEIGHT_STANDING;
  rig.currentEyeHeight = dampValue(rig.currentEyeHeight, targetEye, 9, safeDt);

  // Smooth pivot follow (eliminates stair/step micro-jitter while snapping cleanly on teleports!)
  const jumpDist = Math.hypot(playerPos.x - rig.pivotX, playerPos.y - rig.pivotY, playerPos.z - rig.pivotZ);
  if (!rig.pivotInitialized || jumpDist > 5.0 || rig.blend > 0.9) {
    rig.pivotX = playerPos.x;
    rig.pivotY = playerPos.y;
    rig.pivotZ = playerPos.z;
    rig.pivotInitialized = true;
  } else {
    const followLambda = Math.max(12, 22 - settings.smoothing * 8);
    rig.pivotX = dampValue(rig.pivotX, playerPos.x, followLambda, safeDt);
    rig.pivotY = dampValue(rig.pivotY, playerPos.y, 14, safeDt);
    rig.pivotZ = dampValue(rig.pivotZ, playerPos.z, followLambda, safeDt);
  }

  // Subtle distance-synced head bob & landing feedback scaled by motion comfort settings
  const bobScale = settings.headBobIntensity * settings.motionIntensity;
  if (isGrounded && !isSeated && playerSpeed > 0.25) {
    const freq = isRunning ? 10.5 : 7.0;
    rig.bobPhase += safeDt * freq * Math.min(1.3, 0.55 + playerSpeed * 0.14);
    const amp = (isRunning ? 0.048 : 0.028) * bobScale;
    rig.bobOffsetY = dampValue(rig.bobOffsetY, Math.sin(rig.bobPhase) * amp, 14, safeDt);
    rig.bobOffsetX = dampValue(rig.bobOffsetX, Math.cos(rig.bobPhase * 0.5) * amp * 0.45, 14, safeDt);
  } else {
    rig.bobOffsetY = dampValue(rig.bobOffsetY, 0, 10, safeDt);
    rig.bobOffsetX = dampValue(rig.bobOffsetX, 0, 10, safeDt);
  }

  rig.landingDip = dampValue(rig.landingDip, 0, 11, safeDt);

  const targetFov = settings.fov + (isRunning && playerSpeed > 2.2 ? 3.5 * settings.motionIntensity : 0);
  rig.fovCurrent = dampValue(rig.fovCurrent, targetFov, 7, safeDt);

  const cosPitch = Math.cos(rig.pitch);
  const sinPitch = Math.sin(rig.pitch);
  const forwardX = -Math.sin(rig.yaw) * cosPitch;
  const forwardY = sinPitch;
  const forwardZ = -Math.cos(rig.yaw) * cosPitch;

  const rightX = Math.cos(rig.yaw);
  const rightZ = -Math.sin(rig.yaw);

  // Center head/eye origin (strictly inside character column)
  const centerOrigin: Vec3 = {
    x: rig.pivotX + rightX * rig.bobOffsetX * rig.blend,
    y: rig.pivotY + rig.currentEyeHeight + rig.bobOffsetY * rig.blend - rig.landingDip * (0.4 + 0.6 * rig.blend),
    z: rig.pivotZ + rightZ * rig.bobOffsetX * rig.blend,
  };

  // Safe raycasted shoulder offset so narrow walls/doorframes never push the camera origin through geometry!
  const preferredDist = isIndoors ? Math.min(settings.tppDistance, 3.1) : Math.max(2.9, settings.tppDistance);
  const rawShoulder = (isIndoors ? 0.14 : 0.28) * (1 - rig.blend);
  const anchorRaw: Vec3 = {
    x: centerOrigin.x + rightX * rawShoulder,
    y: centerOrigin.y + (0.08 * (1 - rig.blend)),
    z: centerOrigin.z + rightZ * rawShoulder,
  };
  const anchor =
    rig.blend > 0.96
      ? centerOrigin
      : resolveCameraObstruction(centerOrigin, anchorRaw, colliders, 0.26, 0.0);

  const rawDesiredDist = preferredDist * (1 - rig.blend);
  const desiredRawPos: Vec3 = {
    x: anchor.x - forwardX * rawDesiredDist,
    y: Math.max(rig.pivotY + 0.72, anchor.y - forwardY * rawDesiredDist + 0.34 * (1 - rig.blend)),
    z: anchor.z - forwardZ * rawDesiredDist,
  };

  // Resolve against solid walls, trees, stalls, postboxes, ceilings & fences with generous 0.34m radius padding
  const resolved = rig.blend > 0.96
    ? resolveCameraObstruction(
        { x: rig.pivotX, y: rig.pivotY + rig.currentEyeHeight * 0.85, z: rig.pivotZ },
        anchor,
        colliders,
        0.2,
        0.0
      )
    : resolveCameraObstruction(centerOrigin, desiredRawPos, colliders, 0.34, 0.02);

  // Instant pull-in when an obstacle is closer (ZERO wall clipping frames!), smooth ease-out when clear!
  const hitDist = Math.hypot(resolved.x - centerOrigin.x, resolved.y - centerOrigin.y, resolved.z - centerOrigin.z);
  if (rig.blend > 0.96) {
    rig.currentDistance = 0;
  } else if (hitDist <= rig.currentDistance) {
    rig.currentDistance = hitDist;
  } else {
    rig.currentDistance = dampValue(rig.currentDistance, hitDist, 6.5, safeDt);
  }

  const finalScale = hitDist > 1e-4 ? Math.min(1, rig.currentDistance / hitDist) : 1;
  const position: Vec3 = outPos ?? { x: 0, y: 0, z: 0 };
  position.x = centerOrigin.x + (resolved.x - centerOrigin.x) * finalScale;
  position.y = Math.max(rig.pivotY + 0.55, centerOrigin.y + (resolved.y - centerOrigin.y) * finalScale);
  position.z = centerOrigin.z + (resolved.z - centerOrigin.z) * finalScale;

  // Frame full upper body naturally slightly below eye center in TPP
  const lookTarget: Vec3 = outLook ?? { x: 0, y: 0, z: 0 };
  const lookDist = 12;
  const tppFrameLift = (1 - rig.blend) * -0.06;
  lookTarget.x = anchor.x + forwardX * lookDist;
  lookTarget.y = anchor.y + (forwardY + tppFrameLift) * lookDist;
  lookTarget.z = anchor.z + forwardZ * lookDist;

  // Hide local character mesh whenever in FPP OR whenever a tight wall forces TPP camera within 1.08m of the head
  const camToHeadDist = Math.hypot(position.x - centerOrigin.x, position.z - centerOrigin.z);
  const hideLocalBody = rig.blend > 0.52 || (rig.blend < 0.96 && camToHeadDist < 1.08);
  const showFirstPersonArms = rig.blend > 0.72;

  return {
    position,
    lookTarget,
    fov: rig.fovCurrent,
    hideLocalBody,
    showFirstPersonArms,
  };
}

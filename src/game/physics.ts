import { BoxCollider, Vec3 } from './types';
import { POND_CENTER, VILLAGE_RADIUS } from './worldData';

export interface PlayerPhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  isGrounded: boolean;
  isSeated: boolean;
  activeSeatId: string | null;
  isOnIce: boolean;
  isRunning: boolean;
  speed: number;
  walkDistance: number;
  justLandedStrength: number;
}

export function createPlayerState(x = 0, y = 0, z = 12.2, yaw = 0): PlayerPhysicsState {
  return {
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    isGrounded: true,
    isSeated: false,
    activeSeatId: null,
    isOnIce: false,
    isRunning: false,
    speed: 0,
    walkDistance: 0,
    justLandedStrength: 0,
  };
}

export function isPointOnIce(x: number, z: number): boolean {
  const dx = (x - POND_CENTER.x) / (POND_CENTER.rx - 0.35);
  const dz = (z - POND_CENTER.z) / (POND_CENTER.rz - 0.35);
  return dx * dx + dz * dz <= 1.0;
}

/**
 * Returns walkable ground elevation at (x, z).
 * Central square is flat y=0; Starlight Overlook deck & Station Platform have stepped elevation.
 */
export function getGroundHeightAt(x: number, z: number): number {
  // Starlight Overlook raised wooden deck on west flank
  if (x >= -26 && x <= -19.5 && z >= 2.5 && z <= 9.5) {
    // Smooth ramp on east side (x from -19.5 to -21.2)
    if (x > -21.2) {
      return Math.max(0, Math.min(2.1, ((-19.5 - x) / 1.7) * 2.1));
    }
    return 2.1;
  }
  // Central Station boarding platform (smooth steps on west side)
  if (x >= 20.5 && x <= 25.5 && z >= -13.5 && z <= -4.5) {
    if (x < 21.8) {
      return Math.max(0, Math.min(0.65, ((x - 20.5) / 1.3) * 0.65));
    }
    return 0.65;
  }
  // Slight gentle snow bank rise near outer edge
  const r = Math.hypot(x, z);
  if (r > 32) {
    return Math.min(1.6, ((r - 32) / 5) * 1.1);
  }
  return 0;
}

/**
 * Resolve horizontal circle-vs-AABB/OBB overlap with smooth sliding.
 * Supports optional rotationY on colliders for rotated buildings and props.
 */
export function resolveHorizontalCollisions(
  x: number,
  y: number,
  z: number,
  radius: number,
  colliders: BoxCollider[],
  worldRadius = VILLAGE_RADIUS - 2.2
): { x: number; z: number } {
  let rx = x;
  let rz = z;
  const playerTop = y + 1.65;
  const insideCinemaPocket = x >= 100 && x <= 140 && z >= -20 && z <= 20;
  const insideGiftAtelierPocket = x >= -132 && x <= -108 && z >= -10 && z <= 10;

  for (let pass = 0; pass < 3; pass++) {
    for (const box of colliders) {
      if (!box.solidForPlayer) continue;
      if (playerTop <= box.minY || y >= box.maxY - 0.15) continue;

      if (box.rotationY && Math.abs(box.rotationY) > 1e-4) {
        const cx = (box.minX + box.maxX) * 0.5;
        const cz = (box.minZ + box.maxZ) * 0.5;
        const hw = (box.maxX - box.minX) * 0.5;
        const hd = (box.maxZ - box.minZ) * 0.5;
        // Transform player center into box local frame (inverse Y rotation)
        const cos = Math.cos(box.rotationY);
        const sin = Math.sin(box.rotationY);
        const relX = rx - cx;
        const relZ = rz - cz;
        const lx = relX * cos - relZ * sin;
        const lz = relX * sin + relZ * cos;

        const clx = Math.max(-hw, Math.min(lx, hw));
        const clz = Math.max(-hd, Math.min(lz, hd));
        const dlx = lx - clx;
        const dlz = lz - clz;
        const distSq = dlx * dlx + dlz * dlz;

        if (distSq < radius * radius) {
          let pushLx = 0;
          let pushLz = 0;
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const overlap = radius - dist;
            pushLx = (dlx / dist) * overlap;
            pushLz = (dlz / dist) * overlap;
          } else {
            const penL = Math.abs(lx + hw);
            const penR = Math.abs(hw - lx);
            const penN = Math.abs(lz + hd);
            const penS = Math.abs(hd - lz);
            const m = Math.min(penL, penR, penN, penS);
            if (m === penL) pushLx = -hw - radius - lx;
            else if (m === penR) pushLx = hw + radius - lx;
            else if (m === penN) pushLz = -hd - radius - lz;
            else pushLz = hd + radius - lz;
          }
          // Rotate push vector back to world space (+rotationY)
          rx += pushLx * cos + pushLz * sin;
          rz += -pushLx * sin + pushLz * cos;
        }
        continue;
      }

      const closestX = Math.max(box.minX, Math.min(rx, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(rz, box.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          rx += (dx / dist) * overlap;
          rz += (dz / dist) * overlap;
        } else {
          // Center inside box: push out along shallowest axis
          const penLeft = Math.abs(rx - box.minX);
          const penRight = Math.abs(box.maxX - rx);
          const penNorth = Math.abs(rz - box.minZ);
          const penSouth = Math.abs(box.maxZ - rz);
          const minPen = Math.min(penLeft, penRight, penNorth, penSouth);
          if (minPen === penLeft) rx = box.minX - radius;
          else if (minPen === penRight) rx = box.maxX + radius;
          else if (minPen === penNorth) rz = box.minZ - radius;
          else rz = box.maxZ + radius;
        }
      }
    }
  }

  // Clamp softly inside the snow globe dome perimeter (unless inside Cinema pocket at x~120)
  if (insideCinemaPocket) {
    rx = Math.max(113.5, Math.min(126.5, rx));
    rz = Math.max(-9.5, Math.min(9.5, rz));
  } else if (insideGiftAtelierPocket) {
    rx = Math.max(-127.6, Math.min(-112.4, rx));
    rz = Math.max(-4.6, Math.min(4.6, rz));
  } else {
    const r = Math.hypot(rx, rz);
    if (r > worldRadius) {
      rx = (rx / r) * worldRadius;
      rz = (rz / r) * worldRadius;
    }
  }

  return { x: rx, z: rz };
}

export interface TrainCollisionSegment {
  pos: Vec3;
  yaw: number;
  halfWidth?: number;
  minLz?: number;
  maxLz?: number;
}

/**
 * Push a player on foot cleanly outside the moving Alpine Express locomotive + articulated carriages.
 */
export function pushOutOfMovingTrain(
  state: PlayerPhysicsState,
  trainPos: Vec3,
  trainYaw: number,
  playerRadius = 0.42,
  segments?: TrainCollisionSegment[]
): boolean {
  const hullList: TrainCollisionSegment[] =
    segments && segments.length > 0
      ? segments
      : [{ pos: trainPos, yaw: trainYaw, halfWidth: 1.32, minLz: -3.4, maxLz: 14.2 }];

  let pushedAny = false;
  for (const seg of hullList) {
    if (state.y > seg.pos.y + 3.4) continue;
    const hw = seg.halfWidth ?? 1.3;
    const minLz = seg.minLz ?? -2.25;
    const maxLz = seg.maxLz ?? 2.25;
    const cos = Math.cos(seg.yaw);
    const sin = Math.sin(seg.yaw);
    const relX = state.x - seg.pos.x;
    const relZ = state.z - seg.pos.z;
    const lx = relX * cos - relZ * sin;
    const lz = relX * sin + relZ * cos;

    const clx = Math.max(-hw, Math.min(lx, hw));
    const clz = Math.max(minLz, Math.min(lz, maxLz));
    const dlx = lx - clx;
    const dlz = lz - clz;
    const distSq = dlx * dlx + dlz * dlz;
    if (distSq >= playerRadius * playerRadius) continue;

    let pushLx = 0;
    let pushLz = 0;
    if (distSq > 1e-8) {
      const dist = Math.sqrt(distSq);
      const overlap = playerRadius - dist + 0.09;
      pushLx = (dlx / dist) * overlap;
      pushLz = (dlz / dist) * overlap;
    } else {
      // Inside train hull — push cleanly sideways away from tracks
      pushLx = (lx >= 0 ? hw + playerRadius + 0.16 : -hw - playerRadius - 0.16) - lx;
    }
    state.x += pushLx * cos + pushLz * sin;
    state.z += -pushLx * sin + pushLz * cos;
    pushedAny = true;
  }
  return pushedAny;
}

/**
 * Guarantee any teleport / map arrival coordinate is strictly outside walls, props, and pond.
 */
export function resolveSafeArrival(
  x: number,
  z: number,
  yaw: number,
  colliders: BoxCollider[],
  playerRadius = 0.48
): { x: number; z: number; yaw: number } {
  const safe = resolveHorizontalCollisions(x, 0, z, playerRadius, colliders);
  return { x: safe.x, z: safe.z, yaw };
}

export interface MoveInput {
  forward: number; // -1..1
  right: number; // -1..1
  run: boolean;
  jumpPressed: boolean;
}

export function stepPlayerPhysics(
  state: PlayerPhysicsState,
  input: MoveInput,
  cameraYaw: number,
  colliders: BoxCollider[],
  dt: number,
  playerRadius = 0.42
): void {
  const safeDt = Math.min(Math.max(dt, 0), 0.05);
  state.justLandedStrength = 0;

  if (state.isSeated) {
    state.vx = 0;
    state.vz = 0;
    state.vy = 0;
    state.speed = 0;
    state.isRunning = false;
    return;
  }

  state.isOnIce = isPointOnIce(state.x, state.z) && state.y <= 0.25;
  state.isRunning = input.run;

  const baseMaxSpeed = input.run ? 7.0 : 4.2;
  const maxSpeed = state.isOnIce ? baseMaxSpeed * 1.25 : baseMaxSpeed;

  // Camera-relative horizontal basis (yaw=0 looks along -Z)
  const fwdX = -Math.sin(cameraYaw);
  const fwdZ = -Math.cos(cameraYaw);
  const rightX = Math.cos(cameraYaw);
  const rightZ = -Math.sin(cameraYaw);

  let wishX = fwdX * input.forward + rightX * input.right;
  let wishZ = fwdZ * input.forward + rightZ * input.right;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 1e-4) {
    wishX /= Math.max(1, wishLen);
    wishZ /= Math.max(1, wishLen);
  }

  const targetVx = wishX * maxSpeed;
  const targetVz = wishZ * maxSpeed;

  // Smooth acceleration / ice glide friction
  const accel = state.isOnIce ? (wishLen > 0.05 ? 2.4 : 0.95) : (wishLen > 0.05 ? 14.0 : 12.0);
  const alpha = 1 - Math.exp(-accel * safeDt);
  state.vx += (targetVx - state.vx) * alpha;
  state.vz += (targetVz - state.vz) * alpha;

  // Jump (with generous snappy cozy arc)
  if (input.jumpPressed && state.isGrounded) {
    state.vy = 6.2;
    state.isGrounded = false;
  }

  // Gravity
  state.vy -= 16.8 * safeDt;

  // Swept sub-stepping prevents running through thin walls or closed doors
  const moveX = state.vx * safeDt;
  const moveZ = state.vz * safeDt;
  const moveLen = Math.hypot(moveX, moveZ);
  const steps = Math.max(1, Math.min(6, Math.ceil(moveLen / 0.16)));
  for (let s = 0; s < steps; s++) {
    const resolved = resolveHorizontalCollisions(
      state.x + moveX / steps,
      state.y,
      state.z + moveZ / steps,
      playerRadius,
      colliders
    );
    state.x = resolved.x;
    state.z = resolved.z;
  }

  const prevVy = state.vy;
  const groundY = getGroundHeightAt(state.x, state.z);
  state.y += state.vy * safeDt;

  if (state.y <= groundY) {
    if (!state.isGrounded && prevVy < -2.4) {
      state.justLandedStrength = Math.min(1, Math.abs(prevVy) / 10);
    }
    state.y = groundY;
    state.vy = 0;
    state.isGrounded = true;
  } else if (state.isGrounded && state.y - groundY <= 0.42 && state.vy <= 0) {
    // Smooth step down stairs/ramps
    state.y = groundY;
    state.vy = 0;
  } else {
    state.isGrounded = false;
  }

  state.speed = Math.hypot(state.vx, state.vz);
  if (state.speed > 0.15) {
    state.walkDistance += state.speed * safeDt;
  }
}

export function getSurfaceTypeAt(x: number, z: number, insideId: string | null): 'snow' | 'cobble' | 'wood' | 'ice' {
  if (insideId) return 'wood';
  if (isPointOnIce(x, z)) return 'ice';
  if (Math.hypot(x, z) < 10.5) return 'cobble';
  return 'snow';
}

interface SplineLUT {
  samples: number;
  cumLen: Float64Array;
  totalLen: number;
}

const splineLutCache = new WeakMap<Vec3[], SplineLUT>();

function evalCatmullRom(waypoints: Vec3[], rawT: number): { pos: Vec3; yaw: number; pitch: number } {
  const n = waypoints.length;
  const wrapped = ((rawT % 1) + 1) % 1;
  const scaled = wrapped * n;
  const i1 = Math.floor(scaled) % n;
  const u = scaled - Math.floor(scaled);

  const p0 = waypoints[(i1 - 1 + n) % n];
  const p1 = waypoints[i1];
  const p2 = waypoints[(i1 + 1) % n];
  const p3 = waypoints[(i1 + 2) % n];

  const u2 = u * u;
  const u3 = u2 * u;
  const catmull = (a: number, b: number, c: number, d: number) =>
    0.5 * (
      (2 * b) +
      (-a + c) * u +
      (2 * a - 5 * b + 4 * c - d) * u2 +
      (-a + 3 * b - 3 * c + d) * u3
    );

  const deriv = (a: number, b: number, c: number, d: number) =>
    0.5 * (
      (-a + c) +
      2 * (2 * a - 5 * b + 4 * c - d) * u +
      3 * (-a + 3 * b - 3 * c + d) * u2
    );

  const x = catmull(p0.x, p1.x, p2.x, p3.x);
  const y = catmull(p0.y, p1.y, p2.y, p3.y);
  const z = catmull(p0.z, p1.z, p2.z, p3.z);

  const tx = deriv(p0.x, p1.x, p2.x, p3.x);
  const ty = deriv(p0.y, p1.y, p2.y, p3.y);
  const tz = deriv(p0.z, p1.z, p2.z, p3.z);

  const horiz = Math.hypot(tx, tz);
  const yaw = Math.atan2(-tx, -tz);
  const pitch = Math.atan2(ty, Math.max(horiz, 1e-4));

  return { pos: { x, y, z }, yaw, pitch };
}

function getSplineLut(waypoints: Vec3[]): SplineLUT {
  const existing = splineLutCache.get(waypoints);
  if (existing) return existing;
  const samples = 240;
  const cumLen = new Float64Array(samples + 1);
  let prev = evalCatmullRom(waypoints, 0).pos;
  let total = 0;
  for (let i = 1; i <= samples; i++) {
    const cur = evalCatmullRom(waypoints, i / samples).pos;
    total += Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z);
    cumLen[i] = total;
    prev = cur;
  }
  const lut = { samples, cumLen, totalLen: Math.max(1e-4, total) };
  splineLutCache.set(waypoints, lut);
  return lut;
}

export function getTrainArcLength(waypoints: Vec3[]): number {
  return getSplineLut(waypoints).totalLen;
}

/**
 * Arc-length parameterized closed Catmull-Rom loop so the locomotive and articulated
 * carriages move at uniform physical speed with smooth rail alignment around every turn.
 */
export function getTrainSplinePosition(waypoints: Vec3[], t: number): { pos: Vec3; yaw: number; pitch: number } {
  const wrapped = ((t % 1) + 1) % 1;
  const lut = getSplineLut(waypoints);
  const targetLen = wrapped * lut.totalLen;

  let lo = 0;
  let hi = lut.samples;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (lut.cumLen[mid] < targetLen) lo = mid + 1;
    else hi = mid;
  }
  const idx = Math.max(1, lo);
  const l0 = lut.cumLen[idx - 1];
  const l1 = lut.cumLen[idx];
  const frac = l1 > l0 ? (targetLen - l0) / (l1 - l0) : 0;
  const u = (idx - 1 + frac) / lut.samples;
  return evalCatmullRom(waypoints, u);
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampCameraSettings,
  clampPitchForMode,
  computeDualCameraFrame,
  createCameraRigState,
  resolveCameraObstruction,
  toggleCameraMode,
} from './cameraLogic';
import {
  createPlayerState,
  getGroundHeightAt,
  getTrainArcLength,
  getTrainSplinePosition,
  isPointOnIce,
  pushOutOfMovingTrain,
  resolveHorizontalCollisions,
  resolveSafeArrival,
  stepPlayerPhysics,
} from './physics';
import {
  ALPINE_MOUNTAIN_BASE_Y,
  ALPINE_MOUNTAIN_INNER_MIN_R,
  ALPINE_MOUNTAIN_MAX_CREST_Y,
  ALPINE_MOUNTAIN_OUTER_BASE_R,
  ALPINE_MOUNTAIN_PEAKS,
  ALPINE_TRAIN_HALF_WIDTH,
  ALPINE_VIADUCT_HALF_WIDTH,
  BUILDINGS,
  buildInteractables,
  buildWorldColliders,
  COBBLESTONE_LANES,
  DEFAULT_AVATAR,
  DEFAULT_CAMERA_SETTINGS,
  domeHorizontalRadiusAtY,
  EVERMORE_LOCATIONS,
  EYE_HEIGHT_SEATED,
  EYE_HEIGHT_STANDING,
  getOuterPerimeterForestPositions,
  getTrainSchedule,
  getVillageLowGreeneryPositions,
  getVillageTreePositions,
  getZoneNameAt,
  isInSnowCollectionZone,
  LANDMARK_ARRIVALS,
  NPC_DEFINITIONS,
  NPC_VOICE_PROFILES,
  PINE_FOLIAGE_RADIUS_FACTOR,
  POSTBOX_LOCATIONS,
  RADIO_PARLOUR_ANCHOR,
  SEAT_ANCHORS,
  SNOW_COLLECTION_ZONES,
  TRAIN_STATIONS,
  TRAIN_WAYPOINTS,
  VILLAGE_LAMP_COORDS,
} from './worldData';
import { EMOTE_LIST, patchAvatarField } from './avatarLogic';

test('toggling camera mode alternates seamlessly between TPP and FPP', () => {
  assert.equal(toggleCameraMode('TPP'), 'FPP');
  assert.equal(toggleCameraMode('FPP'), 'TPP');
});

test('switching perspective preserves player position and velocity with zero teleportation', () => {
  const player = createPlayerState(2.5, 0, 10.0, 0.3);
  player.vx = 1.8;
  player.vz = -3.2;
  const rig = createCameraRigState('TPP', 0.3);
  const colliders = buildWorldColliders();

  const beforeX = player.x;
  const beforeZ = player.z;
  const beforeVx = player.vx;
  const beforeVz = player.vz;

  rig.mode = toggleCameraMode(rig.mode);
  // Advance several frames for blend transition
  let frame = computeDualCameraFrame(rig, player, 3.6, true, false, false, DEFAULT_CAMERA_SETTINGS, colliders, 0.05);
  for (let i = 0; i < 20; i++) {
    frame = computeDualCameraFrame(rig, player, 3.6, true, false, false, DEFAULT_CAMERA_SETTINGS, colliders, 0.05);
  }

  assert.equal(player.x, beforeX);
  assert.equal(player.z, beforeZ);
  assert.equal(player.vx, beforeVx);
  assert.equal(player.vz, beforeVz);
  assert.equal(frame.hideLocalBody, true);
  assert.equal(frame.showFirstPersonArms, true);
  assert.ok(Math.abs(frame.position.y - EYE_HEIGHT_STANDING) < 0.15);
});

test('seated transition smoothly lowers camera eye height for FPP', () => {
  const player = createPlayerState(-10.8, 0, 13.4, Math.PI);
  player.isSeated = true;
  const rig = createCameraRigState('FPP', Math.PI);
  const colliders = buildWorldColliders();

  let frame = computeDualCameraFrame(rig, player, 0, true, true, false, DEFAULT_CAMERA_SETTINGS, colliders, 0.05);
  for (let i = 0; i < 30; i++) {
    frame = computeDualCameraFrame(rig, player, 0, true, true, false, DEFAULT_CAMERA_SETTINGS, colliders, 0.05);
  }
  assert.ok(Math.abs(frame.position.y - EYE_HEIGHT_SEATED) < 0.08, `Expected seated eye height ~${EYE_HEIGHT_SEATED}, got ${frame.position.y}`);
});

test('camera obstruction pulls TPP camera forward before clipping wall', () => {
  const colliders = buildWorldColliders();
  // Anchor just inside Sugarplum Café facing east toward the open square; wall is behind to the west at x=-17.1
  const anchor = { x: -12.0, y: 1.56, z: 3.0 };
  const desiredBehindWall = { x: -18.5, y: 1.9, z: 3.0 };
  const resolved = resolveCameraObstruction(anchor, desiredBehindWall, colliders, 0.28);
  assert.ok(resolved.x > -17.1, `Camera should stop before outer west wall, got x=${resolved.x}`);
});

test('player cannot walk through fireplace or closed exterior walls', () => {
  const colliders = buildWorldColliders();
  // Attempt to walk straight into The Hearth fireplace at x=-10.8, z=17.0
  const hit = resolveHorizontalCollisions(-10.8, 0, 17.0, 0.42, colliders);
  assert.ok(hit.z < 16.5, `Player must be kept out of fireplace firebox, got z=${hit.z}`);
});

test('open doorway into Sugarplum Café permits smooth entry', () => {
  const colliders = buildWorldColliders();
  const cafeDoor = colliders.find((c) => c.isDoor && c.doorId === 'sugarplum_cafe');
  assert.ok(cafeDoor, 'Sugarplum Café door collider should exist');
  // Doors start closed for realism; opening permits smooth entry
  cafeDoor.solidForPlayer = false;
  cafeDoor.solidForCamera = false;
  // East wall of Sugarplum Café is at x = -12.8 + 4.3 = -8.5 with doorway around z = 3.0
  const inDoor = resolveHorizontalCollisions(-8.5, 0, 3.0, 0.42, colliders);
  assert.ok(Math.abs(inDoor.x - -8.5) < 0.05, `Doorway should remain open, got x=${inDoor.x}`);
  assert.equal(getZoneNameAt(-12.5, 3.0), 'Sugarplum Café');
});

test('player physics supports walking, running, jumping, and ice pond detection', () => {
  const colliders = buildWorldColliders();
  const state = createPlayerState(0, 0, 12.2, 0);

  // Move forward facing north (-Z)
  for (let i = 0; i < 15; i++) {
    stepPlayerPhysics(state, { forward: 1, right: 0, run: true, jumpPressed: false }, 0, colliders, 0.03);
  }
  assert.ok(state.z < 11.2, 'Running forward should move player along -Z');
  assert.ok(state.speed > 4.0, 'Running should achieve brisk speed');

  // Jump takeoff
  stepPlayerPhysics(state, { forward: 0, right: 0, run: false, jumpPressed: true }, 0, colliders, 0.03);
  assert.equal(state.isGrounded, false);
  assert.ok(state.y > 0.01);

  // Ice pond detection
  assert.equal(isPointOnIce(11.2, 13.6), true);
  assert.equal(isPointOnIce(0, 12.2), false);

  // Ground elevation for Starlight Overlook
  assert.ok(getGroundHeightAt(-23, 6) > 1.8);
});

test('camera settings clamp safely and clampPitch restricts extreme angles', () => {
  const clamped = clampCameraSettings({ fov: 150, mouseSensitivity: -3, tppDistance: 99, preferredMode: 'FPP' });
  assert.equal(clamped.fov, 88);
  assert.equal(clamped.mouseSensitivity, 0.2);
  assert.equal(clamped.tppDistance, 7.5);
  assert.equal(clamped.preferredMode, 'FPP');
  assert.ok(clampPitchForMode(2.5, 'FPP') <= 1.26);
  assert.ok(clampPitchForMode(-2.5, 'TPP') >= -0.92);
});

test('train spline loops smoothly and schedule produces sorted valid ETAs', () => {
  const a = getTrainSplinePosition(TRAIN_WAYPOINTS, 0);
  const b = getTrainSplinePosition(TRAIN_WAYPOINTS, 1);
  assert.ok(Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y, a.pos.z - b.pos.z) < 0.01);
  const schedule = getTrainSchedule(0.39, 0.016);
  assert.equal(schedule.length, 4);
  assert.equal(schedule[0].isCurrent, true);
  assert.equal(schedule[0].station.id, 'central');
});

test('physical doors start closed to block entry and opening permits smooth passage', () => {
  const colliders = buildWorldColliders();
  const cafeDoor = colliders.find((c) => c.isDoor && c.doorId === 'sugarplum_cafe');
  assert.ok(cafeDoor, 'Sugarplum Café door collider should exist');
  assert.equal(cafeDoor.solidForPlayer, true, 'Door starts closed by default');
  assert.equal(cafeDoor.solidForCamera, true, 'Closed door blocks camera clipping');

  // Verify closed door pushes player outside doorway
  const blocked = resolveHorizontalCollisions(-8.6, 0, 3.0, 0.42, colliders);
  assert.ok(Math.abs(blocked.x - -8.6) > 0.25, `Closed door must block player, got x=${blocked.x}`);

  // Open the door and verify smooth entry
  cafeDoor.solidForPlayer = false;
  cafeDoor.solidForCamera = false;
  const opened = resolveHorizontalCollisions(-8.5, 0, 3.0, 0.42, colliders);
  assert.ok(Math.abs(opened.x - -8.5) < 0.05, `Opened door must permit passage, got x=${opened.x}`);
});

test('all 4 enterable buildings have door interactables and 3 tables support item placement', () => {
  const interactables = buildInteractables();
  const doors = interactables.filter((i) => i.kind === 'door');
  const tables = interactables.filter((i) => i.kind === 'table_place');
  assert.equal(doors.length, 4, 'Expected 4 physical door interactables');
  assert.equal(tables.length, 3, 'Expected 3 table placement interactables');
  assert.ok(doors.every((d) => !d.interiorId), 'Doors must be operable from both exterior and interior sides');
  assert.ok(tables.every((t) => t.interiorId === 'cafe' || t.interiorId === 'hearth'), 'Indoor tables must scope to their building interior');
});

test('train spline clears every building footprint and stays clear of the Grand Tree', () => {
  const samples = 400;
  const buffer = 1.1;
  let minDistToGrandTree = Infinity;
  const hits: string[] = [];

  for (let i = 0; i < samples; i++) {
    const t = i / samples;
    const { pos } = getTrainSplinePosition(TRAIN_WAYPOINTS, t);
    const distTree = Math.hypot(pos.x, pos.z);
    if (distTree < minDistToGrandTree) minDistToGrandTree = distTree;

    for (const b of BUILDINGS) {
      const dx = pos.x - b.centerX;
      const dz = pos.z - b.centerZ;
      const cos = Math.cos(-b.rotationY);
      const sin = Math.sin(-b.rotationY);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) < b.width / 2 + buffer && Math.abs(lz) < b.depth / 2 + buffer) {
        hits.push(`${b.id}@t=${t.toFixed(3)}`);
      }
    }
  }

  assert.equal(hits.length, 0, `Train spline clipped buildings: ${hits.slice(0, 5).join(', ')}`);
  assert.ok(minDistToGrandTree >= 20, `Expected Grand Tree clearance >= 20m, got ${minDistToGrandTree.toFixed(2)}m`);
});

test('avatar single-field edits isolate hair, skin, eyes, faceStyle, and presentation', () => {
  const base = { ...DEFAULT_AVATAR, skinTone: '#f0cbb0', eyeColor: '#2e4e6e', faceStyle: 'gentle' as const, presentation: 'female' as const };
  for (const hs of ['wavy', 'long', 'bob', 'braids', 'short'] as const) {
    const updated = patchAvatarField(base, 'hairStyle', hs);
    assert.equal(updated.hairStyle, hs);
    assert.equal(updated.skinTone, base.skinTone);
    assert.equal(updated.eyeColor, base.eyeColor);
    assert.equal(updated.faceStyle, base.faceStyle);
    assert.equal(updated.presentation, base.presentation);
  }
  const male = patchAvatarField(patchAvatarField(base, 'hairStyle', 'braids'), 'presentation', 'male');
  assert.equal(male.presentation, 'male');
  assert.equal(male.hairStyle, 'braids');
  assert.equal(male.skinTone, base.skinTone);
  assert.equal(male.coatColor, base.coatColor);
});

test('emote catalog exposes 20 unique emotes and dances across all categories', () => {
  const ids = new Set(EMOTE_LIST.map((e) => e.id));
  assert.equal(EMOTE_LIST.length, 20);
  assert.equal(ids.size, 20);
  for (const cat of ['greeting', 'reaction', 'seasonal', 'dance'] as const) {
    assert.ok(EMOTE_LIST.some((e) => e.category === cat), `Missing emote category ${cat}`);
  }
});

test('snow globe parlor stays strictly separate from moving globe root', async () => {
  const fs = await import('node:fs');
  const globeSrc = fs.readFileSync(new URL('./builders/globeBuilder.ts', import.meta.url), 'utf8');
  assert.ok(!globeSrc.includes('root.add(parlorGroup)'), 'parlorGroup must never be attached to globe.root');
  assert.ok(!globeSrc.includes('root.add(baseShadow)'), 'baseShadow must stay on static parlorGroup');
  const engineSrc = fs.readFileSync(new URL('./EvermoreEngine.ts', import.meta.url), 'utf8');
  assert.ok(engineSrc.includes('this.scene.add(this.globe.parlorGroup)'), 'Engine must mount parlorGroup directly on static scene');
  assert.ok(engineSrc.includes('this.globeShakePivot.rotation'), 'Engine must shake globeShakePivot instead of room');
});

test('Gift Shop and Notice Board interactables are registered and FPP covers all 20 emotes', async () => {
  const interactables = buildInteractables();
  assert.ok(interactables.some((i) => i.id === 'i_gift_shop' && i.kind === 'gift_shop'));
  assert.ok(interactables.some((i) => i.id === 'i_notice_board' && i.kind === 'notice_board'));

  const fs = await import('node:fs');
  const avatarSrc = fs.readFileSync(new URL('./builders/avatarBuilder.ts', import.meta.url), 'utf8');
  for (const emote of EMOTE_LIST) {
    assert.ok(avatarSrc.includes(`'${emote.id}'`), `Missing animation reference for emote ${emote.id} in avatarBuilder.ts`);
  }
});

test('V3: avatar hair stays off the face using crown-only cap and rear shells', async () => {
  const fs = await import('node:fs');
  const avatarSrc = fs.readFileSync(new URL('./builders/avatarBuilder.ts', import.meta.url), 'utf8');
  assert.ok(!avatarSrc.includes('Math.PI * 0.65'), 'hairCap must not wrap down over -Z face');
  assert.ok(avatarSrc.includes('hairBackMat'), 'Back-facing hair material must exist');
  assert.ok(avatarSrc.includes('hairRearDome'), 'Rear scalp dome must exist to keep hair behind head');
});

test('V3: social emotes align both player and NPC face-to-face and run reciprocal emotes', async () => {
  const fs = await import('node:fs');
  const engineSrc = fs.readFileSync(new URL('./EvermoreEngine.ts', import.meta.url), 'utf8');
  assert.ok(engineSrc.includes('nearNpc.emote'), 'NPCs must trigger reciprocal emote animations');
  assert.ok(engineSrc.includes('this.player.yaw = faceNpcYaw') || engineSrc.includes('this.rig.yaw = faceNpcYaw'), 'Player must turn to face NPC during social interactions');
  assert.ok(engineSrc.includes('nearNpc.yaw = facePlayerYaw'), 'NPC must turn to face player during social interactions');
});

test('V3: Village Guide map renders real railway waypoints and building footprints', async () => {
  const fs = await import('node:fs');
  const mapSrc = fs.readFileSync(new URL('../components/EnchantedVillageMap.tsx', import.meta.url), 'utf8');
  const modalSrc = fs.readFileSync(new URL('../components/GameModals.tsx', import.meta.url), 'utf8');
  assert.ok(modalSrc.includes('<EnchantedVillageMap'), 'GameModals must mount EnchantedVillageMap');
  assert.ok(mapSrc.includes('TRAIN_WAYPOINTS'), 'EnchantedVillageMap must plot real TRAIN_WAYPOINTS');
  assert.ok(mapSrc.includes('BUILDINGS'), 'EnchantedVillageMap must plot real BUILDINGS footprints');
});

test('V3: buildings use distinct English village silhouettes and Central Station landmark', async () => {
  const fs = await import('node:fs');
  const vbSrc = fs.readFileSync(new URL('./builders/villageBuilder.ts', import.meta.url), 'utf8');
  for (const id of [
    'sugarplum_cafe',
    'the_hearth',
    'secret_post',
    'santas_workshop',
    'house_w1',
    'house_w2',
    'house_nw1',
    'house_sw1',
    'house_s1',
    'house_e1',
    'house_e2',
    'house_ne1',
    'house_n1',
    'house_mid_w',
  ]) {
    assert.ok(vbSrc.includes(`b.id === '${id}'`), `Missing distinct architectural reconstruction for '${id}'`);
  }
  assert.ok(vbSrc.includes(`b.style === 'station'`), `Missing distinct architectural treatment for style 'station'`);
  assert.ok(vbSrc.includes('CENTRAL STATION'), 'Central Station landmark fascia sign must exist');
});

test('V3: village hosts Mittens the tabby cat and Pip the red-breasted robin', async () => {
  const fs = await import('node:fs');
  const ndSrc = fs.readFileSync(new URL('./builders/newDestinations.ts', import.meta.url), 'utf8');
  assert.ok(ndSrc.includes('robinGroup') && ndSrc.includes('robinBreast'), 'Pip the English robin must be constructed');
  assert.ok(ndSrc.includes('catBodyGroup') && ndSrc.includes('catTailPivot'), 'Mittens the tabby village cat must be constructed');
});

test('V4: mobile joystick locks touch-action, applies dead-zone, and prevents stuck states', async () => {
  const fs = await import('node:fs');
  const mobileSrc = fs.readFileSync(new URL('../components/MobileControls.tsx', import.meta.url), 'utf8');
  assert.ok(mobileSrc.includes('touch-none'), 'Joystick and look pad must set touch-action: none');
  assert.ok(mobileSrc.includes('DEAD_ZONE'), 'Joystick must apply an analog dead-zone');
  assert.ok(mobileSrc.includes('pointer-events-none'), 'Joystick thumb knob must not hijack pointer hit-testing');
  assert.ok(mobileSrc.includes('onLostPointerCapture'), 'Joystick must reset on lost pointer capture');
  assert.ok(mobileSrc.includes('pointercancel'), 'Joystick must reset on pointercancel');
});

test('V4: avatar hats sit cleanly above scalp crown and earmuffs arch left-to-right', async () => {
  const fs = await import('node:fs');
  const avatarSrc = fs.readFileSync(new URL('./builders/avatarBuilder.ts', import.meta.url), 'utf8');
  assert.ok(!avatarSrc.includes('earBand.rotation.y = Math.PI / 2'), 'Earmuff band must not rotate front-to-back across face');
  assert.ok(avatarSrc.includes('earBand.rotation.z = 0'), 'Earmuff band must arch cleanly left-to-right over crown');
  assert.ok(avatarSrc.includes('topBrim.position.set(0, 0.195'), 'Top hat brim must sit above scalp crown at y=0.195');
  assert.ok(avatarSrc.includes('beretTop.position.set(0.02, 0.228'), 'Beret top must sit cleanly above scalp crown at y=0.228');
});

test('V4: audio defaults to Jingle Bells with independent music/ambience toggles and cinema priority', async () => {
  const fs = await import('node:fs');
  const audioSrc = fs.readFileSync(new URL('./audio.ts', import.meta.url), 'utf8');
  assert.ok(audioSrc.includes("jingle_bells"), 'Audio engine must support jingle_bells channel');
  assert.ok(audioSrc.includes('setCinemaActive'), 'Audio engine must support cinema screening audio priority');
  assert.ok(audioSrc.includes('musicEnabled'), 'Audio engine must support independent music toggle');
  assert.ok(audioSrc.includes('ambienceEnabled'), 'Audio engine must support independent winter ambience toggle');
  assert.ok(audioSrc.includes('playPetReaction'), 'Audio engine must support pet interaction sound');

  const appSrc = fs.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.ok(appSrc.includes("radioChannel: 'jingle_bells'"), 'App must default to jingle_bells channel');
  assert.ok(appSrc.includes('musicEnabled: true'), 'App must initialize musicEnabled toggle');
  assert.ok(appSrc.includes('ambienceEnabled: true'), 'App must initialize ambienceEnabled toggle');
});

test('V4: Cinema, Old Hall Wish Wall, and pettable dogs/cats are registered in worldData and builders', async () => {
  const interactables = buildInteractables();
  for (const id of ['i_cinema', 'i_wish_wall', 'i_pet_barnaby', 'i_pet_mittens', 'i_pet_tilly']) {
    assert.ok(interactables.some((i) => i.id === id), `Missing interactable ${id}`);
  }
  assert.equal(getZoneNameAt(6.6, -9.6), 'Evermore Christmas Cinema');
  assert.equal(getZoneNameAt(-7.2, -11.4), 'Evermore Old Hall');

  const fs = await import('node:fs');
  const ndSrc = fs.readFileSync(new URL('./builders/newDestinations.ts', import.meta.url), 'utf8');
  assert.ok(ndSrc.includes('EVERMORE CINEMA'), 'Cinema marquee sign must exist');
  assert.ok(ndSrc.includes('OLD HALL'), 'Old Hall signage must exist');
  assert.ok(ndSrc.includes('triggerPetReaction'), 'Pet reaction animator must exist');
  assert.ok(!ndSrc.includes('mats.goldMat'), 'newDestinations.ts must use mats.brassMat instead of undefined mats.goldMat');

  const cinemaSrc = fs.readFileSync(new URL('../components/CinemaModal.tsx', import.meta.url), 'utf8');
  assert.ok(cinemaSrc.includes('export const CinemaModal'), 'CinemaModal must be exported');
  assert.ok(cinemaSrc.includes('export const WishWallModal'), 'WishWallModal must be exported');
});

test('V4: smooth Day/Night synchronization is wired across engine, villageBuilder, and UI', async () => {
  const fs = await import('node:fs');
  const vbSrc = fs.readFileSync(new URL('./builders/villageBuilder.ts', import.meta.url), 'utf8');
  assert.ok(vbSrc.includes('setDayNightLevel'), 'villageBuilder must expose setDayNightLevel');
  const engineSrc = fs.readFileSync(new URL('./EvermoreEngine.ts', import.meta.url), 'utf8');
  assert.ok(engineSrc.includes('toggleTimeOfDay'), 'EvermoreEngine must expose toggleTimeOfDay');
  assert.ok(engineSrc.includes('setCinemaScreening'), 'EvermoreEngine must expose setCinemaScreening');
  const appSrc = fs.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.ok(appSrc.includes('toggleTimeOfDay()'), 'App must wire Day/Night toggle button to engine');
});

test('V5: social emotes and Santa arms use forward +X rotation (never backward -X)', async () => {
  const fs = await import('node:fs');
  const avatarSrc = fs.readFileSync(new URL('./builders/avatarBuilder.ts', import.meta.url), 'utf8');
  assert.ok(!avatarSrc.includes('armR.rotation.x = -1.35'), 'Handshake must not swing right arm backward');
  assert.ok(!avatarSrc.includes('armL.rotation.x = -1.1'), 'Hug must not swing left arm backward');
  assert.ok(!avatarSrc.includes('armR.rotation.x = -2.2'), 'Wave must not swing right arm backward');
  assert.ok(avatarSrc.includes('setConsumeRemaining'), 'Character and FPP rigs must expose setConsumeRemaining');
  assert.ok(avatarSrc.includes('applyRemaining'), 'Held item mesh must support live 3-stage remaining updates');
  assert.ok(avatarSrc.includes('tppDrinking'), 'TPP rig must animate arm lifting to mouth while sipping/eating');

  const engineSrc = fs.readFileSync(new URL('./EvermoreEngine.ts', import.meta.url), 'utf8');
  assert.ok(!engineSrc.includes('this.santa.armR.rotation.x = distPlayer < 5.5 ? -2.0'), 'Santa wave must swing forward');
  assert.ok(!engineSrc.includes('this.santa.armR.rotation.x = -0.68'), 'Santa carry arm must swing forward');
  assert.ok(engineSrc.includes('if (!this.heldItem || this.isDrinking) return;'), 'takeSip must lock overlapping presses');
  assert.ok(engineSrc.includes('this.player.x + Math.sin(this.player.yaw) * 0.62'), 'standUp must step backward behind chair');
});

test('V5: global collision hardening covers destinations, trees, railway, OBBs, and moving train', () => {
  const cols = buildWorldColliders();
  for (const id of [
    'cinema_building',
    'old_hall_building',
    'conservatory_glasshouse',
    'radio_parlour',
    'dance_console',
    'photo_atelier',
    'notice_board',
    'snowman_garden',
    'hearth_sofa_n',
    'hearth_sofa_w',
  ]) {
    assert.ok(cols.some((c) => c.id === id && c.solidForPlayer), `Missing solid collider ${id}`);
  }
  const treePositions = getVillageTreePositions();
  assert.ok(treePositions.length >= 10, 'Village tree positions must be exported from single source of truth');
  assert.ok(cols.some((c) => c.id.startsWith('pine_')), 'Pine tree trunk colliders must exist');
  assert.ok(cols.some((c) => c.id.startsWith('track_')), 'Railway barrier colliders must exist');
  assert.ok(cols.some((c) => (c.rotationY ?? 0) !== 0), 'Rotated buildings must include rotationY for OBB collision');

  // Dynamic moving train pushback
  const p = createPlayerState(10, 0, 0, 0);
  const pushed = pushOutOfMovingTrain(p, { x: 10, y: 0, z: 0 }, 0);
  assert.equal(pushed, true, 'Player inside locomotive footprint must be pushed out');
  assert.ok(Math.abs(p.x - 10) > 1.2 || p.z < -3.3 || p.z > 14.1, 'Player must be clear of train bounds');

  // Rotated OBB pushback
  const obbCol = [{ id: 'rot_test', minX: -2, maxX: 2, minY: 0, maxY: 3, minZ: -1, maxZ: 1, rotationY: Math.PI / 4, solidForPlayer: true, solidForCamera: true }];
  const res = resolveHorizontalCollisions(0.2, 0, 0.2, 0.34, obbCol);
  assert.ok(Math.hypot(res.x, res.z) > 0.7, 'Player must be resolved cleanly outside rotated OBB');
});

test('V5: every map arrival coordinate is collision-free and safe', () => {
  const cols = buildWorldColliders();
  assert.ok(LANDMARK_ARRIVALS.length >= 14, 'All major village landmarks must be in LANDMARK_ARRIVALS');
  for (const lm of LANDMARK_ARRIVALS) {
    const safe = resolveSafeArrival(lm.x, lm.z, lm.yaw, cols);
    const drift = Math.hypot(safe.x - lm.x, safe.z - lm.z);
    assert.ok(drift < 0.8, `Landmark "${lm.name}" (${lm.x}, ${lm.z}) collided and shifted by ${drift.toFixed(2)}m`);
  }
});

test('V5: café seats align to chairs and 3D Cinema Auditorium has 3 looping shorts & forward seats', async () => {
  const w1 = SEAT_ANCHORS.find((s) => s.id === 'cafe_window_1');
  const w2 = SEAT_ANCHORS.find((s) => s.id === 'cafe_window_2');
  assert.ok(w1 && Math.abs(w1.yaw - (-Math.PI / 2)) < 0.01, 'cafe_window_1 must face East toward table/window');
  assert.ok(w2 && Math.abs(w2.yaw - (-Math.PI / 2)) < 0.01, 'cafe_window_2 must face East toward table/window');

  const cinemaSeats = SEAT_ANCHORS.filter((s) => s.id.startsWith('cinema_'));
  assert.equal(cinemaSeats.length, 8, 'Cinema Auditorium must provide 8 plush velvet seats');
  assert.ok(cinemaSeats.every((s) => s.yaw === 0 && s.interiorId === 'cinema_auditorium'), 'All cinema seats must face -Z screen');
  assert.equal(getZoneNameAt(120, 0), 'Cinema Auditorium');

  const { CINEMA_FILMS } = await import('./builders/cinemaAuditorium');
  assert.equal(CINEMA_FILMS.length, 5, 'Cinema must include 5 original animated Christmas short films');
  assert.ok(CINEMA_FILMS.every((f) => f.durationSec === 12), 'Each cinema film must be a 12-second looping short');

  const fs = await import('node:fs');
  const appSrc = fs.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.ok(appSrc.includes('Open full feature menu'), 'Mobile/tablet must expose expandable full feature menu drawer');
  assert.ok(appSrc.includes('Cinema playback controls'), '3D Cinema must expose playback controls bar');
  const ndSrc = fs.readFileSync(new URL('./builders/newDestinations.ts', import.meta.url), 'utf8');
  assert.ok(ndSrc.includes('snowdropSpot'), 'Prominent Snowdrop cat must be rendered in Grand Square');
  assert.equal((ndSrc.match(/makeDogLeg\(/g) ?? []).length >= 4, true, 'Barnaby must have 4 articulated legs');
  const vbSrc = fs.readFileSync(new URL('./builders/villageBuilder.ts', import.meta.url), 'utf8');
  assert.ok(vbSrc.includes('turretCorners'), 'Existing exteriors must receive English castle-inspired turrets and spires');
});

test('Master Prompt: canonical location registry, radio room, memory tree, and station benches', () => {
  const ids = new Set(EVERMORE_LOCATIONS.map((l) => l.id));
  assert.equal(ids.size, EVERMORE_LOCATIONS.length, 'Every canonical location ID must be unique');
  assert.ok(ids.has('radio_room'), 'Canonical registry must include The Radio Room');
  assert.ok(ids.has('station'), 'Canonical registry must include Central Station');
  const sq = EVERMORE_LOCATIONS.find((l) => l.id === 'square');
  assert.ok(sq && sq.name.includes('Memory Tree'), 'Square landmark must reflect Grand Memory Tree');
  assert.equal(LANDMARK_ARRIVALS.length, EVERMORE_LOCATIONS.length, 'LANDMARK_ARRIVALS must be derived directly from EVERMORE_LOCATIONS');
  assert.ok(SEAT_ANCHORS.some((s) => s.id === 'station_bench_1'), 'Central Station north bench must be sittable');
  assert.ok(SEAT_ANCHORS.some((s) => s.id === 'station_bench_2'), 'Central Station south bench must be sittable');
});

test('Master Prompt: arc-length train spline maintains uniform physical speed across waypoints', () => {
  const totalLen = getTrainArcLength(TRAIN_WAYPOINTS);
  assert.ok(totalLen > 80, `Expected full railway loop length >80m, got ${totalLen.toFixed(1)}m`);
  const samples = 60;
  const stepLengths: number[] = [];
  let prev = getTrainSplinePosition(TRAIN_WAYPOINTS, 0).pos;
  for (let i = 1; i <= samples; i++) {
    const curr = getTrainSplinePosition(TRAIN_WAYPOINTS, i / samples).pos;
    stepLengths.push(Math.hypot(curr.x - prev.x, curr.y - prev.y, curr.z - prev.z));
    prev = curr;
  }
  const avg = stepLengths.reduce((a, b) => a + b, 0) / stepLengths.length;
  const maxDev = Math.max(...stepLengths.map((d) => Math.abs(d - avg) / avg));
  assert.ok(maxDev < 0.08, `Train arc-length step speed variance too high: ${(maxDev * 100).toFixed(1)}%`);
});

test('Master Prompt: smooth TPP camera pivot follow and automatic indoor zoom pull-in', () => {
  const rig = createCameraRigState('TPP', 0);
  const settings = { ...DEFAULT_CAMERA_SETTINGS, tppDistance: 5.5 };
  const player = createPlayerState(0, 0, 0, 0);
  const outdoor = computeDualCameraFrame(rig, player, 0, true, false, false, settings, [], 0.016, undefined, undefined, false);
  const indoorRig = createCameraRigState('TPP', 0);
  const indoor = computeDualCameraFrame(indoorRig, player, 0, true, false, false, settings, [], 0.016, undefined, undefined, true);
  const outDist = Math.hypot(outdoor.position.x - player.x, outdoor.position.z - player.z);
  const inDist = Math.hypot(indoor.position.x - player.x, indoor.position.z - player.z);
  assert.ok(inDist < outDist && inDist <= 3.35, `Expected indoor pull-in (${inDist.toFixed(2)}m) < outdoor (${outDist.toFixed(2)}m)`);
  // Moving player by 0.5m should damp pivot smoothly rather than snapping instantaneously
  player.z = -0.5;
  computeDualCameraFrame(rig, player, 1, true, false, false, settings, [], 0.016, undefined, undefined, false);
  assert.ok((rig.pivotZ ?? 0) < 0 && (rig.pivotZ ?? 0) > -0.5, `Pivot should smoothly trail target (got ${(rig.pivotZ ?? 0).toFixed(3)})`);
});

test('Master Prompt: sculpted 6-reindeer sleigh, articulated carriages, live station board, one-click map, and blizzard HUD', async () => {
  const fs = await import('node:fs');
  const vbSrc = fs.readFileSync(new URL('./builders/villageBuilder.ts', import.meta.url), 'utf8');
  assert.ok(vbSrc.includes('const pairZList = [-3.15, -4.95, -6.75]'), 'Sleigh must render 3 pairs (6 articulated reindeer)');
  assert.ok(vbSrc.includes('traceCurve') && vbSrc.includes('upperReinCurve'), 'Reindeer must have visible harness traces and reins');
  assert.ok(vbSrc.includes('carriageEntries') && vbSrc.includes('totalTrainArcLen'), 'Carriages must articulate independently along spline');
  assert.ok(vbSrc.includes('updateStationBoard: stationPlatform.updateBoard'), 'Village must expose live station board handle');

  const idSrc = fs.readFileSync(new URL('./builders/interiorDressing.ts', import.meta.url), 'utf8');
  assert.ok(idSrc.includes('StationPlatformHandle') && idSrc.includes('CanvasTexture'), 'Central Station board must support live CanvasTexture updates');

  const modalSrc = fs.readFileSync(new URL('../components/GameModals.tsx', import.meta.url), 'utf8');
  assert.ok(modalSrc.includes('const goTo = (lm:') && modalSrc.includes('onTeleport(lm.x, lm.z, lm.yaw, lm.name);\n            onClose();'), 'Map pins must teleport in a single click');
  assert.ok(modalSrc.includes('evermore.memory.ornaments.v1'), 'Memory Tree must persist ornaments via localStorage');
  assert.ok(modalSrc.includes("'blizzard'"), 'Settings modal must include blizzard snowfall mode');
  assert.ok(modalSrc.includes('A little secret, just between us'), 'Post Office must use dynamic recipient privacy copy');

  const appSrc = fs.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.ok(appSrc.includes('Desktop Simplified 6-Control Bar'), 'Desktop top bar must be simplified to 6 controls');
  assert.ok(appSrc.includes('Memory Tree') && appSrc.includes('Radio Room'), 'Menu drawer must retain access to Memory Tree & Radio Room');
});

test('Targeted Fix: Radio Room canonical arrival aligns with physical pavilion, collider, and interactable', async () => {
  const radioLoc = EVERMORE_LOCATIONS.find((l) => l.id === 'radio_room');
  assert.ok(radioLoc, 'EVERMORE_LOCATIONS must contain radio_room');
  const arrivalFromList = LANDMARK_ARRIVALS.find((l) => l.id === 'radio_room');
  assert.ok(arrivalFromList, 'LANDMARK_ARRIVALS must derive radio_room from EVERMORE_LOCATIONS');
  assert.equal(arrivalFromList.x, radioLoc.x);
  assert.equal(arrivalFromList.z, radioLoc.z);

  const interactables = buildInteractables();
  const radioInt = interactables.find((i) => i.id === 'i_radio_parlour');
  assert.ok(radioInt, 'i_radio_parlour interactable must exist');
  assert.equal(radioInt.x, RADIO_PARLOUR_ANCHOR.x);
  assert.equal(radioInt.z, RADIO_PARLOUR_ANCHOR.z);

  const dist = Math.hypot(radioLoc.x - radioInt.x, radioLoc.z - radioInt.z);
  assert.ok(
    dist <= radioInt.radius,
    `Radio Room arrival (${radioLoc.x}, ${radioLoc.z}) is ${dist.toFixed(2)}m from interactable (${radioInt.x}, ${radioInt.z}), exceeding radius ${radioInt.radius}m`
  );

  // Arrival point must be outside the solid radio_parlour collider and remain collision-safe
  const cols = buildWorldColliders();
  const radioCol = cols.find((c) => c.id === 'radio_parlour' && c.solidForPlayer);
  assert.ok(radioCol, 'radio_parlour solid collider must exist');
  const insideCol =
    radioLoc.x >= radioCol.minX - 0.35 &&
    radioLoc.x <= radioCol.maxX + 0.35 &&
    radioLoc.z >= radioCol.minZ - 0.35 &&
    radioLoc.z <= radioCol.maxZ + 0.35;
  assert.equal(insideCol, false, 'Radio Room arrival must stand clearly outside the solid pavilion collider');

  const safe = resolveSafeArrival(radioLoc.x, radioLoc.z, radioLoc.yaw, cols);
  assert.ok(Math.hypot(safe.x - radioLoc.x, safe.z - radioLoc.z) < 0.05, 'Radio Room arrival must not be displaced by colliders');

  // Player yaw must face toward the physical pavilion center (within 5 degrees)
  const fx = -Math.sin(radioLoc.yaw);
  const fz = -Math.cos(radioLoc.yaw);
  const toX = (radioInt.x - radioLoc.x) / dist;
  const toZ = (radioInt.z - radioLoc.z) / dist;
  const facingDot = fx * toX + fz * toZ;
  assert.ok(facingDot > 0.99, `Radio Room arrival yaw must face pavilion front (dot=${facingDot.toFixed(3)})`);

  // Confirm 3D builder references the exact same anchor constant instead of a separate hardcoded coord
  const fs = await import('node:fs');
  const ndSrc = fs.readFileSync(new URL('./builders/newDestinations.ts', import.meta.url), 'utf8');
  assert.ok(ndSrc.includes('RADIO_PARLOUR_ANCHOR.x') && ndSrc.includes('RADIO_PARLOUR_ANCHOR.z'), 'newDestinations.ts must use RADIO_PARLOUR_ANCHOR');
  assert.ok(ndSrc.includes('RADIO_PARLOUR_ANCHOR.rotationY'), 'newDestinations.ts must use RADIO_PARLOUR_ANCHOR.rotationY');

  // Confirm one-click map handler still navigates and closes without second confirm step
  const modalSrc = fs.readFileSync(new URL('../components/GameModals.tsx', import.meta.url), 'utf8');
  const mapSrc = fs.readFileSync(new URL('../components/EnchantedVillageMap.tsx', import.meta.url), 'utf8');
  assert.ok(mapSrc.includes('handleTravel(lm)'), 'Map markers and directory entries must call handleTravel');
  assert.ok(mapSrc.includes('onNavigate(lm)'), 'handleTravel must invoke real onNavigate handler');
  assert.ok(modalSrc.includes('onNavigate={goTo}'), 'GameModals must wire goTo into EnchantedVillageMap');
  assert.ok(modalSrc.includes('onTeleport(lm.x, lm.z, lm.yaw, lm.name);\n            onClose();'), 'goTo must immediately teleport and close modal');
});

test('Targeted Fix: reusable canonical-to-interactable consistency check across anchored destinations', () => {
  const interactables = buildInteractables();
  // Destinations with an unambiguous 1:1 exterior interactable anchor
  const anchorPairs: Array<{ locId: string; interactableId: string; maxExtraMargin?: number }> = [
    { locId: 'radio_room', interactableId: 'i_radio_parlour' },
    { locId: 'gift_shop', interactableId: 'i_gift_shop' },
    { locId: 'notice', interactableId: 'i_notice_board' },
    { locId: 'dance', interactableId: 'i_dance_hall' },
    { locId: 'conservatory', interactableId: 'i_conservatory' },
    { locId: 'photo', interactableId: 'i_photo_booth' },
    { locId: 'snowman', interactableId: 'i_snowman_garden' },
    { locId: 'old_hall', interactableId: 'i_wish_wall' },
    { locId: 'cinema', interactableId: 'i_cinema', maxExtraMargin: 0.25 },
  ];
  for (const pair of anchorPairs) {
    const loc = EVERMORE_LOCATIONS.find((l) => l.id === pair.locId);
    const inter = interactables.find((i) => i.id === pair.interactableId);
    assert.ok(loc && inter, `Missing location/interactable pair ${pair.locId} -> ${pair.interactableId}`);
    const dist = Math.hypot(loc.x - inter.x, loc.z - inter.z);
    const allowed = inter.radius + (pair.maxExtraMargin ?? 0);
    assert.ok(
      dist <= allowed,
      `Destination "${loc.id}" arrival (${loc.x}, ${loc.z}) drifted ${dist.toFixed(2)}m from "${inter.id}" (${inter.x}, ${inter.z}); allowed <= ${allowed.toFixed(2)}m`
    );
  }
});

test('Main Menu V2: preserves existing globe assembly and uses single optimized parlor image backdrop', async () => {
  const fs = await import('node:fs');
  const gbSrc = fs.readFileSync(new URL('./builders/globeBuilder.ts', import.meta.url), 'utf8');
  assert.ok(gbSrc.includes('evermore_globe_moving_root') && gbSrc.includes('evermore_static_parlor'), 'Globe and static parlor separation must stay intact');
  assert.ok(gbSrc.includes('textures.medallion') && gbSrc.includes('makePleatedLoop') && gbSrc.includes('makeNotchedTail'), 'Red velvet bow & snowflake medallion must remain untouched');
  assert.ok(gbSrc.includes('domeUniforms') && gbSrc.includes('uRimColor'), 'Optical Fresnel glass dome shader must remain untouched');

  assert.equal(fs.existsSync(new URL('./builders/landingSceneBuilder.ts', import.meta.url)), false, 'Surrounding 3D landing props module must be removed');
  assert.ok(fs.existsSync(new URL('../../public/assets/evermore-landing-bg.webp', import.meta.url)), 'Optimized WebP landing background image must exist');

  const engSrc = fs.readFileSync(new URL('./EvermoreEngine.ts', import.meta.url), 'utf8');
  assert.ok(engSrc.includes('alpha: true') && engSrc.includes('setClearColor(0x000000,'), 'WebGL canvas must support transparent compositing over the parlor photo');

  const htmlSrc = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.ok(htmlSrc.includes('evermore-landing-bg.webp') && htmlSrc.includes('rel="preload"'), 'Landing background image must be preloaded in index.html');

  const appSrc = fs.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.ok(appSrc.includes('A Little World of Christmas Magic'), 'Exact subtitle must be preserved');
  assert.ok(appSrc.includes('/assets/evermore-landing-bg.webp'), 'App must render the single parlor background image');
  assert.ok(appSrc.includes('engineRef.current?.enterVillage()'), 'Enter Evermore handler must be preserved');
  assert.ok(appSrc.includes('engineRef.current?.shakeGlobe()'), 'Shake Globe handler must be preserved');
  assert.ok(!appSrc.includes('Drag to inspect'), 'Bottom instruction clutter must be removed');
});

test('World Refinement: octagonal Grand Tree collision, dense railway corridor & solid cinema seats', () => {
  const cols = buildWorldColliders();
  // Grand Christmas Tree has octagonal core + 45-degree rotated collider
  const treeCore = cols.find((c) => c.id === 'tree_trunk');
  const treeDiag = cols.find((c) => c.id === 'tree_trunk_diag');
  assert.ok(treeCore && treeDiag, 'Grand Tree must have octagonal paired colliders');
  const treeHit = resolveHorizontalCollisions(0, 0, 1.5, 0.42, cols);
  assert.ok(Math.hypot(treeHit.x, treeHit.z) >= 2.6, `Player must be pushed clearly outside Grand Tree lower skirt (got r=${Math.hypot(treeHit.x, treeHit.z).toFixed(2)})`);

  // Dense spline-aligned railway corridor colliders block standing on rails around the loop
  const trackCols = cols.filter((c) => c.id.startsWith('track_'));
  assert.ok(trackCols.length >= 60, `Expected dense railway colliders (>=60), got ${trackCols.length}`);
  const onRail = resolveHorizontalCollisions(-3.0, 0, 28.5, 0.42, cols);
  assert.ok(Math.hypot(onRail.x + 3.0, onRail.z - 28.5) > 0.6, 'Player must be pushed cleanly off ground-level railway tracks');

  // Cinema seat row colliders block standing/jumping on top of cushions while keeping aisle walkable
  const cinRows = cols.filter((c) => c.id.startsWith('cin_row'));
  assert.equal(cinRows.length, 4, 'Expected 4 cinema seat row colliders');
  for (const r of cinRows) {
    assert.ok(r.maxY >= 2.5, `Cinema seat row ${r.id} must block jumping on top (maxY=${r.maxY})`);
  }
  const aisle = resolveHorizontalCollisions(120, 0, -0.6, 0.42, cols);
  assert.ok(Math.abs(aisle.x - 120) < 0.05, 'Central cinema aisle must stay unobstructed');

  // Articulated moving-train collision supports individual carriage poses
  const p = {
    x: 10,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    isGrounded: true,
    isSeated: false,
    activeSeatId: null,
    isOnIce: false,
    isRunning: false,
    speed: 0,
    walkDistance: 0,
    justLandedStrength: 0,
  };
  const pushed = pushOutOfMovingTrain(p, { x: 0, y: 0, z: 0 }, 0, 0.42, [
    { pos: { x: 0, y: 0, z: 0 }, yaw: 0, halfWidth: 1.28, minLz: -2.9, maxLz: 2.5 },
    { pos: { x: 10, y: 0, z: 0 }, yaw: 0, halfWidth: 1.28, minLz: -2.3, maxLz: 2.3 },
  ]);
  assert.equal(pushed, true, 'Articulated carriage segment must push overlapping player cleanly outside');
  assert.ok(Math.abs(p.x - 10) >= 1.6, 'Player must be displaced outside articulated carriage width');
});

test('World Refinement: solid mountains, luxury train window seats, 5 cinema films, snowballs & postboxes', async () => {
  const fs = await import('node:fs');
  const vbSrc = fs.readFileSync(new URL('./builders/villageBuilder.ts', import.meta.url), 'utf8');
  assert.ok(vbSrc.includes('Outer backside face') && vbSrc.includes('addEndCap'), 'Alpine mountains must be closed solid 3D massifs');
  assert.ok(vbSrc.includes('carriageSeatAnchors') && vbSrc.includes('lookYawLocal'), 'Train must expose individual window-side seat anchors');
  assert.ok(vbSrc.includes('POSTBOX_LOCATIONS') && vbSrc.includes('goldBand'), 'Victorian pillar postboxes must be placed around the village');

  const cinSrc = fs.readFileSync(new URL('./builders/cinemaAuditorium.ts', import.meta.url), 'utf8');
  assert.ok(cinSrc.includes("'traveling_letter'") && cinSrc.includes("'santas_workshop_eve'"), 'Cinema must include 5 original animated Christmas short films');
  assert.equal((cinSrc.match(/durationSec: 12/g) || []).length, 5, 'CINEMA_FILMS must define 5 films');

  const engSrc = fs.readFileSync(new URL('./EvermoreEngine.ts', import.meta.url), 'utf8');
  assert.ok(engSrc.includes('scoopSnowball') && engSrc.includes('throwSnowball') && engSrc.includes('launchNpcReturnSnowball'), 'Engine must implement real 3D snowball projectiles & NPC return throws');
  assert.ok(engSrc.includes('selectTrainSeat') && engSrc.includes('selectCinemaFilm'), 'Engine must support switching train window seats and selecting all 5 cinema films');

  const srvSrc = fs.readFileSync(new URL('../../server.ts', import.meta.url), 'utf8');
  assert.ok(srvSrc.includes('/api/mailbox/session') && srvSrc.includes('/api/mailbox/open') && srvSrc.includes('scryptSync'), 'Server must provide isolated scrypt-hashed personal mailbox routes');

  const cols = buildWorldColliders();
  const inters = buildInteractables();
  assert.equal(cols.filter((c) => c.id.startsWith('col_pb_')).length, 3, 'All 3 Victorian postboxes must have solid colliders');
  assert.equal(inters.filter((i) => i.kind === 'postbox').length, 3, 'All 3 Victorian postboxes must be interactable');
});

test('Alpine Express railway has zero intersection with mountains, peaks, buildings & stays inside glass dome', () => {
  const SAMPLES = 240;
  let maxTrackOuterR = 0;
  let minBuildingGap = Infinity;
  let minPostboxGap = Infinity;

  for (let i = 0; i < SAMPLES; i++) {
    const t = i / SAMPLES;
    const { pos } = getTrainSplinePosition(TRAIN_WAYPOINTS, t);
    const r = Math.hypot(pos.x, pos.z);
    const outerR = r + ALPINE_VIADUCT_HALF_WIDTH;
    if (outerR > maxTrackOuterR) maxTrackOuterR = outerR;

    assert.ok(
      r + ALPINE_TRAIN_HALF_WIDTH < ALPINE_MOUNTAIN_INNER_MIN_R - 1.0,
      `Train carriage must clear mountain massif at t=${t.toFixed(3)} (r=${r.toFixed(2)}, innerMin=${ALPINE_MOUNTAIN_INNER_MIN_R})`
    );
    assert.ok(
      outerR < ALPINE_MOUNTAIN_INNER_MIN_R - 0.8,
      `Viaduct parapet must clear mountain massif at t=${t.toFixed(3)} (outerR=${outerR.toFixed(2)}, innerMin=${ALPINE_MOUNTAIN_INNER_MIN_R})`
    );

    for (const b of BUILDINGS) {
      const dx = pos.x - b.centerX;
      const dz = pos.z - b.centerZ;
      const c = Math.cos(-(b.rotationY ?? 0));
      const s = Math.sin(-(b.rotationY ?? 0));
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      const cx = Math.max(-b.width / 2, Math.min(b.width / 2, lx));
      const cz = Math.max(-b.depth / 2, Math.min(b.depth / 2, lz));
      const d = Math.hypot(lx - cx, lz - cz);
      if (d < minBuildingGap) minBuildingGap = d;
      assert.ok(
        d >= ALPINE_VIADUCT_HALF_WIDTH + 0.5,
        `Railway at t=${t.toFixed(3)} too close to building ${b.id} (${d.toFixed(2)}m)`
      );
    }

    for (const pb of POSTBOX_LOCATIONS) {
      const d = Math.hypot(pos.x - pb.x, pos.z - pb.z);
      if (d < minPostboxGap) minPostboxGap = d;
      assert.ok(d >= 4.0, `Postbox ${pb.id} must sit well clear of railway (${d.toFixed(2)}m)`);
    }
  }

  // Every secondary sculpted Alpine peak must sit outside the massif inner line AND inside the glass dome
  for (const ps of ALPINE_MOUNTAIN_PEAKS) {
    const innerToe = ps.r - ps.radialRadius;
    const outerToe = ps.r + ps.radialRadius;
    const apexY = ALPINE_MOUNTAIN_BASE_Y + ps.height;
    assert.ok(
      innerToe >= ALPINE_MOUNTAIN_INNER_MIN_R,
      `Peak at angle ${ps.angle.toFixed(2)} inner toe ${innerToe.toFixed(2)} intrudes inside ${ALPINE_MOUNTAIN_INNER_MIN_R}`
    );
    assert.ok(
      outerToe <= domeHorizontalRadiusAtY(ALPINE_MOUNTAIN_BASE_Y) - 0.3,
      `Peak outer toe ${outerToe.toFixed(2)} exceeds glass dome base radius`
    );
    assert.ok(
      ps.r <= domeHorizontalRadiusAtY(apexY) - 0.3,
      `Peak apex (${ps.r.toFixed(2)}, y=${apexY.toFixed(2)}) exceeds glass dome wall (${domeHorizontalRadiusAtY(apexY).toFixed(2)})`
    );
  }

  // Massif outer toe & max crest stay inside the crystal glass dome
  assert.ok(ALPINE_MOUNTAIN_OUTER_BASE_R <= domeHorizontalRadiusAtY(ALPINE_MOUNTAIN_BASE_Y) - 0.3);
  assert.ok(ALPINE_MOUNTAIN_MAX_CREST_Y <= 21.0);
  assert.ok(maxTrackOuterR < ALPINE_MOUNTAIN_INNER_MIN_R - 0.8);
  assert.ok(minBuildingGap >= 2.0, `Expected comfortable building clearance, got ${minBuildingGap.toFixed(2)}m`);
  assert.ok(minPostboxGap >= 4.0, `Expected comfortable postbox clearance, got ${minPostboxGap.toFixed(2)}m`);

  // Every station declared coordinate aligns with the exact railway spline at station.t
  for (const st of TRAIN_STATIONS) {
    const sp = getTrainSplinePosition(TRAIN_WAYPOINTS, st.t).pos;
    const err = Math.hypot(sp.x - st.x, sp.y - st.y, sp.z - st.z);
    assert.ok(err < 0.25, `Station ${st.id} coordinate drifted from spline by ${err.toFixed(2)}m`);
  }
});

test('Unified private mailbox access points & backend safety contracts', async () => {
  const fs = await import('node:fs');
  const appSrc = fs.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  const mapSrc = fs.readFileSync(new URL('../components/EnchantedVillageMap.tsx', import.meta.url), 'utf8');
  const mailSrc = fs.readFileSync(new URL('../components/MailboxModal.tsx', import.meta.url), 'utf8');
  const srvSrc = fs.readFileSync(new URL('../../server.ts', import.meta.url), 'utf8');

  assert.equal(POSTBOX_LOCATIONS.length, 3, 'Exactly 3 Victorian postboxes must exist');
  assert.ok(appSrc.includes('Post Office') && appSrc.includes('unreadMailCount'), 'Main menu must show permanent Post Office item with unread counter');
  assert.ok(appSrc.includes('onOpenMailbox={() => openModal(\'mailbox\')}'), 'Map must open the unified MailboxModal');
  assert.ok(mapSrc.includes('POSTBOX_LOCATIONS.map') && mapSrc.includes('onOpenMailbox'), 'EnchantedVillageMap must render clickable postbox icons');
  assert.ok(mailSrc.includes('sentLetters') && mailSrc.includes('clientRequestId') && mailSrc.includes('alreadyClaimed'), 'MailboxModal must wire Sent history, idempotency, and duplicate-claim safety');
  assert.ok(srvSrc.includes('sentLetters') && srvSrc.includes('sentGifts') && srvSrc.includes('senderHandle: session.handle'), 'Server must track senderHandle and return sent mail');
  assert.ok(srvSrc.includes('alreadyClaimed: true') && srvSrc.includes('res.status(409)'), 'Server must reject duplicate gift unwrapping with HTTP 409');
  assert.ok(srvSrc.includes('processedSendRequests') && srvSrc.includes('!mailboxAccounts.has(recipientHandle)'), 'Server must guard send idempotency and strictly validate recipient existence');
});

test('Gameplay Overhaul: Grand Tree fence blocks player & NPCs, NPC routes stay outside fence', () => {
  const cols = buildWorldColliders();
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const pushed = resolveHorizontalCollisions(Math.cos(ang) * 3.2, 0, Math.sin(ang) * 3.2, 0.38, cols);
    const r = Math.hypot(pushed.x, pushed.z);
    assert.ok(r >= 4.0, `Grand Tree fence leaked at angle ${i} (pushed r=${r.toFixed(2)})`);
  }
  // Walkable promenade outside fence remains unobstructed
  const outside = resolveHorizontalCollisions(0, 0, 5.7, 0.38, cols);
  assert.ok(Math.abs(outside.z - 5.7) < 0.05, `Square promenade at r=5.7 must remain walkable (got z=${outside.z})`);

  // Every NPC patrol route waypoint stays clear of the Grand Tree protective fence
  for (const npc of NPC_DEFINITIONS) {
    for (const pt of npc.route) {
      const r = Math.hypot(pt.x, pt.z);
      assert.ok(r >= 4.45, `NPC ${npc.id} waypoint (${pt.x}, ${pt.z}) intrudes inside Grand Tree fence (r=${r.toFixed(2)})`);
    }
  }
});

test('Gameplay Overhaul: TPP camera prevents head/wall clipping and solidifies trees for camera', () => {
  const cols = buildWorldColliders();
  const pineCols = cols.filter((c) => c.id.startsWith('pine_'));
  assert.ok(pineCols.length >= 10 && pineCols.every((c) => c.solidForCamera), 'All pine trunks must block camera clipping');
  const pbCols = cols.filter((c) => c.id.startsWith('col_pb_'));
  assert.ok(pbCols.length === 3 && pbCols.every((c) => c.solidForCamera), 'All postboxes must block camera clipping');

  // Place a solid wall right behind the player — camera must stop in front of wall AND auto-hide body to prevent head clipping
  const wall = [{ id: 'test_back_wall', minX: -5, maxX: 5, minY: 0, maxY: 4, minZ: 0.72, maxZ: 1.0, solidForPlayer: true, solidForCamera: true }];
  const rig = createCameraRigState('TPP', 0);
  const player = createPlayerState(0, 0, 0, 0);
  const frame = computeDualCameraFrame(rig, player, 0, true, false, false, DEFAULT_CAMERA_SETTINGS, wall, 0.05);
  assert.ok(frame.position.z < 0.72, `Camera must stay in front of back wall (got z=${frame.position.z.toFixed(2)})`);
  assert.equal(frame.hideLocalBody, true, 'Compressed TPP camera must hide local mesh to prevent clipping inside head');
});

test('Gameplay Overhaul: smooth railway slope (<=16% grade) and tangent-aligned viaduct', async () => {
  let maxGrade = 0;
  const samples = 400;
  for (let i = 0; i < samples; i++) {
    const a = getTrainSplinePosition(TRAIN_WAYPOINTS, i / samples).pos;
    const b = getTrainSplinePosition(TRAIN_WAYPOINTS, (i + 1) / samples).pos;
    const h = Math.hypot(b.x - a.x, b.z - a.z);
    if (h > 0) maxGrade = Math.max(maxGrade, (Math.abs(b.y - a.y) / h) * 100);
  }
  assert.ok(maxGrade <= 16, `Railway max grade too steep: ${maxGrade.toFixed(2)}%`);

  const fs = await import('node:fs');
  const vbSrc = fs.readFileSync(new URL('./builders/villageBuilder.ts', import.meta.url), 'utf8');
  assert.ok(vbSrc.includes('spanCount = 72') && vbSrc.includes('segG.lookAt(targetLook)'), 'Viaduct must use high-density tangent-aligned sloped segments (zero stairs)');
});

test('Gameplay Overhaul: snow zone gating, TPP/FPP action poses, NPC voice profiles, and storybook menu', async () => {
  assert.ok(SNOW_COLLECTION_ZONES.length >= 4, 'Must define designated snow-play collection zones');
  assert.equal(isInSnowCollectionZone(0, 7), null, 'Cobblestone square must reject snowball scooping');
  assert.equal(isInSnowCollectionZone(11.2, 13.6), null, 'Frozen pond ice must reject snowball scooping');
  assert.ok(isInSnowCollectionZone(-3.2, 16.5), 'Snowman Garden must allow snowball scooping');
  assert.ok(isInSnowCollectionZone(-22.5, 10.5), 'Whispering Pines clearing must allow snowball scooping');

  for (const npc of NPC_DEFINITIONS) {
    assert.ok(NPC_VOICE_PROFILES[npc.id], `Missing voice profile for NPC ${npc.id}`);
  }
  assert.ok(NPC_VOICE_PROFILES.santa, 'Missing voice profile for Santa');

  const fs = await import('node:fs');
  const avatarSrc = fs.readFileSync(new URL('./builders/avatarBuilder.ts', import.meta.url), 'utf8');
  for (const pose of ['scoop', 'throw_windup', 'throw_release', 'pet']) {
    assert.ok(avatarSrc.includes(`actionPose === '${pose}'`), `Missing ${pose} pose in avatarBuilder.ts`);
  }
  assert.ok(avatarSrc.includes('handSnowball') && avatarSrc.includes('fpSnowball'), 'Both TPP and FPP rigs must render held snowballs');

  const engineSrc = fs.readFileSync(new URL('./EvermoreEngine.ts', import.meta.url), 'utf8');
  assert.ok(engineSrc.includes('resolveHorizontalCollisions(nx, tgt.y, nz, 0.38, this.colliders)'), 'NPCs must obey solid world colliders');
  assert.ok(engineSrc.includes('this.audio.speakDialogue('), 'Engine must trigger NPC voice dialogue');
  assert.ok(engineSrc.includes('isInSnowCollectionZone'), 'Engine must enforce snow-play zone collection');

  const appSrc = fs.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  for (const hex of ['#F4E8D0', '#762536', '#254B3A', '#C6A15B', '#F9F8F3']) {
    assert.ok(appSrc.includes(hex), `Categorized menu must use requested palette color ${hex}`);
  }
  for (const label of ['Main Menu', 'Social', 'Settings', 'Other']) {
    assert.ok(appSrc.includes(label), `Categorized menu must include section ${label}`);
  }
});

test('Enchanted Village Map Redesign: palette, all 16 destinations, zoom/pan/pinch, and search', async () => {
  const fs = await import('node:fs');
  const mapSrc = fs.readFileSync(new URL('../components/EnchantedVillageMap.tsx', import.meta.url), 'utf8');
  for (const hex of ['#F7EBD5', '#762638', '#244A38', '#C5A267', '#FFFDF7', '#A8C6D5']) {
    assert.ok(mapSrc.includes(hex), `EnchantedVillageMap must use atlas palette color ${hex}`);
  }
  assert.ok(mapSrc.includes('ENCHANTED VILLAGE MAP'), 'Must render exact atlas heading');
  assert.ok(mapSrc.includes('Discover the magic of Evermore.'), 'Must render exact atlas subtitle');
  assert.ok(mapSrc.includes('Drag to explore · Pinch to zoom'), 'Must include subtle atlas navigation hint');
  assert.ok(mapSrc.includes('data-testid="map-floating-card"'), 'Must render floating parchment location card');
  assert.ok(mapSrc.includes('data-testid="map-drawer-toggle"') && mapSrc.includes('drawerOpen'), 'Mobile must use collapsible directory drawer');
  assert.equal(EVERMORE_LOCATIONS.length, 16, 'Must retain all 16 canonical destinations');
  for (const loc of EVERMORE_LOCATIONS) {
    assert.ok(mapSrc.includes(`${loc.id}:`), `Missing MARKER_OFFSETS entry for ${loc.id}`);
    assert.ok(mapSrc.includes(`case '${loc.id}':`), `Missing unique icon/thumbnail branch for ${loc.id}`);
  }
  assert.ok(mapSrc.includes('LocationThumbnail'), 'Must include unique SVG miniature thumbnails');
  assert.ok(mapSrc.includes('onWheel') && mapSrc.includes('touch-none'), 'Must support wheel zoom and touch-none pan/pinch');
  assert.ok(mapSrc.includes('searchQuery') || mapSrc.includes('Search'), 'Must include destination search filter');
  assert.ok(mapSrc.includes('handleTravel'), 'Must route markers, directory rows, and Visit CTA through handleTravel');
});

test('Mobile HUD Overhaul: safe-area top bar, unified contextual card, and icon-only controls', async () => {
  const fs = await import('node:fs');
  const appSrc = fs.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  const mobileSrc = fs.readFileSync(new URL('../components/MobileControls.tsx', import.meta.url), 'utf8');

  assert.ok(appSrc.includes('data-testid="hud-location-pill"'), 'Top-left frosted-parchment info pill must exist');
  assert.ok(appSrc.includes('data-testid="mobile-top-controls"'), 'Mobile 3-control quick bar must exist');
  assert.ok(appSrc.includes('data-testid="mobile-camera-toggle"'), 'Camera toggle must live in mobile top bar');
  assert.ok(appSrc.includes('data-testid="mobile-map-btn"'), 'Map button must live in mobile top bar');
  assert.ok(appSrc.includes('data-testid="mobile-menu-btn"'), 'Menu button must live in mobile top bar');
  assert.ok(appSrc.includes('data-testid="contextual-interaction-card"'), 'Unified contextual interaction card must exist');
  assert.ok(appSrc.includes('env(safe-area-inset-top)') && appSrc.includes('env(safe-area-inset-bottom)'), 'HUD must respect safe-area insets');

  assert.ok(mobileSrc.includes('Footprints'), 'Run toggle must use Footprints icon instead of text label');
  assert.ok(!mobileSrc.includes('>Run<') && !mobileSrc.includes('Run\n'), 'Mobile Run button must be icon-only');
  assert.ok(!mobileSrc.includes('mobile-camera-toggle'), 'Duplicate camera button must be removed from bottom-right controls');
  assert.ok(mobileSrc.includes('touch-none') && mobileSrc.includes('DEAD_ZONE'), 'Joystick must keep touch-none and DEAD_ZONE');
  assert.ok(mobileSrc.includes('pointer-events-none') && mobileSrc.includes('onLostPointerCapture'), 'Joystick knob must not steal pointer events');
  assert.ok(mobileSrc.includes('pointercancel'), 'MobileControls must handle pointercancel cleanup');
  assert.ok(mobileSrc.includes('isCompactLandscape') && mobileSrc.includes('grid-cols-2'), 'MobileControls must adapt to landscape and keep fixed 2x2 thumb arc');
  assert.ok(appSrc.includes('evermore-mobile-context-card') && appSrc.includes('--evermore-portrait-bottom'), 'Contextual card must use responsive CSS positioning without overriding desktop');
  assert.ok(appSrc.includes('Ring the Bell') && appSrc.includes('Read Letter') && appSrc.includes('Open Gift'), 'Primary action button must show rich contextual labels');
  assert.ok(appSrc.includes('HollyCornerAccent'), 'Top HUD and contextual card must include delicate holly accents');
  const cssSrc = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  assert.ok(cssSrc.includes('orientation: landscape') && cssSrc.includes('evermore-hud-slide-up'), 'CSS must handle landscape mobile card slot and entrance animation');
});

test('Final Audit Hardening: frustum whisker camera, train collider, rate limits, waypoint pill & audio/gift links', async () => {
  const fs = await import('node:fs');
  const camSrc = fs.readFileSync(new URL('./cameraLogic.ts', import.meta.url), 'utf8');
  assert.ok(camSrc.includes('sampleOffsets') && camSrc.includes('whisker'), 'Camera obstruction sweep must sample near-plane corner whiskers');

  const engSrc = fs.readFileSync(new URL('./EvermoreEngine.ts', import.meta.url), 'utf8');
  assert.ok(engSrc.includes('seatWorldPos') && engSrc.includes('this.colliders'), 'Train ride camera must use real world colliders and clean seat framing');
  assert.ok(!engSrc.includes('camFrame.position.y + 0.5'), 'Train TPP camera must not force a rogue +0.5 roof-clipping offset');

  const srvSrc = fs.readFileSync(new URL('../../server.ts', import.meta.url), 'utf8');
  for (const key of ['post:${ip}', 'owner:${ip}', 'mbox_auth:${ip}', 'mbox_send:${session.handle}']) {
    assert.ok(srvSrc.includes(key), `Server must apply sliding-window rate limiter key ${key}`);
  }

  const appSrc = fs.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.ok(appSrc.includes('data-testid="waypoint-compass-pill"'), 'App must render compact on-screen waypoint compass pill');
  assert.ok(appSrc.includes('{!hud.isOnTrain &&'), 'Desktop bottom hint strip must hide when train ride card is active');

  const modalSrc = fs.readFileSync(new URL('../components/GameModals.tsx', import.meta.url), 'utf8');
  assert.ok(modalSrc.includes('Send to a Friend’s Postbox'), 'Workshop must link directly to private player-to-player gift postbox');
  assert.ok(modalSrc.includes('Voices:') && modalSrc.includes('Local view'), 'Gramophone must expose independent NPC Voice controls and Settings must label local view controls');
});

test('Final Verification: zero TPP camera penetrations across all 16 destinations x 16 yaw angles', () => {
  const cols = buildWorldColliders();
  for (const loc of EVERMORE_LOCATIONS) {
    const player = createPlayerState(loc.x, 0, loc.z, loc.yaw);
    for (let i = 0; i < 16; i++) {
      const yaw = (i / 16) * Math.PI * 2;
      const rig = createCameraRigState('TPP', yaw);
      const frame = computeDualCameraFrame(rig, player, 0, true, false, false, DEFAULT_CAMERA_SETTINGS, cols, 0.05);
      for (const box of cols) {
        if (!box.solidForCamera) continue;
        const inside =
          frame.position.x > box.minX + 0.02 &&
          frame.position.x < box.maxX - 0.02 &&
          frame.position.y > box.minY + 0.02 &&
          frame.position.y < box.maxY - 0.02 &&
          frame.position.z > box.minZ + 0.02 &&
          frame.position.z < box.maxZ - 0.02;
        assert.equal(
          inside,
          false,
          `Camera penetrated ${box.id} at ${loc.id} yaw=${yaw.toFixed(2)} cam=(${frame.position.x.toFixed(2)},${frame.position.y.toFixed(2)},${frame.position.z.toFixed(2)})`
        );
      }
    }
  }
});

test('Physical World Spacing Redesign: zero foliage/building/railway overlaps and generous pedestrian lanes', () => {
  const trees = getVillageTreePositions();
  assert.ok(trees.length >= 40 && trees.length <= 65, `Expected balanced 40-65 scenic pines, got ${trees.length}`);

  const trackPts = Array.from({ length: 360 }, (_, i) => getTrainSplinePosition(TRAIN_WAYPOINTS, i / 360).pos);
  const distToTrack = (x: number, z: number) => {
    let best = Infinity;
    for (const p of trackPts) best = Math.min(best, Math.hypot(x - p.x, z - p.z));
    return best;
  };
  const distPointToOBB = (x: number, z: number, b: (typeof BUILDINGS)[number]) => {
    const dx = x - b.centerX;
    const dz = z - b.centerZ;
    const ry = b.rotationY ?? 0;
    const lx = dx * Math.cos(ry) - dz * Math.sin(ry);
    const lz = dx * Math.sin(ry) + dz * Math.cos(ry);
    const ox = Math.abs(lx) - b.width / 2;
    const oz = Math.abs(lz) - b.depth / 2;
    return ox > 0 || oz > 0 ? Math.hypot(Math.max(ox, 0), Math.max(oz, 0)) : Math.max(ox, oz);
  };

  for (let i = 0; i < trees.length; i++) {
    const [tx, tz, s] = trees[i];
    const fr = PINE_FOLIAGE_RADIUS_FACTOR * s;
    const trackClear = distToTrack(tx, tz) - fr - ALPINE_VIADUCT_HALF_WIDTH;
    assert.ok(trackClear >= 0.5, `Pine #${i} (${tx}, ${tz}) foliage intrudes near viaduct (${trackClear.toFixed(2)}m)`);
    for (const b of BUILDINGS) {
      const bClear = distPointToOBB(tx, tz, b) - fr;
      assert.ok(bClear >= 0.9, `Pine #${i} (${tx}, ${tz}) foliage too close to ${b.id} (${bClear.toFixed(2)}m)`);
    }
    for (let j = i + 1; j < trees.length; j++) {
      const d = Math.hypot(tx - trees[j][0], tz - trees[j][1]);
      assert.ok(d >= 3.0, `Pines #${i} and #${j} too close (${d.toFixed(2)}m)`);
    }
  }

  for (let i = 0; i < BUILDINGS.length; i++) {
    for (let j = i + 1; j < BUILDINGS.length; j++) {
      const a = BUILDINGS[i];
      const b = BUILDINGS[j];
      const rya = a.rotationY ?? 0;
      const ryb = b.rotationY ?? 0;
      let minGap = Infinity;
      for (let u = -1; u <= 1; u += 0.25) {
        for (let v = -1; v <= 1; v += 0.25) {
          const lx = (u * a.width) / 2;
          const lz = (v * a.depth) / 2;
          minGap = Math.min(minGap, distPointToOBB(a.centerX + lx * Math.cos(rya) + lz * Math.sin(rya), a.centerZ - lx * Math.sin(rya) + lz * Math.cos(rya), b));
          const mx = (u * b.width) / 2;
          const mz = (v * b.depth) / 2;
          minGap = Math.min(minGap, distPointToOBB(b.centerX + mx * Math.cos(ryb) + mz * Math.sin(ryb), b.centerZ - mx * Math.sin(ryb) + mz * Math.cos(ryb), a));
        }
      }
      assert.ok(minGap >= 2.0, `Buildings ${a.id} and ${b.id} crowd pedestrian lane (${minGap.toFixed(2)}m)`);
    }
  }
});

test('Level Design Polish: clear cobblestone lanes & lanterns, balanced quadrants, organic scale variety & low greenery', () => {
  const trees = getVillageTreePositions();
  const trackPts = Array.from({ length: 360 }, (_, i) => getTrainSplinePosition(TRAIN_WAYPOINTS, i / 360).pos);
  const distToTrack = (x: number, z: number) => {
    let best = Infinity;
    for (const p of trackPts) best = Math.min(best, Math.hypot(x - p.x, z - p.z));
    return best;
  };
  const distToRect = (x: number, z: number, l: (typeof COBBLESTONE_LANES)[number]) => {
    const dx = x - l.x;
    const dz = z - l.z;
    const lx = dx * Math.cos(l.ry) - dz * Math.sin(l.ry);
    const lz = dx * Math.sin(l.ry) + dz * Math.cos(l.ry);
    const ox = Math.abs(lx) - l.w / 2;
    const oz = Math.abs(lz) - l.d / 2;
    return ox > 0 || oz > 0 ? Math.hypot(Math.max(ox, 0), Math.max(oz, 0)) : Math.max(ox, oz);
  };

  // Zero trees standing on cobblestone pathways or swallowing street lanterns
  for (let i = 0; i < trees.length; i++) {
    const [tx, tz, s] = trees[i];
    const fr = PINE_FOLIAGE_RADIUS_FACTOR * s;
    for (const lane of COBBLESTONE_LANES) {
      const d = distToRect(tx, tz, lane);
      assert.ok(d >= 0.8, `Pine #${i} (${tx}, ${tz}) intrudes on cobblestone lane (${d.toFixed(2)}m)`);
    }
    for (const [lx, lz] of VILLAGE_LAMP_COORDS) {
      const d = Math.hypot(tx - lx, tz - lz) - fr;
      assert.ok(d >= 0.7, `Pine #${i} (${tx}, ${tz}) foliage obscures street lantern (${lx}, ${lz}) (${d.toFixed(2)}m)`);
    }
  }

  // Healthy quadrant balance (no lopsided bare corner) & multi-scale Alpine skyline variety
  const q = { NW: 0, NE: 0, SW: 0, SE: 0 };
  for (const [tx, tz] of trees) {
    const key = `${tz < 0 ? 'N' : 'S'}${tx < 0 ? 'W' : 'E'}` as keyof typeof q;
    q[key]++;
  }
  const vals = Object.values(q);
  const ratio = Math.max(...vals) / Math.max(1, Math.min(...vals));
  assert.ok(ratio <= 1.6, `Quadrant tree balance skewed (${JSON.stringify(q)}, ratio=${ratio.toFixed(2)})`);
  const scales = trees.map((t) => t[2]);
  assert.ok(Math.max(...scales) - Math.min(...scales) >= 0.35, 'Pines must vary organically from saplings to tall anchors');

  // Low greenery & winter boulders stay clear of tracks, lanes, and arrivals
  const low = getVillageLowGreeneryPositions();
  assert.ok(low.some((g) => g.kind === 'shrub') && low.some((g) => g.kind === 'boulder'), 'Low shrubs and winter boulders must exist');
  for (const g of low) {
    assert.ok(distToTrack(g.x, g.z) >= ALPINE_VIADUCT_HALF_WIDTH + 1.1, `Low greenery (${g.x}, ${g.z}) too close to railway`);
    for (const lane of COBBLESTONE_LANES) {
      assert.ok(distToRect(g.x, g.z, lane) >= 0.65, `Low greenery (${g.x}, ${g.z}) intrudes on cobblestone lane`);
    }
  }
});

test('Final World Design Lock: restored Clock Tower, dense outer forest, postbox entry point & zero-drift postbox visits', async () => {
  const fs = await import('node:fs');
  // 1. Restored Clock Tower keeps refined classic shaft, 4 corner Gothic pinnacles, flush dials & octagonal spire
  const vbSrc = fs.readFileSync(new URL('./builders/villageBuilder.ts', import.meta.url), 'utf8');
  assert.ok(vbSrc.includes('Restored Classic Gothic-Victorian Evermore Clock Tower'), 'Clock Tower must use restored classic upper section');
  assert.ok(vbSrc.includes('ConeGeometry(0.45, 2.2, 4)') && vbSrc.includes('ConeGeometry(bw * 0.72, spireH, 8)'), 'Clock Tower must restore 4 corner Gothic pinnacles and octagonal spire');
  assert.ok(!vbSrc.includes('const belfryBell =') && !vbSrc.includes('pedGableShape'), 'Clock Tower must not retain bulky drum belfry or oversized gable pediments');

  // 2. Dense layered outer snow-globe Alpine spruce forest clears railway, pond & glass dome
  const inner = getVillageTreePositions();
  const outer = getOuterPerimeterForestPositions();
  assert.ok(outer.length >= 45, `Expected dense outer Alpine spruce forest (>=45), got ${outer.length}`);
  assert.ok(inner.length + outer.length >= 88, `Expected rich combined village+outer forest (>=88), got ${inner.length + outer.length}`);
  const trackPts = Array.from({ length: 360 }, (_, i) => getTrainSplinePosition(TRAIN_WAYPOINTS, i / 360).pos);
  for (let i = 0; i < outer.length; i++) {
    const t = outer[i];
    const fr = PINE_FOLIAGE_RADIUS_FACTOR * t.scale;
    const dTrack = Math.min(...trackPts.map((p) => Math.hypot(t.x - p.x, t.z - p.z)));
    assert.ok(dTrack - fr * 0.85 >= ALPINE_VIADUCT_HALF_WIDTH + 0.5, `Outer pine #${i} (${t.x}, ${t.z}) intrudes near railway`);
    assert.ok(Math.hypot(t.x, t.z) + fr * 0.3 <= domeHorizontalRadiusAtY(t.baseY + 5.6 * t.scale) - 0.3, `Outer pine #${i} exceeds glass dome wall`);
  }

  // 3. Compact Victorian Postbox entry point, CSS class parity, and Radio copy accuracy
  const appSrc = fs.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  const mailSrc = fs.readFileSync(new URL('../components/MailboxModal.tsx', import.meta.url), 'utf8');
  const cssSrc = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  const modalSrc = fs.readFileSync(new URL('../components/GameModals.tsx', import.meta.url), 'utf8');
  assert.ok(appSrc.includes('data-testid="hud-postbox-btn"') && appSrc.includes('Postbox & Mail'), 'Compact Victorian postbox entry must exist in desktop HUD and Main Menu');
  assert.ok(mailSrc.includes('data-testid="postbox-locations-toggle"') && mailSrc.includes('POSTBOX_LOCATIONS'), 'MailboxModal must show the 3 physical Victorian postbox locations');
  assert.ok(cssSrc.includes('.evermore-panel') && cssSrc.includes('.evermore-btn-primary') && cssSrc.includes('.evermore-btn-secondary'), 'MailboxModal CSS classes must be defined in index.css');
  assert.ok(modalSrc.includes('six procedural winter soundscapes'), 'Radio modal subtitle must accurately reflect six soundscapes');

  // 4. All 3 postboxes stand cleanly outside every building & their Visit coordinates are zero-drift
  const cols = buildWorldColliders();
  for (const pb of POSTBOX_LOCATIONS) {
    for (const b of BUILDINGS) {
      const dx = pb.x - b.centerX;
      const dz = pb.z - b.centerZ;
      const ry = b.rotationY ?? 0;
      const lx = dx * Math.cos(ry) - dz * Math.sin(ry);
      const lz = dx * Math.sin(ry) + dz * Math.cos(ry);
      const ox = Math.abs(lx) - b.width / 2;
      const oz = Math.abs(lz) - b.depth / 2;
      const gap = ox > 0 || oz > 0 ? Math.hypot(Math.max(ox, 0), Math.max(oz, 0)) : Math.max(ox, oz);
      assert.ok(gap >= 0.45, `Postbox ${pb.id} intersects/crowds building ${b.id} (${gap.toFixed(2)}m)`);
    }
    const safe = resolveSafeArrival(pb.visitX, pb.visitZ, pb.visitYaw, cols);
    const drift = Math.hypot(safe.x - pb.visitX, safe.z - pb.visitZ);
    assert.ok(drift < 0.05, `Postbox ${pb.id} visit coord drifted by ${drift.toFixed(2)}m`);
  }
});




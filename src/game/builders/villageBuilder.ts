import * as THREE from 'three';
import {
  ALPINE_MOUNTAIN_ARC_SPAN,
  ALPINE_MOUNTAIN_ARC_START,
  ALPINE_MOUNTAIN_BASE_Y,
  ALPINE_MOUNTAIN_INNER_MIN_R,
  ALPINE_MOUNTAIN_MAX_CREST_Y,
  ALPINE_MOUNTAIN_OUTER_BASE_R,
  ALPINE_MOUNTAIN_PEAKS,
  ALPINE_MOUNTAIN_RIDGE_BASE_R,
  BUILDINGS,
  COBBLESTONE_LANES,
  COLLECTIBLES,
  domeHorizontalRadiusAtY,
  getOuterPerimeterForestPositions,
  getVillageLowGreeneryPositions,
  getVillageTreePositions,
  POND_CENTER,
  POSTBOX_LOCATIONS,
  SANTA_LANDING_POS,
  TRAIN_WAYPOINTS,
  VILLAGE_LAMP_COORDS,
  VILLAGE_RADIUS,
} from '../worldData';
import { BuildingDef, HeldItemType } from '../types';
import { TextureBundle } from '../textures';
import { getTrainArcLength, getTrainSplinePosition } from '../physics';
import { createCharacterRig, createElfNPC, createHeldItemMesh } from './avatarBuilder';
import {
  dressCafeInterior,
  dressCentralStationPlatform,
  dressHearthInterior,
  dressPostOfficeInterior,
  dressWorkshopInterior,
  makeGarlandSwag,
} from './interiorDressing';
import { buildNewDestinations } from './newDestinations';
import { buildCinemaAuditorium, CinemaAuditoriumHandles } from './cinemaAuditorium';
import { buildGiftAtelierInterior, GiftAtelierHandles } from './giftAtelierInterior';
import { GiftSize, SnowmanState } from '../types';

export interface TrainSeatAnchor {
  id: string;
  carriageIndex: number;
  label: string;
  anchor: THREE.Object3D;
  lookYawLocal: number; // local yaw offset looking out the side window
}

export interface VillageSceneHandles {
  root: THREE.Group;
  trainGroup: THREE.Group;
  carriageGroups: THREE.Group[];
  carriageRideAnchor: THREE.Object3D;
  carriageAnchors: THREE.Object3D[];
  carriageSeatAnchors: TrainSeatAnchor[];
  sleighGroup: THREE.Group;
  treeLights: THREE.Mesh[];
  fireFlames: THREE.Mesh[];
  fireplaceLight: THREE.PointLight | null;
  bellPivot: THREE.Group;
  presentStack: THREE.Mesh[];
  cafeBarista: { root: THREE.Group; animate: (t: number, speed: number, s: boolean, g: boolean, sk?: boolean, wave?: boolean) => void } | null;
  cafeServedCup: THREE.Group;
  cafeSteamSprite: THREE.Sprite;
  workshopElves: THREE.Group[];
  setTrainDoors: (openAmt: number) => void;
  setDoorOpen: (doorId: string, openAmt: number) => void;
  setCafeServedItem: (type: HeldItemType, color: string, accent: string) => void;
  setTreeLightsOn: (on: boolean) => void;
  setFireplaceLevel: (level: number, time: number) => void;
  updateSnowman: (state: SnowmanState) => void;
  addUnderTreeGift: (color: string, ribbonColor: string, size: GiftSize) => void;
  setGiftShopSequence: (stage: import('../types').GiftShopStage | null, opts: import('../types').GiftShopWrapOptions | null, stageP: number, time: number) => void;
  triggerPetReaction: (petId: 'barnaby' | 'mittens' | 'tilly' | 'snowdrop', nowTime: number) => void;
  setDayNightLevel: (nightAmt: number) => void;
  updateStationBoard: (rows: Array<{ name: string; etaText: string; isCurrent: boolean }>, statusLine: string) => void;
  updateSleighGait: (time: number, moving: boolean) => void;
  cinema: CinemaAuditoriumHandles;
  giftAtelier: GiftAtelierHandles;
  collectibleMeshes: Map<string, THREE.Group>;
  smokePuffs: THREE.Sprite[];
  chimneyPositions: THREE.Vector3[];
  updateAnimations: (time: number, trainT: number, treeLightsOn?: boolean, driveSleigh?: boolean, isPlayingRadio?: boolean) => void;
}

interface SharedMats {
  snowMat: THREE.MeshStandardMaterial;
  snowRoofMat: THREE.MeshStandardMaterial;
  stoneMat: THREE.MeshStandardMaterial;
  brickMat: THREE.MeshStandardMaterial;
  roofSlateMat: THREE.MeshStandardMaterial;
  darkWoodMat: THREE.MeshStandardMaterial;
  creamTrimMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  ironMat: THREE.MeshStandardMaterial;
  windowMat: THREE.MeshStandardMaterial;
  windowArchedMat: THREE.MeshStandardMaterial;
  woodFloorMat: THREE.MeshStandardMaterial;
  wreathMat: THREE.MeshStandardMaterial;
  berryRedMat: THREE.MeshStandardMaterial;
}

function addGlowSprite(parent: THREE.Object3D, textures: TextureBundle, x: number, y: number, z: number, scale: number, opacity = 0.55, color = '#ffbe62') {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.softGlow,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  sp.position.set(x, y, z);
  sp.scale.set(scale, scale, 1);
  parent.add(sp);
  return sp;
}

/**
 * Builds a jagged scalloped evergreen cone geometry for realistic drooping boughs.
 */
function createScallopedPineTierGeo(radius: number, height: number, lobes = 10): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(radius, height, lobes * 2, 3, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.02) {
      const ang = Math.atan2(z, x);
      const t = (y + height / 2) / height; // 0 bottom, 1 apex
      const scallop = 1 + (Math.sin(ang * lobes) * 0.16 + Math.cos(ang * lobes * 0.5) * 0.06) * (1 - t * 0.7);
      const droop = -Math.pow(1 - t, 1.3) * 0.28 * (0.6 + 0.4 * Math.sin(ang * lobes));
      pos.setXYZ(i, x * scallop, y + droop, z * scallop);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a true steep gabled Victorian/Alpine pitched roof with sculpted snow cap,
 * overhanging dark fascia bargeboards, and optional roof dormers.
 */
function buildGableRoof(
  width: number,
  depth: number,
  roofHeight: number,
  roofAlongX: boolean,
  mats: SharedMats,
  roofColor: string,
  wallColor: string,
  addDormers = false
): THREE.Group {
  const rg = new THREE.Group();
  const span = roofAlongX ? depth : width;
  const length = roofAlongX ? width : depth;
  const ovSide = 0.52; // generous Alpine overhang
  const ovEnd = 0.48;
  const halfSpan = span / 2 + ovSide;
  const extLen = length + ovEnd * 2;

  const customRoofMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(roofColor).multiplyScalar(0.95),
    map: mats.roofSlateMat.map,
    roughness: 0.76,
    metalness: 0.06,
  });

  const gableWallMat = new THREE.MeshStandardMaterial({
    color: wallColor,
    roughness: 0.84,
  });

  // Main extruded triangular gable wall prism (matches building plaster/brick wall — NOT black slate!)
  const wallTri = new THREE.Shape();
  wallTri.moveTo(-span / 2, 0);
  wallTri.lineTo(span / 2, 0);
  wallTri.lineTo(0, roofHeight - 0.1);
  wallTri.closePath();
  const wallGableGeo = new THREE.ExtrudeGeometry(wallTri, {
    depth: length,
    bevelEnabled: false,
  });
  wallGableGeo.translate(0, 0, -length / 2);
  const wallGableMesh = new THREE.Mesh(wallGableGeo, gableWallMat);
  wallGableMesh.castShadow = true;
  wallGableMesh.receiveShadow = true;
  rg.add(wallGableMesh);

  // Dark slate roof planes overhanging cleanly on both slopes
  const slopeLen = Math.hypot(halfSpan, roofHeight);
  const slopeAng = Math.atan2(roofHeight, halfSpan);
  for (const s of [-1, 1]) {
    const plane = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.18, 0.18, extLen), customRoofMat);
    plane.position.set(s * halfSpan * 0.5, roofHeight * 0.5 - 0.04, 0);
    plane.rotation.z = s > 0 ? -slopeAng : slopeAng;
    plane.receiveShadow = true;
    rg.add(plane);
  }

  // Charming glowing gable attic windows + timber cross-beam on BOTH triangular gable ends!
  for (const zEnd of [-length / 2 - 0.04, length / 2 + 0.04]) {
    const attWin = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.08), mats.windowMat);
    attWin.position.set(0, roofHeight * 0.36, zEnd);
    if (zEnd < 0) attWin.rotation.y = Math.PI;
    const beamH = new THREE.Mesh(new THREE.BoxGeometry(span * 0.72, 0.14, 0.1), mats.darkWoodMat);
    beamH.position.set(0, roofHeight * 0.12, zEnd + (zEnd > 0 ? 0.01 : -0.01));
    rg.add(attWin, beamH);
  }

  // Thick sculpted overhanging snow blanket draping both roof slopes
  const snowShape = new THREE.Shape();
  snowShape.moveTo(-halfSpan - 0.16, 0.02);
  snowShape.quadraticCurveTo(-halfSpan * 0.55, roofHeight * 0.56, 0, roofHeight + 0.28);
  snowShape.quadraticCurveTo(halfSpan * 0.55, roofHeight * 0.56, halfSpan + 0.16, 0.02);
  snowShape.lineTo(halfSpan + 0.12, -0.18);
  snowShape.lineTo(halfSpan * 0.94, 0.08);
  snowShape.lineTo(0, roofHeight - 0.08);
  snowShape.lineTo(-halfSpan * 0.94, 0.08);
  snowShape.lineTo(-halfSpan - 0.12, -0.18);
  snowShape.closePath();

  const snowGeo = new THREE.ExtrudeGeometry(snowShape, {
    depth: extLen + 0.24,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 2,
  });
  snowGeo.translate(0, 0, -(extLen + 0.24) / 2);
  const snowMesh = new THREE.Mesh(snowGeo, mats.snowRoofMat);
  snowMesh.receiveShadow = true;
  rg.add(snowMesh);

  // Timber ridge beam + dark carved bargeboards at both gable ends
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, extLen + 0.2), mats.darkWoodMat);
  ridge.position.y = roofHeight + 0.08;
  rg.add(ridge);

  for (const zEnd of [-extLen / 2 - 0.02, extLen / 2 + 0.02]) {
    for (const s of [-1, 1]) {
      const barge = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.22, 0.26, 0.16), mats.darkWoodMat);
      barge.position.set(s * halfSpan * 0.5, roofHeight * 0.5, zEnd);
      barge.rotation.z = s > 0 ? -slopeAng : slopeAng;
      rg.add(barge);
    }
  }

  // Charming glowing roof dormers peeking out through the snow!
  if (addDormers && length >= 4.4) {
    const offsets = length >= 6.8 ? [-length * 0.24, length * 0.24] : [0];
    for (const dz of offsets) {
      for (const s of [-1, 1]) {
        const dorm = new THREE.Group();
        dorm.position.set(s * halfSpan * 0.44, roofHeight * 0.34, dz);
        dorm.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
        const dBox = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.05, 1.25), mats.creamTrimMat);
        const dWin = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.72), mats.windowMat);
        dWin.position.set(0, -0.02, 0.64);
        const dCap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.78, 4), mats.snowRoofMat);
        dCap.position.set(0, 0.82, 0.02);
        dCap.rotation.y = Math.PI / 4;
        dorm.add(dBox, dWin, dCap);
        rg.add(dorm);
      }
    }
  }

  if (roofAlongX) rg.rotation.y = Math.PI / 2;
  return rg;
}

/**
 * Adds a dressed evergreen wreath with a tiny crimson bow.
 */
function createWreath(mats: SharedMats, radius = 0.38): THREE.Group {
  const wg = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.24, 6, 14), mats.wreathMat);
  const bow = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.72, radius * 0.34, radius * 0.26), mats.berryRedMat);
  bow.position.set(0, -radius * 0.85, radius * 0.2);
  wg.add(ring, bow);
  return wg;
}

/**
 * Builds a CLOSED, SOLID, VOLUMETRIC 3D Alpine mountain massif sweeping around the rear
 * and flanks inside the glass dome: inner craggy cliff face -> sculpted ridge crest ->
 * full descending outer backside slope -> closed bottom ground cap (zero hollow backsides
 * from any angle inside the village OR outside the snow globe!).
 */
function buildAlpineMountains(): THREE.Group {
  const mg = new THREE.Group();
  const segU = 72;
  const segSide = 12; // inner slope steps & outer slope steps

  const peakCenters = [
    { u: 0.08, h: 13.5, w: 0.09 },
    { u: 0.21, h: 19.2, w: 0.1 },
    { u: 0.34, h: 21.8, w: 0.09 },
    { u: 0.45, h: 18.6, w: 0.075 },
    { u: 0.56, h: 21.4, w: 0.095 },
    { u: 0.69, h: 20.2, w: 0.09 },
    { u: 0.82, h: 16.5, w: 0.085 },
    { u: 0.93, h: 12.2, w: 0.085 },
  ];

  const ridgeHeightAt = (u: number) => {
    let h = 4.6;
    for (const p of peakCenters) {
      const d = Math.abs(u - p.u) / p.w;
      const contrib = p.h * Math.max(0, 1 - d * d * 0.78);
      h = Math.max(h, contrib);
    }
    h += Math.sin(u * 48) * 1.1 + Math.cos(u * 93) * 0.6 + Math.sin(u * 23) * 0.85;
    const edgeFade = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
    return Math.min(ALPINE_MOUNTAIN_MAX_CREST_Y, Math.max(0.8, h * Math.pow(edgeFade, 0.48)));
  };

  const colorAtHeight = (v: number, u: number, isBack: boolean): THREE.Color => {
    const crag = Math.sin(u * 44 + v * 11) * 0.15 + Math.cos(u * 82 - v * 7) * 0.11;
    const c = new THREE.Color();
    const backShade = isBack ? 0.86 : 1.0;
    if (v > 0.58 && (crag > -0.05 || v > 0.76)) {
      const bright = (0.64 + v * 0.25 + crag * 0.14) * backShade;
      c.setRGB(bright * 0.78, bright * 0.85, bright * 1.0);
    } else if (v < 0.24) {
      // Dark pine-forested lower foothills transitioning naturally into granite cliff
      const forest = (0.14 + v * 0.22 + Math.max(0, crag) * 0.08) * backShade;
      c.setRGB(forest * 0.62, forest * 0.96, forest * 0.88);
    } else {
      // Deep indigo-slate Alpine granite rock strata
      const rock = (0.16 + v * 0.18 + Math.max(0, crag) * 0.15) * backShade;
      c.setRGB(rock * 0.82, rock * 0.88, rock * 1.24);
    }
    return c;
  };

  // Closed cross-section profile ring per angle slice u:
  // k = 0..segSide           : inner toe (y = -1.6) up to crest (v = 1)
  // k = segSide+1..2*segSide : crest down outer backside slope to outer toe (y = -1.6)
  // k = 2*segSide+1          : close flat bottom cap back to inner toe
  const ringPts = segSide * 2 + 2;
  const verts: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const baseY = ALPINE_MOUNTAIN_BASE_Y;

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    const angle = ALPINE_MOUNTAIN_ARC_START + u * ALPINE_MOUNTAIN_ARC_SPAN;
    const crestH = ridgeHeightAt(u);
    // Keep inner toe strictly outside viaduct & train tracks (r >= ALPINE_MOUNTAIN_INNER_MIN_R)
    // and outer toe/crest strictly inside the crystal glass dome!
    const rInnerBase = ALPINE_MOUNTAIN_INNER_MIN_R + Math.max(0, Math.cos(u * 35)) * 0.45;
    const maxRidgeAtY = domeHorizontalRadiusAtY(crestH) - 0.55;
    const rRidge = Math.min(maxRidgeAtY, ALPINE_MOUNTAIN_RIDGE_BASE_R + Math.sin(u * 29) * 0.35);
    const rOuterBase = Math.min(domeHorizontalRadiusAtY(baseY) - 0.45, ALPINE_MOUNTAIN_OUTER_BASE_R);

    // 1. Inner face: toe -> crest
    for (let s = 0; s <= segSide; s++) {
      const v = s / segSide;
      const noise =
        (Math.sin(u * 58 + v * 9) * 0.65 + Math.cos(u * 96 - v * 12) * 0.35) * Math.sin(v * Math.PI);
      const y = baseY + Math.pow(v, 0.94) * (crestH - baseY);
      const rawR = THREE.MathUtils.lerp(rInnerBase, rRidge, Math.pow(v, 0.88)) + noise * 0.45;
      const r = Math.min(domeHorizontalRadiusAtY(y) - 0.4, Math.max(ALPINE_MOUNTAIN_INNER_MIN_R, rawR));
      verts.push(Math.cos(angle) * r, y, Math.sin(angle) * r);
      const c = colorAtHeight(v, u, false);
      colors.push(c.r, c.g, c.b);
    }

    // 2. Outer backside face: crest -> outer toe (solid volume seen from behind the globe!)
    for (let s = 1; s <= segSide; s++) {
      const v = 1 - s / segSide;
      const noise =
        (Math.sin(u * 52 - v * 8) * 0.55 + Math.cos(u * 88 + v * 11) * 0.25) * Math.sin(v * Math.PI);
      const y = baseY + Math.pow(v, 0.92) * (crestH - baseY);
      const rawR = THREE.MathUtils.lerp(rOuterBase, rRidge, Math.pow(v, 0.86)) + noise * 0.32;
      const r = Math.min(domeHorizontalRadiusAtY(y) - 0.4, Math.max(ALPINE_MOUNTAIN_INNER_MIN_R, rawR));
      verts.push(Math.cos(angle) * r, y, Math.sin(angle) * r);
      const c = colorAtHeight(v, u, true);
      colors.push(c.r, c.g, c.b);
    }

    // 3. Bottom base cap point closing back to inner toe
    verts.push(Math.cos(angle) * rInnerBase, baseY, Math.sin(angle) * rInnerBase);
    colors.push(0.14, 0.16, 0.22);
  }

  for (let iu = 0; iu < segU; iu++) {
    for (let k = 0; k < ringPts - 1; k++) {
      const a = iu * ringPts + k;
      const b = a + 1;
      const d = (iu + 1) * ringPts + k;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  // Cap both ends of the massif arc so no open cross-section edge exists from any side!
  const addEndCap = (iu: number, flip: boolean) => {
    const baseIdx = iu * ringPts;
    const centerIdx = verts.length / 3;
    const cx = (verts[baseIdx * 3] + verts[(baseIdx + segSide * 2) * 3]) * 0.5;
    const cy = baseY;
    const cz = (verts[baseIdx * 3 + 2] + verts[(baseIdx + segSide * 2) * 3 + 2]) * 0.5;
    verts.push(cx, cy, cz);
    colors.push(0.18, 0.22, 0.3);
    for (let k = 0; k < ringPts - 1; k++) {
      const p0 = baseIdx + k;
      const p1 = baseIdx + k + 1;
      if (flip) indices.push(centerIdx, p1, p0);
      else indices.push(centerIdx, p0, p1);
    }
  };
  addEndCap(0, true);
  addEndCap(segU, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const massifMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
    side: THREE.DoubleSide, // outer normals already closed; doubleSide guarantees zero backface culled slivers
  });
  const massif = new THREE.Mesh(geo, massifMat);
  massif.castShadow = true;
  massif.receiveShadow = true;
  mg.add(massif);

  // Secondary layered solid 3D rocky/snow-capped Alpine peaks oriented tangentially along the ridge
  // so radial depth stays strictly between ALPINE_MOUNTAIN_INNER_MIN_R and the glass dome wall!
  const rockMat = new THREE.MeshStandardMaterial({ color: '#2b344d', roughness: 0.94, flatShading: true });
  const snowPeakMat = new THREE.MeshStandardMaterial({ color: '#dce6f6', roughness: 0.78, flatShading: true });
  ALPINE_MOUNTAIN_PEAKS.forEach((ps, i) => {
    const px = Math.cos(ps.angle) * ps.r;
    const pz = Math.sin(ps.angle) * ps.r;
    const peak = new THREE.Group();
    peak.position.set(px, baseY, pz);
    // Align local +Z radially outward so X spans tangentially along the ridge
    peak.rotation.y = Math.PI / 2 - ps.angle;
    peak.scale.set(1, 1, ps.radialRadius / ps.tangentialRadius);

    const body = new THREE.Mesh(new THREE.ConeGeometry(ps.tangentialRadius, ps.height, ps.sides), rockMat);
    body.position.y = ps.height * 0.5;
    body.rotation.y = i % 2 === 0 ? 0.12 : -0.12;
    const capH = ps.height * 0.36;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(ps.tangentialRadius * 0.37, capH, ps.sides), snowPeakMat);
    cap.position.y = ps.height - capH * 0.48;
    cap.rotation.y = body.rotation.y;
    peak.add(body, cap);
    mg.add(peak);
  });

  return mg;
}

/**
 * Builds the continuous Roman-arched stone masonry viaduct sweeping behind the Clock Tower!
 */
function buildArchedViaduct(trackCurve: THREE.CatmullRomCurve3, mats: SharedMats): THREE.Group {
  const vg = new THREE.Group();
  const spanCount = 72;
  const stoneMasonry = new THREE.MeshStandardMaterial({
    color: '#c8beb2',
    map: mats.stoneMat.map,
    bumpMap: mats.stoneMat.bumpMap,
    bumpScale: 0.14,
    roughness: 0.86,
  });

  // Reusable math vectors for smooth pitch+yaw tangent alignment (eliminates all flat "stair steps")
  const upVec = new THREE.Vector3(0, 1, 0);
  const segDir = new THREE.Vector3();
  const targetLook = new THREE.Vector3();
  const deckGeo = new THREE.BoxGeometry(2.65, 0.5, 1);
  const parapetGeo = new THREE.BoxGeometry(0.24, 0.44, 1);
  const parapetSnowGeo = new THREE.BoxGeometry(0.28, 0.09, 1);
  const tieGeo = new THREE.BoxGeometry(1.92, 0.07, 0.22);

  for (let i = 0; i < spanCount; i++) {
    const t0 = i / spanCount;
    const t1 = (i + 1) / spanCount;
    const p0 = trackCurve.getPointAt(t0);
    const p1 = trackCurve.getPointAt(t1);
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    const trueLen = p0.distanceTo(p1);
    const segLen = trueLen + 0.12; // subtle overlap seals seams on tight curves & slopes
    segDir.subVectors(p1, p0).normalize();

    // Tangent-aligned deck + parapets + sleepers (follows exact slope pitch AND curve yaw!)
    const segG = new THREE.Group();
    segG.position.copy(mid);
    targetLook.copy(mid).add(segDir);
    segG.up.copy(upVec);
    segG.lookAt(targetLook);

    const deck = new THREE.Mesh(deckGeo, stoneMasonry);
    deck.scale.set(1, 1, segLen);
    deck.position.y = -0.3;
    deck.receiveShadow = true;
    deck.castShadow = true;
    segG.add(deck);

    for (const sx of [-1.25, 1.25]) {
      const parapet = new THREE.Mesh(parapetGeo, stoneMasonry);
      parapet.scale.set(1, 1, segLen);
      parapet.position.set(sx, 0.15, 0);
      parapet.receiveShadow = true;
      const railSnow = new THREE.Mesh(parapetSnowGeo, mats.snowRoofMat);
      railSnow.scale.set(1, 1, segLen);
      railSnow.position.set(sx, 0.41, 0);
      segG.add(parapet, railSnow);
    }

    // Wooden railway ties/sleepers flush with the sloped roadbed
    const tieCount = 2;
    for (let k = 0; k < tieCount; k++) {
      const tie = new THREE.Mesh(tieGeo, mats.darkWoodMat);
      tie.position.set(0, -0.02, -trueLen * 0.5 + ((k + 0.5) / tieCount) * trueLen);
      tie.receiveShadow = true;
      segG.add(tie);
    }

    vg.add(segG);

    // Strictly vertical stone piers + Roman arches under elevated spans (never tilted by slope!)
    if (i % 3 === 1 && mid.y > 1.38) {
      const yawOnly = Math.atan2(segDir.x, segDir.z);
      const pierH = mid.y + 0.25;
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.38, pierH, 0.92), stoneMasonry);
      pier.position.set(mid.x, mid.y - 0.5 - pierH * 0.5, mid.z);
      pier.rotation.y = yawOnly;
      pier.castShadow = true;
      pier.receiveShadow = true;
      vg.add(pier);

      // Decorative keystone arch rib bridging toward adjacent elevated span
      if (mid.y > 1.85) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.24, 1.08), stoneMasonry);
        cap.position.set(mid.x, mid.y - 0.58, mid.z);
        cap.rotation.y = yawOnly;
        vg.add(cap);
      }
    } else if (mid.y <= 1.38 && mid.y > 0.35 && i % 2 === 0) {
      // Solid ballast embankment skirt beneath low ground-level tracks so rails never float
      const yawOnly = Math.atan2(segDir.x, segDir.z);
      const skirtH = mid.y + 0.3;
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.55, skirtH, segLen * 2.05), stoneMasonry);
      skirt.position.set(mid.x, mid.y - 0.45 - skirtH * 0.5, mid.z);
      skirt.rotation.y = yawOnly;
      skirt.receiveShadow = true;
      vg.add(skirt);
    }
  }

  // Twin gleaming steel rails following the exact smooth track spline (160 samples, flush atop sleepers)
  const railMat = new THREE.MeshStandardMaterial({ color: '#7b879c', metalness: 0.84, roughness: 0.26 });
  const railSamples = 160;
  for (const offset of [-0.52, 0.52]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < railSamples; i++) {
      const u = i / railSamples;
      const p = trackCurve.getPointAt(u);
      const tan = trackCurve.getTangentAt(u);
      const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      pts.push(p.clone().addScaledVector(side, offset).add(new THREE.Vector3(0, 0.045, 0)));
    }
    const rCurve = new THREE.CatmullRomCurve3(pts, true);
    vg.add(new THREE.Mesh(new THREE.TubeGeometry(rCurve, 220, 0.055, 6, true), railMat));
  }

  return vg;
}

export function buildVillageScene(textures: TextureBundle): VillageSceneHandles {
  const root = new THREE.Group();
  const treeLights: THREE.Mesh[] = [];
  const fireFlames: THREE.Mesh[] = [];
  const collectibleMeshes = new Map<string, THREE.Group>();
  const chimneyPositions: THREE.Vector3[] = [];
  const smokePuffs: THREE.Sprite[] = [];
  const workshopElves: THREE.Group[] = [];
  const trainDoors: Array<{ left: THREE.Mesh; right: THREE.Mesh }> = [];
  const doorPivots = new Map<string, { left: THREE.Group; right: THREE.Group; baseYaw: number }>();
  const animatedRefs: {
    clockFlag: THREE.Mesh | null;
    windmillSails: THREE.Group | null;
    alpineClouds: THREE.Sprite[];
  } = {
    clockFlag: null,
    windmillSails: null,
    alpineClouds: [],
  };
  const livingRefs: {
    fireplaceLight: THREE.PointLight | null;
    cafeBarista: VillageSceneHandles['cafeBarista'];
    cafeServedCup: THREE.Group;
    cafeSteamSprite: THREE.Sprite;
    doorPivots: Map<string, { left: THREE.Group; right: THREE.Group; baseYaw: number }>;
  } = {
    fireplaceLight: null,
    cafeBarista: null,
    cafeServedCup: new THREE.Group(),
    cafeSteamSprite: new THREE.Sprite(
      new THREE.SpriteMaterial({ map: textures.snowflakeSprite, color: '#ffffff', transparent: true, opacity: 0.45, depthWrite: false })
    ),
    doorPivots,
  };
  livingRefs.cafeServedCup.add(createHeldItemMesh('hot_chocolate', '#efe6d5', textures, '#8d2232'));
  livingRefs.cafeServedCup.visible = false;
  livingRefs.cafeSteamSprite.visible = false;
  const presentStack: THREE.Mesh[] = [];
  const bellPivot = new THREE.Group();
  let treeLightsEnabled = true;

  // Shared PBR material palette matching EVERMORE_Visual_Reference.webp
  const mats: SharedMats = {
    snowMat: new THREE.MeshStandardMaterial({
      color: '#a8bbd4',
      bumpMap: textures.snowBump,
      bumpScale: 0.12,
      roughness: 0.86,
      metalness: 0.04,
    }),
    snowRoofMat: new THREE.MeshStandardMaterial({
      color: '#c8d8ec',
      bumpMap: textures.snowBump,
      bumpScale: 0.08,
      roughness: 0.82,
    }),
    stoneMat: new THREE.MeshStandardMaterial({
      color: '#bfb4a8',
      map: textures.stoneWall,
      bumpMap: textures.stoneBump,
      bumpScale: 0.14,
      roughness: 0.86,
    }),
    brickMat: new THREE.MeshStandardMaterial({
      color: '#d8b4a8',
      map: textures.brickWall,
      roughness: 0.84,
    }),
    roofSlateMat: new THREE.MeshStandardMaterial({
      color: '#d0d8e8',
      map: textures.roofSlate,
      roughness: 0.72,
    }),
    darkWoodMat: new THREE.MeshStandardMaterial({ color: '#382018', roughness: 0.72 }),
    creamTrimMat: new THREE.MeshStandardMaterial({ color: '#d8c8ae', roughness: 0.76 }),
    brassMat: new THREE.MeshStandardMaterial({ color: '#d4a459', metalness: 0.86, roughness: 0.24 }),
    ironMat: new THREE.MeshStandardMaterial({ color: '#1b1f26', metalness: 0.78, roughness: 0.36 }),
    windowMat: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.windowLit,
      emissive: new THREE.Color('#f7b14a'),
      emissiveMap: textures.windowLit,
      emissiveIntensity: 1.45,
      roughness: 0.22,
    }),
    windowArchedMat: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.windowArched,
      emissive: new THREE.Color('#f9b854'),
      emissiveMap: textures.windowArched,
      emissiveIntensity: 1.48,
      roughness: 0.24,
    }),
    woodFloorMat: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.woodFloor,
      roughness: 0.62,
    }),
    wreathMat: new THREE.MeshStandardMaterial({ color: '#163f31', roughness: 0.88 }),
    berryRedMat: new THREE.MeshStandardMaterial({ color: '#8f1b2b', roughness: 0.45 }),
  };

  // 1. Main circular snow ground inside the globe + soft undulating snowy rim bank
  const ground = new THREE.Mesh(
    new THREE.CylinderGeometry(VILLAGE_RADIUS + 0.3, VILLAGE_RADIUS + 0.7, 1.2, 72),
    mats.snowMat
  );
  ground.position.y = -0.6;
  ground.receiveShadow = true;
  root.add(ground);

  const rimBank = new THREE.Mesh(
    new THREE.TorusGeometry(VILLAGE_RADIUS - 1.1, 2.3, 10, 64),
    mats.snowMat
  );
  rimBank.rotation.x = Math.PI / 2;
  rimBank.scale.set(1, 1, 0.56);
  rimBank.position.y = -0.15;
  root.add(rimBank);

  // 2. Grand Christmas Square cobblestone plaza (darker wet twilight cobble w/ bump relief!)
  const plazaMat = new THREE.MeshStandardMaterial({
    color: '#c8bfb8',
    map: textures.cobble,
    bumpMap: textures.cobbleBump,
    bumpScale: 0.16,
    roughness: 0.62,
    metalness: 0.08,
  });
  const mainPlaza = new THREE.Mesh(new THREE.CylinderGeometry(11.0, 11.4, 0.08, 56), plazaMat);
  mainPlaza.position.y = 0.025;
  mainPlaza.receiveShadow = true;
  root.add(mainPlaza);

  // Ornate circular stone plinth curb & low brass/iron railing around Grand Tree base (matching close-up reference!)
  const treeRing = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.16, 8, 48), mats.stoneMat);
  treeRing.rotation.x = Math.PI / 2;
  treeRing.position.y = 0.08;
  root.add(treeRing);
  const railPosts = 16;
  const railRad = 4.35;
  for (let i = 0; i < railPosts; i++) {
    const a = (i / railPosts) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.68, 8), mats.ironMat);
    post.position.set(Math.cos(a) * railRad, 0.38, Math.sin(a) * railRad);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), mats.brassMat);
    knob.position.set(Math.cos(a) * railRad, 0.74, Math.sin(a) * railRad);
    root.add(post, knob);
  }
  const treeTopRail = new THREE.Mesh(new THREE.TorusGeometry(railRad, 0.045, 6, 48), mats.brassMat);
  treeTopRail.rotation.x = Math.PI / 2;
  treeTopRail.position.y = 0.62;
  const treeMidRail = new THREE.Mesh(new THREE.TorusGeometry(railRad, 0.032, 6, 48), mats.ironMat);
  treeMidRail.rotation.x = Math.PI / 2;
  treeMidRail.position.y = 0.36;
  root.add(treeTopRail, treeMidRail);

  // Curving cobblestone lanes radiating to Café, Hearth, Post Office, Workshop, Station, Pond
  for (const l of COBBLESTONE_LANES) {
    const lane = new THREE.Mesh(new THREE.BoxGeometry(l.w, 0.07, l.d), plazaMat);
    lane.position.set(l.x, 0.02, l.z);
    lane.rotation.y = l.ry;
    lane.receiveShadow = true;
    root.add(lane);
  }

  // 3. Frostbell Pond (rich twilight blue frosted ice + two charming wooden piers!)
  const pondGroup = new THREE.Group();
  pondGroup.position.set(POND_CENTER.x, 0.04, POND_CENTER.z);
  const iceMat = new THREE.MeshPhysicalMaterial({
    color: '#c4dbf2',
    map: textures.pondIce,
    roughness: 0.14,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
    emissive: new THREE.Color('#1d385c'),
    emissiveIntensity: 0.38,
  });
  const iceMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.07, 48), iceMat);
  iceMesh.scale.set(POND_CENTER.rx, 1, POND_CENTER.rz);
  iceMesh.receiveShadow = true;
  pondGroup.add(iceMesh);

  // Sculpted snowy shoreline bank edging
  const pondRim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.095, 10, 48), mats.snowMat);
  pondRim.rotation.x = Math.PI / 2;
  pondRim.scale.set(POND_CENTER.rx * 1.02, POND_CENTER.rz * 1.02, 0.58);
  pondRim.position.y = 0.09;
  pondGroup.add(pondRim);

  // Main wooden pier jutting out from west shore with railings & glowing lantern posts!
  const buildPier = (px: number, pz: number, len: number, wid: number, yaw: number) => {
    const pg = new THREE.Group();
    pg.position.set(px, 0.24, pz);
    pg.rotation.y = yaw;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 0.18, wid), mats.darkWoodMat);
    pg.add(deck);
    // Plank slats
    const slats = Math.floor(len / 0.42);
    for (let s = 0; s < slats; s++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, wid + 0.04), new THREE.MeshStandardMaterial({ color: s % 2 === 0 ? '#4e3123' : '#40261b', roughness: 0.85 }));
      plank.position.set(-len / 2 + 0.22 + s * 0.42, 0.11, 0);
      pg.add(plank);
    }
    for (const lx of [-len / 2 + 0.25, 0, len / 2 - 0.25]) {
      for (const lz of [-wid / 2 + 0.12, wid / 2 - 0.12]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.95, 8), mats.darkWoodMat);
        post.position.set(lx, 0.22, lz);
        pg.add(post);
      }
    }
    // Side handrails
    for (const lz of [-wid / 2 + 0.12, wid / 2 - 0.12]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len - 0.4, 0.08, 0.08), mats.darkWoodMat);
      rail.position.set(0, 0.62, lz);
      pg.add(rail);
    }
    // Warm miniature lantern atop outer post
    const lGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.26, 0.22),
      new THREE.MeshStandardMaterial({ color: '#ffefc4', emissive: '#ffaa3d', emissiveIntensity: 2.2 })
    );
    lGlow.position.set(len / 2 - 0.25, 0.88, -wid / 2 + 0.12);
    pg.add(lGlow);
    addGlowSprite(pg, textures, len / 2 - 0.25, 0.88, -wid / 2 + 0.12, 2.2, 0.6);
    return pg;
  };
  pondGroup.add(buildPier(-POND_CENTER.rx + 0.75, -0.3, 3.6, 1.9, 0.12));
  pondGroup.add(buildPier(POND_CENTER.rx - 0.95, 0.8, 3.2, 1.35, Math.PI - 0.18));

  // Charming rustic low wooden shoreline fence along front/right rim (leaves west pier entry wide open!)
  const fenceWood = new THREE.MeshStandardMaterial({ color: '#4d3122', roughness: 0.86 });
  const fencePostCount = 14;
  for (let i = 0; i < fencePostCount; i++) {
    const a = -Math.PI * 0.28 + (i / (fencePostCount - 1)) * Math.PI * 1.12;
    const fx = Math.cos(a) * (POND_CENTER.rx + 0.45);
    const fz = Math.sin(a) * (POND_CENTER.rz + 0.45);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.78, 6), fenceWood);
    post.position.set(fx, 0.36, fz);
    pondGroup.add(post);
    if (i < fencePostCount - 1) {
      const aNext = -Math.PI * 0.28 + ((i + 1) / (fencePostCount - 1)) * Math.PI * 1.12;
      const nx = Math.cos(aNext) * (POND_CENTER.rx + 0.45);
      const nz = Math.sin(aNext) * (POND_CENTER.rz + 0.45);
      const span = Math.hypot(nx - fx, nz - fz);
      const yaw = Math.atan2(nx - fx, nz - fz);
      for (const ry of [0.3, 0.58]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, span), fenceWood);
        rail.position.set((fx + nx) / 2, ry, (fz + nz) / 2);
        rail.rotation.y = yaw;
        pondGroup.add(rail);
      }
    }
  }
  root.add(pondGroup);

  // Foreground frozen icy creek winding out from Frostbell Pond + Arched Stone Footbridge!
  const creekPts = [
    new THREE.Vector3(9.8, 0.035, 17.8),
    new THREE.Vector3(8.5, 0.035, 19.8),
    new THREE.Vector3(7.1, 0.035, 21.8),
    new THREE.Vector3(5.6, 0.035, 23.6),
  ];
  const creekCurve = new THREE.CatmullRomCurve3(creekPts);
  for (let i = 0; i < 10; i++) {
    const t0 = i / 10;
    const t1 = (i + 1) / 10;
    const p0 = creekCurve.getPointAt(t0);
    const p1 = creekCurve.getPointAt(t1);
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.05, p0.distanceTo(p1) + 0.35), iceMat);
    seg.position.copy(mid);
    seg.rotation.y = Math.atan2(p1.x - p0.x, p1.z - p0.z);
    root.add(seg);
  }
  // Sculpted Arched Stone Bridge spanning the frozen creek
  const creekBridge = new THREE.Group();
  creekBridge.name = 'evermore_creek_bridge';
  creekBridge.position.set(7.9, 0.0, 20.6);
  creekBridge.rotation.y = 0.96;
  const brShape = new THREE.Shape();
  brShape.moveTo(-2.35, 0);
  brShape.lineTo(-2.35, 0.45);
  brShape.quadraticCurveTo(0, 1.55, 2.35, 0.45);
  brShape.lineTo(2.35, 0);
  brShape.lineTo(1.25, 0);
  brShape.absarc(0, 0, 1.25, 0, Math.PI, false);
  brShape.closePath();
  const brGeo = new THREE.ExtrudeGeometry(brShape, { depth: 1.55, bevelEnabled: false });
  brGeo.translate(0, 0, -0.775);
  const brArch = new THREE.Mesh(brGeo, mats.stoneMat);
  brArch.castShadow = true;
  brArch.receiveShadow = true;
  creekBridge.add(brArch);
  // Curved snow-capped stone bridge parapets on both sides
  for (const sz of [-0.72, 0.72]) {
    for (let pi = -4; pi <= 4; pi++) {
      const u = pi / 4;
      const px = u * 2.15;
      const py = 0.48 + (1 - u * u) * 0.62;
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.56, 0.22), mats.stoneMat);
      block.position.set(px, py, sz);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.26), mats.snowRoofMat);
      cap.position.set(px, py + 0.31, sz);
      creekBridge.add(block, cap);
    }
  }
  // Tiny warm bridge bollard lanterns
  for (const [bx, bz] of [[-2.15, -0.72], [2.15, 0.72]]) {
    const bl = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.22, 0.16),
      new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffaa38', emissiveIntensity: 2.2 })
    );
    bl.position.set(bx, 0.94, bz);
    creekBridge.add(bl);
    addGlowSprite(creekBridge, textures, bx, 0.94, bz, 1.5, 0.45, '#ffbe58');
  }
  root.add(creekBridge);

  // 4. Ornate Victorian Octagonal Fountain Gazebo (matching center-right hero landmark!)
  const gazebo = new THREE.Group();
  gazebo.position.set(11.2, 0, 2.2);
  const gazPlinth1 = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.6, 0.28, 8), mats.stoneMat);
  gazPlinth1.position.y = 0.14;
  const gazPlinth2 = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.2, 0.26, 8), mats.stoneMat);
  gazPlinth2.position.y = 0.36;
  gazebo.add(gazPlinth1, gazPlinth2);

  // Center icy fountain basin
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 0.68, 12), mats.stoneMat);
  basin.position.y = 0.65;
  const basinIce = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.14, 12), iceMat);
  basinIce.position.y = 0.96;
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 1.2, 10), mats.brassMat);
  spout.position.y = 1.3;
  gazebo.add(basin, basinIce, spout);

  // Slender cream fluted columns + arched filigree brackets + low balustrade rails
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const nextA = ((i + 1) / 8) * Math.PI * 2;
    const cx = Math.cos(a) * 2.65;
    const cz = Math.sin(a) * 2.65;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 3.15, 8), mats.creamTrimMat);
    col.position.set(cx, 1.98, cz);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.32), mats.creamTrimMat);
    cap.position.set(cx, 3.55, cz);
    gazebo.add(col, cap);

    // Decorative top eaves arch between adjacent columns
    const mx = (cx + Math.cos(nextA) * 2.65) / 2;
    const mz = (cz + Math.sin(nextA) * 2.65) / 2;
    const archBar = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.08, 6, 12, Math.PI), mats.creamTrimMat);
    archBar.position.set(mx, 2.75, mz);
    archBar.rotation.y = Math.atan2(Math.cos(nextA) - Math.cos(a), Math.sin(nextA) - Math.sin(a)) + Math.PI / 2;
    gazebo.add(archBar);
  }
  const gazEaves = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 0.24, 8), mats.creamTrimMat);
  gazEaves.position.y = 3.65;
  // Bell-shaped ogee slate dome roof via LatheGeometry!
  const ogeePts = [
    new THREE.Vector2(3.45, 3.72),
    new THREE.Vector2(2.75, 4.35),
    new THREE.Vector2(1.9, 4.9),
    new THREE.Vector2(0.85, 5.45),
    new THREE.Vector2(0.15, 6.05),
    new THREE.Vector2(0, 6.1),
  ];
  const gazRoof = new THREE.Mesh(new THREE.LatheGeometry(ogeePts, 8), mats.roofSlateMat);
  const gazSnowPts = ogeePts.map((p) => new THREE.Vector2(Math.max(0, p.x * 0.94), p.y + 0.14));
  const gazSnow = new THREE.Mesh(new THREE.LatheGeometry(gazSnowPts, 8), mats.snowRoofMat);
  const gazFinial = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mats.brassMat);
  gazFinial.position.y = 6.38;
  // Glowing warm golden gazebo interior chandelier + dramatic soft halo!
  const gazLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 10, 10),
    new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffaa38', emissiveIntensity: 2.6 })
  );
  gazLamp.position.y = 3.05;
  gazebo.add(gazEaves, gazRoof, gazSnow, gazFinial, gazLamp);
  addGlowSprite(gazebo, textures, 0, 2.55, 0, 7.6, 0.72, '#ffbc5a');
  root.add(gazebo);

  // 5. Lush Hero Grand Christmas Tree (multi-lobed drooping boughs + catenary garlands + warm glow halos!)
  const treeGroup = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 2.4, 12), new THREE.MeshStandardMaterial({ color: '#3b2116', roughness: 0.92 }));
  trunk.position.y = 1.2;
  treeGroup.add(trunk);

  const boughPalette = ['#113025', '#153a2d', '#0f2920', '#184031', '#133529', '#1b4736', '#14372a', '#1d4c3b'];
  const treeTiers = [
    { y: 2.15, r: 3.75, h: 2.65, lobes: 14 },
    { y: 3.55, r: 3.3, h: 2.45, lobes: 13 },
    { y: 4.9, r: 2.85, h: 2.35, lobes: 12 },
    { y: 6.2, r: 2.4, h: 2.2, lobes: 11 },
    { y: 7.45, r: 1.92, h: 2.0, lobes: 10 },
    { y: 8.6, r: 1.48, h: 1.85, lobes: 9 },
    { y: 9.65, r: 1.04, h: 1.65, lobes: 8 },
    { y: 10.6, r: 0.65, h: 1.4, lobes: 7 },
  ];

  const garlandMat = new THREE.MeshStandardMaterial({
    color: '#ffd573',
    emissive: new THREE.Color('#d88f28'),
    emissiveIntensity: 0.95,
    metalness: 0.65,
    roughness: 0.25,
  });

  treeTiers.forEach((tier, idx) => {
    const geo = createScallopedPineTierGeo(tier.r, tier.h, tier.lobes);
    const tierMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: boughPalette[idx], roughness: 0.88 }));
    tierMesh.position.y = tier.y;
    tierMesh.rotation.y = idx * 0.52;
    tierMesh.castShadow = true;
    treeGroup.add(tierMesh);

    // Subtle frosted snow dusting resting lightly along upper tips of boughs
    if (idx % 2 === 0 || idx >= 5) {
      const dustGeo = createScallopedPineTierGeo(tier.r * 0.82, tier.h * 0.35, tier.lobes);
      const dust = new THREE.Mesh(dustGeo, mats.snowRoofMat);
      dust.position.y = tier.y + tier.h * 0.22;
      dust.rotation.y = idx * 0.52 + 0.04;
      treeGroup.add(dust);
    }

    // Draped catenary golden garland curving naturally around each evergreen tier!
    const gPts: THREE.Vector3[] = [];
    const gSegs = 28;
    const swags = Math.max(4, Math.round(tier.r * 1.9));
    for (let s = 0; s < gSegs; s++) {
      const a = (s / gSegs) * Math.PI * 2 + idx * 0.3;
      const dip = Math.abs(Math.sin(a * swags * 0.5)) * 0.36;
      const rr = tier.r * (0.86 + dip * 0.14);
      gPts.push(new THREE.Vector3(Math.cos(a) * rr, tier.y - tier.h * 0.18 - dip, Math.sin(a) * rr));
    }
    const gCurve = new THREE.CatmullRomCurve3(gPts, true);
    treeGroup.add(new THREE.Mesh(new THREE.TubeGeometry(gCurve, 44, 0.055, 5, true), garlandMat));

    // Warm sparkling fairy lights + ruby & antique gold glass ornaments
    const ornamentCount = Math.max(6, Math.round(tier.r * 6));
    for (let b = 0; b < ornamentCount; b++) {
      const ang = (b / ornamentCount) * Math.PI * 2 + idx * 0.72;
      const rad = tier.r * 0.86;
      const oy = tier.y - tier.h * 0.24 + (b % 3) * 0.24;
      const isWarmLight = b % 2 === 0;
      const mat = isWarmLight
        ? new THREE.MeshStandardMaterial({
            color: '#fff2bd',
            emissive: new THREE.Color('#ffbd52'),
            emissiveIntensity: 2.35,
            roughness: 0.18,
          })
        : new THREE.MeshStandardMaterial({
            color: b % 4 === 1 ? '#99182b' : '#dfaf54',
            metalness: 0.84,
            roughness: 0.16,
          });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(isWarmLight ? 0.11 : 0.155, 8, 8), mat);
      bulb.position.set(Math.cos(ang) * rad, oy, Math.sin(ang) * rad);
      treeGroup.add(bulb);
      if (isWarmLight) {
        treeLights.push(bulb);
        if (b % 4 === 0 && idx % 2 === 0) {
          addGlowSprite(treeGroup, textures, bulb.position.x * 1.06, oy, bulb.position.z * 1.06, 1.45, 0.52, '#ffcf70');
        }
      }
    }
  });

  // Plush Burgundy Velvet Ribbon Bows tied around the Grand Christmas Tree (matching close-up reference!)
  const treeBowMat = new THREE.MeshStandardMaterial({ color: '#8f1829', roughness: 0.55, metalness: 0.08 });
  [1, 3, 5].forEach((tierIdx) => {
    const tier = treeTiers[tierIdx];
    const bowCount = tierIdx === 5 ? 4 : tierIdx === 3 ? 5 : 6;
    for (let bi = 0; bi < bowCount; bi++) {
      const ang = (bi / bowCount) * Math.PI * 2 + tierIdx * 0.65;
      const rad = tier.r * 0.89;
      const bg = new THREE.Group();
      bg.position.set(Math.cos(ang) * rad, tier.y - tier.h * 0.16, Math.sin(ang) * rad);
      bg.rotation.y = -ang + Math.PI / 2;
      for (const s of [-1, 1]) {
        const lp = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.048, 6, 12), treeBowMat);
        lp.position.set(s * 0.14, 0.02, 0.04);
        lp.rotation.y = s * 0.35;
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.03), treeBowMat);
        tail.position.set(s * 0.1, -0.2, 0.03);
        tail.rotation.z = s * 0.25;
        bg.add(lp, tail);
      }
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), treeBowMat);
      knot.position.z = 0.06;
      bg.add(knot);
      treeGroup.add(bg);
    }
  });

  // Soft warm ambient halo wrapping the entire heart of the Grand Christmas Tree!
  addGlowSprite(treeGroup, textures, 0, 5.4, 0, 10.5, 0.36, '#ffb84d');

  // Radiant golden 8-point star topper with shimmering halo
  const starGroup = new THREE.Group();
  starGroup.position.y = 11.75;
  const starMat = new THREE.MeshStandardMaterial({
    color: '#fff8d6',
    emissive: new THREE.Color('#ffbf48'),
    emissiveIntensity: 2.8,
    roughness: 0.12,
    metalness: 0.65,
  });
  for (let i = 0; i < 4; i++) {
    const spike = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), starMat);
    spike.scale.set(0.28, 1.55, 0.28);
    spike.rotation.z = (i * Math.PI) / 4;
    starGroup.add(spike);
  }
  addGlowSprite(starGroup, textures, 0, 0, 0, 4.2, 0.85, '#ffe082');
  treeGroup.add(starGroup);

  // Stacked wrapped presents nested beneath the Grand Tree
  const giftSpecs = [
    { x: 1.55, z: 1.15, w: 0.85, h: 0.68, d: 0.8, c: '#7a1929' },
    { x: -1.45, z: 1.25, w: 0.96, h: 0.72, d: 0.78, c: '#173e33' },
    { x: 0.25, z: 1.95, w: 0.76, h: 0.56, d: 0.72, c: '#e5d4b6' },
    { x: -1.8, z: -0.68, w: 0.82, h: 0.84, d: 0.82, c: '#8b2f26' },
    { x: 1.72, z: -0.82, w: 0.76, h: 0.58, d: 0.94, c: '#21453c' },
    { x: -0.5, z: -1.78, w: 0.88, h: 0.66, d: 0.74, c: '#6d1b29' },
    { x: 0.95, z: 1.72, w: 0.52, h: 0.44, d: 0.52, c: '#b8853a' },
    { x: -0.85, z: 1.78, w: 0.6, h: 0.48, d: 0.58, c: '#7a1929' },
  ];
  for (const gs of giftSpecs) {
    const bx = new THREE.Mesh(new THREE.BoxGeometry(gs.w, gs.h, gs.d), new THREE.MeshStandardMaterial({ color: gs.c, roughness: 0.6 }));
    bx.position.set(gs.x, gs.h / 2 + 0.04, gs.z);
    bx.rotation.y = (gs.x * 1.1 + gs.z) * 0.4;
    bx.add(new THREE.Mesh(new THREE.BoxGeometry(gs.w + 0.03, gs.h + 0.03, 0.12), mats.brassMat));
    bx.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, gs.h + 0.03, gs.d + 0.03), mats.brassMat));
    treeGroup.add(bx);
  }
  root.add(treeGroup);

  // 6. Build all hero landmarks & Victorian Alpine townhouses
  for (const b of BUILDINGS) {
    const g = buildBuildingMesh(b, textures, mats, fireFlames, chimneyPositions, livingRefs, animatedRefs);
    root.add(g);
  }

  // Charming Elves inside Secret Post Office and Santa's Workshop
  const postElf = createElfNPC('#183b32');
  postElf.position.set(-16.1, 0, -9.8);
  postElf.rotation.y = -Math.PI / 2;
  root.add(postElf);

  const workshopElf1 = createElfNPC('#681d2a');
  workshopElf1.position.set(0.3, 0, -18.7);
  workshopElf1.rotation.y = Math.PI;
  const workshopElf2 = createElfNPC('#183b32');
  workshopElf2.position.set(3.2, 0, -18.5);
  workshopElf2.rotation.y = Math.PI;
  workshopElves.push(workshopElf1, workshopElf2);
  root.add(workshopElf1, workshopElf2);

  // Cleared sleigh landing area with subtle golden lantern markers & shrinking present stack!
  const landingPad = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.0, 28),
    new THREE.MeshBasicMaterial({ color: '#d4ae66', transparent: true, opacity: 0.32, side: THREE.DoubleSide })
  );
  landingPad.rotation.x = -Math.PI / 2;
  landingPad.position.set(SANTA_LANDING_POS.x, 0.04, SANTA_LANDING_POS.z);
  root.add(landingPad);
  const stackColors = ['#7c202e', '#183b32', '#c99d5a', '#263850', '#8d3b32'];
  stackColors.forEach((col, i) => {
    const pb = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.46, 0.55),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 })
    );
    const colIdx = i % 3;
    const rowIdx = Math.floor(i / 3);
    pb.position.set(3.6 + colIdx * 0.62, 0.23 + rowIdx * 0.46, -13.0 + (colIdx % 2) * 0.15);
    pb.rotation.y = (i - 2) * 0.18;
    presentStack.push(pb);
    root.add(pb);
  });

  // Charming Victorian sculpted brass Square Bell beside the Fountain Gazebo
  const bellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.28, 10), mats.stoneMat);
  bellBase.position.set(11.2, 0.14, 4.2);
  const bellPost = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 2.55, 10), mats.darkWoodMat);
  bellPost.position.set(11.2, 1.4, 4.2);
  const bellFinial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), mats.brassMat);
  bellFinial.position.set(11.2, 2.74, 4.2);
  const bellArm = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.13, 0.13), mats.darkWoodMat);
  bellArm.position.set(11.2, 2.5, 4.2);
  const bellBrace = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.08), mats.ironMat);
  bellBrace.position.set(10.95, 2.26, 4.2);
  bellBrace.rotation.z = -0.78;
  bellPivot.position.set(11.2, 2.42, 4.2);
  const bellProfile = [
    new THREE.Vector2(0.0, 0.02),
    new THREE.Vector2(0.08, 0.0),
    new THREE.Vector2(0.13, -0.08),
    new THREE.Vector2(0.16, -0.22),
    new THREE.Vector2(0.22, -0.34),
    new THREE.Vector2(0.32, -0.43),
    new THREE.Vector2(0.3, -0.45),
    new THREE.Vector2(0.26, -0.42),
  ];
  const bellMesh = new THREE.Mesh(new THREE.LatheGeometry(bellProfile, 18), mats.brassMat);
  const bellYoke = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.14), mats.ironMat);
  bellYoke.position.y = -0.01;
  const bellBand = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.018, 6, 18), mats.brassMat);
  bellBand.rotation.x = Math.PI / 2;
  bellBand.position.y = -0.33;
  const bellClapper = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), mats.ironMat);
  bellClapper.position.y = -0.46;
  const pullRope = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.92, 6),
    new THREE.MeshStandardMaterial({ color: '#7c1f2e', roughness: 0.9 })
  );
  pullRope.position.set(0.14, -0.76, 0);
  const ropeTassel = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 8), mats.brassMat);
  ropeTassel.position.set(0.14, -1.24, 0);
  bellPivot.add(bellMesh, bellYoke, bellBand, bellClapper, pullRope, ropeTassel);
  root.add(bellBase, bellPost, bellFinial, bellArm, bellBrace, bellPivot);

  // 7. Detailed Festive Market Stalls (scalloped striped awnings, hanging warm bulbs, wreaths & goods!)
  const stallPositions = [
    { x: -5.8, z: 7.4, ry: 0.36, green: false },
    { x: 5.8, z: 7.2, ry: -0.35, green: true },
    { x: 5.8, z: -5.6, ry: 0.55, green: false },
  ];
  for (const sp of stallPositions) {
    const stall = new THREE.Group();
    stall.position.set(sp.x, 0, sp.z);
    stall.rotation.y = sp.ry;
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.05, 1.55), mats.darkWoodMat);
    base.position.y = 0.52;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.12, 1.75), mats.creamTrimMat);
    counter.position.y = 1.08;
    stall.add(base, counter);

    for (const px of [-1.22, 1.22]) {
      for (const pz of [-0.66, 0.66]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.38, 0.13), mats.darkWoodMat);
        p.position.set(px, 1.19, pz);
        stall.add(p);
      }
    }

    const awTex = sp.green ? textures.awningGreen : textures.awningRed;
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 0.14, 2.25),
      new THREE.MeshStandardMaterial({ color: '#ffffff', map: awTex, roughness: 0.8 })
    );
    awning.position.set(0, 2.36, 0.1);
    awning.rotation.x = 0.28;
    const snowCap = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.14, 1.9), mats.snowRoofMat);
    snowCap.position.set(0, 2.48, 0.05);
    snowCap.rotation.x = 0.28;
    stall.add(awning, snowCap);

    // Crafted festive market goods: mini pine wreath, pastry tray, cocoa mugs, ribboned parcels & glowing candles!
    const miniWreathStand = createWreath(mats, 0.18);
    miniWreathStand.position.set(-0.98, 1.38, 0.08);
    miniWreathStand.rotation.y = 0.25;
    stall.add(miniWreathStand);

    const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.04, 14), mats.brassMat);
    tray.position.set(-0.46, 1.16, 0.12);
    stall.add(tray);
    for (let pi = 0; pi < 3; pi++) {
      const bun = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 8, 6),
        new THREE.MeshStandardMaterial({ color: pi === 1 ? '#e8c499' : '#b86b35', roughness: 0.72 })
      );
      bun.scale.set(1, 0.65, 1);
      const ang = (pi / 3) * Math.PI * 2;
      bun.position.set(-0.46 + Math.cos(ang) * 0.1, 1.22, 0.12 + Math.sin(ang) * 0.1);
      stall.add(bun);
    }

    // Two cozy ceramic cocoa mugs on the counter
    for (const [mx, mz, col] of [
      [0.06, 0.22, '#7c1f2e'],
      [0.24, 0.04, '#1b473a'],
    ] as Array<[number, number, string]>) {
      const mug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.055, 0.14, 10),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.38 })
      );
      mug.position.set(mx, 1.21, mz);
      const foam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.025, 10),
        new THREE.MeshStandardMaterial({ color: '#f4ece0', roughness: 0.85 })
      );
      foam.position.set(mx, 1.28, mz);
      stall.add(mug, foam);
    }

    // Wrapped ribboned gift parcel pair
    const parcelA = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.22, 0.28),
      new THREE.MeshStandardMaterial({ color: sp.green ? '#7f2230' : '#1f4b3c', roughness: 0.68 })
    );
    parcelA.position.set(0.6, 1.25, 0.06);
    parcelA.rotation.y = 0.22;
    const ribA = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.23, 0.05), mats.brassMat);
    ribA.position.copy(parcelA.position);
    ribA.rotation.y = 0.22;
    const parcelB = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.16, 0.24),
      new THREE.MeshStandardMaterial({ color: '#efe0c2', roughness: 0.65 })
    );
    parcelB.position.set(0.58, 1.44, 0.05);
    parcelB.rotation.y = -0.18;
    stall.add(parcelA, ribA, parcelB);

    // Warm pillar candle pair at right corner
    for (const [cx, ch] of [
      [0.98, 0.2],
      [1.1, 0.14],
    ]) {
      const wax = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.048, ch, 8),
        new THREE.MeshStandardMaterial({ color: '#f4e3c4', roughness: 0.6 })
      );
      wax.position.set(cx, 1.14 + ch / 2, 0.22);
      const fl = new THREE.Mesh(
        new THREE.ConeGeometry(0.02, 0.06, 6),
        new THREE.MeshStandardMaterial({ color: '#fff3ba', emissive: '#ff9d2e', emissiveIntensity: 3.0 })
      );
      fl.position.set(cx, 1.14 + ch + 0.03, 0.22);
      stall.add(wax, fl);
    }

    // String of warm bulbs under front awning edge + soft golden halo
    for (const bx of [-0.95, -0.32, 0.32, 0.95]) {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 6, 6),
        new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffaa3d', emissiveIntensity: 2.3 })
      );
      bulb.position.set(bx, 2.02, 0.72);
      stall.add(bulb);
    }
    addGlowSprite(stall, textures, 0, 1.75, 0.65, 3.8, 0.52, '#ffbe62');

    const w = createWreath(mats, 0.28);
    w.position.set(0, 0.58, 0.8);
    stall.add(w);
    root.add(stall);
  }

  // 8. Wish Machine & Mystery Gift Machine (antique Victorian mahogany & brass)
  const makeMachine = (x: number, z: number, ry: number, bodyColor: string, globeTop: boolean) => {
    const m = new THREE.Group();
    m.position.set(x, 0, z);
    m.rotation.y = ry;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.78, 0.8), new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.4, metalness: 0.2 }));
    cab.position.y = 0.89;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.68, 0.12), new THREE.MeshStandardMaterial({ color: '#ffe8ae', emissive: '#ef9c36', emissiveIntensity: 1.1, roughness: 0.16 }));
    glass.position.set(0, 1.18, -0.38);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.24, 16), mats.brassMat);
    crown.position.y = 1.9;
    const crank = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 6, 12), mats.brassMat);
    crank.position.set(0.52, 1.0, -0.05);
    crank.rotation.y = Math.PI / 2;
    m.add(cab, glass, crown, crank);
    addGlowSprite(m, textures, 0, 1.2, -0.45, 1.9, 0.45, '#ffbe62');
    if (globeTop) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 10), new THREE.MeshStandardMaterial({ color: '#d8ecfa', transparent: true, opacity: 0.6, roughness: 0.06 }));
      cap.position.y = 2.22;
      m.add(cap);
    }
    return m;
  };
  root.add(makeMachine(-5.5, 9.6, -0.25, '#5a1622', true));
  root.add(makeMachine(5.5, 9.3, 0.25, '#183f35', false));

  // 9. Continuous Roman Arched Stone Viaduct + Detailed Burgundy Steam Train!
  const trackCurve = new THREE.CatmullRomCurve3(
    TRAIN_WAYPOINTS.map((p) => new THREE.Vector3(p.x, p.y, p.z)),
    true,
    'catmullrom',
    0.5
  );
  root.add(buildArchedViaduct(trackCurve, mats));

  // Central Station stone & timber boarding platform
  const platform = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.65, 9.6), mats.stoneMat);
  platform.position.set(22.9, 0.325, -9.0);
  const platTop = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.14, 9.7), mats.snowRoofMat);
  platTop.position.set(22.9, 0.66, -9.0);
  root.add(platform, platTop);
  const stationPlatform = dressCentralStationPlatform(root, textures, mats);

  // Luxury Victorian European Christmas Steam Locomotive + 3 Detailed Furnished Carriages
  const trainGroup = new THREE.Group();
  const loco = new THREE.Group();
  const trainGreen = new THREE.MeshStandardMaterial({ color: '#163d31', roughness: 0.36, metalness: 0.25 });
  const trainBurgundy = new THREE.MeshStandardMaterial({ color: '#6b1925', roughness: 0.38, metalness: 0.24 });
  const trainDark = new THREE.MeshStandardMaterial({ color: '#17191f', roughness: 0.44, metalness: 0.64 });
  const trainWood = new THREE.MeshStandardMaterial({ color: '#4c2c1b', roughness: 0.62, metalness: 0.08 });
  const trainGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#ffe8b8',
    transparent: true,
    opacity: 0.22,
    roughness: 0.08,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });

  // Boiler barrel in deep Victorian forest green with gleaming brass bands, steam dome, sand dome & bell
  const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.78, 3.05, 22), trainGreen);
  boiler.rotation.x = Math.PI / 2;
  boiler.position.set(0, 1.38, -0.78);
  const smokebox = new THREE.Mesh(new THREE.CylinderGeometry(0.79, 0.79, 0.85, 22), trainDark);
  smokebox.rotation.x = Math.PI / 2;
  smokebox.position.set(0, 1.38, -2.02);
  const boilerSnow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.68, 2.25, 12, 1, false, Math.PI * 0.15, Math.PI * 0.7),
    mats.snowRoofMat
  );
  boilerSnow.rotation.x = Math.PI / 2;
  boilerSnow.rotation.z = -Math.PI / 2;
  boilerSnow.position.set(0, 1.54, -0.58);
  loco.add(smokebox, boilerSnow);
  for (const bz of [-1.62, -0.82, -0.05]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.79, 0.055, 8, 24), mats.brassMat);
    band.position.set(0, 1.38, bz);
    loco.add(band);
  }
  const steamDome = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.45, 14), mats.brassMat);
  steamDome.position.set(0, 2.15, -0.68);
  const steamCap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mats.brassMat);
  steamCap.position.set(0, 2.36, -0.68);
  const sandDome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), trainGreen);
  sandDome.position.set(0, 2.12, -1.28);
  const locoBell = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.22, 10), mats.brassMat);
  locoBell.position.set(0, 2.28, -0.15);
  loco.add(steamCap, sandDome, locoBell);

  // Ornate running boards + brass handrails along both sides
  for (const sx of [-0.94, 0.94]) {
    const walkBoard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 2.9), trainDark);
    walkBoard.position.set(sx, 0.98, -0.82);
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.7, 6), mats.brassMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(sx * 0.92, 1.56, -0.78);
    const snowEdge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 2.6), mats.snowRoofMat);
    snowEdge.position.set(sx, 1.04, -0.82);
    loco.add(walkBoard, rail, snowEdge);
  }

  // Royal burgundy engineer cab with wood window frames, curved eaves & contoured snow cap
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.02, 2.36, 1.98), trainBurgundy);
  cab.position.set(0, 1.72, 1.32);
  const cabTrim = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.08, 2.04), mats.brassMat);
  cabTrim.position.set(0, 1.38, 1.32);
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.16, 2.42), trainDark);
  cabRoof.position.set(0, 2.95, 1.32);
  const cabCrown = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 2.36, 16, 1, false, Math.PI * 0.15, Math.PI * 0.7), trainDark);
  cabCrown.rotation.x = Math.PI / 2;
  cabCrown.rotation.z = -Math.PI / 2;
  cabCrown.scale.set(0.24, 1, 1);
  cabCrown.position.set(0, 2.92, 1.32);
  const cabSnow = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.12, 2.2), mats.snowRoofMat);
  cabSnow.position.set(0, 3.09, 1.32);
  loco.add(cabTrim, cabCrown);
  for (const sx of [-1.02, 1.02]) {
    const cw = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.82), mats.windowMat);
    cw.position.set(sx, 2.08, 1.32);
    cw.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 1.04), mats.brassMat);
    frame.position.set(sx * 0.99, 2.08, 1.32);
    loco.add(frame, cw);
  }

  // Tall flared Victorian smokestack + spoked brass wheels + coupling rods + cowcatcher
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.21, 1.28, 16), trainDark);
  stack.position.set(0, 2.52, -1.96);
  const stackRim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.06, 8, 18), mats.brassMat);
  stackRim.rotation.x = Math.PI / 2;
  stackRim.position.set(0, 3.14, -1.96);
  const cowCatcher = new THREE.Mesh(new THREE.ConeGeometry(0.96, 0.88, 5), trainBurgundy);
  cowCatcher.rotation.x = -Math.PI / 2;
  cowCatcher.rotation.z = Math.PI / 4;
  cowCatcher.scale.set(1.06, 1, 0.56);
  cowCatcher.position.set(0, 0.45, -2.62);

  const headlampBody = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.24, 14), mats.brassMat);
  headlampBody.rotation.x = Math.PI / 2;
  headlampBody.position.set(0, 1.62, -2.44);
  const headlamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 10, 10),
    new THREE.MeshStandardMaterial({ color: '#fff5ce', emissive: '#ffbf50', emissiveIntensity: 3.1 })
  );
  headlamp.position.set(0, 1.62, -2.54);
  loco.add(headlampBody);
  addGlowSprite(loco, textures, 0, 1.62, -2.65, 3.8, 0.86, '#ffd47e');

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.48, 4.75), trainDark);
  chassis.position.set(0, 0.52, -0.05);
  for (const sx of [-0.94, 0.94]) {
    // Cylinder piston housing
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 12), trainGreen);
    cyl.rotation.x = Math.PI / 2;
    cyl.position.set(sx * 0.96, 0.52, -1.92);
    loco.add(cyl);
    // Spoked driving wheels + brass hubs
    for (const wz of [-1.25, -0.15, 0.95, 1.85]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.14, 18), trainBurgundy);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx, 0.44, wz);
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.04, 6, 18), mats.brassMat);
      tire.rotation.y = Math.PI / 2;
      tire.position.set(sx + (sx > 0 ? 0.06 : -0.06), 0.44, wz);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.18, 10), mats.brassMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(sx, 0.44, wz);
      loco.add(wheel, tire, hub);
    }
    // Horizontal brass coupling rod tying the drive wheels together
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 2.35), mats.brassMat);
    rod.position.set(sx + (sx > 0 ? 0.1 : -0.1), 0.38, -0.15);
    loco.add(rod);
  }
  loco.add(boiler, steamDome, cab, cabRoof, cabSnow, stack, stackRim, cowCatcher, headlamp, chassis);

  // Billowing curved steam plume sprites trailing straight out of the smokestack!
  const trainSteamPuffs: THREE.Sprite[] = [];
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.snowflakeSprite,
        color: '#dde6f5',
        transparent: true,
        opacity: 0.55 - i * 0.08,
        depthWrite: false,
      })
    );
    sp.position.set(0, 3.6 + i * 0.55, -1.86 + i * 1.15);
    const sc = 1.15 + i * 0.78;
    sp.scale.set(sc, sc * 0.85, 1);
    trainSteamPuffs.push(sp);
    loco.add(sp);
  }
  trainGroup.add(loco);

  const carriageSeatAnchors: TrainSeatAnchor[] = [];
  const makeCarriage = (
    carIdx: number,
    zOffset: number,
    variant: 'standard' | 'observation' | 'festive'
  ) => {
    const car = new THREE.Group();
    car.position.z = zOffset;
    const bodyColor = variant === 'observation' ? '#163d31' : variant === 'festive' ? '#661a26' : '#731b26';
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.38, metalness: 0.24 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.32, 4.1), trainDark);
    floor.position.y = 0.54;
    // Patterned interior carpet runner
    const runner = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 3.85),
      new THREE.MeshStandardMaterial({ map: textures.hearthRug, roughness: 0.9 })
    );
    runner.rotation.x = -Math.PI / 2;
    runner.position.y = 0.715;
    // Twin bogie wheelsets + buffers + flexible gangway bellows
    for (const bx of [-0.94, 0.94]) {
      for (const wz of [-1.35, -0.82, 0.82, 1.35]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 14), trainDark);
        w.rotation.z = Math.PI / 2;
        w.position.set(bx, 0.32, wz);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 8), mats.brassMat);
        hub.rotation.z = Math.PI / 2;
        hub.position.set(bx, 0.32, wz);
        car.add(w, hub);
      }
    }
    const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.76, 4.1), bodyMat);
    lowerWall.position.y = 1.05;
    const wainscot = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.66, 3.92), trainWood);
    wainscot.position.y = 1.04;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.075, 4.14), mats.brassMat);
    stripe.position.y = 1.41;
    const eaveBand = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.06, 4.14), mats.brassMat);
    eaveBand.position.y = 2.46;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.2, 4.28), trainDark);
    roof.position.y = 2.58;
    const clerestory = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.22, 3.7), bodyMat);
    clerestory.position.y = 2.78;
    const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.12, 4.02), mats.snowRoofMat);
    roofSnow.position.y = 2.74;
    const crestSnow = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.1, 3.5), mats.snowRoofMat);
    crestSnow.position.y = 2.92;
    // End walls & gangway bellows linking carriages seamlessly
    for (const ez of [-2.01, 2.01]) {
      const endWall = new THREE.Mesh(new THREE.BoxGeometry(2.02, 1.85, 0.1), bodyMat);
      endWall.position.set(0, 1.62, ez);
      const endDoor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.55, 0.13), trainWood);
      endDoor.position.set(0, 1.52, ez);
      car.add(endWall, endDoor);
    }
    const coupling = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.42, 0.56), trainDark);
    coupling.position.set(0, 1.42, -2.28);

    // Clear panoramic glass windows framed with dark walnut & brass mullions
    for (const sx of [-0.99, 0.99]) {
      const posts = variant === 'observation' ? [-1.85, -0.62, 0.62, 1.85] : [-1.85, -1.0, 0, 1.0, 1.85];
      for (const pz of posts) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.12, 0.14), mats.brassMat);
        pillar.position.set(sx, 1.94, pz);
        car.add(pillar);
      }
      const glassBand = new THREE.Mesh(new THREE.PlaneGeometry(3.82, 0.98), trainGlassMat);
      glassBand.position.set(sx, 1.94, 0);
      glassBand.rotation.y = Math.PI / 2;
      car.add(glassBand);
      // Warm interior brass luggage rack + wall sconces
      const rack = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 3.3, 6), mats.brassMat);
      rack.rotation.x = Math.PI / 2;
      rack.position.set(sx * 0.74, 2.22, 0);
      car.add(rack);
      for (const lz of [-0.9, 0.9]) {
        const sconce = new THREE.Mesh(
          new THREE.SphereGeometry(0.065, 8, 8),
          new THREE.MeshStandardMaterial({ color: '#fff1c9', emissive: '#ffaa38', emissiveIntensity: 2.2 })
        );
        sconce.position.set(sx * 0.85, 2.08, lz);
        car.add(sconce);
      }
    }

    // 4 Individual upholstered window-side armchairs + side tables + tiny festive accessories
    const seatColor = variant === 'observation' ? '#235243' : variant === 'festive' ? '#7a1f2d' : '#5e1a27';
    const seatMat = new THREE.MeshStandardMaterial({ color: seatColor, roughness: 0.74 });
    const carLabel = variant === 'observation' ? 'Observation' : variant === 'festive' ? 'Dining' : 'Parlour';
    const windowSeats: Array<{ x: number; z: number; label: string; side: -1 | 1 }> = [
      { x: -0.62, z: -0.95, label: `${carLabel} · Front Left Window`, side: -1 },
      { x: 0.62, z: -0.95, label: `${carLabel} · Front Right Window`, side: 1 },
      { x: -0.62, z: 0.95, label: `${carLabel} · Rear Left Window`, side: -1 },
      { x: 0.62, z: 0.95, label: `${carLabel} · Rear Right Window`, side: 1 },
    ];
    windowSeats.forEach((ws, seatIdx) => {
      const chair = new THREE.Group();
      chair.position.set(ws.x, 0.7, ws.z);
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.56), seatMat);
      cushion.position.y = 0.28;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.54, 0.12), seatMat);
      back.position.set(0, 0.58, seatIdx < 2 ? -0.22 : 0.22);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.5), trainWood);
      arm.position.set(ws.side * -0.26, 0.42, 0);
      chair.add(cushion, back, arm);
      car.add(chair);

      // Register real moving window-side seat anchor parented straight to this carriage!
      const sAnchor = new THREE.Object3D();
      sAnchor.position.set(ws.x, 1.56, ws.z);
      car.add(sAnchor);
      carriageSeatAnchors.push({
        id: `train_c${carIdx}_s${seatIdx}`,
        carriageIndex: carIdx,
        label: ws.label,
        anchor: sAnchor,
        // Face smoothly outward through the adjacent panoramic window
        lookYawLocal: ws.side < 0 ? Math.PI * 0.44 : -Math.PI * 0.44,
      });
    });

    // Small brass-rimmed walnut café tables between front & rear window seats + steaming mug
    for (const tx of [-0.66, 0.66]) {
      const tbl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.52), trainWood);
      tbl.position.set(tx, 1.14, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.42, 8), mats.brassMat);
      leg.position.set(tx, 0.91, 0);
      const mug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.04, 0.09, 8),
        new THREE.MeshStandardMaterial({ color: '#f2e8d5', roughness: 0.4 })
      );
      mug.position.set(tx, 1.21, 0.06);
      car.add(tbl, leg, mug);
    }

    // Overhead vintage leather trunk on luggage rack
    const luggage = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.22, 0.48),
      new THREE.MeshStandardMaterial({ color: '#6b3e24', roughness: 0.72 })
    );
    luggage.position.set(-0.68, 2.34, -0.92);
    const trunkStrap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.06), mats.brassMat);
    trunkStrap.position.set(-0.68, 2.34, -0.92);

    if (variant === 'festive') {
      const carGar = makeGarlandSwag(1.55, 0.14, mats, 4);
      carGar.position.set(0, 2.36, -1.78);
      car.add(carGar);
      const miniGift = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.18, 0.22),
        new THREE.MeshStandardMaterial({ color: '#183b32', roughness: 0.55 })
      );
      miniGift.position.set(0.66, 1.25, -0.06);
      car.add(miniGift);
    }
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#ffe5a3', emissive: '#ffaa38', emissiveIntensity: 2.3 })
    );
    lamp.position.set(0, 2.34, 0);
    // Sliding passenger doors (animate open at station stops!)
    const doorMat = new THREE.MeshStandardMaterial({ color: '#5c1724', roughness: 0.46, metalness: 0.25 });
    const dLeft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.38, 0.54), doorMat);
    dLeft.position.set(-1.0, 1.62, -0.27);
    const dRight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.38, 0.54), doorMat);
    dRight.position.set(-1.0, 1.62, 0.27);
    trainDoors.push({ left: dLeft, right: dRight });
    car.add(
      floor,
      runner,
      lowerWall,
      wainscot,
      stripe,
      eaveBand,
      roof,
      clerestory,
      roofSnow,
      crestSnow,
      coupling,
      luggage,
      trunkStrap,
      lamp,
      dLeft,
      dRight
    );
    addGlowSprite(car, textures, 0, 1.85, 0, 4.6, 0.34, '#ffbe62');
    return car;
  };
  // Articulated 3-carriage Alpine Express — each car tracks the arc-length spline independently!
  const totalTrainArcLen = getTrainArcLength(TRAIN_WAYPOINTS);
  const carriageSpecs: Array<{ offsetMeters: number; variant: 'standard' | 'observation' | 'festive' }> = [
    { offsetMeters: 5.05, variant: 'standard' },
    { offsetMeters: 9.65, variant: 'observation' },
    { offsetMeters: 14.25, variant: 'festive' },
  ];
  const carriageEntries: Array<{ group: THREE.Group; offsetMeters: number }> = [];
  const carriageGroups: THREE.Group[] = [];
  const carriageAnchors: THREE.Object3D[] = [];
  carriageSpecs.forEach((spec, cIdx) => {
    const car = makeCarriage(cIdx, 0, spec.variant);
    const firstSeat = carriageSeatAnchors.find((s) => s.carriageIndex === cIdx);
    carriageAnchors.push(firstSeat ? firstSeat.anchor : car);
    carriageGroups.push(car);
    carriageEntries.push({ group: car, offsetMeters: spec.offsetMeters });
    root.add(car);
  });
  const carriageRideAnchor = carriageAnchors[0];
  root.add(trainGroup);

  // Place 3 iconic crimson Victorian Royal Post pillar boxes around the village
  for (const pbDef of POSTBOX_LOCATIONS) {
    const pbMesh = buildVictorianPostbox(mats);
    pbMesh.position.set(pbDef.x, 0, pbDef.z);
    pbMesh.rotation.y = pbDef.yaw;
    root.add(pbMesh);
  }

  // 10. Jagged Sculpted Alpine Mountain Ridge + Backlit Twilight Clouds framing the rear arc!
  root.add(buildAlpineMountains());
  const cloudSpecs: Array<[number, number, number, number, number, number]> = [
    [-22, 23, -32, 28, 12, 0.42],
    [-4, 28, -35, 34, 14, 0.38],
    [14, 25, -33, 30, 13, 0.4],
    [26, 20, -29, 24, 10, 0.32],
    [-30, 18, -26, 22, 10, 0.28],
  ];
  for (const [cx, cy, cz, cw, ch, op] of cloudSpecs) {
    const cl = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.cloudSoft,
        color: '#b8cde8',
        transparent: true,
        opacity: op,
        depthWrite: false,
      })
    );
    cl.position.set(cx, cy, cz);
    cl.scale.set(cw, ch, 1);
    animatedRefs.alpineClouds.push(cl);
    root.add(cl);
  }

  // Iconic Far-Left Hilltop Snowy Wooden Windmill (safely above viaduct & inside glass dome!)
  const windmill = new THREE.Group();
  windmill.name = 'evermore_hilltop_windmill';
  windmill.position.set(-25.8, 8.2, -23.0);
  windmill.rotation.y = 0.68;
  const wmKnoll = new THREE.Mesh(new THREE.ConeGeometry(4.2, 3.6, 10), mats.snowMat);
  wmKnoll.position.y = -1.6;
  const wmTower = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.85, 5.2, 8), mats.stoneMat);
  wmTower.position.y = 2.6;
  const wmBand = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.26, 0.32, 8), mats.darkWoodMat);
  wmBand.position.y = 4.6;
  const wmCap = new THREE.Mesh(new THREE.ConeGeometry(1.48, 2.0, 8), mats.roofSlateMat);
  wmCap.position.y = 6.0;
  const wmCapSnow = new THREE.Mesh(new THREE.ConeGeometry(1.32, 1.05, 8), mats.snowRoofMat);
  wmCapSnow.position.y = 6.6;
  const wmWin = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.85), mats.windowMat);
  wmWin.position.set(0, 2.8, 1.54);
  const wmWinTop = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.62), mats.windowArchedMat);
  wmWinTop.position.set(0, 4.15, 1.32);
  addGlowSprite(windmill, textures, 0, 3.2, 1.85, 2.6, 0.38, '#ffbe58');
  const sailPivot = new THREE.Group();
  sailPivot.position.set(0, 4.55, 1.55);
  const sailHub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.38, 10), mats.darkWoodMat);
  sailHub.rotation.x = Math.PI / 2;
  sailPivot.add(sailHub);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Group();
    blade.rotation.z = (i * Math.PI) / 2;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.75, 0.08), mats.darkWoodMat);
    spar.position.y = 1.4;
    const cloth = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 2.05, 0.04),
      new THREE.MeshStandardMaterial({ color: '#e8dfd0', roughness: 0.9 })
    );
    cloth.position.set(0.32, 1.65, 0.02);
    const lattice = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 0.06), mats.darkWoodMat);
    lattice.position.set(0.32, 1.0, 0.05);
    const lattice2 = lattice.clone();
    lattice2.position.y = 1.65;
    const lattice3 = lattice.clone();
    lattice3.position.y = 2.3;
    blade.add(spar, cloth, lattice, lattice2, lattice3);
    sailPivot.add(blade);
  }
  animatedRefs.windmillSails = sailPivot;
  windmill.add(wmKnoll, wmTower, wmBand, wmCap, wmCapSnow, wmWin, wmWinTop, sailPivot);
  root.add(windmill);

  // 11. Dense 5-Tier Snow-Covered Evergreen Pine Groves (InstancedMesh synced 1:1 with colliders!)
  const treeCoords = getVillageTreePositions();

  const count = treeCoords.length;
  const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.28, 1.35, 6), mats.darkWoodMat, count);
  const pineGeo1 = createScallopedPineTierGeo(1.72, 2.25, 9);
  const pineGeo2 = createScallopedPineTierGeo(1.38, 2.05, 8);
  const pineGeo3 = createScallopedPineTierGeo(1.04, 1.85, 8);
  const pineGeo4 = createScallopedPineTierGeo(0.72, 1.55, 7);
  const pineSnowGeo1 = createScallopedPineTierGeo(1.48, 0.95, 9);
  const pineSnowGeo2 = createScallopedPineTierGeo(0.86, 0.85, 7);
  const foliageMat = new THREE.MeshStandardMaterial({ color: '#1a4235', roughness: 0.9 });

  const pineInst1 = new THREE.InstancedMesh(pineGeo1, foliageMat, count);
  const pineInst2 = new THREE.InstancedMesh(pineGeo2, foliageMat, count);
  const pineInst3 = new THREE.InstancedMesh(pineGeo3, foliageMat, count);
  const pineInst4 = new THREE.InstancedMesh(pineGeo4, foliageMat, count);
  const pineSnow1 = new THREE.InstancedMesh(pineSnowGeo1, mats.snowRoofMat, count);
  const pineSnow2 = new THREE.InstancedMesh(pineSnowGeo2, mats.snowRoofMat, count);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  treeCoords.forEach(([x, z, s], i) => {
    dummy.position.set(x, 0.68 * s, z);
    dummy.rotation.set(0, i * 1.17, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, 1.85 * s, z);
    dummy.updateMatrix();
    pineInst1.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, 2.25 * s, z);
    dummy.updateMatrix();
    pineSnow1.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, 2.95 * s, z);
    dummy.rotation.y += 0.5;
    dummy.updateMatrix();
    pineInst2.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, 3.95 * s, z);
    dummy.rotation.y += 0.5;
    dummy.updateMatrix();
    pineInst3.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, 4.82 * s, z);
    dummy.updateMatrix();
    pineInst4.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, 5.15 * s, z);
    dummy.updateMatrix();
    pineSnow2.setMatrixAt(i, dummy.matrix);

    tint.setHSL(0.42 + (i % 5) * 0.008, 0.36, 0.16 + (i % 4) * 0.03);
    [pineInst1, pineInst2, pineInst3, pineInst4].forEach((inst) => inst.setColorAt(i, tint));
  });
  [trunkInst, pineInst1, pineInst2, pineInst3, pineInst4, pineSnow1, pineSnow2].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  });

  // 11a. Dense Layered Outer Snow-Globe Alpine Spruce Forest (mountain foothills & SW/SE rim)
  const outerForest = getOuterPerimeterForestPositions();
  if (outerForest.length > 0) {
    const oc = outerForest.length;
    const oTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.28, 1.55, 6), mats.darkWoodMat, oc);
    const oMat = new THREE.MeshStandardMaterial({ color: '#14352d', roughness: 0.92 });
    const oInst1 = new THREE.InstancedMesh(pineGeo1, oMat, oc);
    const oInst2 = new THREE.InstancedMesh(pineGeo2, oMat, oc);
    const oInst3 = new THREE.InstancedMesh(pineGeo3, oMat, oc);
    const oInst4 = new THREE.InstancedMesh(pineGeo4, oMat, oc);
    const oSnow1 = new THREE.InstancedMesh(pineSnowGeo1, mats.snowRoofMat, oc);
    const oSnow2 = new THREE.InstancedMesh(pineSnowGeo2, mats.snowRoofMat, oc);
    const oDummy = new THREE.Object3D();
    const oTint = new THREE.Color();
    outerForest.forEach((t, i) => {
      const { x, z, scale: s, baseY } = t;
      oDummy.position.set(x, baseY + 0.65 * s, z);
      oDummy.rotation.set(0, i * 1.43 + 0.3, 0);
      oDummy.scale.set(s, s, s);
      oDummy.updateMatrix();
      oTrunk.setMatrixAt(i, oDummy.matrix);

      oDummy.position.set(x, baseY + 1.85 * s, z);
      oDummy.updateMatrix();
      oInst1.setMatrixAt(i, oDummy.matrix);

      oDummy.position.set(x, baseY + 2.25 * s, z);
      oDummy.updateMatrix();
      oSnow1.setMatrixAt(i, oDummy.matrix);

      oDummy.position.set(x, baseY + 2.95 * s, z);
      oDummy.rotation.y += 0.55;
      oDummy.updateMatrix();
      oInst2.setMatrixAt(i, oDummy.matrix);

      oDummy.position.set(x, baseY + 3.95 * s, z);
      oDummy.rotation.y += 0.55;
      oDummy.updateMatrix();
      oInst3.setMatrixAt(i, oDummy.matrix);

      oDummy.position.set(x, baseY + 4.82 * s, z);
      oDummy.updateMatrix();
      oInst4.setMatrixAt(i, oDummy.matrix);

      oDummy.position.set(x, baseY + 5.15 * s, z);
      oDummy.updateMatrix();
      oSnow2.setMatrixAt(i, oDummy.matrix);

      oTint.setHSL(0.45 + (i % 5) * 0.01, 0.34, 0.13 + (i % 4) * 0.028);
      [oInst1, oInst2, oInst3, oInst4].forEach((inst) => inst.setColorAt(i, oTint));
    });
    [oTrunk, oInst1, oInst2, oInst3, oInst4, oSnow1, oSnow2].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      root.add(inst);
    });
  }

  // 11b. Low Snow-Dusted Evergreen Shrubs & Frosted Alpine Granite Boulders (soft landscape transitions!)
  const lowGreenery = getVillageLowGreeneryPositions();
  const shrubItems = lowGreenery.filter((g) => g.kind === 'shrub');
  const boulderItems = lowGreenery.filter((g) => g.kind === 'boulder');
  if (shrubItems.length > 0) {
    const shrubBaseGeo = new THREE.DodecahedronGeometry(0.46, 1);
    const shrubCapGeo = new THREE.DodecahedronGeometry(0.36, 1);
    const shrubMat = new THREE.MeshStandardMaterial({ color: '#1b4737', roughness: 0.92, flatShading: true });
    const shrubInst = new THREE.InstancedMesh(shrubBaseGeo, shrubMat, shrubItems.length);
    const shrubSnowInst = new THREE.InstancedMesh(shrubCapGeo, mats.snowRoofMat, shrubItems.length);
    const gDummy = new THREE.Object3D();
    const gTint = new THREE.Color();
    shrubItems.forEach((item, i) => {
      gDummy.position.set(item.x, 0.24 * item.scale, item.z);
      gDummy.rotation.set(0, item.rotY, 0);
      gDummy.scale.set(item.scale * 1.18, item.scale * 0.72, item.scale * 1.05);
      gDummy.updateMatrix();
      shrubInst.setMatrixAt(i, gDummy.matrix);

      gDummy.position.set(item.x, 0.42 * item.scale, item.z);
      gDummy.scale.set(item.scale * 0.98, item.scale * 0.42, item.scale * 0.88);
      gDummy.updateMatrix();
      shrubSnowInst.setMatrixAt(i, gDummy.matrix);

      gTint.setHSL(0.41 + (i % 4) * 0.01, 0.34, 0.17 + (i % 3) * 0.03);
      shrubInst.setColorAt(i, gTint);
    });
    [shrubInst, shrubSnowInst].forEach((inst) => {
      inst.receiveShadow = true;
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      root.add(inst);
    });
  }
  if (boulderItems.length > 0) {
    const boulderGeo = new THREE.DodecahedronGeometry(0.52, 0);
    const bSnowGeo = new THREE.DodecahedronGeometry(0.38, 0);
    const boulderMat = new THREE.MeshStandardMaterial({ color: '#5c6678', roughness: 0.88, metalness: 0.04, flatShading: true });
    const boulderInst = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderItems.length);
    const bSnowInst = new THREE.InstancedMesh(bSnowGeo, mats.snowRoofMat, boulderItems.length);
    const bDummy = new THREE.Object3D();
    const bTint = new THREE.Color();
    boulderItems.forEach((item, i) => {
      bDummy.position.set(item.x, 0.22 * item.scale, item.z);
      bDummy.rotation.set(0.18 * (i % 3), item.rotY, 0.12 * (i % 2));
      bDummy.scale.set(item.scale * 1.24, item.scale * 0.68, item.scale * 0.96);
      bDummy.updateMatrix();
      boulderInst.setMatrixAt(i, bDummy.matrix);

      bDummy.position.set(item.x, 0.39 * item.scale, item.z);
      bDummy.scale.set(item.scale * 0.96, item.scale * 0.34, item.scale * 0.78);
      bDummy.updateMatrix();
      bSnowInst.setMatrixAt(i, bDummy.matrix);

      bTint.setHSL(0.60, 0.10, 0.38 + (i % 3) * 0.05);
      boulderInst.setColorAt(i, bTint);
    });
    [boulderInst, bSnowInst].forEach((inst) => {
      inst.receiveShadow = true;
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      root.add(inst);
    });
  }

  // 12. Starlight Overlook raised wooden deck
  const overlook = new THREE.Group();
  overlook.position.set(-22.8, 0, 6.0);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.1, 6.8), mats.stoneMat);
  deck.position.y = 1.05;
  const deckTop = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.18, 7.0), mats.woodFloorMat);
  deckTop.position.y = 2.1;
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 2.8), mats.darkWoodMat);
  ramp.position.set(2.9, 1.0, 0);
  ramp.rotation.z = 0.85;
  const rail = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.9, 0.15), mats.darkWoodMat);
  rail.position.set(0, 2.6, 3.35);
  const railBack = rail.clone();
  railBack.position.z = -3.35;
  overlook.add(deck, deckTop, ramp, rail, railBack);
  root.add(overlook);

  // 13. Ornate Victorian Street Lanterns with Evergreen Wreaths & Warm Glow Halos (matching Panel 6!)
  const lampCoords = VILLAGE_LAMP_COORDS;
  const lampSprites: THREE.Sprite[] = [];
  const lampPools: THREE.Mesh[] = [];
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: '#fff6cf',
    emissive: new THREE.Color('#ffba4f'),
    emissiveIntensity: 2.8,
  });
  for (const [lx, lz] of lampCoords) {
    const lamp = new THREE.Group();
    lamp.position.set(lx, 0, lz);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.55, 8), mats.ironMat);
    foot.position.y = 0.275;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 3.25, 8), mats.ironMat);
    pole.position.y = 1.65;
    const lanternHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.52, 6), lampGlowMat);
    lanternHousing.position.y = 3.55;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.3, 6), mats.ironMat);
    cap.position.y = 3.92;
    const capSnow = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.16, 6), mats.snowRoofMat);
    capSnow.position.y = 4.02;
    const w = createWreath(mats, 0.24);
    w.position.set(0, 2.55, 0.14);
    lamp.add(foot, pole, lanternHousing, cap, capSnow, w);
    const sprite = addGlowSprite(lamp, textures, 0, 3.55, 0, 4.4, 0.62, '#ffbe58');
    lampSprites.push(sprite);
    // Subtle warm golden light pool on cobblestones directly beneath lamp!
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 3.8),
      new THREE.MeshBasicMaterial({
        map: textures.softGlow,
        color: '#ffb44a',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.085;
    lampPools.push(pool);
    lamp.add(pool);
    root.add(lamp);
  }

  // Overhead evergreen-and-fairy-bulb garlands linking the 4 inner square lantern posts
  const innerPosts: Array<[number, number]> = [
    [-4.8, 4.8],
    [4.8, 4.8],
    [4.8, -4.8],
    [-4.8, -4.8],
  ];
  for (let i = 0; i < innerPosts.length; i++) {
    const [ax, az] = innerPosts[i];
    const [bx, bz] = innerPosts[(i + 1) % innerPosts.length];
    const span = Math.hypot(bx - ax, bz - az);
    const swag = makeGarlandSwag(span, 0.44, mats, 9);
    swag.position.set((ax + bx) / 2, 3.22, (az + bz) / 2);
    swag.rotation.y = Math.atan2(-(bz - az), bx - ax);
    root.add(swag);
  }

  // Hand-painted wooden village direction signpost (matching Panel 6!)
  const sign = new THREE.Group();
  sign.position.set(2.8, 0, 8.8);
  const sBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.2, 8), mats.stoneMat);
  sBase.position.y = 0.1;
  const sPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.48, 8), mats.darkWoodMat);
  sPost.position.y = 1.24;
  const sFinial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), mats.brassMat);
  sFinial.position.y = 2.52;
  const makeSignBoard = (tex: THREE.CanvasTexture, width: number, y: number, xOffset: number, ry: number) => {
    const bg = new THREE.Group();
    bg.position.set(xOffset, y, 0);
    bg.rotation.y = ry;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(width, 0.34, 0.08), mats.darkWoodMat);
    const faceMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: tex, roughness: 0.72 });
    const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.06, 0.28), faceMat);
    frontFace.position.z = 0.042;
    const backFace = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.06, 0.28), faceMat);
    backFace.position.z = -0.042;
    backFace.rotation.y = Math.PI;
    bg.add(plank, frontFace, backFace);
    return bg;
  };
  const board1 = makeSignBoard(textures.squareSignRight, 1.48, 2.02, 0.48, 0.22);
  const board2 = makeSignBoard(textures.squareSignLeft, 1.42, 1.62, -0.44, -0.32);
  sign.add(sBase, sPost, sFinial, board1, board2);
  root.add(sign);

  // Cute varied village snowmen (different scales, scarves, hats, coal eyes & buttons — never clones!)
  const makeSnowman = (x: number, z: number, ry: number, sc: number, scarfHex: string, hatKind: 'tophat' | 'beanie' | 'bucket') => {
    const sm = new THREE.Group();
    sm.position.set(x, 0, z);
    sm.rotation.y = ry;
    sm.scale.setScalar(sc);
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 12), mats.snowRoofMat);
    b1.position.y = 0.45;
    const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.37, 14, 12), mats.snowRoofMat);
    b2.position.y = 1.12;
    const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 12), mats.snowRoofMat);
    b3.position.y = 1.58;
    const scarfMat = new THREE.MeshStandardMaterial({ color: scarfHex, roughness: 0.88 });
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.06, 8, 14), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.38;
    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.28, 0.04), scarfMat);
    scarfTail.position.set(0.16, 1.24, -0.2);
    scarfTail.rotation.z = -0.24;
    const coalMat = new THREE.MeshStandardMaterial({ color: '#1b1b1f', roughness: 0.72 });
    for (const ex of [-0.08, 0.08]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), coalMat);
      eye.position.set(ex, 1.65, -0.22);
      sm.add(eye);
    }
    for (let bi = 0; bi < 3; bi++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), coalMat);
      btn.position.set(0, 1.24 - bi * 0.14, -0.34);
      sm.add(btn);
    }
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.24, 8), new THREE.MeshStandardMaterial({ color: '#df6c20', roughness: 0.7 }));
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(0, 1.58, -0.3);
    if (hatKind === 'tophat') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 12), mats.ironMat);
      brim.position.y = 1.79;
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.3, 12), mats.ironMat);
      hat.position.y = 1.94;
      sm.add(brim, hat);
    } else if (hatKind === 'beanie') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), scarfMat);
      dome.position.y = 1.72;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 14), mats.creamTrimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 1.74;
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), mats.creamTrimMat);
      pom.position.y = 1.98;
      sm.add(dome, rim, pom);
    } else {
      const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.26, 12), new THREE.MeshStandardMaterial({ color: '#6b7280', metalness: 0.7, roughness: 0.35 }));
      bucket.position.set(0.03, 1.88, 0);
      bucket.rotation.z = -0.18;
      sm.add(bucket);
    }
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.58, 6), mats.darkWoodMat);
      arm.position.set(s * 0.48, 1.16, 0);
      arm.rotation.z = s * 1.15;
      sm.add(arm);
    }
    sm.add(b1, b2, b3, scarf, scarfTail, nose);
    return sm;
  };
  root.add(
    makeSnowman(-4.2, 10.6, 0.4, 0.96, '#8c2230', 'tophat'),
    makeSnowman(4.2, 11.4, -0.5, 0.78, '#183b32', 'beanie'),
    makeSnowman(15.2, 8.8, -1.0, 1.06, '#263850', 'bucket'),
    makeSnowman(5.2, 17.6, -0.35, 1.04, '#8c1e2f', 'tophat')
  );

  // Benches matching SEAT_ANCHORS
  const makeBench = (x: number, z: number, ry: number) => {
    const bn = new THREE.Group();
    bn.position.set(x, 0, z);
    bn.rotation.y = ry;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 0.56), mats.darkWoodMat);
    seat.position.y = 0.48;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.5, 0.08), mats.darkWoodMat);
    back.position.set(0, 0.78, 0.24);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 0.52), mats.ironMat);
    legL.position.set(-0.64, 0.24, 0);
    const legR = legL.clone();
    legR.position.x = 0.64;
    bn.add(seat, back, legL, legR);
    return bn;
  };
  root.add(makeBench(-4.2, 3.4, -Math.PI * 0.35), makeBench(4.4, 13.4, -Math.PI * 0.5));

  // 14. Collectible Keepsakes
  for (const col of COLLECTIBLES) {
    const cg = new THREE.Group();
    cg.position.set(col.x, col.y, col.z);
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 1),
      new THREE.MeshStandardMaterial({
        color: col.color,
        emissive: new THREE.Color(col.color),
        emissiveIntensity: 0.9,
        metalness: 0.65,
        roughness: 0.2,
      })
    );
    cg.add(gem);
    addGlowSprite(cg, textures, 0, 0, 0, 1.35, 0.75, col.color);
    collectibleMeshes.set(col.id, cg);
    root.add(cg);
  }

  // 15. Sculpted Victorian Santa Sleigh + 6 Articulated Reindeer Team with Reins & Harnesses
  const sleighGroup = new THREE.Group();
  const sleighCrimson = new THREE.MeshStandardMaterial({ color: '#8a1a2a', roughness: 0.36, metalness: 0.22 });
  const sleighVelvet = new THREE.MeshStandardMaterial({ color: '#58111b', roughness: 0.88 });
  const reindeerCoat = new THREE.MeshStandardMaterial({ color: '#7a4f31', roughness: 0.82 });
  const reindeerLight = new THREE.MeshStandardMaterial({ color: '#b58d67', roughness: 0.86 });
  const antlerMat = new THREE.MeshStandardMaterial({ color: '#dfd2b8', roughness: 0.68 });
  const reinMat = new THREE.MeshStandardMaterial({ color: '#a82632', roughness: 0.55, metalness: 0.15 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: '#241c18', roughness: 0.75 });
  const santaRedMat = new THREE.MeshStandardMaterial({ color: '#a31c24', roughness: 0.68 });
  const santaFurMat = new THREE.MeshStandardMaterial({ color: '#f3eee4', roughness: 0.92 });

  // Curled brass sleigh runners + iron struts
  for (const rx of [-0.72, 0.72]) {
    const runnerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(rx, -0.58, 1.48),
      new THREE.Vector3(rx, -0.62, 0.5),
      new THREE.Vector3(rx, -0.62, -0.85),
      new THREE.Vector3(rx, -0.45, -1.42),
      new THREE.Vector3(rx, -0.05, -1.64),
      new THREE.Vector3(rx, 0.12, -1.46),
    ]);
    const runnerMesh = new THREE.Mesh(new THREE.TubeGeometry(runnerCurve, 24, 0.055, 8, false), mats.brassMat);
    sleighGroup.add(runnerMesh);
    for (const sz of [-0.85, 0.1, 0.95]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.42, 6), mats.brassMat);
      strut.position.set(rx, -0.41, sz);
      sleighGroup.add(strut);
    }
  }
  // Sculpted side panels (extruded curved Victorian silhouette)
  const sleighShape = new THREE.Shape();
  sleighShape.moveTo(-1.28, -0.18);
  sleighShape.lineTo(1.22, -0.18);
  sleighShape.quadraticCurveTo(1.48, 0.42, 1.18, 0.96);
  sleighShape.quadraticCurveTo(0.88, 1.12, 0.62, 0.62);
  sleighShape.quadraticCurveTo(0.28, 0.28, -0.55, 0.34);
  sleighShape.quadraticCurveTo(-1.05, 0.4, -1.25, 0.76);
  sleighShape.quadraticCurveTo(-1.42, 0.56, -1.28, -0.18);
  const sideGeo = new THREE.ExtrudeGeometry(sleighShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  for (const sx of [-0.74, 0.62]) {
    const side = new THREE.Mesh(sideGeo, sleighCrimson);
    side.rotation.y = Math.PI / 2;
    side.position.set(sx, 0, 0);
    sleighGroup.add(side);
  }
  const sleighFloor = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.16, 2.38), sleighCrimson);
  sleighFloor.position.set(0, -0.14, 0);
  const sleighBack = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.98, 0.18), sleighCrimson);
  sleighBack.position.set(0, 0.4, 1.16);
  sleighBack.rotation.x = -0.22;
  const sleighFrontDash = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.62, 0.16), sleighCrimson);
  sleighFrontDash.position.set(0, 0.2, -1.16);
  sleighFrontDash.rotation.x = 0.28;
  const sleighTrimDash = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.09, 0.2), mats.brassMat);
  sleighTrimDash.position.set(0, 0.52, -1.22);
  const sleighSeat = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.24, 0.72), sleighVelvet);
  sleighSeat.position.set(0, 0.12, 0.28);
  // Front glowing carriage lantern
  const dashLantern = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.08, 0.24, 8),
    new THREE.MeshStandardMaterial({ color: '#fff1c1', emissive: '#ffaa38', emissiveIntensity: 2.6 })
  );
  dashLantern.position.set(0, 0.66, -1.28);
  // Santa seated comfortably holding the reins!
  const santa = new THREE.Group();
  santa.position.set(0, 0.22, 0.24);
  const santaTorso = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), santaRedMat);
  santaTorso.scale.set(1.05, 1.12, 0.92);
  santaTorso.position.y = 0.34;
  const santaBelt = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 8, 16), hoofMat);
  santaBelt.rotation.x = Math.PI / 2;
  santaBelt.position.y = 0.26;
  const santaCollar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 14), santaFurMat);
  santaCollar.rotation.x = Math.PI / 2;
  santaCollar.position.y = 0.64;
  const santaHead = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), new THREE.MeshStandardMaterial({ color: '#f2c8aa', roughness: 0.7 }));
  santaHead.position.y = 0.8;
  const santaBeard = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.24, 10), santaFurMat);
  santaBeard.rotation.x = Math.PI;
  santaBeard.position.set(0, 0.67, -0.1);
  const santaHat = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.32, 10), santaRedMat);
  santaHat.position.set(0, 1.0, 0.04);
  santaHat.rotation.x = 0.28;
  const santaPom = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), santaFurMat);
  santaPom.position.set(0, 1.15, 0.12);
  santa.add(santaTorso, santaBelt, santaCollar, santaHead, santaBeard, santaHat, santaPom);
  // Overflowing gift sack + wrapped festive presents in rear boot
  const giftSack = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), new THREE.MeshStandardMaterial({ color: '#7d4a2a', roughness: 0.92 }));
  giftSack.scale.set(1.15, 0.88, 0.95);
  giftSack.position.set(-0.18, 0.36, 0.82);
  const gift1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.32), new THREE.MeshStandardMaterial({ color: '#1b5a42', roughness: 0.5 }));
  gift1.position.set(0.28, 0.34, 0.8);
  const gift2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), new THREE.MeshStandardMaterial({ color: '#d4a64a', roughness: 0.45 }));
  gift2.position.set(0.12, 0.62, 0.86);
  // Brass front harness yoke bar
  const yokeBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.56, 8), mats.brassMat);
  yokeBar.rotation.z = Math.PI / 2;
  yokeBar.position.set(0, 0.22, -1.52);

  sleighGroup.add(sleighFloor, sleighBack, sleighFrontDash, sleighTrimDash, sleighSeat, dashLantern, santa, giftSack, gift1, gift2, yokeBar);

  // Build 6 sculpted articulated reindeer (3 pairs) with branching antlers, brass collars, and Rudolph nose!
  const reindeerRigs: Array<{
    group: THREE.Group;
    legs: THREE.Group[];
    baseY: number;
    phase: number;
  }> = [];

  const makeReindeer = (isRudolph: boolean, x: number, y: number, z: number, phase: number) => {
    const deer = new THREE.Group();
    deer.position.set(x, y, z);

    // Barrel torso + rounded chest & rump
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.92, 12), reindeerCoat);
    torso.rotation.x = Math.PI / 2;
    torso.position.set(0, 0.14, 0);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 10), reindeerLight);
    chest.position.set(0, 0.16, -0.44);
    const rump = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 10), reindeerCoat);
    rump.position.set(0, 0.14, 0.42);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 8), reindeerLight);
    tail.rotation.x = Math.PI * 0.62;
    tail.position.set(0, 0.28, 0.62);

    // Neck + sculpted head + snout + ears
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 0.56, 10), reindeerCoat);
    neck.position.set(0, 0.44, -0.48);
    neck.rotation.x = 0.42;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 8, 14), mats.brassMat);
    collar.position.set(0, 0.34, -0.42);
    collar.rotation.x = Math.PI * 0.36;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), reindeerCoat);
    head.scale.set(0.88, 0.95, 1.2);
    head.position.set(0, 0.72, -0.64);
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.24, 8), reindeerLight);
    snout.rotation.x = Math.PI / 2 + 0.18;
    snout.position.set(0, 0.68, -0.82);

    const noseMat = isRudolph
      ? new THREE.MeshStandardMaterial({ color: '#ff3030', emissive: '#ff1f1f', emissiveIntensity: 3.4, roughness: 0.2 })
      : new THREE.MeshStandardMaterial({ color: '#241a16', roughness: 0.4 });
    const nose = new THREE.Mesh(new THREE.SphereGeometry(isRudolph ? 0.068 : 0.044, 10, 10), noseMat);
    nose.position.set(0, 0.67, -0.94);
    if (isRudolph) {
      addGlowSprite(deer, textures, 0, 0.67, -0.96, 1.05, 0.85, '#ff3a2d');
    }

    // Ears
    for (const ex of [-0.12, 0.12]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), reindeerCoat);
      ear.position.set(ex, 0.84, -0.56);
      ear.rotation.z = ex < 0 ? 0.55 : -0.55;
      ear.rotation.x = 0.2;
      deer.add(ear);
    }

    // Branching sculpted antlers
    for (const side of [-1, 1]) {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.52, 6), antlerMat);
      beam.position.set(side * 0.16, 1.0, -0.56);
      beam.rotation.z = -side * 0.48;
      beam.rotation.x = -0.18;
      const tine1 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.24, 5), antlerMat);
      tine1.position.set(side * 0.22, 1.08, -0.68);
      tine1.rotation.x = -0.82;
      const tine2 = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.016, 0.22, 5), antlerMat);
      tine2.position.set(side * 0.3, 1.18, -0.52);
      tine2.rotation.z = -side * 0.22;
      tine2.rotation.x = 0.25;
      deer.add(beam, tine1, tine2);
    }

    // 4 articulated running legs pivoted at shoulders/hips
    const legs: THREE.Group[] = [];
    const legSpecs: Array<[number, number]> = [
      [-0.14, -0.34],
      [0.14, -0.34],
      [-0.14, 0.34],
      [0.14, 0.34],
    ];
    for (const [lx, lz] of legSpecs) {
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, 0.06, lz);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.34, 7), reindeerCoat);
      upper.position.y = -0.16;
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.32, 7), reindeerLight);
      lower.position.y = -0.44;
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.08, 7), hoofMat);
      hoof.position.y = -0.6;
      legPivot.add(upper, lower, hoof);
      deer.add(legPivot);
      legs.push(legPivot);
    }

    // Brass jingle bells on collar
    for (const bx of [-0.14, 0, 0.14]) {
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), mats.brassMat);
      bell.position.set(bx, 0.21, -0.55);
      deer.add(bell);
    }

    deer.add(torso, chest, rump, tail, neck, collar, head, snout, nose);
    sleighGroup.add(deer);
    reindeerRigs.push({ group: deer, legs, baseY: y, phase });
  };

  const pairZList = [-3.15, -4.95, -6.75];
  pairZList.forEach((pz, pi) => {
    makeReindeer(pi === 2, -0.62, 0.05, pz, pi * 0.9);
    makeReindeer(false, 0.62, 0.05, pz, pi * 0.9 + 0.45);
  });

  // Visible crimson & gold harness traces + reins connecting every pair back to sleigh yoke & Santa's hands!
  for (const sx of [-0.62, 0.62]) {
    const traceCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 1.12, 0.22, -1.52),
      new THREE.Vector3(sx, 0.28, -2.35),
      new THREE.Vector3(sx, 0.34, -3.57),
      new THREE.Vector3(sx, 0.34, -5.37),
      new THREE.Vector3(sx, 0.34, -7.17),
    ]);
    sleighGroup.add(new THREE.Mesh(new THREE.TubeGeometry(traceCurve, 28, 0.024, 6, false), reinMat));

    const upperReinCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.25, 0.56, -0.18),
      new THREE.Vector3(sx * 0.85, 0.68, -1.35),
      new THREE.Vector3(sx, 0.62, -3.57),
      new THREE.Vector3(sx, 0.62, -5.37),
      new THREE.Vector3(sx, 0.68, -7.52),
    ]);
    sleighGroup.add(new THREE.Mesh(new THREE.TubeGeometry(upperReinCurve, 28, 0.016, 6, false), mats.brassMat));
  }
  // Crossbar whiffletrees between each reindeer pair
  for (const pz of pairZList) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.32, 6), mats.brassMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.34, pz - 0.42);
    sleighGroup.add(bar);
  }

  const updateSleighGait = (time: number, moving: boolean) => {
    for (const rig of reindeerRigs) {
      if (moving) {
        const g = time * 6.5 + rig.phase;
        rig.group.position.y = rig.baseY + Math.sin(g) * 0.14;
        rig.group.rotation.x = Math.cos(g) * 0.08;
        rig.legs[0].rotation.x = Math.sin(g) * 0.68;
        rig.legs[1].rotation.x = Math.sin(g + 0.35) * 0.68;
        rig.legs[2].rotation.x = -Math.sin(g) * 0.72;
        rig.legs[3].rotation.x = -Math.sin(g + 0.35) * 0.72;
      } else {
        rig.group.position.y = rig.baseY + Math.sin(time * 1.4 + rig.phase) * 0.02;
        rig.group.rotation.x = 0;
        rig.legs.forEach((l) => (l.rotation.x = 0));
      }
    }
  };

  addGlowSprite(sleighGroup, textures, 0, 0.5, -1.2, 6.2, 0.65, '#ffd278');
  root.add(sleighGroup);

  // Subtle chimney smoke puffs
  chimneyPositions.slice(0, 9).forEach((pos) => {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: textures.snowflakeSprite, color: '#ced8eb', transparent: true, opacity: 0.3, depthWrite: false })
    );
    sp.position.copy(pos);
    sp.scale.set(1.6, 1.6, 1);
    smokePuffs.push(sp);
    root.add(sp);
  });

  const setTrainDoors = (openAmt: number) => {
    const shift = openAmt * 0.48;
    for (const d of trainDoors) {
      d.left.position.z = -0.28 - shift;
      d.right.position.z = 0.28 + shift;
    }
  };

  const setTreeLightsOn = (on: boolean) => {
    treeLightsEnabled = on;
  };

  const setDoorOpen = (doorId: string, openAmt: number) => {
    const entry = doorPivots.get(doorId);
    if (!entry) return;
    const clamped = Math.max(0, Math.min(1, openAmt));
    // Swing inward cleanly around real side hinges (~100 deg)
    entry.left.rotation.y = clamped * 1.72;
    entry.right.rotation.y = -clamped * 1.72;
  };

  const setCafeServedItem = (type: HeldItemType, color: string, accent: string) => {
    while (livingRefs.cafeServedCup.children.length > 0) {
      const old = livingRefs.cafeServedCup.children[0];
      livingRefs.cafeServedCup.remove(old);
      old.traverse((node) => {
        if ((node as THREE.Mesh).isMesh) {
          const m = node as THREE.Mesh;
          m.geometry?.dispose();
          const mat = m.material;
          if (Array.isArray(mat)) mat.forEach((mm) => mm.dispose());
          else mat?.dispose();
        }
      });
    }
    if (type) {
      livingRefs.cafeServedCup.add(createHeldItemMesh(type, color, textures, accent));
    }
  };

  const setFireplaceLevel = (level: number, time: number) => {
    const clamped = Math.max(0, Math.min(1, level));
    for (let i = 0; i < fireFlames.length; i++) {
      const f = fireFlames[i];
      f.visible = clamped > 0.03;
      const pulse = (0.82 + Math.sin(time * 9.5 + i * 2.1) * 0.22) * clamped;
      f.scale.set((0.92 + Math.sin(time * 7 + i) * 0.1) * Math.max(0.25, clamped), Math.max(0.05, pulse), 1);
    }
    if (livingRefs.fireplaceLight) {
      livingRefs.fireplaceLight.intensity = clamped * (38 + Math.sin(time * 8.5) * 4.5);
    }
  };

  // 16. New 1000/1000 Magical Destinations (Snowman Garden, Radio Parlour, Dance Hall, Conservatory, Photo Atelier, Tree Gifts)
  const newDestinations = buildNewDestinations(root, textures, mats);

  // Per-frame lightweight animation updater
  const updateAnimations = (
    time: number,
    trainT: number,
    treeLightsOn = treeLightsEnabled,
    driveSleigh = true,
    isPlayingRadio = true
  ) => {
    newDestinations.animate(time, isPlayingRadio);
    for (let i = 0; i < treeLights.length; i++) {
      const m = treeLights[i].material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = treeLightsOn ? 1.9 + Math.sin(time * 2.5 + i * 0.9) * 0.65 : 0.05;
    }

    const tr = getTrainSplinePosition(TRAIN_WAYPOINTS, trainT);
    trainGroup.position.set(tr.pos.x, tr.pos.y, tr.pos.z);
    trainGroup.rotation.set(tr.pitch, tr.yaw, 0);

    // Articulate every carriage independently along the arc-length spline so none swing off curved rails!
    for (const entry of carriageEntries) {
      const carT = ((trainT - entry.offsetMeters / totalTrainArcLen) % 1 + 1) % 1;
      const cr = getTrainSplinePosition(TRAIN_WAYPOINTS, carT);
      entry.group.position.set(cr.pos.x, cr.pos.y, cr.pos.z);
      entry.group.rotation.set(cr.pitch, cr.yaw, 0);
    }

    // Gentle billowing pulse on locomotive steam plume
    trainSteamPuffs.forEach((sp, i) => {
      const drift = Math.sin(time * 3.0 + i * 0.9) * 0.18;
      sp.position.x = drift;
      sp.position.y = 3.6 + i * 0.52 + Math.cos(time * 2.4 + i) * 0.12;
    });

    if (driveSleigh) {
      const sa = time * 0.11;
      sleighGroup.position.set(Math.sin(sa) * 28, 22 + Math.sin(sa * 2) * 2.5, Math.cos(sa) * 18 - 6);
      sleighGroup.rotation.y = Math.atan2(Math.cos(sa) * 28, -Math.sin(sa) * 18) + Math.PI;
      updateSleighGait(time, true);
    }

    collectibleMeshes.forEach((mesh, id) => {
      if (!mesh.visible) return;
      mesh.rotation.y = time * 1.4;
      mesh.position.y += Math.sin(time * 2.5 + id.length) * 0.002;
    });

    smokePuffs.forEach((sp, i) => {
      const base = chimneyPositions[i];
      const phase = (time * 0.22 + i * 0.37) % 1;
      sp.position.set(base.x + Math.sin(time * 0.6 + i) * 0.6 + phase * 1.4, base.y + phase * 4.5, base.z + phase * 0.5);
      const sc = 0.9 + phase * 2.4;
      sp.scale.set(sc, sc, 1);
      (sp.material as THREE.SpriteMaterial).opacity = (1 - phase) * 0.32;
    });

    // Living hilltop windmill sails, clock tower pennant flag, and drifting twilight clouds
    if (animatedRefs.windmillSails) {
      animatedRefs.windmillSails.rotation.z = -time * 0.26;
    }
    if (animatedRefs.clockFlag) {
      animatedRefs.clockFlag.rotation.y = Math.sin(time * 2.8) * 0.28 + 0.12;
      animatedRefs.clockFlag.rotation.z = Math.cos(time * 3.4) * 0.05;
    }
    for (let i = 0; i < animatedRefs.alpineClouds.length; i++) {
      animatedRefs.alpineClouds[i].position.y += Math.sin(time * 0.18 + i) * 0.0008;
    }
  };

  const setDayNightLevel = (nightAmt: number) => {
    const n = Math.max(0, Math.min(1, nightAmt));
    lampGlowMat.emissiveIntensity = 0.12 + n * 2.7;
    lampSprites.forEach((sp) => {
      (sp.material as THREE.SpriteMaterial).opacity = n * 0.62;
    });
    lampPools.forEach((p) => {
      (p.material as THREE.MeshBasicMaterial).opacity = n * 0.24;
    });
    mats.windowMat.emissiveIntensity = 0.14 + n * 1.45;
    mats.windowArchedMat.emissiveIntensity = 0.16 + n * 1.48;
    newDestinations.setDayNight(n);
  };

  // Mount isolated real 3D Cinema Auditorium (centered at x=120, y=0, z=0)
  const cinema = buildCinemaAuditorium(mats);
  // Mount connected twin-wing Gift Atelier & Post Office Wing (centered at x=-120, y=0, z=0)
  const giftAtelier = buildGiftAtelierInterior();

  return {
    root,
    trainGroup,
    carriageGroups,
    carriageRideAnchor,
    carriageAnchors,
    carriageSeatAnchors,
    sleighGroup,
    treeLights,
    fireFlames,
    fireplaceLight: livingRefs.fireplaceLight,
    bellPivot,
    presentStack,
    cafeBarista: livingRefs.cafeBarista,
    cafeServedCup: livingRefs.cafeServedCup,
    cafeSteamSprite: livingRefs.cafeSteamSprite,
    workshopElves,
    setTrainDoors,
    setDoorOpen,
    setCafeServedItem,
    setTreeLightsOn,
    setFireplaceLevel,
    updateSnowman: newDestinations.updateSnowman,
    addUnderTreeGift: newDestinations.addUnderTreeGift,
    setGiftShopSequence: newDestinations.setGiftShopSequence,
    triggerPetReaction: newDestinations.triggerPetReaction,
    setDayNightLevel,
    updateStationBoard: stationPlatform.updateBoard,
    updateSleighGait,
    cinema,
    giftAtelier,
    collectibleMeshes,
    smokePuffs,
    chimneyPositions,
    updateAnimations,
  };
}

function buildBrickChimney(
  x: number,
  y: number,
  z: number,
  height: number,
  pots: number,
  mats: SharedMats,
  useStone = false
): THREE.Group {
  const cg = new THREE.Group();
  cg.position.set(x, y, z);
  const mat = useStone ? mats.stoneMat : mats.brickMat;
  const w = pots >= 3 ? 1.15 : pots === 2 ? 0.92 : 0.72;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(w, height, 0.76), mat);
  shaft.position.y = height / 2;
  shaft.castShadow = true;
  const neck = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.18, 0.92), mats.stoneMat);
  neck.position.y = height - 0.12;
  const crown = new THREE.Mesh(new THREE.BoxGeometry(w + 0.28, 0.22, 1.04), mats.stoneMat);
  crown.position.y = height + 0.08;
  const snow = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.1, 1.06), mats.snowRoofMat);
  snow.position.y = height + 0.22;
  cg.add(shaft, neck, crown, snow);
  const potMat = new THREE.MeshStandardMaterial({ color: '#9c523b', roughness: 0.78 });
  for (let i = 0; i < pots; i++) {
    const px = pots === 1 ? 0 : (i - (pots - 1) / 2) * 0.32;
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.46, 8), potMat);
    pot.position.set(px, height + 0.46, 0);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.13, 0.08, 8), potMat);
    rim.position.set(px, height + 0.68, 0);
    cg.add(pot, rim);
  }
  return cg;
}

function buildCrossGable(
  w: number,
  d: number,
  roofH: number,
  mats: SharedMats,
  roofColor: string,
  wallColor: string,
  timberColor = '#3e261b'
): THREE.Group {
  const cg = new THREE.Group();
  const roof = buildGableRoof(w, d, roofH, false, mats, roofColor, wallColor, false);
  cg.add(roof);
  // Decorative dark bargeboard finial + vertical king-post truss accent on front face
  const beamMat = new THREE.MeshStandardMaterial({ color: timberColor, roughness: 0.78 });
  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.72, 6), beamMat);
  finial.position.set(0, roofH + 0.12, d / 2 + 0.46);
  const king = new THREE.Mesh(new THREE.BoxGeometry(0.12, roofH * 0.62, 0.1), beamMat);
  king.position.set(0, roofH * 0.62, d / 2 + 0.05);
  cg.add(finial, king);
  return cg;
}

function buildHalfTimberGrid(
  w: number,
  h: number,
  yBase: number,
  zPos: number,
  mats: SharedMats,
  beamCol = '#3b2419',
  herringbone = false,
  ry = 0
): THREE.Group {
  const tg = new THREE.Group();
  tg.rotation.y = ry;
  const beamMat = new THREE.MeshStandardMaterial({ color: beamCol, roughness: 0.8 });
  const cols = Math.max(3, Math.round(w / 1.45) + 1);
  for (let i = 0; i < cols; i++) {
    const bx = -w / 2 + (i / (cols - 1)) * w;
    const stud = new THREE.Mesh(new THREE.BoxGeometry(0.15, h, 0.12), beamMat);
    stud.position.set(bx, yBase + h / 2, zPos);
    tg.add(stud);
  }
  for (const ryRatio of [0.06, 0.52, 0.96]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.15, 0.14), beamMat);
    rail.position.set(0, yBase + h * ryRatio, zPos);
    tg.add(rail);
  }
  if (herringbone && cols >= 3) {
    const bayW = w / (cols - 1);
    for (let i = 0; i < cols - 1; i++) {
      const cx = -w / 2 + (i + 0.5) * bayW;
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.11, h * 0.52, 0.11), beamMat);
      brace.position.set(cx, yBase + h * 0.72, zPos);
      brace.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.58;
      tg.add(brace);
    }
  }
  void mats;
  return tg;
}

function buildBayWindow(
  radius: number,
  h: number,
  sides: number,
  mats: SharedMats,
  wallMat: THREE.Material,
  roofMat: THREE.Material,
  winMat: THREE.Material
): THREE.Group {
  const bg = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.04, radius * 1.08, 0.36, sides), mats.stoneMat);
  base.position.y = 0.18;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, h, sides), wallMat);
  body.position.y = 0.36 + h / 2;
  body.castShadow = true;
  const cornice = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.12, radius * 1.02, 0.2, sides), mats.creamTrimMat);
  cornice.position.y = 0.36 + h + 0.08;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 1.18, 0.85, sides), roofMat);
  cap.position.y = 0.36 + h + 0.58;
  const capSnow = new THREE.Mesh(new THREE.ConeGeometry(radius * 1.02, 0.54, sides), mats.snowRoofMat);
  capSnow.position.y = 0.36 + h + 0.76;
  bg.add(base, body, cornice, cap, capSnow);
  // Three glowing mullioned bay window faces pointing outward
  for (const ang of [-0.52, 0, 0.52]) {
    const wf = new THREE.Mesh(new THREE.PlaneGeometry(radius * 0.82, h * 0.66), winMat);
    wf.position.set(Math.sin(ang) * (radius + 0.03), 0.36 + h * 0.52, Math.cos(ang) * (radius + 0.03));
    wf.rotation.y = ang;
    const sill = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.88, 0.1, 0.16), mats.snowRoofMat);
    sill.position.set(Math.sin(ang) * (radius + 0.07), 0.36 + h * 0.18, Math.cos(ang) * (radius + 0.07));
    sill.rotation.y = ang;
    bg.add(wf, sill);
  }
  return bg;
}

function buildQuoins(w: number, h: number, d: number, mats: SharedMats): THREE.Group {
  const qg = new THREE.Group();
  const rows = Math.max(4, Math.floor(h / 0.58));
  for (const cx of [-w / 2, w / 2]) {
    for (const cz of [-d / 2, d / 2]) {
      for (let r = 0; r < rows; r++) {
        const longX = r % 2 === 0;
        const q = new THREE.Mesh(
          new THREE.BoxGeometry(longX ? 0.52 : 0.32, 0.36, longX ? 0.32 : 0.52),
          mats.creamTrimMat
        );
        q.position.set(cx + (cx > 0 ? 0.04 : -0.04), 0.38 + r * 0.54, cz + (cz > 0 ? 0.04 : -0.04));
        qg.add(q);
      }
    }
  }
  return qg;
}

function buildArchPorch(
  w: number,
  d: number,
  h: number,
  mats: SharedMats,
  roofColor = '#2e3440',
  addDoorLeaf = false,
  doorColor = '#58242a'
): THREE.Group {
  const pg = new THREE.Group();
  const step = new THREE.Mesh(new THREE.BoxGeometry(w + 0.36, 0.18, d + 0.25), mats.stoneMat);
  step.position.set(0, 0.09, d / 2);
  pg.add(step);
  // Fluted posts
  for (const sx of [-w / 2 + 0.12, w / 2 - 0.12]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, h, 0.18), mats.creamTrimMat);
    post.position.set(sx, h / 2, d - 0.12);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.28), mats.stoneMat);
    plinth.position.set(sx, 0.21, d - 0.12);
    pg.add(post, plinth);
  }
  // Steep mini gable hood + snow cap
  const hood = buildGableRoof(w + 0.32, d + 0.36, 0.88, false, mats, roofColor, '#e6dac5', false);
  hood.position.set(0, h, d / 2);
  pg.add(hood);
  const wth = createWreath(mats, 0.3);
  wth.position.set(0, h + 0.36, d + 0.26);
  pg.add(wth);
  if (addDoorLeaf) {
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.68, h - 0.16, 0.12),
      new THREE.MeshStandardMaterial({ color: doorColor, roughness: 0.56 })
    );
    door.position.set(0, (h - 0.16) / 2 + 0.12, 0.05);
    const transom = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.62, 0.45), mats.windowArchedMat);
    transom.position.set(0, h - 0.38, 0.12);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), mats.brassMat);
    knob.position.set(w * 0.18, 1.05, 0.14);
    pg.add(door, transom, knob);
  }
  return pg;
}

function buildMansardRoof(
  w: number,
  d: number,
  h: number,
  mats: SharedMats,
  roofColor: string
): THREE.Group {
  const mg = new THREE.Group();
  const slateMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(roofColor).multiplyScalar(0.95),
    map: mats.roofSlateMat.map,
    roughness: 0.72,
    metalness: 0.1,
  });
  const shape = new THREE.Shape();
  const hw = w / 2 + 0.38;
  const hd = d / 2 + 0.38;
  shape.moveTo(-hw, -hd);
  shape.lineTo(hw, -hd);
  shape.lineTo(hw, hd);
  shape.lineTo(-hw, hd);
  shape.closePath();

  // Tapered prism frustum using CylinderGeometry(4) scaled to rectangle
  const frustum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.76, 1.0, h, 4),
    slateMat
  );
  frustum.rotation.y = Math.PI / 4;
  frustum.scale.set((w + 0.85) / Math.SQRT2, 1, (d + 0.85) / Math.SQRT2);
  frustum.position.y = h / 2;
  frustum.castShadow = true;
  mg.add(frustum);

  // Overhanging cream cornice molding at base of mansard
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.96, 0.24, d + 0.96), mats.creamTrimMat);
  cornice.position.y = 0.08;
  const topSnow = new THREE.Mesh(new THREE.BoxGeometry((w + 0.85) * 0.74, 0.16, (d + 0.85) * 0.74), mats.snowRoofMat);
  topSnow.position.y = h + 0.06;
  mg.add(cornice, topSnow);

  // Decorative gilded iron cresting rail crowning flat mansard ridge
  const rw = (w + 0.6) * 0.7;
  const rd = (d + 0.6) * 0.7;
  for (const [cx, cz, cw, cd] of [
    [0, rd / 2, rw, 0.06],
    [0, -rd / 2, rw, 0.06],
    [rw / 2, 0, 0.06, rd],
    [-rw / 2, 0, 0.06, rd],
  ]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.24, cd), mats.brassMat);
    rail.position.set(cx, h + 0.2, cz);
    mg.add(rail);
  }
  for (const sx of [-rw / 2, rw / 2]) {
    for (const sz of [-rd / 2, rd / 2]) {
      const f = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mats.brassMat);
      f.position.set(sx, h + 0.36, sz);
      mg.add(f);
    }
  }

  // Pedimented Victorian dormer windows on front & back slopes
  for (const zDir of [-1, 1]) {
    for (const dx of [-w * 0.22, w * 0.22]) {
      const dm = new THREE.Group();
      dm.position.set(dx, h * 0.44, zDir * (d / 2 + 0.08));
      if (zDir < 0) dm.rotation.y = Math.PI;
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.15, 0.92), mats.creamTrimMat);
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.8), mats.windowArchedMat);
      win.position.set(0, -0.02, 0.48);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.84, 0.65, 4), mats.snowRoofMat);
      cap.position.set(0, 0.84, 0);
      cap.rotation.y = Math.PI / 4;
      dm.add(box, win, cap);
      mg.add(dm);
    }
  }
  return mg;
}

function buildHangingBladeSign(
  x: number,
  y: number,
  z: number,
  ry: number,
  mats: SharedMats,
  panelColor = '#681d2a'
): THREE.Group {
  const sg = new THREE.Group();
  sg.position.set(x, y, z);
  sg.rotation.y = ry;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.06), mats.ironMat);
  arm.position.set(0.45, 0, 0);
  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.05), mats.ironMat);
  brace.position.set(0.28, -0.18, 0);
  brace.rotation.z = 0.62;
  const chainL = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6), mats.brassMat);
  chainL.position.set(0.32, -0.12, 0);
  const chainR = chainL.clone();
  chainR.position.x = 0.72;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.56, 0.09),
    new THREE.MeshStandardMaterial({ color: panelColor, roughness: 0.48 })
  );
  board.position.set(0.52, -0.46, 0);
  const border = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.62, 0.06), mats.brassMat);
  border.position.set(0.52, -0.46, 0);
  sg.add(arm, brace, chainL, chainR, border, board);
  return sg;
}

function buildVictorianPostbox(mats: SharedMats): THREE.Group {
  const pb = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: '#9c1722', roughness: 0.32, metalness: 0.24 });
  // Heavy flared cast-iron black plinth
  const plinthBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.14, 18), mats.ironMat);
  plinthBase.position.y = 0.07;
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.31, 0.2, 18), mats.ironMat);
  plinth.position.y = 0.24;
  // Iconic cylindrical royal crimson body
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.275, 1.06, 20), redMat);
  drum.position.y = 0.84;
  drum.castShadow = true;
  // Gold Royal Post raised band & subtle crown medallion
  const goldBand = new THREE.Mesh(new THREE.TorusGeometry(0.272, 0.018, 8, 24), mats.brassMat);
  goldBand.rotation.x = Math.PI / 2;
  goldBand.position.y = 1.24;
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), mats.brassMat);
  crown.scale.set(1.2, 0.9, 0.5);
  crown.position.set(0, 0.82, 0.27);
  // Wide overhanging lipped cap & domed roof topped with natural snow cap
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.29, 0.085, 20), redMat);
  rim.position.y = 1.38;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.305, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), redMat);
  dome.position.y = 1.4;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), mats.brassMat);
  finial.position.y = 1.72;
  const snowCap = new THREE.Mesh(new THREE.SphereGeometry(0.285, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.34), mats.snowRoofMat);
  snowCap.position.y = 1.44;
  // Recessed brass posting aperture & collection plate frame
  const slotHood = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.075, 0.08), mats.brassMat);
  slotHood.position.set(0, 1.12, 0.265);
  const slotDark = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.025, 0.03), mats.ironMat);
  slotDark.position.set(0, 1.11, 0.3);
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.22),
    new THREE.MeshStandardMaterial({ color: '#f3ead8', roughness: 0.75 })
  );
  plate.position.set(0, 0.58, 0.278);
  pb.add(plinthBase, plinth, drum, goldBand, crown, rim, dome, finial, snowCap, slotHood, slotDark, plate);
  return pb;
}

function buildCupola(mats: SharedMats, roofColor = '#2d4a44'): THREE.Group {
  const cg = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.7, 1.5), mats.creamTrimMat);
  base.position.y = 0.35;
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.8, 1.25, 8), mats.creamTrimMat);
  drum.position.y = 1.32;
  const domeMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.42, metalness: 0.35 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.84, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
  dome.position.y = 1.94;
  dome.scale.set(1, 1.25, 1);
  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.05, 6), mats.brassMat);
  finial.position.y = 3.2;
  const arrow = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, 0.06), mats.brassMat);
  arrow.position.y = 3.55;
  cg.add(base, drum, dome, finial, arrow);
  // Glowing louvered openings around octagonal cupola
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const louv = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.68), mats.windowArchedMat);
    louv.position.set(Math.sin(a) * 0.79, 1.32, Math.cos(a) * 0.79);
    louv.rotation.y = a;
    cg.add(louv);
  }
  return cg;
}

function buildBuildingMesh(
  b: BuildingDef,
  textures: TextureBundle,
  mats: SharedMats,
  fireFlames: THREE.Mesh[],
  chimneyPositions: THREE.Vector3[],
  livingRefs: {
    fireplaceLight: THREE.PointLight | null;
    cafeBarista: VillageSceneHandles['cafeBarista'];
    cafeServedCup: THREE.Group;
    cafeSteamSprite: THREE.Sprite;
    doorPivots: Map<string, { left: THREE.Group; right: THREE.Group; baseYaw: number }>;
  },
  animatedRefs: {
    clockFlag: THREE.Mesh | null;
    windmillSails: THREE.Group | null;
    alpineClouds: THREE.Sprite[];
  }
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(b.centerX, 0, b.centerZ);
  g.rotation.y = b.rotationY;

  const isBrick = b.style === 'workshop' || b.style === 'station' || b.style === 'post' || b.id === 'house_nw1' || b.id === 'house_ne1';
  const wallMat = new THREE.MeshStandardMaterial(
    isBrick
      ? { color: b.id === 'house_ne1' ? '#c88c7b' : '#dfcabd', map: textures.brickWall, roughness: 0.84 }
      : { color: b.wallColor, roughness: 0.84 }
  );
  const trimMat = new THREE.MeshStandardMaterial({ color: b.trimColor, roughness: 0.68 });

  // ── HERO LANDMARK: Restored Classic Gothic-Victorian Evermore Clock Tower ──
  if (b.style === 'clocktower') {
    const bw = b.width;
    const bd = b.depth;
    // Grounded stone foundation plinth with cream water table cap
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.8, 2.8, bd + 0.8), mats.stoneMat);
    plinth.position.y = 1.4;
    const plinthCap = new THREE.Mesh(new THREE.BoxGeometry(bw + 1.0, 0.24, bd + 1.0), mats.creamTrimMat);
    plinthCap.position.y = 2.86;
    // Clean continuous dressed-stone shaft (restores balanced proportions without bulky overhanging gallery)
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(bw, b.height, bd), mats.stoneMat);
    shaft.position.y = b.height / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(plinth, plinthCap, shaft);

    // 4 Corner stone buttresses topped with classic Gothic corner pinnacle spires + brass finials
    for (const cx of [-bw / 2 - 0.14, bw / 2 + 0.14]) {
      for (const cz of [-bd / 2 - 0.14, bd / 2 + 0.14]) {
        const butt = new THREE.Mesh(new THREE.BoxGeometry(0.65, b.height, 0.65), mats.stoneMat);
        butt.position.set(cx, b.height / 2, cz);
        butt.castShadow = true;
        const pin = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.2, 4), mats.roofSlateMat);
        pin.position.set(cx, b.height + 1.1, cz);
        pin.rotation.y = Math.PI / 4;
        const pinCap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), mats.brassMat);
        pinCap.position.set(cx, b.height + 2.26, cz);
        g.add(butt, pin, pinCap);
      }
    }

    // 4 Refined horizontal cream string courses
    for (const sy of [3.6, 8.2, b.height - 5.2, b.height - 0.6]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.56, 0.34, bd + 0.56), mats.creamTrimMat);
      band.position.y = sy;
      g.add(band);
    }

    // Tall glowing arched Gothic windows on all 4 facades
    for (const wy of [5.6, 9.9]) {
      for (const [wx, wz, ry] of [
        [0, bd / 2 + 0.08, 0],
        [0, -bd / 2 - 0.08, Math.PI],
        [bw / 2 + 0.08, 0, Math.PI / 2],
        [-bw / 2 - 0.08, 0, -Math.PI / 2],
      ]) {
        const w = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.35), mats.windowArchedMat);
        w.position.set(wx, wy, wz);
        w.rotation.y = ry;
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.78, 2.52, 0.14), mats.creamTrimMat);
        frame.position.set(wx * 0.99, wy, wz * 0.99);
        frame.rotation.y = ry;
        g.add(frame, w);
      }
    }

    // Gabled arched oak entrance porch facing square with warm lantern glow
    const ctPorch = buildArchPorch(2.65, 1.0, 2.85, mats, '#2e3440', true, '#4e2722');
    ctPorch.position.set(0, 0, bd / 2 + 0.56);
    g.add(ctPorch);
    addGlowSprite(g, textures, 0, 1.65, bd / 2 + 1.45, 5.4, 0.5, '#ffbe58');

    // 4 Illuminated Roman numeral clock dials inside carved brass torus bezels (flush on upper shaft)
    const clkMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.clockFace,
      emissive: new THREE.Color('#ffd37a'),
      emissiveMap: textures.clockFace,
      emissiveIntensity: 1.55,
      roughness: 0.22,
    });
    const faceGeo = new THREE.CircleGeometry(1.58, 28);
    const bezelGeo = new THREE.TorusGeometry(1.66, 0.16, 10, 28);
    [
      [0, b.height - 2.6, bd / 2 + 0.12, 0],
      [0, b.height - 2.6, -bd / 2 - 0.12, Math.PI],
      [bw / 2 + 0.12, b.height - 2.6, 0, Math.PI / 2],
      [-bw / 2 - 0.12, b.height - 2.6, 0, -Math.PI / 2],
    ].forEach(([fx, fy, fz, fry]) => {
      const f = new THREE.Mesh(faceGeo, clkMat);
      f.position.set(fx, fy, fz);
      f.rotation.y = fry;
      const bz = new THREE.Mesh(bezelGeo, mats.brassMat);
      bz.position.set(fx, fy, fz);
      bz.rotation.y = fry;
      g.add(f, bz);
    });
    addGlowSprite(g, textures, 0, b.height - 2.6, bd / 2 + 0.95, 6.4, 0.55, '#ffd47e');

    // Classic steep octagonal Gothic slate spire rising directly from the crowned roofline
    const spireH = b.roofHeight + 1.6;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(bw * 0.72, spireH, 8), mats.roofSlateMat);
    spire.position.y = b.height + spireH / 2 - 0.1;
    spire.castShadow = true;
    const spireSnow = new THREE.Mesh(new THREE.ConeGeometry(bw * 0.62, b.roofHeight * 0.58, 8), mats.snowRoofMat);
    spireSnow.position.y = b.height + spireH * 0.63;
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), mats.brassMat);
    finial.position.y = b.height + spireH + 0.12;
    animatedRefs.clockFlag = null;

    // Subtle evergreen garlands draped beneath the upper clock string course
    for (const [gx, gz, gry] of [
      [0, bd / 2 + 0.34, 0],
      [0, -bd / 2 - 0.34, Math.PI],
      [bw / 2 + 0.34, 0, Math.PI / 2],
      [-bw / 2 - 0.34, 0, -Math.PI / 2],
    ]) {
      const gar = makeGarlandSwag(bw + 0.2, 0.34, mats, 7);
      gar.position.set(gx, b.height - 5.25, gz);
      gar.rotation.y = gry;
      g.add(gar);
    }

    g.add(spire, spireSnow, finial);
    return g;
  }

  // ── ENTERABLE HOLLOW SIGNATURE INTERIORS (Café, Hearth, Post Office, Workshop) ──
  if (b.enterable) {
    const t = 0.42;
    const hw = b.width / 2;
    const hd = b.depth / 2;
    const h = b.height;
    const doorHalf = 1.05;

    const floor = new THREE.Mesh(new THREE.BoxGeometry(b.width - 0.1, 0.12, b.depth - 0.1), mats.woodFloorMat);
    floor.position.y = 0.04;
    floor.receiveShadow = true;
    g.add(floor);

    const addWall = (w: number, hh: number, d: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), wallMat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      g.add(m);
    };

    const addSide = (side: 'east' | 'west' | 'north' | 'south') => {
      const isDoor = b.doorSide === side;
      if (side === 'east' || side === 'west') {
        const px = side === 'east' ? hw - t / 2 : -hw + t / 2;
        if (!isDoor) addWall(t, h, b.depth, px, h / 2, 0);
        else {
          const seg = (b.depth - doorHalf * 2) / 2;
          addWall(t, h, seg, px, h / 2, -doorHalf - seg / 2);
          addWall(t, h, seg, px, h / 2, doorHalf + seg / 2);
          addWall(t, h - 2.75, doorHalf * 2, px, 2.75 + (h - 2.75) / 2, 0);
          const frameTop = new THREE.Mesh(new THREE.BoxGeometry(t + 0.24, 0.28, doorHalf * 2 + 0.36), trimMat);
          frameTop.position.set(px, 2.75, 0);
          const w = createWreath(mats, 0.42);
          w.position.set(px + (side === 'east' ? 0.3 : -0.3), 3.38, 0);
          w.rotation.y = Math.PI / 2;
          g.add(frameTop, w);
          const doorGroup = new THREE.Group();
          doorGroup.position.set(px, 0, 0);
          doorGroup.rotation.y = side === 'east' ? Math.PI / 2 : -Math.PI / 2;
          const makeLeaf = (isLeft: boolean) => {
            const pivot = new THREE.Group();
            pivot.position.set(isLeft ? -doorHalf : doorHalf, 0, 0);
            const leafW = doorHalf - 0.02;
            const woodMat = new THREE.MeshStandardMaterial({ color: b.style === 'hearth' ? '#4a2b20' : '#58242a', roughness: 0.58 });
            const panel = new THREE.Mesh(new THREE.BoxGeometry(leafW, 2.66, 0.11), woodMat);
            panel.position.set(isLeft ? leafW / 2 : -leafW / 2, 1.33, 0);
            const pane = new THREE.Mesh(
              new THREE.PlaneGeometry(leafW * 0.62, 0.92),
              new THREE.MeshStandardMaterial({ color: '#ffe6bd', emissive: '#ffae44', emissiveIntensity: 0.55, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
            );
            pane.position.set(isLeft ? leafW / 2 : -leafW / 2, 1.78, 0.062);
            const paneBack = pane.clone();
            paneBack.position.z = -0.062;
            const handle = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), mats.brassMat);
            handle.position.set(isLeft ? leafW - 0.14 : -leafW + 0.14, 1.12, 0.085);
            const handleBack = handle.clone();
            handleBack.position.z = -0.085;
            pivot.add(panel, pane, paneBack, handle, handleBack);
            return pivot;
          };
          const left = makeLeaf(true);
          const right = makeLeaf(false);
          doorGroup.add(left, right);
          g.add(doorGroup);
          livingRefs.doorPivots.set(b.id, { left, right, baseYaw: doorGroup.rotation.y });
        }
      } else {
        const pz = side === 'south' ? hd - t / 2 : -hd + t / 2;
        if (!isDoor) addWall(b.width, h, t, 0, h / 2, pz);
        else {
          const seg = (b.width - doorHalf * 2) / 2;
          addWall(seg, h, t, -doorHalf - seg / 2, h / 2, pz);
          addWall(seg, h, t, doorHalf + seg / 2, h / 2, pz);
          addWall(doorHalf * 2, h - 2.75, t, 0, 2.75 + (h - 2.75) / 2, pz);
          const frameTop = new THREE.Mesh(new THREE.BoxGeometry(doorHalf * 2 + 0.36, 0.28, t + 0.24), trimMat);
          frameTop.position.set(0, 2.75, pz);
          const w = createWreath(mats, 0.42);
          w.position.set(0, 3.38, pz + (side === 'south' ? 0.3 : -0.3));
          g.add(frameTop, w);
          const doorGroup = new THREE.Group();
          doorGroup.position.set(0, 0, pz);
          doorGroup.rotation.y = side === 'south' ? 0 : Math.PI;
          const makeLeaf = (isLeft: boolean) => {
            const pivot = new THREE.Group();
            pivot.position.set(isLeft ? -doorHalf : doorHalf, 0, 0);
            const leafW = doorHalf - 0.02;
            const woodMat = new THREE.MeshStandardMaterial({ color: b.style === 'workshop' ? '#1f493c' : '#58242a', roughness: 0.58 });
            const panel = new THREE.Mesh(new THREE.BoxGeometry(leafW, 2.66, 0.11), woodMat);
            panel.position.set(isLeft ? leafW / 2 : -leafW / 2, 1.33, 0);
            const pane = new THREE.Mesh(
              new THREE.PlaneGeometry(leafW * 0.62, 0.92),
              new THREE.MeshStandardMaterial({ color: '#ffe6bd', emissive: '#ffae44', emissiveIntensity: 0.55, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
            );
            pane.position.set(isLeft ? leafW / 2 : -leafW / 2, 1.78, 0.062);
            const paneBack = pane.clone();
            paneBack.position.z = -0.062;
            const handle = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), mats.brassMat);
            handle.position.set(isLeft ? leafW - 0.14 : -leafW + 0.14, 1.12, 0.085);
            const handleBack = handle.clone();
            handleBack.position.z = -0.085;
            pivot.add(panel, pane, paneBack, handle, handleBack);
            return pivot;
          };
          const left = makeLeaf(true);
          const right = makeLeaf(false);
          doorGroup.add(left, right);
          g.add(doorGroup);
          livingRefs.doorPivots.set(b.id, { left, right, baseYaw: doorGroup.rotation.y });
        }
      }
    };
    addSide('west');
    addSide('east');
    addSide('north');
    addSide('south');

    // Dressed stone foundation plinth skirt (split cleanly around door side)
    const plinthH = 0.62;
    if (b.doorSide !== 'south') {
      const pS = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.24, plinthH, 0.24), mats.stoneMat);
      pS.position.set(0, plinthH / 2, hd + 0.04);
      g.add(pS);
    }
    if (b.doorSide !== 'north') {
      const pN = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.24, plinthH, 0.24), mats.stoneMat);
      pN.position.set(0, plinthH / 2, -hd - 0.04);
      g.add(pN);
    }
    if (b.doorSide !== 'west') {
      const pW = new THREE.Mesh(new THREE.BoxGeometry(0.24, plinthH, b.depth + 0.24), mats.stoneMat);
      pW.position.set(-hw - 0.04, plinthH / 2, 0);
      g.add(pW);
    }

    // Half-timbered corner posts & upper belt cornice
    for (const cx of [-hw, hw]) {
      for (const cz of [-hd, hd]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, h, 0.28), trimMat);
        post.position.set(cx, h / 2, cz);
        g.add(post);
      }
    }
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.34, 0.24, b.depth + 0.34), trimMat);
    cornice.position.y = h;
    g.add(cornice);

    // True steep gabled snow-covered roof with dormers & matching plaster gable walls!
    const roofAlongX = b.depth >= b.width;
    const gableRoof = buildGableRoof(b.width, b.depth, b.roofHeight + 0.65, roofAlongX, mats, b.roofColor, b.wallColor, true);
    gableRoof.position.y = h + 0.08;
    g.add(gableRoof);

    // Warm interior ceiling chandelier + glowing ambient light aura
    const chand = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffaa38', emissiveIntensity: 2.5 })
    );
    chand.position.set(0, h - 0.65, 0);
    g.add(chand);
    addGlowSprite(g, textures, 0, h - 0.8, 0, 5.2, 0.36, '#ffbe62');

    // Warm glowing mullioned windows on ALL exterior sides of enterable landmarks!
    const addWin = (wx: number, wy: number, wz: number, ry: number, arched = false) => {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 1.65), arched ? mats.windowArchedMat : mats.windowMat);
      w.position.set(wx, wy, wz);
      w.rotation.y = ry;
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 0.24), mats.snowRoofMat);
      sill.position.set(wx, wy - 0.85, wz);
      sill.rotation.y = ry;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.16, 0.22), mats.stoneMat);
      lintel.position.set(wx, wy + 0.88, wz);
      lintel.rotation.y = ry;
      g.add(w, sill, lintel);
    };
    if (b.doorSide !== 'south') {
      addWin(-hw * 0.5, 1.85, hd + 0.05, 0, b.id === 'secret_post');
      addWin(hw * 0.5, 1.85, hd + 0.05, 0, b.id === 'secret_post');
    }
    if (b.doorSide !== 'north') {
      addWin(-hw * 0.5, 1.85, -hd - 0.05, Math.PI, b.id === 'secret_post');
      addWin(hw * 0.5, 1.85, -hd - 0.05, Math.PI, b.id === 'secret_post');
    }
    if (b.doorSide !== 'west') {
      addWin(-hw - 0.05, 1.85, -hd * 0.5, -Math.PI / 2, b.id === 'secret_post');
      addWin(-hw - 0.05, 1.85, hd * 0.5, -Math.PI / 2, b.id === 'secret_post');
    }
    if (b.doorSide === 'east') {
      for (const wz of [-hd * 0.56, hd * 0.56]) {
        addWin(hw + 0.05, 1.8, wz, Math.PI / 2, b.id === 'sugarplum_cafe' || b.id === 'secret_post');
        addGlowSprite(g, textures, hw + 0.45, 1.8, wz, 3.2, 0.42, '#ffbc5a');
      }
      if (b.awningColor) {
        const aw = new THREE.Mesh(
          new THREE.BoxGeometry(1.45, 0.14, b.depth - 0.6),
          new THREE.MeshStandardMaterial({ color: '#ffffff', map: textures.awningRed, roughness: 0.8 })
        );
        aw.position.set(hw + 0.68, 3.05, 0);
        aw.rotation.z = -0.34;
        const awSnow = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, b.depth - 0.7), mats.snowRoofMat);
        awSnow.position.set(hw + 0.62, 3.17, 0);
        awSnow.rotation.z = -0.34;
        g.add(aw, awSnow);
      }
    } else if (b.doorSide === 'south') {
      for (const wx of [-hw * 0.58, hw * 0.58]) {
        addWin(wx, 1.8, hd + 0.05, 0, true);
        addGlowSprite(g, textures, wx, 1.8, hd + 0.45, 3.2, 0.42, '#ffbc5a');
      }
    }

    // ── DISTINCTIVE EXTERIOR ARCHITECTURAL RECONSTRUCTION PER ENTERABLE LANDMARK ──
    if (b.id === 'sugarplum_cafe') {
      // Twin projecting Victorian bay display windows flanking the east doorway
      for (const bz of [-hd * 0.56, hd * 0.56]) {
        const bay = buildBayWindow(0.86, 2.05, 6, mats, wallMat, mats.roofSlateMat, mats.windowArchedMat);
        bay.position.set(hw + 0.18, 0.18, bz);
        bay.rotation.y = Math.PI / 2;
        g.add(bay);
      }
      // Cross-gabled upper wing facing east square over the scalloped awning
      const cg = buildCrossGable(4.2, 4.6, 2.8, mats, '#343a47', b.wallColor, '#4e2f24');
      cg.position.set(hw - 1.75, h + 0.14, 0);
      cg.rotation.y = Math.PI / 2;
      g.add(cg);
      // Half-timbered upper frieze around side walls + gabled porch hood + wrought-iron blade sign
      const timberS = buildHalfTimberGrid(b.width - 0.4, 1.6, h - 1.7, hd + 0.05, mats, '#4e2f24', true);
      const timberN = buildHalfTimberGrid(b.width - 0.4, 1.6, h - 1.7, -hd - 0.05, mats, '#4e2f24', true);
      const cafeBlade = buildHangingBladeSign(hw + 0.12, 3.2, hd * 0.36, 0, mats, '#7a222f');
      // Twin corbeled brick chimneys with terracotta pots
      const chimA = buildBrickChimney(-hw * 0.45, h + b.roofHeight * 0.58, -hd * 0.34, 2.75, 2, mats);
      const chimB = buildBrickChimney(hw * 0.25, h + b.roofHeight * 0.46, hd * 0.42, 2.35, 2, mats);
      g.add(timberS, timberN, cafeBlade, chimA, chimB);
      chimneyPositions.push(new THREE.Vector3(b.centerX - hw * 0.45, h + b.roofHeight * 0.58 + 3.2, b.centerZ - hd * 0.34));
    }

    if (b.id === 'the_hearth') {
      // Classic English Tudor country manor lodge: jettied upper timber framing + oak corbels
      const jettyS = buildHalfTimberGrid(b.width, 1.85, h - 1.9, hd + 0.06, mats, '#3b2419', true);
      const jettyN = buildHalfTimberGrid(b.width, 1.85, h - 1.9, -hd - 0.06, mats, '#3b2419', true);
      const jettyW = buildHalfTimberGrid(b.depth, 1.85, h - 1.9, -hw - 0.06, mats, '#3b2419', true, Math.PI / 2);
      const beltJetty = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.44, 0.24, b.depth + 0.44), mats.darkWoodMat);
      beltJetty.position.y = h - 1.95;
      // Projecting exterior stone chimney breast on south wall rising to clustered brick flue pots
      const breast = new THREE.Mesh(new THREE.BoxGeometry(2.2, h + 1.8, 0.92), mats.stoneMat);
      breast.position.set(0, (h + 1.8) / 2, hd + 0.36);
      breast.castShadow = true;
      const chimCluster = buildBrickChimney(0, h + 1.7, hd + 0.38, 2.5, 3, mats, false);
      // Cross-gabled dormer wing facing east
      const hearthCross = buildCrossGable(4.0, 4.2, 2.65, mats, '#3a3338', b.wallColor, '#3b2419');
      hearthCross.position.set(hw - 1.5, h + 0.14, 0);
      hearthCross.rotation.y = Math.PI / 2;
      g.add(jettyS, jettyN, jettyW, beltJetty, breast, chimCluster, hearthCross);
      chimneyPositions.push(new THREE.Vector3(b.centerX, h + 4.7, b.centerZ + hd + 0.38));
    }

    if (b.id === 'secret_post') {
      // Georgian red-brick Royal Post Office: limestone corner quoins + louvered cupola turret + pillar box!
      const quoins = buildQuoins(b.width, h, b.depth, mats);
      const cupola = buildCupola(mats, '#264f45');
      cupola.position.set(0, h + b.roofHeight + 0.15, 0);
      // Fluted entrance pilasters & triangular Georgian pediment over east door
      for (const pz of [-1.22, 1.22]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.0, 0.28), mats.creamTrimMat);
        pil.position.set(hw + 0.14, 1.5, pz);
        g.add(pil);
      }
      const ped = new THREE.Mesh(new THREE.ConeGeometry(1.85, 0.85, 4), mats.creamTrimMat);
      ped.position.set(hw + 0.26, 3.45, 0);
      ped.rotation.y = Math.PI / 4;
      ped.scale.set(0.32, 1, 1.15);
      const postChim = buildBrickChimney(-hw * 0.48, h + b.roofHeight * 0.56, -hd * 0.32, 2.6, 2, mats);
      g.add(quoins, cupola, ped, postChim);
      chimneyPositions.push(new THREE.Vector3(b.centerX - hw * 0.48, h + b.roofHeight * 0.56 + 3.0, b.centerZ - hd * 0.32));
    }

    if (b.id === 'santas_workshop') {
      // Multi-section Toymaker Workshop: projecting front clock-gable + side timber wing + twin furnace chimneys
      const frontGable = buildCrossGable(4.4, 3.8, 2.9, mats, '#213f36', '#a85245', '#efe4d0');
      frontGable.position.set(0, h + 0.14, hd * 0.28);
      // Glowing circular workshop oculus inside front gable
      const oculusRim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.1, 8, 20), mats.creamTrimMat);
      oculusRim.position.set(0, h + 1.35, hd * 0.28 + 1.94);
      const oculus = new THREE.Mesh(new THREE.CircleGeometry(0.52, 20), mats.windowArchedMat);
      oculus.position.set(0, h + 1.35, hd * 0.28 + 1.95);
      // Asymmetric timber lean-to tool shed wing on west flank
      const leanRoof = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.16, 4.4), mats.roofSlateMat);
      leanRoof.position.set(-hw - 0.78, 2.75, 0);
      leanRoof.rotation.z = 0.36;
      const leanSnow = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 4.25), mats.snowRoofMat);
      leanSnow.position.set(-hw - 0.76, 2.86, 0);
      leanSnow.rotation.z = 0.36;
      const timberFront = buildHalfTimberGrid(b.width - 0.6, 1.5, h - 1.55, hd + 0.05, mats, '#efe4d0', true);
      // Twin tall brick furnace chimneys
      const chimW1 = buildBrickChimney(-hw * 0.52, h + b.roofHeight * 0.55, -hd * 0.3, 3.4, 2, mats);
      const chimW2 = buildBrickChimney(hw * 0.54, h + b.roofHeight * 0.52, -hd * 0.25, 2.9, 1, mats);
      g.add(frontGable, oculusRim, oculus, leanRoof, leanSnow, timberFront, chimW1, chimW2);
      chimneyPositions.push(new THREE.Vector3(b.centerX - hw * 0.52, h + b.roofHeight * 0.55 + 3.8, b.centerZ - hd * 0.3));
    }

    // Specific signature interior furnishings (100% synced with colliders & SEAT_ANCHORS!)
    if (b.interiorId === 'cafe') {
      const counter = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 4.8), mats.darkWoodMat);
      counter.position.set(-2.8, 0.5, 0);
      const glassCase = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.65, 2.0),
        new THREE.MeshStandardMaterial({ color: '#ffe6bd', transparent: true, opacity: 0.45, roughness: 0.1 })
      );
      glassCase.position.set(-2.6, 1.32, -0.5);
      for (let p = 0; p < 4; p++) {
        const cake = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.2, 10), new THREE.MeshStandardMaterial({ color: p % 2 === 0 ? '#7c2b2f' : '#e8d0ad', roughness: 0.6 }));
        cake.position.set(-2.6, 1.15, -1.1 + p * 0.42);
        g.add(cake);
      }
      const espresso = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.62, 0.8), mats.brassMat);
      espresso.position.set(-2.8, 1.32, 1.45);
      for (const tz of [-1.8, 1.8]) {
        const tTop = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.08, 14), mats.darkWoodMat);
        tTop.position.set(2.0, 0.78, tz);
        const tLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.24, 0.78, 10), mats.brassMat);
        tLeg.position.set(2.0, 0.39, tz);
        const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 8), new THREE.MeshStandardMaterial({ color: '#fff3d4', emissive: '#e8a64c', emissiveIntensity: 2.0 }));
        candle.position.set(2.0, 0.9, tz);
        g.add(tTop, tLeg, candle);
      }
      g.add(counter, glassCase, espresso);
      const barista = createCharacterRig(
        {
          name: 'Mina',
          skinTone: '#f2ccb0',
          hairStyle: 'bob',
          hairColor: '#543222',
          coatColor: '#183b32',
          trimColor: '#efe6d5',
          scarfColor: '#8c2836',
          hatStyle: 'beret',
          hatColor: '#681d2a',
          gloveColor: '#39251f',
          bootColor: '#2a1a15',
        },
        textures
      );
      barista.root.position.set(-3.75, 0, 0);
      barista.root.rotation.y = -Math.PI / 2;
      livingRefs.cafeBarista = barista;
      livingRefs.cafeServedCup.position.set(-2.35, 1.09, 0.7);
      livingRefs.cafeSteamSprite.position.set(-2.35, 1.28, 0.7);
      livingRefs.cafeSteamSprite.scale.set(0.32, 0.32, 1);
      g.add(barista.root, livingRefs.cafeServedCup, livingRefs.cafeSteamSprite);
      dressCafeInterior(g, b.width, b.depth, h, textures, mats);
    }

    if (b.interiorId === 'hearth') {
      const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.6), new THREE.MeshStandardMaterial({ color: '#ffffff', map: textures.hearthRug, roughness: 0.92 }));
      rug.rotation.x = -Math.PI / 2;
      rug.position.set(0, 0.12, 0.2);
      const fpBase = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.1, 1.2), mats.stoneMat);
      fpBase.position.set(0, 1.55, 2.7);
      const firebox = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.3, 0.75), new THREE.MeshStandardMaterial({ color: '#1b1412', roughness: 0.95 }));
      firebox.position.set(0, 0.72, 2.32);
      for (let f = 0; f < 3; f++) {
        const fl = new THREE.Mesh(
          new THREE.ConeGeometry(0.24 - f * 0.04, 0.75 + f * 0.1, 6),
          new THREE.MeshStandardMaterial({ color: f === 0 ? '#ffd26b' : '#e86a24', emissive: f === 0 ? '#ffab33' : '#d84514', emissiveIntensity: 2.6 })
        );
        fl.position.set((f - 1) * 0.36, 0.56, 2.15);
        fireFlames.push(fl);
        g.add(fl);
      }
      livingRefs.fireplaceLight = new THREE.PointLight('#ff8426', 38, 16, 1.45);
      livingRefs.fireplaceLight.position.set(0, 1.25, 1.85);
      g.add(livingRefs.fireplaceLight);
      ['#7c202e', '#183b32', '#c99d5a'].forEach((sc, i) => {
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.1), new THREE.MeshStandardMaterial({ color: sc, roughness: 0.88 }));
        stock.position.set(-0.7 + i * 0.7, 1.75, 2.08);
        const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.11), mats.creamTrimMat);
        cuff.position.set(-0.7 + i * 0.7, 1.98, 2.08);
        g.add(stock, cuff);
      });
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.2, 2.0), mats.darkWoodMat);
      shelf.position.set(-3.3, 1.1, 1.2);
      g.add(shelf);
      ['#681d2a', '#183b32', '#c99d5a', '#263850', '#7f382f'].forEach((bc, i) => {
        const bk = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.16), new THREE.MeshStandardMaterial({ color: bc, roughness: 0.8 }));
        bk.position.set(-3.16, 1.38, 0.55 + i * 0.28);
        g.add(bk);
      });
      const velvet = new THREE.MeshStandardMaterial({ color: '#6b1c2a', roughness: 0.86 });
      const sofa = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.65, 0.85), velvet);
      sofa.position.set(0, 0.42, -1.15);
      const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.9, 0.22), velvet);
      sofaBack.position.set(0, 0.72, -1.52);
      const sideSofa = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.65, 1.8), velvet);
      sideSofa.position.set(-1.95, 0.42, -0.3);
      const coffeeTable = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.42, 0.75), mats.darkWoodMat);
      coffeeTable.position.set(0, 0.24, 0.25);
      const radio = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.82, 0.45), mats.darkWoodMat);
      radio.position.set(-2.9, 0.41, -2.2);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.45, 12), mats.brassMat);
      horn.position.set(-2.9, 1.0, -2.2);
      horn.rotation.x = Math.PI * 0.35;
      const miniTree = new THREE.Mesh(createScallopedPineTierGeo(0.75, 2.2, 8), new THREE.MeshStandardMaterial({ color: '#183f33', roughness: 0.85 }));
      miniTree.position.set(2.7, 1.15, 1.4);
      const miniStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: '#fff1bd', emissive: '#f5be4f', emissiveIntensity: 2.2 }));
      miniStar.position.set(2.7, 2.35, 1.4);
      g.add(rug, fpBase, firebox, sofa, sofaBack, sideSofa, coffeeTable, radio, horn, miniTree, miniStar);
      dressHearthInterior(g, b.width, b.depth, h, textures, mats);
    }

    if (b.interiorId === 'post') {
      const desk = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.95, 3.8), mats.darkWoodMat);
      desk.position.set(-2.0, 0.48, 0);
      const cubbies = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.4, 4.0), mats.darkWoodMat);
      cubbies.position.set(-2.9, 1.4, 0);
      for (let i = 0; i < 6; i++) {
        const letter = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.24), new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#efe3cb' : '#7a222f', roughness: 0.8 }));
        letter.position.set(-1.95, 1.03, -1.2 + i * 0.45);
        g.add(letter);
      }
      g.add(desk, cubbies);
      // Connecting brass-framed archway leading to the Gift Atelier & Post Office Wing
      const atelierArch = new THREE.Group();
      atelierArch.position.set(-1.3, 0, -2.86);
      const aFrame = new THREE.Mesh(
        new THREE.BoxGeometry(1.56, 2.55, 0.16),
        new THREE.MeshStandardMaterial({ color: '#d4a359', roughness: 0.3, metalness: 0.8 })
      );
      aFrame.position.y = 1.275;
      const aDoor = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 2.38, 0.2),
        new THREE.MeshStandardMaterial({ color: '#6b1927', roughness: 0.72 })
      );
      aDoor.position.y = 1.19;
      const aKnob = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 8, 8),
        new THREE.MeshStandardMaterial({ color: '#f3d494', roughness: 0.25, metalness: 0.85 })
      );
      aKnob.position.set(0.46, 1.08, 0.14);
      atelierArch.add(aFrame, aDoor, aKnob);
      g.add(atelierArch);
      dressPostOfficeInterior(g, b.width, b.depth, h, textures, mats);
    }

    if (b.interiorId === 'workshop') {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.92, 1.4), mats.darkWoodMat);
      bench.position.set(0, 0.46, -2.0);
      ['#681d2a', '#183b32', '#c99d5a', '#e8d8be'].forEach((col, i) => {
        const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.95, 10), new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 }));
        roll.rotation.z = Math.PI / 2;
        roll.position.set(-1.9 + i * 1.15, 1.06, -2.0);
        g.add(roll);
      });
      g.add(bench);
      dressWorkshopInterior(g, b.width, b.depth, h, textures, mats);
    }

    // English Castle-Inspired Manor corner turrets on The Hearth & Secret Post Office
    if (b.id === 'the_hearth' || b.id === 'secret_post') {
      const isHearth = b.id === 'the_hearth';
      const turretCorners = isHearth
        ? [[hw + 0.15, -hd - 0.15], [hw + 0.15, hd + 0.15]]
        : [[hw + 0.15, -hd - 0.15]];
      for (const [tx, tz] of turretCorners) {
        const tR = 0.82;
        const tH = h + (isHearth ? 2.0 : 2.5);
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(tR, tR * 1.08, tH, 10), isHearth ? mats.stoneMat : mats.brickMat);
        tower.position.set(tx, tH / 2, tz);
        tower.castShadow = true;
        const corbel = new THREE.Mesh(new THREE.CylinderGeometry(tR * 1.18, tR * 0.98, 0.35, 10), mats.creamTrimMat);
        corbel.position.set(tx, tH - 0.15, tz);
        const spire = new THREE.Mesh(new THREE.ConeGeometry(tR * 1.24, 2.5, 10), mats.roofSlateMat);
        spire.position.set(tx, tH + 1.48, tz);
        const spireSnow = new THREE.Mesh(new THREE.ConeGeometry(tR * 1.02, 1.32, 10), mats.snowRoofMat);
        spireSnow.position.set(tx, tH + 2.2, tz);
        const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mats.brassMat);
        finial.position.set(tx, tH + 2.88, tz);
        const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.94), mats.windowArchedMat);
        slit.position.set(tx + tR + 0.04, h * 0.78, tz);
        slit.rotation.y = Math.PI / 2;
        g.add(tower, corbel, spire, spireSnow, finial, slit);
      }
      const archRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.16, 8, 16, Math.PI), mats.stoneMat);
      archRing.rotation.y = Math.PI / 2;
      archRing.position.set(hw + 0.14, 2.55, 0);
      const archSnow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 2.65), mats.snowRoofMat);
      archSnow.position.set(hw + 0.14, 3.05, 0);
      g.add(archRing, archSnow);
    }

    // Hand-painted English shopfront fascia signboard over entrance doorway!
    const enterSignTex = textures.shopSigns[b.id];
    if (enterSignTex) {
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(2.9, 0.62, 0.1),
        new THREE.MeshStandardMaterial({ map: enterSignTex, roughness: 0.5 })
      );
      if (b.doorSide === 'east') {
        signBoard.position.set(hw + 0.24, 3.88, 0);
        signBoard.rotation.y = Math.PI / 2;
      } else {
        signBoard.position.set(0, 3.88, hd + 0.24);
      }
      g.add(signBoard);
    }
    return g;
  }

  // ── RECONSTRUCTED NON-ENTERABLE LANDMARKS & INDIVIDUAL ENGLISH COTTAGES / SHOPS ──
  const hw = b.width / 2;
  const hd = b.depth / 2;

  const body = new THREE.Mesh(new THREE.BoxGeometry(b.width, b.height, b.depth), wallMat);
  body.position.y = b.height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Dressed stone foundation plinth + belt course
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.34, 0.88, b.depth + 0.34), mats.stoneMat);
  plinth.position.y = 0.44;
  g.add(plinth);
  if (b.height >= 4.8) {
    const belt = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.24, 0.2, b.depth + 0.24), trimMat);
    belt.position.y = 2.65;
    g.add(belt);
  }

  // Distinct roof type per building (NO cloned boxes!)
  if (b.id === 'house_w1' || b.id === 'house_ne1') {
    // Flared Victorian mansard roof with gilded cresting & pedimented dormers
    const mansard = buildMansardRoof(b.width, b.depth, b.roofHeight * 0.72, mats, b.roofColor);
    mansard.position.y = b.height;
    g.add(mansard);
  } else if (b.style === 'station') {
    // Grand Victorian Barrel-Vaulted Glass-and-Iron Train Shed Roof!
    const barrelLen = b.depth + 1.0;
    const barrelR = b.width * 0.54;
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(barrelR, barrelR, barrelLen, 20, 1, false, 0, Math.PI),
      mats.roofSlateMat
    );
    barrel.rotation.z = Math.PI / 2;
    barrel.rotation.y = Math.PI / 2;
    barrel.scale.set(1, 0.72, 1);
    barrel.position.set(0, b.height - 0.1, 0);
    const snowCap = new THREE.Mesh(
      new THREE.CylinderGeometry(barrelR + 0.08, barrelR + 0.08, barrelLen - 0.2, 20, 1, false, 0.2, Math.PI - 0.4),
      mats.snowRoofMat
    );
    snowCap.rotation.z = Math.PI / 2;
    snowCap.rotation.y = Math.PI / 2;
    snowCap.scale.set(1, 0.72, 1);
    snowCap.position.set(0, b.height - 0.04, 0);
    // Glowing arched semicircular train-shed gable windows on North & South ends
    for (const ez of [-barrelLen / 2 + 0.05, barrelLen / 2 - 0.05]) {
      const archGlass = new THREE.Mesh(new THREE.CircleGeometry(barrelR * 0.86, 20, 0, Math.PI), mats.windowArchedMat);
      archGlass.position.set(0, b.height, ez);
      archGlass.scale.set(1, 0.68, 1);
      if (ez < 0) archGlass.rotation.y = Math.PI;
      const archRib = new THREE.Mesh(new THREE.TorusGeometry(barrelR * 0.88, 0.14, 8, 22, Math.PI), mats.ironMat);
      archRib.position.set(0, b.height, ez);
      archRib.scale.set(1, 0.68, 1);
      g.add(archGlass, archRib);
    }
    g.add(barrel, snowCap);
  } else {
    const roofAlongX = b.depth > b.width;
    const gableRoof = buildGableRoof(b.width, b.depth, b.roofHeight + 0.45, roofAlongX, mats, b.roofColor, b.wallColor, b.width >= 5.2);
    gableRoof.position.y = b.height;
    g.add(gableRoof);
  }

  // Storefront striped awning for shops
  if (b.awningColor) {
    const isGreen = b.awningColor === '#183b32';
    const aw = new THREE.Mesh(
      new THREE.BoxGeometry(b.width - 0.75, 0.14, 1.22),
      new THREE.MeshStandardMaterial({ color: '#ffffff', map: isGreen ? textures.awningGreen : textures.awningRed, roughness: 0.8 })
    );
    aw.position.set(0, 2.56, hd + 0.52);
    aw.rotation.x = 0.34;
    const awSnow = new THREE.Mesh(new THREE.BoxGeometry(b.width - 0.9, 0.1, 1.0), mats.snowRoofMat);
    awSnow.position.set(0, 2.67, hd + 0.45);
    awSnow.rotation.x = 0.34;
    g.add(aw, awSnow);
  }

  // Multi-pane glowing windows with stone lintels, snow sills & ground-floor flower boxes
  const stories = Math.max(1, Math.floor(b.height / 2.2));
  for (let s = 0; s < stories; s++) {
    const wy = 1.55 + s * 2.05;
    if (wy > b.height - 0.72) continue;
    const winMat = (s === stories - 1 && (b.style === 'victorian' || b.id === 'house_ne1')) ? mats.windowArchedMat : mats.windowMat;
    for (const wx of [-b.width * 0.26, b.width * 0.26]) {
      const wf = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 1.32), winMat);
      wf.position.set(wx, wy, hd + 0.045);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.14, 0.24), mats.snowRoofMat);
      sill.position.set(wx, wy - 0.68, hd + 0.1);
      const lint = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.14, 0.2), mats.stoneMat);
      lint.position.set(wx, wy + 0.72, hd + 0.08);
      const wb = wf.clone();
      wb.position.z = -hd - 0.045;
      wb.rotation.y = Math.PI;
      g.add(wf, sill, lint, wb);
      if (s === 0) {
        const planter = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.18, 0.24), mats.darkWoodMat);
        planter.position.set(wx, wy - 0.78, hd + 0.16);
        const foliage = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 0.2), mats.wreathMat);
        foliage.position.set(wx, wy - 0.66, hd + 0.17);
        const berry = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), mats.berryRedMat);
        berry.position.set(wx - 0.2, wy - 0.61, hd + 0.24);
        const berry2 = berry.clone();
        berry2.position.x = wx + 0.2;
        g.add(planter, foliage, berry, berry2);
      }
      if (s === 0 && wx < 0) addGlowSprite(g, textures, wx, wy, hd + 0.42, 2.2, 0.2, '#ffbc5a');
    }
    for (const wz of [-b.depth * 0.24, b.depth * 0.24]) {
      const wl = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.32), winMat);
      wl.position.set(-hw - 0.045, wy, wz);
      wl.rotation.y = -Math.PI / 2;
      const wr = wl.clone();
      wr.position.x = hw + 0.045;
      wr.rotation.y = Math.PI / 2;
      g.add(wl, wr);
    }
  }

  // ── INDIVIDUAL 3D ARCHITECTURE PER BUILDING ID (ZERO REPETITIVE COPIES!) ──
  if (b.id === 'house_w1') {
    // Holly Gables / General Store: Georgian stone quoins, chamfered bay shopfront & green paneled door hood
    g.add(buildQuoins(b.width, b.height, b.depth, mats));
    const bay = buildBayWindow(1.05, 2.2, 6, mats, wallMat, mats.roofSlateMat, mats.windowMat);
    bay.position.set(-b.width * 0.2, 0.25, hd + 0.25);
    const door = buildArchPorch(1.55, 0.72, 2.35, mats, '#2f3845', true, '#183b32');
    door.position.set(b.width * 0.22, 0, hd + 0.02);
    g.add(bay, door);
    g.add(buildBrickChimney(hw * 0.45, b.height + b.roofHeight * 0.56, -hd * 0.12, 2.5, 2, mats));
  } else if (b.id === 'house_w2') {
    // Bramble House: Asymmetric L-shaped Tudor cottage with jettied upper storey & cross-gable wing!
    g.add(buildHalfTimberGrid(b.width - 0.15, b.height * 0.5, b.height * 0.48, hd + 0.06, mats, '#3b2419', true));
    const jetty = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.44, 0.26, b.depth + 0.44), mats.darkWoodMat);
    jetty.position.y = b.height * 0.48;
    const cross = buildCrossGable(3.6, b.depth + 1.25, 2.65, mats, '#2d3741', b.wallColor, '#3b2419');
    cross.position.set(-hw * 0.22, b.height, 0.2);
    const stoop = buildArchPorch(1.6, 0.85, 2.35, mats, '#2d3741', true, '#542a22');
    stoop.position.set(hw * 0.22, 0, hd + 0.04);
    g.add(jetty, cross, stoop);
    g.add(buildBrickChimney(hw * 0.36, b.height + b.roofHeight * 0.5, -hd * 0.2, 2.8, 3, mats));
  } else if (b.id === 'house_nw1') {
    // Tinsel Bakery / Christmas Bakery: red-brick bakehouse, bowed display window, projecting oven chimney & cross-gable!
    const bow = buildBayWindow(1.12, 2.0, 8, mats, wallMat, mats.roofSlateMat, mats.windowArchedMat);
    bow.position.set(0, 0.22, hd + 0.22);
    const bakeCross = buildCrossGable(3.4, 3.8, 2.55, mats, '#323642', '#d9c2b2', '#4a2b20');
    bakeCross.position.set(0, b.height, hd * 0.18);
    const ovenChim = new THREE.Mesh(new THREE.BoxGeometry(1.5, b.height + 1.2, 0.85), mats.stoneMat);
    ovenChim.position.set(-hw - 0.35, (b.height + 1.2) / 2, -hd * 0.1);
    const blade = buildHangingBladeSign(hw + 0.08, 3.1, hd * 0.32, 0, mats, '#183b32');
    g.add(bow, bakeCross, ovenChim, blade);
    g.add(buildBrickChimney(-hw - 0.35, b.height + 1.15, -hd * 0.1, 2.3, 2, mats));
  } else if (b.id === 'house_sw1') {
    // Velvet Tailor: Storybook cottage with wide eyebrow front dormer, louvered green shutters & timber stoop
    const shutterMat = new THREE.MeshStandardMaterial({ color: '#183b32', roughness: 0.72 });
    for (const wx of [-b.width * 0.26, b.width * 0.26]) {
      for (const s of [-1, 1]) {
        const sh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.32, 0.08), shutterMat);
        sh.position.set(wx + s * 0.62, 1.55, hd + 0.07);
        g.add(sh);
      }
    }
    const eyebrow = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 1.2, 12, 1, false, 0, Math.PI), mats.snowRoofMat);
    eyebrow.rotation.x = Math.PI / 2;
    eyebrow.scale.set(1.2, 0.55, 1);
    eyebrow.position.set(0, b.height + 1.15, hd * 0.32);
    const ebWin = new THREE.Mesh(new THREE.CircleGeometry(0.55, 14), mats.windowArchedMat);
    ebWin.position.set(0, b.height + 1.18, hd * 0.32 + 0.62);
    const stoop = buildArchPorch(1.65, 0.85, 2.3, mats, '#30343f', true, '#681d2a');
    stoop.position.set(0, 0, hd + 0.04);
    g.add(eyebrow, ebWin, stoop);
    g.add(buildBrickChimney(hw * 0.34, b.height + b.roofHeight * 0.55, -hd * 0.16, 2.4, 2, mats));
  } else if (b.id === 'house_s1') {
    // Pinecone Cottage: Chocolate-box low cottage with sweeping cat-slide roof wing & glowing round attic oculus
    const catSlide = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, b.depth + 0.7), mats.roofSlateMat);
    catSlide.position.set(hw + 0.9, 2.65, 0);
    catSlide.rotation.z = -0.58;
    const catSnow = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, b.depth + 0.65), mats.snowRoofMat);
    catSnow.position.set(hw + 0.92, 2.78, 0);
    catSnow.rotation.z = -0.58;
    const oculusRim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 8, 16), mats.darkWoodMat);
    oculusRim.position.set(0, b.height + 1.25, hd + 0.06);
    const oculus = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), mats.windowArchedMat);
    oculus.position.set(0, b.height + 1.25, hd + 0.07);
    const stoop = buildArchPorch(1.55, 0.78, 2.15, mats, '#2f3d3b', true, '#4e2e21');
    stoop.position.set(0, 0, hd + 0.04);
    const endChim = new THREE.Mesh(new THREE.BoxGeometry(1.15, b.height + 1.35, 1.3), mats.stoneMat);
    endChim.position.set(-hw - 0.35, (b.height + 1.35) / 2, 0);
    g.add(catSlide, catSnow, oculusRim, oculus, stoop, endChim);
    g.add(buildBrickChimney(-hw - 0.35, b.height + 1.25, 0, 2.1, 2, mats, false));
  } else if (b.id === 'house_e1') {
    // Lantern Inn / Bookshop: 3-storey Victorian townhouse with double-height oriel bay, Juliette balcony & quoins
    g.add(buildQuoins(b.width, b.height, b.depth, mats));
    const oriel = buildBayWindow(1.0, 4.15, 6, mats, wallMat, mats.roofSlateMat, mats.windowArchedMat);
    oriel.position.set(0, 0.28, hd + 0.22);
    const twinCross = buildCrossGable(3.8, b.depth + 0.5, 2.75, mats, '#343844', b.wallColor, '#3e261f');
    twinCross.position.set(0, b.height, 0);
    const blade = buildHangingBladeSign(hw + 0.1, 3.25, hd * 0.28, 0, mats, '#1b4735');
    g.add(oriel, twinCross, blade);
    g.add(buildBrickChimney(hw * 0.32, b.height + b.roofHeight * 0.55, -hd * 0.16, 2.9, 2, mats));
  } else if (b.id === 'house_e2') {
    // Caroler Hall: Tudor timber guildhall with heavy curved oak jetty brackets & king-post cross-gable
    g.add(buildHalfTimberGrid(b.width - 0.1, b.height * 0.55, b.height * 0.44, hd + 0.06, mats, '#5c232d', true));
    const jetty = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.48, 0.26, b.depth + 0.48), mats.darkWoodMat);
    jetty.position.y = b.height * 0.44;
    for (const bx of [-hw * 0.7, 0, hw * 0.7]) {
      const corb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.36), mats.darkWoodMat);
      corb.position.set(bx, b.height * 0.38, hd + 0.12);
      g.add(corb);
    }
    const hallGable = buildCrossGable(3.5, b.depth + 0.6, 2.65, mats, '#313640', b.wallColor, '#5c232d');
    hallGable.position.set(0, b.height, 0.15);
    const hood = buildArchPorch(1.7, 0.85, 2.4, mats, '#313640', true, '#5c232d');
    hood.position.set(0, 0, hd + 0.02);
    g.add(jetty, hallGable, hood);
    g.add(buildBrickChimney(-hw * 0.36, b.height + b.roofHeight * 0.55, -hd * 0.2, 2.45, 2, mats));
  } else if (b.id === 'house_ne1') {
    // Nutcracker Shop / Gift Boutique: fluted cream pilasters, double arched showcase windows & recessed burgundy door
    for (const px of [-hw + 0.18, -hw * 0.34, hw * 0.34, hw - 0.18]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.28, b.height, 0.22), mats.creamTrimMat);
      pil.position.set(px, b.height / 2, hd + 0.08);
      g.add(pil);
    }
    const portico = buildArchPorch(1.6, 0.78, 2.45, mats, '#2f3845', true, '#681d2a');
    portico.position.set(0, 0, hd + 0.04);
    const blade = buildHangingBladeSign(hw + 0.1, 3.25, hd * 0.3, 0, mats, '#681d2a');
    g.add(portico, blade);
    g.add(buildBrickChimney(hw * 0.35, b.height + b.roofHeight * 0.52, -hd * 0.22, 2.6, 2, mats));
  } else if (b.id === 'house_n1') {
    // Starlight Chalet: Alpine-English residence with wide upper balcony balustrade, turned spindles & green shutters
    const balcFloor = new THREE.Mesh(new THREE.BoxGeometry(b.width * 0.84, 0.2, 0.96), mats.darkWoodMat);
    balcFloor.position.set(0, 2.78, hd + 0.48);
    const balcRail = new THREE.Mesh(new THREE.BoxGeometry(b.width * 0.84, 0.14, 0.12), mats.darkWoodMat);
    balcRail.position.set(0, 3.52, hd + 0.88);
    const balcSnow = new THREE.Mesh(new THREE.BoxGeometry(b.width * 0.86, 0.09, 0.24), mats.snowRoofMat);
    balcSnow.position.set(0, 3.63, hd + 0.86);
    g.add(balcFloor, balcRail, balcSnow);
    for (let bi = -3; bi <= 3; bi++) {
      const bal = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.68, 8), mats.darkWoodMat);
      bal.position.set(bi * 0.66, 3.14, hd + 0.88);
      g.add(bal);
    }
    const shutterMat = new THREE.MeshStandardMaterial({ color: '#183b32', roughness: 0.74 });
    for (const wx of [-b.width * 0.26, b.width * 0.26]) {
      for (const s of [-1, 1]) {
        const sh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.32, 0.08), shutterMat);
        sh.position.set(wx + s * 0.62, 1.55, hd + 0.07);
        g.add(sh);
      }
    }
    g.add(buildBrickChimney(-hw * 0.34, b.height + b.roofHeight * 0.56, -hd * 0.16, 2.35, 2, mats, true));
  } else if (b.id === 'house_mid_w') {
    // Candleworks / Flower & Wreath Shop: glass-roofed lean-to floral conservatory wing + jettied gable
    const consFrame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.2, 3.2), mats.creamTrimMat);
    consFrame.position.set(hw + 0.85, 1.1, 0);
    const consGlass = new THREE.Mesh(
      new THREE.BoxGeometry(1.78, 1.55, 2.95),
      new THREE.MeshStandardMaterial({ color: '#ffd998', emissive: '#ffaa44', emissiveIntensity: 0.85, transparent: true, opacity: 0.62 })
    );
    consGlass.position.set(hw + 0.86, 1.48, 0);
    const consRoof = new THREE.Mesh(
      new THREE.BoxGeometry(1.95, 0.1, 3.35),
      new THREE.MeshStandardMaterial({ color: '#cce4f2', transparent: true, opacity: 0.55, roughness: 0.15, metalness: 0.2 })
    );
    consRoof.position.set(hw + 0.9, 2.52, 0);
    consRoof.rotation.z = -0.38;
    const timberUpper = buildHalfTimberGrid(b.width - 0.2, 1.85, b.height - 1.9, hd + 0.06, mats, '#3a241b', true);
    const blade = buildHangingBladeSign(-hw - 0.08, 3.15, hd * 0.24, Math.PI, mats, '#681d2a');
    g.add(consFrame, consGlass, consRoof, timberUpper, blade);
    g.add(buildBrickChimney(-hw * 0.24, b.height + b.roofHeight * 0.55, -hd * 0.16, 2.5, 2, mats));
  } else if (b.style === 'station') {
    // GRAND VICTORIAN RAILWAY STATION: limestone quoins, clock gable, arched double door & scalloped iron canopy!
    g.add(buildQuoins(b.width, b.height, b.depth, mats));
    const pediment = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.55, 0.8), mats.brickMat);
    pediment.position.set(0, b.height + 1.05, hd + 0.22);
    const pedCap = new THREE.Mesh(new THREE.ConeGeometry(2.38, 1.4, 4), mats.roofSlateMat);
    pedCap.rotation.y = Math.PI / 4;
    pedCap.position.set(0, b.height + 2.95, hd + 0.22);
    const clockRim = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.1, 10, 24), mats.brassMat);
    clockRim.position.set(0, b.height + 1.25, hd + 0.65);
    const clockFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.82, 24),
      new THREE.MeshStandardMaterial({ color: '#ffffff', map: textures.clockFace, emissive: '#f5be4f', emissiveIntensity: 0.72 })
    );
    clockFace.position.set(0, b.height + 1.25, hd + 0.67);
    g.add(pediment, pedCap, clockRim, clockFace);

    // Painted CENTRAL STATION fascia sign
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 640;
    signCanvas.height = 112;
    const sctx = signCanvas.getContext('2d')!;
    sctx.fillStyle = '#183b32';
    sctx.fillRect(0, 0, 640, 112);
    sctx.strokeStyle = '#d4a359';
    sctx.lineWidth = 8;
    sctx.strokeRect(8, 8, 624, 96);
    sctx.fillStyle = '#fbf3e0';
    sctx.font = 'bold 42px Georgia, serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('CENTRAL STATION', 320, 58);
    const stTex = new THREE.CanvasTexture(signCanvas);
    stTex.colorSpace = THREE.SRGBColorSpace;
    const stSign = new THREE.Mesh(
      new THREE.BoxGeometry(b.width * 0.78, 0.68, 0.14),
      [
        mats.darkWoodMat, mats.darkWoodMat, mats.darkWoodMat, mats.darkWoodMat,
        new THREE.MeshStandardMaterial({ map: stTex, roughness: 0.45 }),
        new THREE.MeshStandardMaterial({ map: stTex, roughness: 0.45 }),
      ]
    );
    stSign.position.set(0, 3.38, hd + 0.25);
    g.add(stSign);

    // Covered Victorian cast-iron canopy along front concourse with decorative scalloped valance trim
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.85, 0.18, 2.2), mats.ironMat);
    canopy.position.set(0, 2.95, hd + 1.05);
    const canSnow = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.65, 0.1, 2.0), mats.snowRoofMat);
    canSnow.position.set(0, 3.07, hd + 1.05);
    const valance = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.82, 0.24, 0.08), mats.creamTrimMat);
    valance.position.set(0, 2.78, hd + 2.1);
    g.add(canopy, canSnow, valance);
    for (const px of [-b.width * 0.44, 0, b.width * 0.44]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.95, 8), mats.ironMat);
      col.position.set(px, 1.48, hd + 1.95);
      const baseFoot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.32), mats.stoneMat);
      baseFoot.position.set(px, 0.13, hd + 1.95);
      g.add(col, baseFoot);
    }

    const doorArch = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.35, 0.24), new THREE.MeshStandardMaterial({ color: '#58242a', roughness: 0.5 }));
    doorArch.position.set(0, 1.18, hd + 0.1);
    const transom = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.68), mats.windowArchedMat);
    transom.position.set(0, 2.15, hd + 0.23);
    const stGar = makeGarlandSwag(b.width + 0.2, 0.28, mats, 9);
    stGar.position.set(0, 2.72, hd + 2.14);
    for (const lx of [-1.05, 1.05]) {
      const lan = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.24, 0.18),
        new THREE.MeshStandardMaterial({ color: '#fff2c2', emissive: '#ffaa38', emissiveIntensity: 2.3 })
      );
      lan.position.set(lx, 1.75, hd + 0.24);
      g.add(lan);
    }
    g.add(doorArch, transom, stGar);
    g.add(
      buildBrickChimney(-hw * 0.56, b.height + 0.85, -hd * 0.22, 2.9, 2, mats),
      buildBrickChimney(hw * 0.56, b.height + 0.85, -hd * 0.22, 2.9, 2, mats)
    );
  }

  // Hand-painted English shopfront fascia signboard for surrounding commercial buildings!
  const shopTex = textures.shopSigns[b.id];
  if (shopTex && b.style !== 'station') {
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(b.width - 0.8, 3.1), 0.62, 0.1),
      new THREE.MeshStandardMaterial({ map: shopTex, roughness: 0.48 })
    );
    sign.position.set(0, 3.05, hd + 0.18);
    g.add(sign);
  }

  // Corner timber pilasters
  for (const cx of [-hw, hw]) {
    for (const cz of [-hd, hd]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, b.height, 0.24), trimMat);
      post.position.set(cx, b.height / 2, cz);
      g.add(post);
    }
  }
  chimneyPositions.push(new THREE.Vector3(b.centerX + hw * 0.24, b.height + b.roofHeight * 0.56 + 1.85, b.centerZ - hd * 0.15));

  // Cohesive English Castle-Inspired Manor corner turrets on Lantern Inn & Tinsel Bakery
  if (b.id === 'house_e1' || b.id === 'house_nw1') {
    const corners = b.id === 'house_e1'
      ? [[-hw, hd], [hw, hd]]
      : [[-hw, hd], [hw, hd], [-hw, -hd]];
    for (const [tx, tz] of corners) {
      const tR = 0.74;
      const tH = b.height + 1.6;
      const tur = new THREE.Mesh(new THREE.CylinderGeometry(tR, tR * 1.06, tH, 8), b.id === 'house_nw1' ? mats.brickMat : mats.stoneMat);
      tur.position.set(tx, tH / 2, tz);
      tur.castShadow = true;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(tR * 1.18, tR * 0.98, 0.28, 8), mats.creamTrimMat);
      collar.position.set(tx, tH - 0.12, tz);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(tR * 1.28, 2.55, 8), mats.roofSlateMat);
      cone.position.set(tx, tH + 1.42, tz);
      const snowC = new THREE.Mesh(new THREE.ConeGeometry(tR * 1.05, 1.32, 8), mats.snowRoofMat);
      snowC.position.set(tx, tH + 2.16, tz);
      const fin = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), mats.brassMat);
      fin.position.set(tx, tH + 2.86, tz);
      g.add(tur, collar, cone, snowC, fin);
    }
    const balcDeck = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.16, 0.62), mats.stoneMat);
    balcDeck.position.set(0, 2.85, hd + 0.32);
    const balcRail = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.08, 0.06), mats.ironMat);
    balcRail.position.set(0, 3.45, hd + 0.58);
    g.add(balcDeck, balcRail);
    for (let bi = -3; bi <= 3; bi++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.58, 0.05), mats.ironMat);
      bar.position.set(bi * 0.3, 3.16, hd + 0.58);
      g.add(bar);
    }
  }

  return g;
}

import * as THREE from 'three';
import { TextureBundle } from '../textures';
import { DressingMats, makeGarlandSwag } from './interiorDressing';
import { GiftShopStage, GiftShopWrapOptions, GiftSize, SnowmanState } from '../types';
import { DEFAULT_SNOWMAN, GIFT_SIZE_META } from '../avatarLogic';
import { createCharacterRig, CharacterRig } from './avatarBuilder';
import { RADIO_PARLOUR_ANCHOR } from '../worldData';

export interface NewDestinationHandles {
  updateSnowman: (state: SnowmanState) => void;
  addUnderTreeGift: (color: string, ribbonColor: string, size: GiftSize) => void;
  setGiftShopSequence: (stage: GiftShopStage | null, opts: GiftShopWrapOptions | null, stageP: number, time: number) => void;
  triggerPetReaction: (petId: 'barnaby' | 'mittens' | 'tilly' | 'snowdrop', nowTime: number) => void;
  setDayNight: (nightAmt: number) => void;
  animate: (time: number, isPlayingRadio: boolean) => void;
}

function makePaintedLabel(text: string, bg: string, fg: string, width = 2.6, height = 0.56): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 112;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = '#d4a459';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 96);
  ctx.fillStyle = fg;
  ctx.font = 'bold 40px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 58);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildDynamicSnowman(mats: DressingMats): {
  group: THREE.Group;
  apply: (s: SnowmanState) => void;
} {
  const group = new THREE.Group();
  const snowMat = mats.snowRoofMat;
  const coalMat = new THREE.MeshStandardMaterial({ color: '#1b1b1f', roughness: 0.75 });
  const carrotMat = new THREE.MeshStandardMaterial({ color: '#df6c20', roughness: 0.65 });
  const buttonNoseMat = new THREE.MeshStandardMaterial({ color: '#7a222f', roughness: 0.5 });
  const twigMat = mats.darkWoodMat;
  const scarfMat = new THREE.MeshStandardMaterial({ color: '#8c2230', roughness: 0.88 });
  const hatMat = new THREE.MeshStandardMaterial({ color: '#1c1d22', roughness: 0.65 });

  // Snowball stages
  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 14), snowMat);
  b1.position.y = 0.48;
  b1.castShadow = true;
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 14), snowMat);
  b2.position.y = 1.18;
  b2.castShadow = true;
  const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), snowMat);
  b3.position.y = 1.72;
  b3.castShadow = true;

  // Coal buttons on torso
  const torsoBtns = new THREE.Group();
  for (const by of [1.05, 1.24, 1.4]) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), coalMat);
    btn.position.set(0, by, -0.37);
    torsoBtns.add(btn);
  }

  // Eyes
  const eyesG = new THREE.Group();
  for (const ex of [-0.09, 0.09]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), coalMat);
    eye.position.set(ex, 1.78, -0.25);
    eyesG.add(eye);
  }

  // Nose variants
  const noseCarrot = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.28, 10), carrotMat);
  noseCarrot.rotation.x = -Math.PI / 2;
  noseCarrot.position.set(0, 1.71, -0.36);
  const noseButton = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), buttonNoseMat);
  noseButton.position.set(0, 1.71, -0.27);

  // Pebble smile
  const mouthG = new THREE.Group();
  for (let i = -2; i <= 2; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), coalMat);
    p.position.set(i * 0.052, 1.62 + (i * i) * 0.008, -0.245 + Math.abs(i) * 0.015);
    mouthG.add(p);
  }

  // Twig arms
  const armsG = new THREE.Group();
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.034, 0.68, 6), twigMat);
    arm.position.set(s * 0.56, 1.24, 0);
    arm.rotation.z = s * 1.15;
    armsG.add(arm);
  }

  // Scarf
  const scarfG = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.068, 8, 16), scarfMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.49;
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.045), scarfMat);
  tail.position.set(0.18, 1.28, -0.24);
  tail.rotation.z = -0.22;
  scarfG.add(ring, tail);

  // Hats
  const hatTop = new THREE.Group();
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 14), hatMat);
  brim.position.y = 1.96;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.34, 14), hatMat);
  crown.position.y = 2.13;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.218, 0.22, 0.06, 14), mats.berryRedMat);
  band.position.y = 2.01;
  hatTop.add(brim, crown, band);

  const hatBeanie = new THREE.Group();
  const bDome = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hatMat);
  bDome.position.y = 1.9;
  const bPom = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), snowMat);
  bPom.position.y = 2.16;
  hatBeanie.add(bDome, bPom);

  const hatBucket = new THREE.Group();
  const bk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.3, 12), mats.ironMat);
  bk.position.y = 2.06;
  hatBucket.add(bk);

  group.add(b1, b2, b3, torsoBtns, eyesG, noseCarrot, noseButton, mouthG, armsG, scarfG, hatTop, hatBeanie, hatBucket);

  const apply = (s: SnowmanState) => {
    b1.visible = s.snowballs >= 1;
    b2.visible = s.snowballs >= 2;
    torsoBtns.visible = s.snowballs >= 2;
    b3.visible = s.snowballs >= 3;
    eyesG.visible = s.snowballs >= 3 && s.eyes;
    noseCarrot.visible = s.snowballs >= 3 && s.nose === 'carrot';
    noseButton.visible = s.snowballs >= 3 && s.nose === 'button';
    mouthG.visible = s.snowballs >= 3 && s.mouth;
    armsG.visible = s.snowballs >= 2 && s.arms;
    scarfG.visible = s.snowballs >= 2 && Boolean(s.scarfColor);
    if (s.scarfColor) scarfMat.color.set(s.scarfColor);
    hatMat.color.set(s.hatColor || '#1c1d22');
    hatTop.visible = s.snowballs >= 3 && s.hatStyle === 'tophat';
    hatBeanie.visible = s.snowballs >= 3 && s.hatStyle === 'beanie';
    hatBucket.visible = s.snowballs >= 3 && s.hatStyle === 'bucket';
  };
  apply(DEFAULT_SNOWMAN);
  return { group, apply };
}

export function buildNewDestinations(
  root: THREE.Group,
  textures: TextureBundle,
  mats: DressingMats
): NewDestinationHandles {
  const placedGiftsGroup = new THREE.Group();
  root.add(placedGiftsGroup);
  let placedCount = 0;

  // ── 1. SNOWMAN-MAKING GARDEN (-3.2, 0, 16.5) ──
  const smGarden = new THREE.Group();
  smGarden.position.set(-3.2, 0, 16.5);
  const patch = new THREE.Mesh(
    new THREE.CylinderGeometry(2.4, 2.6, 0.08, 22),
    mats.snowRoofMat
  );
  patch.position.y = 0.03;
  // Snowball supply piles beside the build spot
  for (const [px, pz, r] of [[-1.55, 0.7, 0.34], [-1.15, 1.12, 0.24], [1.45, 0.85, 0.28]]) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mats.snowRoofMat);
    ball.position.set(px, r * 0.75, pz);
    smGarden.add(ball);
  }
  const smSignPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.35, 8), mats.darkWoodMat);
  smSignPost.position.set(1.55, 0.68, -0.8);
  const smTex = makePaintedLabel('SNOWMAN GARDEN', '#183b32', '#f7eedf');
  const smBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 0.34, 0.06),
    new THREE.MeshStandardMaterial({ map: smTex, roughness: 0.7 })
  );
  smBoard.position.set(1.55, 1.28, -0.8);
  smBoard.rotation.y = -0.35;
  const snowman = buildDynamicSnowman(mats);
  smGarden.add(patch, smSignPost, smBoard, snowman.group);
  root.add(smGarden);

  // ── 2. CHRISTMAS RADIO PARLOUR PAVILION (10.6, 0, -2.0) ──
  const radioG = new THREE.Group();
  radioG.position.set(RADIO_PARLOUR_ANCHOR.x, 0, RADIO_PARLOUR_ANCHOR.z);
  radioG.rotation.y = RADIO_PARLOUR_ANCHOR.rotationY;
  const rDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 3.6), mats.darkWoodMat);
  rDeck.position.y = 0.08;
  const rRug = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 2.5),
    new THREE.MeshStandardMaterial({ map: textures.hearthRug, roughness: 0.92 })
  );
  rRug.rotation.x = -Math.PI / 2;
  rRug.position.y = 0.17;
  for (const [px, pz] of [[-1.95, -1.55], [1.95, -1.55], [-1.95, 1.55], [1.95, 1.55]]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.8, 0.16), mats.darkWoodMat);
    p.position.set(px, 1.48, pz);
    radioG.add(p);
  }
  const rRoof = new THREE.Mesh(new THREE.ConeGeometry(3.35, 1.15, 4), new THREE.MeshStandardMaterial({ color: '#4d1923', roughness: 0.72 }));
  rRoof.rotation.y = Math.PI / 4;
  rRoof.position.y = 3.42;
  const rSnow = new THREE.Mesh(new THREE.ConeGeometry(3.05, 0.75, 4), mats.snowRoofMat);
  rSnow.rotation.y = Math.PI / 4;
  rSnow.position.y = 3.68;
  const rSignTex = makePaintedLabel('RADIO PARLOUR', '#5c1824', '#f7eedf');
  const rSign = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.46, 0.08),
    new THREE.MeshStandardMaterial({ map: rSignTex, roughness: 0.55 })
  );
  rSign.position.set(0, 2.72, 1.62);
  // Vintage wooden console radio + spinning vinyl turntable
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.08, 0.65), mats.darkWoodMat);
  cabinet.position.set(0, 0.7, -0.95);
  const dialGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.75, 0.24),
    new THREE.MeshStandardMaterial({ color: '#ffe5a3', emissive: '#ffaa38', emissiveIntensity: 1.8 })
  );
  dialGlow.position.set(0, 0.94, -0.61);
  const vinylDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.03, 20),
    new THREE.MeshStandardMaterial({ color: '#14151a', roughness: 0.25, metalness: 0.3 })
  );
  vinylDisc.position.set(0.35, 1.26, -0.95);
  const vinylLabel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.035, 12), mats.berryRedMat);
  vinylDisc.add(vinylLabel);
  const garR = makeGarlandSwag(3.8, 0.24, mats, 7);
  garR.position.set(0, 2.66, 1.56);
  const radioLight = new THREE.PointLight('#ffbd62', 14, 9, 1.6);
  radioLight.position.set(0, 2.2, 0.2);
  radioG.add(rDeck, rRug, rRoof, rSnow, rSign, cabinet, dialGlow, vinylDisc, garR, radioLight);
  root.add(radioG);

  // ── 3. EVERGREEN DANCE HALL (10.8, 0, 6.8) ──
  const danceG = new THREE.Group();
  danceG.position.set(10.8, 0, 6.8);
  danceG.rotation.y = -Math.PI * 0.68;
  const dFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(2.65, 2.8, 0.16, 8),
    new THREE.MeshStandardMaterial({ color: '#6b4228', roughness: 0.42, metalness: 0.08 })
  );
  dFloor.position.y = 0.08;
  const danceRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.25, 0.055, 8, 28),
    new THREE.MeshStandardMaterial({ color: '#ffe5a3', emissive: '#ffbc52', emissiveIntensity: 1.9 })
  );
  danceRing.rotation.x = Math.PI / 2;
  danceRing.position.y = 0.175;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 2.9, 8), mats.darkWoodMat);
    post.position.set(Math.cos(a) * 2.42, 1.48, Math.sin(a) * 2.42);
    danceG.add(post);
  }
  const dRoof = new THREE.Mesh(new THREE.ConeGeometry(3.0, 1.15, 6), new THREE.MeshStandardMaterial({ color: '#183b32', roughness: 0.72 }));
  dRoof.position.y = 3.45;
  const dSnow = new THREE.Mesh(new THREE.ConeGeometry(2.65, 0.7, 6), mats.snowRoofMat);
  dSnow.position.y = 3.74;
  const dSignTex = makePaintedLabel('DANCE HALL', '#183b32', '#f3d185');
  const dSign = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.44, 0.08),
    new THREE.MeshStandardMaterial({ map: dSignTex, roughness: 0.5 })
  );
  dSign.position.set(0, 2.86, 2.28);
  const consoleDesk = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.92, 0.5), mats.darkWoodMat);
  consoleDesk.position.set(0, 0.54, -1.8);
  const danceBulbs: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const b = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 6, 6),
      new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? '#fff0bd' : '#ff9eb0',
        emissive: i % 2 === 0 ? '#ffbc52' : '#d84f6c',
        emissiveIntensity: 2.2,
      })
    );
    b.position.set(Math.cos(a) * 2.38, 2.75, Math.sin(a) * 2.38);
    danceBulbs.push(b);
    danceG.add(b);
  }
  const danceLight = new THREE.PointLight('#ffd288', 16, 10, 1.5);
  danceLight.position.set(0, 2.5, 0);
  danceG.add(dFloor, danceRing, dRoof, dSnow, dSign, consoleDesk, danceLight);
  root.add(danceG);

  // ── 4. WINTER CONSERVATORY (-2.2, 0, -10.8) ──
  const consG = new THREE.Group();
  consG.position.set(-2.2, 0, -10.8);
  const cBase = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.35, 0.45, 8), mats.stoneMat);
  cBase.position.y = 0.22;
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#d8eef8',
    transparent: true,
    opacity: 0.36,
    roughness: 0.08,
    metalness: 0.2,
    side: THREE.DoubleSide,
  });
  const glassWall = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 2.4, 8, 1, true), glassMat);
  glassWall.position.y = 1.62;
  const glassDome = new THREE.Mesh(new THREE.SphereGeometry(2.08, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), glassMat);
  glassDome.position.y = 2.8;
  // Iron ribs
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.45, 0.06), mats.ironMat);
    rib.position.set(Math.cos(a) * 2.06, 1.62, Math.sin(a) * 2.06);
    consG.add(rib);
  }
  // Lush winter ferns & berry shrubs inside glasshouse
  for (const [fx, fz] of [[-0.8, -0.6], [0.85, -0.55], [0, -0.9], [-0.9, 0.6]]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.34, 10), new THREE.MeshStandardMaterial({ color: '#7a3f2d', roughness: 0.78 }));
    pot.position.set(fx, 0.6, fz);
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), mats.wreathMat);
    bush.position.set(fx, 1.0, fz);
    consG.add(pot, bush);
  }
  const cLight = new THREE.PointLight('#ffe0a8', 12, 8, 1.6);
  cLight.position.set(0, 2.2, 0);
  const cSignTex = makePaintedLabel('WINTER CONSERVATORY', '#1f493c', '#f3ead6');
  const cSign = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.4, 0.06),
    new THREE.MeshStandardMaterial({ map: cSignTex, roughness: 0.6 })
  );
  cSign.position.set(0, 2.65, 2.15);
  consG.add(cBase, glassWall, glassDome, cLight, cSign);
  root.add(consG);

  // ── 5. PHOTO ATELIER / POSTCARD BOOTH (2.4, 0, 15.6) ──
  const photoG = new THREE.Group();
  photoG.position.set(2.4, 0, 15.6);
  photoG.rotation.y = 0.25;
  const pFloor = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 2.2), mats.darkWoodMat);
  pFloor.position.y = 0.06;
  const backdrop = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 2.25, 0.12),
    new THREE.MeshStandardMaterial({ color: '#5c1a27', roughness: 0.85 })
  );
  backdrop.position.set(0, 1.24, -0.95);
  const pGar = makeGarlandSwag(2.2, 0.2, mats, 5);
  pGar.position.set(0, 2.34, -0.84);
  // Vintage box camera on tripod
  const tripod = new THREE.Group();
  tripod.position.set(0, 0.12, 0.72);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 1.38, 6), mats.darkWoodMat);
    leg.position.set(Math.cos(a) * 0.22, 0.65, Math.sin(a) * 0.22);
    leg.rotation.z = -Math.cos(a) * 0.24;
    leg.rotation.x = Math.sin(a) * 0.24;
    tripod.add(leg);
  }
  const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.28), mats.darkWoodMat);
  camBody.position.y = 1.38;
  const camLens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.14, 12), mats.brassMat);
  camLens.rotation.x = Math.PI / 2;
  camLens.position.set(0, 1.38, -0.18);
  tripod.add(camBody, camLens);
  const pSignTex = makePaintedLabel('PHOTO ATELIER', '#3b241d', '#f3d185');
  const pSign = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.36, 0.06),
    new THREE.MeshStandardMaterial({ map: pSignTex, roughness: 0.6 })
  );
  pSign.position.set(0, 2.58, -0.92);
  photoG.add(pFloor, backdrop, pGar, tripod, pSign);
  root.add(photoG);

  // Under-tree gift placement helper
  const addUnderTreeGift = (color: string, ribbonColor: string, size: GiftSize) => {
    const s = GIFT_SIZE_META[size].boxScale;
    const ang = placedCount * 1.12;
    const rad = 2.6 + (placedCount % 2) * 0.75;
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.42 * s, 0.32 * s, 0.42 * s),
      new THREE.MeshStandardMaterial({ color, roughness: 0.55 })
    );
    box.position.y = 0.16 * s;
    const rMat = new THREE.MeshStandardMaterial({ color: ribbonColor, metalness: 0.38, roughness: 0.32 });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.44 * s, 0.34 * s, 0.07 * s), rMat);
    r1.position.y = 0.16 * s;
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.07 * s, 0.34 * s, 0.44 * s), rMat);
    r2.position.y = 0.16 * s;
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.08 * s, 0.02 * s, 6, 12), rMat);
    bow.position.y = 0.34 * s;
    bow.rotation.x = Math.PI / 2;
    g.add(box, r1, r2, bow);
    g.position.set(Math.cos(ang) * rad, 0.08, Math.sin(ang) * rad);
    g.rotation.y = -ang;
    placedGiftsGroup.add(g);
    placedCount++;
  };

  // ── 6. EVERMORE GIFT SHOP PAVILION & PHYSICAL WRAPPING COUNTER (-5.8, 0, 7.4) ──
  const shopG = new THREE.Group();
  shopG.position.set(-5.8, 0, 7.4);
  shopG.rotation.y = 0.85;
  const sDeck = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 2.8), mats.darkWoodMat);
  sDeck.position.y = 0.07;
  // Back display wall & posts
  const sBack = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.7, 0.14), new THREE.MeshStandardMaterial({ color: '#4c1c26', roughness: 0.85 }));
  sBack.position.set(0, 1.48, -1.25);
  for (const px of [-1.72, 1.72]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.7, 0.14), mats.darkWoodMat);
    post.position.set(px, 1.48, 1.22);
    shopG.add(post);
  }
  const sRoof = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.18, 3.25), new THREE.MeshStandardMaterial({ color: '#183b32', roughness: 0.72 }));
  sRoof.position.set(0, 2.86, 0);
  const sSnow = new THREE.Mesh(new THREE.BoxGeometry(3.95, 0.12, 3.1), mats.snowRoofMat);
  sSnow.position.set(0, 2.98, 0);
  const sSignTex = makePaintedLabel('EVERMORE GIFT SHOP', '#681d2a', '#f7eedf');
  const sSign = new THREE.Mesh(
    new THREE.BoxGeometry(2.65, 0.44, 0.08),
    new THREE.MeshStandardMaterial({ map: sSignTex, roughness: 0.5 })
  );
  sSign.position.set(0, 2.66, 1.32);
  const sGar = makeGarlandSwag(3.4, 0.22, mats, 7);
  sGar.position.set(0, 2.48, 1.28);
  // Customer-facing walnut counter + marble wrapping surface
  const sCounter = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.94, 0.72), mats.darkWoodMat);
  sCounter.position.set(0, 0.6, 0.66);
  const sCounterTop = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.08, 0.86), new THREE.MeshStandardMaterial({ color: '#efe3cd', roughness: 0.36 }));
  sCounterTop.position.set(0, 1.1, 0.66);
  const sFootrail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.1, 8), mats.brassMat);
  sFootrail.rotation.z = Math.PI / 2;
  sFootrail.position.set(0, 0.24, 1.12);
  // Back shelf displaying visibly distinct Small, Medium & Large gift boxes
  const shelfBar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 0.44), mats.darkWoodMat);
  shelfBar.position.set(0, 1.5, -0.96);
  const sampleSmall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.24), new THREE.MeshStandardMaterial({ color: '#183b32', roughness: 0.58 }));
  sampleSmall.position.set(-0.95, 1.63, -0.96);
  const sampleMed = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.25, 0.32), new THREE.MeshStandardMaterial({ color: '#263850', roughness: 0.58 }));
  sampleMed.position.set(0, 1.67, -0.96);
  const sampleLarge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.42), new THREE.MeshStandardMaterial({ color: '#681d2a', roughness: 0.58 }));
  sampleLarge.position.set(0.95, 1.7, -0.96);
  // Wrapping paper rolls & ribbon spools on left/right edges of work surface
  for (let i = 0; i < 3; i++) {
    const roll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.52, 10),
      new THREE.MeshStandardMaterial({ color: ['#681d2a', '#183b32', '#263850'][i], roughness: 0.65 })
    );
    roll.position.set(-1.32 + i * 0.13, 1.4, 0.58);
    shopG.add(roll);
  }
  for (let i = 0; i < 3; i++) {
    const spool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.1, 10),
      new THREE.MeshStandardMaterial({ color: ['#d9b166', '#b82e42', '#e8dfd0'][i], roughness: 0.35, metalness: 0.25 })
    );
    spool.position.set(1.08 + i * 0.14, 1.19, 0.64);
    shopG.add(spool);
  }
  const sLight = new THREE.PointLight('#ffca74', 18, 9, 1.5);
  sLight.position.set(0, 2.35, 0.25);

  // Shopkeeper Greta standing behind the counter!
  const shopKeeper: CharacterRig = createCharacterRig(
    {
      name: 'Greta',
      presentation: 'female',
      skinTone: '#f2ccb2',
      faceStyle: 'cheerful',
      eyeColor: '#2f5945',
      hairStyle: 'braids',
      hairColor: '#693c23',
      coatColor: '#183b32',
      trimColor: '#efe6d5',
      scarfColor: '#8f2232',
      hatStyle: 'beret',
      hatColor: '#681d2a',
      gloveColor: '#39251f',
      bootColor: '#241713',
    },
    textures
  );
  shopKeeper.root.position.set(0, 0.14, -0.22);
  shopKeeper.root.rotation.y = Math.PI; // facing customer (+Z)

  // Live animated gift box undergoing wrapping on the counter
  const wrapBoxGroup = new THREE.Group();
  wrapBoxGroup.visible = false;
  const wrapBoxMat = new THREE.MeshStandardMaterial({ color: '#b59a78', roughness: 0.72 });
  const wrapBoxMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.32), wrapBoxMat);
  const paperSheetMat = new THREE.MeshStandardMaterial({ color: '#681d2a', roughness: 0.55, side: THREE.DoubleSide });
  const paperSheet = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), paperSheetMat);
  paperSheet.rotation.x = -Math.PI / 2;
  paperSheet.position.y = -0.115;
  const ribMat = new THREE.MeshStandardMaterial({ color: '#d9b166', roughness: 0.3, metalness: 0.42 });
  const rib1 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.255, 0.05), ribMat);
  const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.255, 0.34), ribMat);
  const bowG = new THREE.Group();
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 12), ribMat);
    loop.position.set(s * 0.048, 0.15, 0);
    loop.rotation.y = s * 0.45;
    bowG.add(loop);
  }
  const tagMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.012, 0.07),
    new THREE.MeshStandardMaterial({ color: '#fbf5e9', roughness: 0.8 })
  );
  tagMesh.position.set(0.09, 0.132, 0.08);
  wrapBoxGroup.add(wrapBoxMesh, paperSheet, rib1, rib2, bowG, tagMesh);
  shopG.add(sDeck, sBack, sRoof, sSnow, sSign, sGar, sCounter, sCounterTop, sFootrail, shelfBar, sampleSmall, sampleMed, sampleLarge, sLight, shopKeeper.root, wrapBoxGroup);
  root.add(shopG);

  // ── 7. VILLAGE NOTICE BOARD (3.8, 0, 7.2) ──
  const nbG = new THREE.Group();
  nbG.position.set(3.8, 0, 7.2);
  nbG.rotation.y = -0.35;
  for (const sx of [-0.72, 0.72]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.05, 0.11), mats.darkWoodMat);
    p.position.set(sx, 1.02, 0);
    nbG.add(p);
  }
  const nbBoard = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.96, 0.08), new THREE.MeshStandardMaterial({ color: '#5c3c28', roughness: 0.82 }));
  nbBoard.position.set(0, 1.48, 0);
  const nbRoof = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.56), new THREE.MeshStandardMaterial({ color: '#183b32', roughness: 0.75 }));
  nbRoof.position.set(0, 2.06, 0.02);
  const nbSnow = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.48), mats.snowRoofMat);
  nbSnow.position.set(0, 2.16, 0.02);
  // Pinned parchment notices
  const pinNotes: Array<[number, number, string]> = [
    [-0.36, 1.62, '#fbf5e9'],
    [0.08, 1.56, '#f4e8cd'],
    [0.42, 1.64, '#efe0be'],
    [-0.2, 1.28, '#f6e7d8'],
    [0.26, 1.26, '#e6efe8'],
  ];
  for (const [nx, ny, col] of pinNotes) {
    const note = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.24),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 })
    );
    note.position.set(nx, ny, 0.05);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), mats.berryRedMat);
    pin.position.set(nx, ny + 0.09, 0.058);
    nbG.add(note, pin);
  }
  const nbSignTex = makePaintedLabel('NOTICE BOARD', '#3b241d', '#f3d185');
  const nbSign = new THREE.Mesh(
    new THREE.BoxGeometry(1.25, 0.24, 0.06),
    new THREE.MeshStandardMaterial({ map: nbSignTex, roughness: 0.6 })
  );
  nbSign.position.set(0, 2.34, 0.06);
  nbG.add(nbBoard, nbRoof, nbSnow, nbSign);

  // ── 8. LIVING VILLAGE ANIMALS: Pip (English Robin) & Mittens (Tabby Cat) ──
  // Pip perches on the snowy east roof corner of the Village Notice Board
  const robinGroup = new THREE.Group();
  robinGroup.position.set(0.62, 2.20, 0.14);
  robinGroup.rotation.y = -0.55;
  const robinBrownMat = new THREE.MeshStandardMaterial({ color: '#6b4d37', roughness: 0.85 });
  const robinBreastMat = new THREE.MeshStandardMaterial({ color: '#c4462c', roughness: 0.78 });
  const robinBody = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), robinBrownMat);
  robinBody.scale.set(0.92, 0.88, 1.15);
  robinBody.position.set(0, 0.105, 0);
  const robinBreast = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), robinBreastMat);
  robinBreast.position.set(0, 0.10, -0.052);
  const robinHead = new THREE.Group();
  robinHead.position.set(0, 0.175, -0.055);
  const robinSkull = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), robinBrownMat);
  const robinBeak = new THREE.Mesh(
    new THREE.ConeGeometry(0.015, 0.048, 6),
    new THREE.MeshStandardMaterial({ color: '#2c2520', roughness: 0.45 })
  );
  robinBeak.rotation.x = -Math.PI / 2;
  robinBeak.position.set(0, -0.005, -0.068);
  const robinEyeMat = new THREE.MeshBasicMaterial({ color: '#111216' });
  const rEyeL = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), robinEyeMat);
  rEyeL.position.set(-0.029, 0.012, -0.04);
  const rEyeR = rEyeL.clone();
  rEyeR.position.x = 0.029;
  robinHead.add(robinSkull, robinBeak, rEyeL, rEyeR);
  const robinTail = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.014, 0.11), robinBrownMat);
  robinTail.position.set(0, 0.125, 0.115);
  robinTail.rotation.x = 0.38;
  const legMat = new THREE.MeshStandardMaterial({ color: '#45352b', roughness: 0.7 });
  for (const lx of [-0.028, 0.028]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 5), legMat);
    leg.position.set(lx, 0.025, 0);
    robinGroup.add(leg);
  }
  robinGroup.add(robinBody, robinBreast, robinHead, robinTail);
  nbG.add(robinGroup);
  root.add(nbG);

  // Mittens the ginger tabby cat curled prominently on a warm burgundy cushion by The Hearth lane (-5.3, 0, 12.6)
  const catSpot = new THREE.Group();
  catSpot.position.set(-5.3, 0, 12.6);
  catSpot.rotation.y = Math.PI * 0.42;
  const cushion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.50, 0.12, 18),
    new THREE.MeshStandardMaterial({ color: '#6b202b', roughness: 0.9 })
  );
  cushion.position.y = 0.06;
  const cushionTrim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.025, 8, 22), mats.brassMat);
  cushionTrim.rotation.x = Math.PI / 2;
  cushionTrim.position.y = 0.105;
  const saucer = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.085, 0.032, 14),
    new THREE.MeshStandardMaterial({ color: '#f3ede0', roughness: 0.3 })
  );
  saucer.position.set(0.58, 0.016, 0.18);
  const milk = new THREE.Mesh(
    new THREE.CircleGeometry(0.088, 12),
    new THREE.MeshStandardMaterial({ color: '#fffbf2', roughness: 0.18 })
  );
  milk.rotation.x = -Math.PI / 2;
  milk.position.set(0.58, 0.033, 0.18);

  const catFurMat = new THREE.MeshStandardMaterial({ color: '#cf8245', roughness: 0.86 });
  const catStripeMat = new THREE.MeshStandardMaterial({ color: '#7d4420', roughness: 0.9 });
  const catCreamMat = new THREE.MeshStandardMaterial({ color: '#f6ead6', roughness: 0.86 });
  const catPinkMat = new THREE.MeshStandardMaterial({ color: '#de9590', roughness: 0.6 });
  const whiskerMat = new THREE.MeshBasicMaterial({ color: '#e8dcc8' });
  const makeCatWhiskers = (headG: THREE.Group, xPos: number, yPos: number, zOff: number) => {
    for (const s of [-1, 1]) {
      for (const tilt of [-0.18, 0.08]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.11, 4), whiskerMat);
        w.rotation.x = Math.PI / 2 + tilt;
        w.rotation.z = s * 0.18;
        w.position.set(xPos, yPos, zOff + s * 0.055);
        headG.add(w);
      }
    }
  };

  const catBodyGroup = new THREE.Group();
  catBodyGroup.position.set(0, 0.12, 0);
  const catTorso = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12), catFurMat);
  catTorso.scale.set(1.18, 0.72, 0.94);
  catTorso.position.set(0, 0.14, 0);
  for (const sx of [-0.12, 0, 0.12]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.032, 0.28), catStripeMat);
    stripe.position.set(sx, 0.30, 0);
    catBodyGroup.add(stripe);
  }
  const catChest = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), catCreamMat);
  catChest.position.set(0.21, 0.12, -0.06);
  const catHead = new THREE.Group();
  catHead.position.set(0.24, 0.24, -0.08);
  const catSkull = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), catFurMat);
  catSkull.scale.set(1.06, 0.94, 1.0);
  const catMuzzle = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), catCreamMat);
  catMuzzle.position.set(0.11, -0.028, -0.02);
  const catNose = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 8), catPinkMat);
  catNose.position.set(0.16, -0.012, -0.02);
  for (const ez of [-0.082, 0.072]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.095, 6), catFurMat);
    ear.position.set(0.01, 0.145, ez);
    ear.rotation.z = -0.18;
    ear.rotation.x = ez < 0 ? -0.18 : 0.18;
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.056, 5), catPinkMat);
    inner.position.set(0.028, 0.135, ez);
    inner.rotation.z = -0.18;
    catHead.add(ear, inner);
  }
  const mEyes: THREE.Mesh[] = [];
  const catEyeMat = new THREE.MeshBasicMaterial({ color: '#1b1410' });
  for (const ez of [-0.056, 0.032]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), catEyeMat);
    eye.position.set(0.132, 0.028, ez - 0.015);
    mEyes.push(eye);
    catHead.add(eye);
  }
  makeCatWhiskers(catHead, 0.14, -0.025, -0.02);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.016, 6, 14), mats.berryRedMat);
  collar.position.set(0.19, 0.19, -0.06);
  collar.rotation.y = Math.PI * 0.4;
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), mats.brassMat);
  bell.position.set(0.30, 0.145, -0.12);
  catHead.add(catSkull, catMuzzle, catNose);
  for (const pz of [-0.075, 0.045]) {
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), catCreamMat);
    paw.scale.set(1.35, 0.62, 0.92);
    paw.position.set(0.28, 0.038, pz);
    catBodyGroup.add(paw);
  }
  const catTailPivot = new THREE.Group();
  catTailPivot.position.set(-0.27, 0.09, 0.06);
  const catTail = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.30, 6, 10), catStripeMat);
  catTail.rotation.z = Math.PI / 2;
  catTail.position.set(-0.14, 0.02, 0.09);
  catTail.rotation.y = 0.55;
  catTailPivot.add(catTail);

  catBodyGroup.add(catTorso, catChest, catHead, collar, bell, catTailPivot);
  catSpot.add(cushion, cushionTrim, saucer, milk, catBodyGroup);
  root.add(catSpot);

  // ── 9. TILLY (Snowy-Cream Café Cat on knitted blanket in open Sugarplum Café apron at -7.1, 0, 4.9) ──
  const tillySpot = new THREE.Group();
  tillySpot.position.set(-7.1, 0, 4.9);
  tillySpot.rotation.y = Math.PI * 0.52;
  const tillyBlanket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.48, 0.07, 18),
    new THREE.MeshStandardMaterial({ color: '#1b473a', roughness: 0.92 })
  );
  tillyBlanket.position.y = 0.035;
  const tillyCreamMat = new THREE.MeshStandardMaterial({ color: '#f7f1e6', roughness: 0.85 });
  const tillyGreyMat = new THREE.MeshStandardMaterial({ color: '#8f8b84', roughness: 0.9 });
  const tillyBody = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), tillyCreamMat);
  tillyBody.scale.set(1.16, 0.72, 0.92);
  tillyBody.position.set(0, 0.19, 0);
  const tillySpotPatch = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), tillyGreyMat);
  tillySpotPatch.position.set(-0.08, 0.25, 0.03);
  const tillyHead = new THREE.Group();
  tillyHead.position.set(0.23, 0.27, -0.05);
  const tillySkull = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), tillyCreamMat);
  const tillyMuzzle = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), tillyCreamMat);
  tillyMuzzle.position.set(0.10, -0.025, 0);
  const tillyNose = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 6), catPinkMat);
  tillyNose.position.set(0.148, -0.01, 0);
  for (const ez of [-0.075, 0.068]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.09, 6), tillyGreyMat);
    ear.position.set(0.01, 0.135, ez);
    ear.rotation.z = -0.15;
    tillyHead.add(ear);
  }
  const tEyes: THREE.Mesh[] = [];
  for (const ez of [-0.052, 0.038]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), catEyeMat);
    eye.position.set(0.12, 0.028, ez - 0.005);
    tEyes.push(eye);
    tillyHead.add(eye);
  }
  makeCatWhiskers(tillyHead, 0.13, -0.022, 0);
  const tillyTailPivot = new THREE.Group();
  tillyTailPivot.position.set(-0.24, 0.14, 0.04);
  const tillyTail = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.28, 6, 10), tillyGreyMat);
  tillyTail.rotation.z = Math.PI / 2;
  tillyTail.position.set(-0.13, 0.02, 0.09);
  tillyTail.rotation.y = 0.5;
  tillyTailPivot.add(tillyTail);
  tillyHead.add(tillySkull, tillyMuzzle, tillyNose);
  tillySpot.add(tillyBlanket, tillyBody, tillySpotPatch, tillyHead, tillyTailPivot);
  root.add(tillySpot);

  // ── 9b. SNOWDROP (Prominent Fluffy White & Ginger Cat on crimson velvet mat in Grand Square at 1.9, 0, 7.2) ──
  const snowdropSpot = new THREE.Group();
  snowdropSpot.position.set(1.9, 0, 7.2);
  snowdropSpot.rotation.y = -Math.PI * 0.62;
  const sdRug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.52, 0.55, 0.06, 20),
    new THREE.MeshStandardMaterial({ color: '#781f2e', roughness: 0.9 })
  );
  sdRug.position.y = 0.03;
  const sdTrim = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.025, 8, 22), mats.brassMat);
  sdTrim.rotation.x = Math.PI / 2;
  sdTrim.position.y = 0.062;
  const sdWhiteMat = new THREE.MeshStandardMaterial({ color: '#fbf6ee', roughness: 0.86 });
  const sdGingerMat = new THREE.MeshStandardMaterial({ color: '#d48d48', roughness: 0.86 });
  const sdBodyGroup = new THREE.Group();
  sdBodyGroup.position.set(0, 0.06, 0);
  // Sitting alert cozy cat posture so Snowdrop is super visible from spawn!
  const sdRump = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), sdWhiteMat);
  sdRump.scale.set(1.0, 1.05, 1.08);
  sdRump.position.set(-0.04, 0.22, 0);
  const sdChest = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), sdWhiteMat);
  sdChest.scale.set(0.95, 1.2, 0.9);
  sdChest.position.set(0.11, 0.28, 0);
  const sdPatch = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), sdGingerMat);
  sdPatch.position.set(-0.1, 0.3, 0.09);
  for (const pz of [-0.075, 0.075]) {
    const fLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.18, 6, 8), sdWhiteMat);
    fLeg.position.set(0.2, 0.12, pz);
    const fPaw = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), sdWhiteMat);
    fPaw.scale.set(1.3, 0.6, 0.95);
    fPaw.position.set(0.23, 0.036, pz);
    sdBodyGroup.add(fLeg, fPaw);
  }
  const sdHead = new THREE.Group();
  sdHead.position.set(0.18, 0.49, 0);
  const sdSkull = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), sdWhiteMat);
  const sdEarPatch = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), sdGingerMat);
  sdEarPatch.position.set(-0.02, 0.09, 0.06);
  const sdMuzzle = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), sdWhiteMat);
  sdMuzzle.position.set(0.11, -0.026, 0);
  const sdNose = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), catPinkMat);
  sdNose.position.set(0.16, -0.012, 0);
  const sdEyes: THREE.Mesh[] = [];
  for (const ez of [-0.055, 0.055]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), catEyeMat);
    eye.position.set(0.128, 0.03, ez);
    sdEyes.push(eye);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.098, 6), ez > 0 ? sdGingerMat : sdWhiteMat);
    ear.position.set(-0.01, 0.145, ez * 1.45);
    ear.rotation.x = ez > 0 ? 0.22 : -0.22;
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.058, 5), catPinkMat);
    inner.position.set(0.012, 0.135, ez * 1.45);
    inner.rotation.x = ez > 0 ? 0.22 : -0.22;
    sdHead.add(eye, ear, inner);
  }
  makeCatWhiskers(sdHead, 0.13, -0.026, 0);
  const sdCollar = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.016, 6, 14), mats.berryRedMat);
  sdCollar.rotation.x = Math.PI * 0.45;
  sdCollar.position.set(0.16, 0.38, 0);
  const sdBell = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), mats.brassMat);
  sdBell.position.set(0.27, 0.35, 0);
  const sdTailPivot = new THREE.Group();
  sdTailPivot.position.set(-0.22, 0.12, 0);
  const sdTail = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.36, 6, 10), sdGingerMat);
  sdTail.rotation.z = -0.78;
  sdTail.position.set(-0.14, 0.16, 0.05);
  sdTailPivot.add(sdTail);
  sdHead.add(sdSkull, sdEarPatch, sdMuzzle, sdNose);
  sdBodyGroup.add(sdRump, sdChest, sdPatch, sdHead, sdCollar, sdBell, sdTailPivot);
  // Warm miniature lantern beside Snowdrop's rug so she glows softly at night
  const sdLantern = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.2, 0.14),
    new THREE.MeshStandardMaterial({ color: '#fff2c2', emissive: '#ffaa3d', emissiveIntensity: 2.2 })
  );
  sdLantern.position.set(0.45, 0.12, -0.42);
  snowdropSpot.add(sdRug, sdTrim, sdBodyGroup, sdLantern);
  root.add(snowdropSpot);

  // ── 10. BARNABY (Anatomically Natural Golden English Spaniel with articulated thigh/shin/paw legs!) ──
  const dogGroup = new THREE.Group();
  dogGroup.position.set(2.8, 0, 4.4);
  const dogFurMat = new THREE.MeshStandardMaterial({ color: '#c4833e', roughness: 0.84 });
  const dogDarkMat = new THREE.MeshStandardMaterial({ color: '#7d4b1e', roughness: 0.88 });
  const dogChestMat = new THREE.MeshStandardMaterial({ color: '#f3e3c6', roughness: 0.88 });
  const dogBodyGroup = new THREE.Group();

  // Natural contoured ribcage + tapered waist + rounded haunches
  const dogRibs = new THREE.Mesh(new THREE.CapsuleGeometry(0.175, 0.32, 10, 14), dogFurMat);
  dogRibs.rotation.x = Math.PI / 2;
  dogRibs.scale.set(0.95, 1.0, 1.08);
  dogRibs.position.set(0, 0.44, -0.04);
  const dogChest = new THREE.Mesh(new THREE.SphereGeometry(0.185, 14, 12), dogChestMat);
  dogChest.scale.set(0.92, 1.08, 0.92);
  dogChest.position.set(0, 0.44, -0.22);
  const dogRump = new THREE.Mesh(new THREE.SphereGeometry(0.175, 14, 12), dogFurMat);
  dogRump.scale.set(0.94, 0.96, 1.06);
  dogRump.position.set(0, 0.45, 0.22);
  const dogNeck = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.14, 8, 12), dogFurMat);
  dogNeck.rotation.x = 0.58;
  dogNeck.position.set(0, 0.56, -0.28);

  // Sculpted spaniel head, rounded muzzle, wet nose, blinking eyes & silky drooping rounded ears!
  const dogHead = new THREE.Group();
  dogHead.position.set(0, 0.67, -0.35);
  const dogSkull = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), dogFurMat);
  dogSkull.scale.set(0.96, 0.92, 1.08);
  const dogMuzzle = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.085, 8, 12), dogChestMat);
  dogMuzzle.rotation.x = Math.PI / 2;
  dogMuzzle.position.set(0, -0.032, -0.145);
  const dogNose = new THREE.Mesh(
    new THREE.SphereGeometry(0.028, 10, 8),
    new THREE.MeshStandardMaterial({ color: '#181210', roughness: 0.2 })
  );
  dogNose.scale.set(1.18, 0.85, 0.95);
  dogNose.position.set(0, -0.015, -0.215);
  const dogTongue = new THREE.Mesh(
    new THREE.SphereGeometry(0.018, 8, 6),
    new THREE.MeshStandardMaterial({ color: '#d87072', roughness: 0.5 })
  );
  dogTongue.scale.set(0.9, 0.4, 1.3);
  dogTongue.position.set(0, -0.068, -0.175);
  for (const ex of [-0.14, 0.14]) {
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.19, 8, 10), dogDarkMat);
    ear.scale.set(0.62, 1.0, 1.25);
    ear.position.set(ex, -0.065, -0.01);
    ear.rotation.z = ex < 0 ? 0.24 : -0.24;
    ear.rotation.x = 0.08;
    dogHead.add(ear);
  }
  const dogEyeMat = new THREE.MeshBasicMaterial({ color: '#16110e' });
  const dogEyes: THREE.Mesh[] = [];
  for (const ex of [-0.056, 0.056]) {
    const de = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), dogEyeMat);
    de.position.set(ex, 0.038, -0.128);
    dogEyes.push(de);
    dogHead.add(de);
  }
  dogHead.add(dogSkull, dogMuzzle, dogNose, dogTongue);

  const dogCollar = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.02, 8, 16), mats.berryRedMat);
  dogCollar.position.set(0, 0.55, -0.27);
  dogCollar.rotation.x = Math.PI * 0.34;
  const dogTag = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.01, 10), mats.brassMat);
  dogTag.rotation.x = Math.PI / 2;
  dogTag.position.set(0, 0.46, -0.37);

  // 4 Articulated Legs: hip pivot -> thigh -> knee/hock -> shin -> rounded paw!
  const dogLegPivots: Array<{ hip: THREE.Group; knee: THREE.Group; isFront: boolean; isLeft: boolean }> = [];
  const makeDogLeg = (lx: number, lz: number, isFront: boolean) => {
    const hip = new THREE.Group();
    hip.position.set(lx, 0.40, lz);
    const upper = new THREE.Mesh(
      new THREE.CapsuleGeometry(isFront ? 0.052 : 0.068, 0.14, 6, 10),
      dogFurMat
    );
    upper.position.set(0, -0.09, isFront ? 0 : 0.02);
    const knee = new THREE.Group();
    knee.position.set(0, -0.18, isFront ? 0.01 : 0.03);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.15, 6, 10), dogChestMat);
    shin.position.set(0, -0.09, isFront ? 0 : -0.01);
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), dogChestMat);
    paw.scale.set(0.95, 0.58, 1.38);
    paw.position.set(0, -0.185, -0.035);
    knee.add(shin, paw);
    hip.add(upper, knee);
    dogBodyGroup.add(hip);
    dogLegPivots.push({ hip, knee, isFront, isLeft: lx < 0 });
  };
  makeDogLeg(-0.115, -0.19, true);
  makeDogLeg(0.115, -0.19, true);
  makeDogLeg(-0.125, 0.21, false);
  makeDogLeg(0.125, 0.21, false);

  // Feathered wagging golden spaniel tail
  const dogTailPivot = new THREE.Group();
  dogTailPivot.position.set(0, 0.49, 0.34);
  const dogTail = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.24, 6, 10), dogDarkMat);
  dogTail.rotation.x = 0.85;
  dogTail.position.set(0, 0.09, 0.09);
  const tailPlume = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), dogChestMat);
  tailPlume.scale.set(0.6, 0.85, 1.4);
  tailPlume.position.set(0, 0.15, 0.14);
  dogTailPivot.add(dogTail, tailPlume);

  dogBodyGroup.add(dogRibs, dogChest, dogRump, dogNeck, dogHead, dogCollar, dogTag, dogTailPivot);
  dogGroup.add(dogBodyGroup);
  root.add(dogGroup);

  // ── 11. EVERMORE CHRISTMAS CINEMA — Old English Picture House (6.6, 0, -9.6) ──
  const cinemaG = new THREE.Group();
  cinemaG.position.set(6.6, 0, -9.6);
  cinemaG.rotation.y = -0.52;
  const cinBrickMat = new THREE.MeshStandardMaterial({ color: '#7a332b', roughness: 0.86 });
  const cinCreamMat = new THREE.MeshStandardMaterial({ color: '#dfd0b8', roughness: 0.78 });
  const cinBody = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.1, 3.8), cinBrickMat);
  cinBody.position.y = 2.05;
  cinBody.castShadow = true;
  const cinPlinth = new THREE.Mesh(new THREE.BoxGeometry(5.42, 0.46, 4.02), mats.stoneMat);
  cinPlinth.position.y = 0.23;
  const cinCornice = new THREE.Mesh(new THREE.BoxGeometry(5.55, 0.28, 4.15), cinCreamMat);
  cinCornice.position.y = 4.18;
  // Classic curved cinema pediment gable + snow cap
  const cinPediment = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.45, 20, 1, false, 0, Math.PI), cinCreamMat);
  cinPediment.rotation.z = Math.PI / 2;
  cinPediment.rotation.y = Math.PI / 2;
  cinPediment.position.set(0, 4.25, 1.8);
  const cinRoof = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.35, 3.9), new THREE.MeshStandardMaterial({ color: '#2b323d', roughness: 0.76 }));
  cinRoof.position.y = 4.46;
  const cinSnow = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.16, 3.7), mats.snowRoofMat);
  cinSnow.position.y = 4.68;
  // Projecting vintage marquee canopy with gold trim & twinkling marquee bulbs!
  const marqueeBox = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.56, 1.15), new THREE.MeshStandardMaterial({ color: '#24151c', roughness: 0.5 }));
  marqueeBox.position.set(0, 2.75, 2.38);
  const marqueeSignTex = makePaintedLabel('EVERMORE CINEMA', '#2c141d', '#ffd985');
  const marqueeSign = new THREE.Mesh(
    new THREE.BoxGeometry(3.55, 0.44, 0.08),
    new THREE.MeshStandardMaterial({ map: marqueeSignTex, emissive: new THREE.Color('#ffbd55'), emissiveMap: marqueeSignTex, emissiveIntensity: 0.55, roughness: 0.45 })
  );
  marqueeSign.position.set(0, 2.75, 2.96);
  const cinemaBulbs: THREE.Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const bm = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: new THREE.Color('#ffbc4c'), emissiveIntensity: 2.2 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), bm);
    bulb.position.set(-1.6 + i * 0.4, 2.46, 2.95);
    cinemaG.add(bulb);
    cinemaBulbs.push(bulb);
  }
  // Warm arched picture-house entrance doors + framed poster lightboxes
  const cinDoorMat = new THREE.MeshStandardMaterial({ color: '#ffe5a3', emissive: new THREE.Color('#ffab42'), emissiveIntensity: 1.05, roughness: 0.25 });
  const cinDoor = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 2.05), cinDoorMat);
  cinDoor.position.set(0, 1.25, 1.92);
  for (const px of [-1.72, 1.72]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.28, 0.1), mats.brassMat);
    frame.position.set(px, 1.5, 1.93);
    const poster = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 1.12),
      new THREE.MeshStandardMaterial({ color: px < 0 ? '#1c3b58' : '#581f2c', emissive: px < 0 ? '#2b5d88' : '#8a3244', emissiveIntensity: 0.45, roughness: 0.35 })
    );
    poster.position.set(px, 1.5, 1.99);
    cinemaG.add(frame, poster);
  }
  const cinLight = new THREE.PointLight('#ffbd58', 16, 11, 1.55);
  cinLight.position.set(0, 2.3, 3.0);
  cinemaG.add(cinBody, cinPlinth, cinCornice, cinPediment, cinRoof, cinSnow, marqueeBox, marqueeSign, cinDoor, cinLight);
  root.add(cinemaG);

  // ── 12. EVERMORE OLD HALL & COMMUNITY NEW YEAR WISH WALL (-7.2, 0, -11.4) ──
  const hallG = new THREE.Group();
  hallG.position.set(-7.2, 0, -11.4);
  hallG.rotation.y = 0.56;
  const hallStoneMat = new THREE.MeshStandardMaterial({ color: '#9c968b', roughness: 0.92 });
  const hallMain = new THREE.Mesh(new THREE.BoxGeometry(4.0, 3.2, 2.8), hallStoneMat);
  hallMain.position.y = 1.6;
  hallMain.castShadow = true;
  const hallRoof = new THREE.Mesh(new THREE.ConeGeometry(3.15, 1.65, 4), new THREE.MeshStandardMaterial({ color: '#2b3942', roughness: 0.78 }));
  hallRoof.rotation.y = Math.PI / 4;
  hallRoof.position.y = 4.02;
  const hallSnow = new THREE.Mesh(new THREE.ConeGeometry(2.85, 0.95, 4), mats.snowRoofMat);
  hallSnow.rotation.y = Math.PI / 4;
  hallSnow.position.y = 4.38;
  // Classic English corner turret + spire + brass finial
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.78, 4.3, 10), hallStoneMat);
  turret.position.set(1.82, 2.15, 1.12);
  turret.castShadow = true;
  const turretRoof = new THREE.Mesh(new THREE.ConeGeometry(0.92, 1.85, 10), new THREE.MeshStandardMaterial({ color: '#24323b', roughness: 0.75 }));
  turretRoof.position.set(1.82, 5.2, 1.12);
  const turretSnow = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.9, 10), mats.snowRoofMat);
  turretSnow.position.set(1.82, 5.7, 1.12);
  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.75, 6), mats.brassMat);
  finial.position.set(1.82, 6.4, 1.12);
  // Community New Year Wish Wall mounted on front stone facade
  const wishBoard = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.25, 0.12), mats.darkWoodMat);
  wishBoard.position.set(-0.25, 1.65, 1.44);
  for (let i = 0; i < 6; i++) {
    const wx = -0.92 + (i % 3) * 0.66;
    const wy = 1.92 - Math.floor(i / 3) * 0.52;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.34), new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#fbf3e0' : '#f2e1bc', roughness: 0.9 }));
    card.position.set(wx, wy, 1.52);
    card.rotation.z = ((i % 3) - 1) * 0.06;
    hallG.add(card);
  }
  const hallSignTex = makePaintedLabel('OLD HALL · WISHES', '#1e3530', '#f5d78e');
  const hallSign = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.38, 0.08), new THREE.MeshStandardMaterial({ map: hallSignTex, roughness: 0.55 }));
  hallSign.position.set(-0.25, 2.58, 1.45);
  const hallLanternMat = new THREE.MeshStandardMaterial({ color: '#ffeaad', emissive: new THREE.Color('#ffba4f'), emissiveIntensity: 2.0 });
  const hallLanternL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.24, 6), hallLanternMat);
  hallLanternL.position.set(-1.5, 2.0, 1.48);
  const hallLanternR = hallLanternL.clone();
  hallLanternR.position.x = 1.0;
  const hallLight = new THREE.PointLight('#ffbc5e', 12, 9, 1.6);
  hallLight.position.set(-0.25, 2.1, 2.2);
  hallG.add(hallMain, hallRoof, hallSnow, turret, turretRoof, turretSnow, finial, wishBoard, hallSign, hallLanternL, hallLanternR, hallLight);
  root.add(hallG);

  let nightFactor = 1;
  const petReactUntil: Record<'barnaby' | 'mittens' | 'tilly' | 'snowdrop', number> = { barnaby: 0, mittens: 0, tilly: 0, snowdrop: 0 };
  const triggerPetReaction = (petId: 'barnaby' | 'mittens' | 'tilly' | 'snowdrop', nowTime: number) => {
    petReactUntil[petId] = nowTime + 2.8;
  };
  const setDayNight = (n: number) => {
    nightFactor = Math.max(0, Math.min(1, n));
    cinLight.intensity = 16 * nightFactor + 1.5;
    hallLight.intensity = 12 * nightFactor + 1.0;
    (marqueeSign.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.08 + nightFactor * 0.72;
    cinDoorMat.emissiveIntensity = 0.12 + nightFactor * 1.1;
    hallLanternMat.emissiveIntensity = 0.15 + nightFactor * 2.1;
  };

  const setGiftShopSequence = (
    stage: GiftShopStage | null,
    opts: GiftShopWrapOptions | null,
    stageP: number,
    time: number
  ) => {
    if (!stage || !opts) {
      wrapBoxGroup.visible = false;
      shopKeeper.root.position.set(0, 0.14, -0.22);
      shopKeeper.root.rotation.y = Math.PI;
      shopKeeper.animate(time, 0, false, true, false, false, null);
      return;
    }
    const sc = GIFT_SIZE_META[opts.size].boxScale;
    wrapBoxGroup.visible = stage !== 'acknowledge';
    wrapBoxGroup.scale.setScalar(sc);
    paperSheetMat.color.set(opts.paperColor);
    ribMat.color.set(opts.ribbonColor);

    const shelfX = opts.size === 'small' ? -0.95 : opts.size === 'medium' ? 0 : 0.95;
    if (stage === 'acknowledge') {
      shopKeeper.root.position.set(0, 0.14, -0.22);
      shopKeeper.root.rotation.y = Math.PI;
      shopKeeper.animate(time, 0, false, true, false, true, 'wave');
    } else if (stage === 'pick_box') {
      shopKeeper.root.position.set(THREE.MathUtils.lerp(0, shelfX * 0.72, stageP), 0.14, THREE.MathUtils.lerp(-0.22, -0.58, stageP));
      shopKeeper.root.rotation.y = 0; // turned toward shelf
      wrapBoxMat.color.set('#b59a78'); // unwrapped kraft cardboard!
      paperSheet.visible = false;
      rib1.visible = false;
      rib2.visible = false;
      bowG.visible = false;
      tagMesh.visible = false;
      wrapBoxGroup.position.set(THREE.MathUtils.lerp(shelfX, shelfX * 0.65, stageP), THREE.MathUtils.lerp(1.66, 1.38, stageP), THREE.MathUtils.lerp(-0.96, -0.2, stageP));
      shopKeeper.animate(time, 0.8, false, true, false, false, null);
    } else if (stage === 'paper' || stage === 'fold') {
      shopKeeper.root.position.set(0, 0.14, -0.18);
      shopKeeper.root.rotation.y = Math.PI;
      wrapBoxGroup.position.set(0, 1.15 + 0.12 * sc, 0.66);
      wrapBoxMat.color.set(stage === 'fold' && stageP > 0.45 ? opts.paperColor : '#b59a78');
      paperSheet.visible = true;
      paperSheet.scale.setScalar(stage === 'paper' ? 0.35 + stageP * 0.65 : 1 - stageP * 0.45);
      rib1.visible = false;
      rib2.visible = false;
      bowG.visible = false;
      tagMesh.visible = false;
      shopKeeper.animate(time, 0, false, true, false, false, 'clap');
    } else if (stage === 'ribbon') {
      shopKeeper.root.position.set(0, 0.14, -0.18);
      shopKeeper.root.rotation.y = Math.PI;
      wrapBoxGroup.position.set(0, 1.15 + 0.12 * sc, 0.66);
      wrapBoxMat.color.set(opts.paperColor);
      paperSheet.visible = false;
      rib1.visible = true;
      rib2.visible = stageP > 0.45;
      bowG.visible = false;
      tagMesh.visible = false;
      shopKeeper.animate(time, 0, false, true, false, false, 'thank_you');
    } else if (stage === 'bow_tag') {
      shopKeeper.root.position.set(0, 0.14, -0.18);
      shopKeeper.root.rotation.y = Math.PI;
      wrapBoxGroup.position.set(0, 1.15 + 0.12 * sc, 0.66);
      wrapBoxMat.color.set(opts.paperColor);
      paperSheet.visible = false;
      rib1.visible = true;
      rib2.visible = true;
      bowG.visible = opts.hasBow;
      tagMesh.visible = stageP > 0.35;
      shopKeeper.animate(time, 0, false, true, false, false, 'thank_you');
    } else {
      // handover / complete — slides cleanly forward toward the customer!
      shopKeeper.root.position.set(0, 0.14, -0.02);
      shopKeeper.root.rotation.y = Math.PI;
      wrapBoxGroup.position.set(0, 1.15 + 0.12 * sc + Math.sin(stageP * Math.PI) * 0.08, THREE.MathUtils.lerp(0.66, 1.02, stageP));
      wrapBoxGroup.rotation.y = stageP * 0.6;
      wrapBoxMat.color.set(opts.paperColor);
      paperSheet.visible = false;
      rib1.visible = true;
      rib2.visible = true;
      bowG.visible = opts.hasBow;
      tagMesh.visible = true;
      shopKeeper.animate(time, 0, false, true, false, false, 'handshake');
    }
  };

  const animate = (time: number, isPlayingRadio: boolean) => {
    if (isPlayingRadio) {
      vinylDisc.rotation.y = time * 2.2;
    }
    danceBulbs.forEach((b, i) => {
      const m = b.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = (0.18 + nightFactor * 1.55) + Math.sin(time * 3.8 + i * 0.75) * (0.12 + nightFactor * 0.65);
    });
    cinemaBulbs.forEach((b, i) => {
      const m = b.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = nightFactor < 0.25 ? 0.18 : 1.1 + Math.sin(time * 5.0 + i * 0.65) * 0.9 * nightFactor;
    });
    // Pip the robin: alert head-tilts & gentle periodic hop
    robinHead.rotation.y = Math.sin(time * 1.45) * 0.42;
    robinHead.rotation.z = Math.sin(time * 0.85) * 0.14;
    const hopCycle = time % 5.5;
    robinGroup.position.y = 2.20 + (hopCycle < 0.24 ? Math.sin((hopCycle / 0.24) * Math.PI) * 0.065 : 0);
    // Mittens the tabby cat: cozy breathing, blink, tail sway & happy head-nuzzle pet reaction!
    const mPet = time < petReactUntil.mittens;
    const mPetPhase = mPet ? 2.8 - (petReactUntil.mittens - time) : 0;
    const mEyesClosed = mPet && mPetPhase > 0.35 && mPetPhase < 1.95;
    const mBlink = mEyesClosed ? 0.12 : Math.sin(time * 0.9) > 0.96 ? 0.18 : 1;
    mEyes.forEach((e) => { e.scale.y = mBlink; });
    const breath = 1 + Math.sin(time * (mPet ? 2.8 : 1.35)) * (mPet ? 0.068 : 0.035);
    catTorso.scale.set(1.18, 0.72 * breath, 0.94);
    catTailPivot.rotation.y = Math.sin(time * (mPet ? 4.4 : 1.1)) * (mPet ? 0.48 : 0.22);
    catHead.rotation.x = mPet ? (mPetPhase < 1.0 ? 0.22 * (mPetPhase / 1.0) : -0.18) : 0;
    catHead.rotation.z = Math.sin(time * (mPet ? 3.2 : 0.68)) * (mPet ? 0.2 : 0.05);
    // Tilly the cream café cat: gentle breathing, blink & happy purr tilt into hand!
    const tPet = time < petReactUntil.tilly;
    const tPetPhase = tPet ? 2.8 - (petReactUntil.tilly - time) : 0;
    const tEyesClosed = tPet && tPetPhase > 0.35 && tPetPhase < 1.95;
    const tBlink = tEyesClosed ? 0.12 : Math.sin(time * 0.75 + 2.0) > 0.96 ? 0.18 : 1;
    tEyes.forEach((e) => { e.scale.y = tBlink; });
    tillyBody.scale.set(1.16, 0.72 * (1 + Math.sin(time * (tPet ? 2.8 : 1.2)) * (tPet ? 0.072 : 0.03)), 0.92);
    tillyTailPivot.rotation.y = Math.sin(time * (tPet ? 4.6 : 0.9)) * (tPet ? 0.5 : 0.18);
    tillyHead.rotation.x = tPet ? (tPetPhase < 1.0 ? 0.22 * (tPetPhase / 1.0) : -0.18) : 0;
    tillyHead.rotation.y = Math.sin(time * (tPet ? 3.1 : 0.7)) * (tPet ? 0.34 : 0.12);
    tillyHead.rotation.z = tPet ? Math.sin(time * 2.8) * 0.16 : 0;
    // Snowdrop the prominent square cat: curious tilt, contented eye-close, raises head to hand!
    const sPet = time < petReactUntil.snowdrop;
    const sPetPhase = sPet ? 2.8 - (petReactUntil.snowdrop - time) : 0;
    const sEyesClosed = sPet && sPetPhase > 0.35 && sPetPhase < 1.95;
    const sBlink = sEyesClosed ? 0.12 : Math.sin(time * 0.85 + 4.1) > 0.96 ? 0.18 : 1;
    sdEyes.forEach((e) => { e.scale.y = sBlink; });
    sdHead.rotation.x = sPet ? (sPetPhase < 1.0 ? 0.24 * (sPetPhase / 1.0) : -0.22) : 0;
    sdHead.rotation.y = Math.sin(time * (sPet ? 3.2 : 0.72)) * (sPet ? 0.32 : 0.22);
    sdHead.rotation.z = Math.sin(time * (sPet ? 2.8 : 0.55)) * (sPet ? 0.18 : 0.08);
    sdTailPivot.rotation.y = Math.sin(time * (sPet ? 5.0 : 1.4)) * (sPet ? 0.5 : 0.26);
    // Barnaby the golden village spaniel: diagonal trot (FL+BR vs FR+BL) with knee/hock articulation + wag/wiggle/lean pet joy!
    const bPet = time < petReactUntil.barnaby;
    const dBlink = Math.sin(time * 0.95 + 1.2) > 0.97 ? 0.15 : 1;
    dogEyes.forEach((e) => { e.scale.y = dBlink; });
    if (!bPet) {
      const cycle = time * 0.2;
      const pauseGate = Math.sin(cycle * 2.4);
      const isSniffing = pauseGate > 0.72;
      const px = 2.8 + Math.cos(cycle) * 1.1;
      const pz = 4.4 + Math.sin(cycle) * 0.62;
      const nx = 2.8 + Math.cos(cycle + 0.05) * 1.1;
      const nz = 4.4 + Math.sin(cycle + 0.05) * 0.62;
      dogGroup.position.set(px, 0, pz);
      dogGroup.rotation.y = Math.atan2(-(nx - px), -(nz - pz));
      const gait = time * 6.8;
      dogLegPivots.forEach(({ hip, knee, isFront, isLeft }) => {
        if (isSniffing) {
          hip.rotation.x *= 0.85;
          knee.rotation.x *= 0.85;
        } else {
          // Real diagonal trot: FL + BR swing together, FR + BL swing opposite!
          const phase = isFront === isLeft ? gait : gait + Math.PI;
          const s = Math.sin(phase);
          hip.rotation.x = s * 0.34;
          knee.rotation.x = isFront ? Math.max(0, -Math.cos(phase)) * 0.38 : -Math.max(0, Math.cos(phase)) * 0.32;
        }
      });
      dogHead.rotation.x = isSniffing ? 0.42 : Math.sin(time * 1.3) * 0.08;
      dogHead.rotation.z = 0;
      dogBodyGroup.rotation.z = 0;
      dogBodyGroup.position.y = isSniffing ? 0 : Math.abs(Math.sin(gait)) * 0.028;
      dogTailPivot.rotation.y = Math.sin(time * 6.2) * 0.34;
    } else {
      dogLegPivots.forEach(({ hip, knee }) => { hip.rotation.x *= 0.85; knee.rotation.x *= 0.85; });
      dogBodyGroup.position.y = Math.abs(Math.sin(time * 8.5)) * 0.09;
      dogBodyGroup.rotation.z = Math.sin(time * 9.5) * 0.1; // happy whole-body wiggle!
      dogHead.rotation.x = -0.26;
      dogHead.rotation.z = Math.sin(time * 4.5) * 0.14;
      dogTailPivot.rotation.y = Math.sin(time * 16.5) * 0.72;
    }
  };

  return {
    updateSnowman: snowman.apply,
    addUnderTreeGift,
    setGiftShopSequence,
    triggerPetReaction,
    setDayNight,
    animate,
  };
}

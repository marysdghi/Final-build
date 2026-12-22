import * as THREE from 'three';
import { TextureBundle } from '../textures';

export interface DressingMats {
  snowRoofMat: THREE.MeshStandardMaterial;
  stoneMat: THREE.MeshStandardMaterial;
  darkWoodMat: THREE.MeshStandardMaterial;
  creamTrimMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  ironMat: THREE.MeshStandardMaterial;
  wreathMat: THREE.MeshStandardMaterial;
  berryRedMat: THREE.MeshStandardMaterial;
}

function addGlow(
  parent: THREE.Object3D,
  textures: TextureBundle,
  x: number,
  y: number,
  z: number,
  scale: number,
  opacity = 0.45,
  color = '#ffbe62'
) {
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

function makePendantLamp(textures: TextureBundle, mats: DressingMats, chainLen = 0.72, shadeColor = '#d4a459'): THREE.Group {
  const pg = new THREE.Group();
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.06, 10), mats.brassMat);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, chainLen, 6), mats.ironMat);
  chain.position.y = -chainLen / 2;
  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.22, 14, 1, true),
    new THREE.MeshStandardMaterial({ color: shadeColor, metalness: 0.72, roughness: 0.28, side: THREE.DoubleSide })
  );
  shade.position.y = -chainLen - 0.06;
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 8, 8),
    new THREE.MeshStandardMaterial({ color: '#fff6cf', emissive: '#ffba52', emissiveIntensity: 2.8 })
  );
  bulb.position.y = -chainLen - 0.12;
  pg.add(canopy, chain, shade, bulb);
  addGlow(pg, textures, 0, -chainLen - 0.14, 0, 2.2, 0.42, '#ffc66d');
  return pg;
}

function makeCandleStick(textures: TextureBundle, mats: DressingMats, height = 0.22, color = '#fff1d0'): THREE.Group {
  const cg = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.035, 10), mats.brassMat);
  base.position.y = 0.017;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.09, 8), mats.brassMat);
  stem.position.y = 0.065;
  const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, height, 10), new THREE.MeshStandardMaterial({ color, roughness: 0.55 }));
  wax.position.y = 0.11 + height / 2;
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.022, 0.065, 6),
    new THREE.MeshStandardMaterial({ color: '#fff4be', emissive: '#ff9d2e', emissiveIntensity: 3.2 })
  );
  flame.position.y = 0.11 + height + 0.032;
  cg.add(base, stem, wax, flame);
  addGlow(cg, textures, 0, 0.11 + height + 0.035, 0, 0.62, 0.42, '#ffbc58');
  return cg;
}

function makeCurtainPair(width: number, height: number, color: string, mats: DressingMats): THREE.Group {
  const cg = new THREE.Group();
  const drapeMat = new THREE.MeshStandardMaterial({ color, roughness: 0.88 });
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, width + 0.56, 8), mats.brassMat);
  rod.rotation.z = Math.PI / 2;
  rod.position.y = height / 2 + 0.12;
  cg.add(rod);
  for (const s of [-1, 1]) {
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), mats.brassMat);
    finial.position.set(s * (width / 2 + 0.3), height / 2 + 0.12, 0);
    const panel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, height, 8), drapeMat);
    panel.scale.set(1.15, 1, 0.42);
    panel.position.set(s * (width / 2 + 0.14), 0.04, 0.03);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 6, 12), mats.brassMat);
    tie.rotation.x = Math.PI / 2;
    tie.position.set(s * (width / 2 + 0.14), -height * 0.18, 0.04);
    cg.add(finial, panel, tie);
  }
  return cg;
}

export function makeGarlandSwag(span: number, sag: number, mats: DressingMats, bulbCount = 5): THREE.Group {
  const gg = new THREE.Group();
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    const x = (u - 0.5) * span;
    const y = -Math.sin(u * Math.PI) * sag;
    pts.push(new THREE.Vector3(x, y, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const foliage = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.09, 6, false), mats.wreathMat);
  gg.add(foliage);
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffbc54', emissiveIntensity: 2.5 });
  for (let i = 0; i < bulbCount; i++) {
    const p = curve.getPoint((i + 0.5) / bulbCount);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), bulbMat);
    b.position.set(p.x, p.y - 0.06, p.z + 0.08);
    gg.add(b);
  }
  // Small berry bow accents at both ends
  for (const sx of [-span / 2, span / 2]) {
    const bow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.1), mats.berryRedMat);
    bow.position.set(sx, 0, 0.06);
    gg.add(bow);
  }
  return gg;
}

function makeDoorMat(textures: TextureBundle): THREE.Mesh {
  const mat = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.03, 1.55),
    new THREE.MeshStandardMaterial({ map: textures.doorMat, roughness: 0.94 })
  );
  return mat;
}

function makeWainscotingAndBeams(
  g: THREE.Group,
  width: number,
  depth: number,
  height: number,
  doorSide: 'east' | 'west' | 'north' | 'south',
  wainscotColor: string,
  mats: DressingMats
) {
  const hw = width / 2 - 0.44;
  const hd = depth / 2 - 0.44;
  const wsMat = new THREE.MeshStandardMaterial({ color: wainscotColor, roughness: 0.72 });
  const wsH = 1.08;
  const doorHalf = 1.12;

  const addPanel = (w: number, d: number, x: number, z: number) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, wsH, d), wsMat);
    p.position.set(x, wsH / 2 + 0.08, z);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.08, d + 0.02), mats.darkWoodMat);
    rail.position.set(x, wsH + 0.12, z);
    g.add(p, rail);
  };

  if (doorSide !== 'west') addPanel(0.06, depth - 0.88, -hw, 0);
  if (doorSide !== 'east') addPanel(0.06, depth - 0.88, hw, 0);
  else {
    const seg = (depth - 0.88) / 2 - doorHalf;
    if (seg > 0.2) {
      addPanel(0.06, seg, hw, -doorHalf - seg / 2);
      addPanel(0.06, seg, hw, doorHalf + seg / 2);
    }
  }
  if (doorSide !== 'north') addPanel(width - 0.88, 0.06, 0, -hd);
  if (doorSide !== 'south') addPanel(width - 0.88, 0.06, 0, hd);
  else {
    const seg = (width - 0.88) / 2 - doorHalf;
    if (seg > 0.2) {
      addPanel(seg, 0.06, -doorHalf - seg / 2, hd);
      addPanel(seg, 0.06, doorHalf + seg / 2, hd);
    }
  }

  // Exposed warm timber ceiling rafters + diagonal knee-brace trusses + crown cornice molding
  const corniceH = height - 0.14;
  for (const [cx, cz, cw, cd] of [
    [0, -hd, width - 0.84, 0.14],
    [0, hd, width - 0.84, 0.14],
    [-hw, 0, 0.14, depth - 0.84],
    [hw, 0, 0.14, depth - 0.84],
  ]) {
    const corn = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.18, cd), mats.darkWoodMat);
    corn.position.set(cx, corniceH, cz);
    g.add(corn);
  }

  const beamCount = 3;
  for (let i = 0; i < beamCount; i++) {
    const z = -hd * 0.62 + (i / (beamCount - 1)) * (hd * 1.24);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(width - 0.8, 0.22, 0.24), mats.darkWoodMat);
    beam.position.set(0, height - 0.22, z);
    g.add(beam);
    // Decorative oak knee braces framing the truss ends
    for (const s of [-1, 1]) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.16), mats.darkWoodMat);
      brace.position.set(s * (hw - 0.28), height - 0.48, z);
      brace.rotation.z = s * 0.68;
      g.add(brace);
    }
  }
}

function makeCoatRack(mats: DressingMats, coatColor = '#681d2a', scarfColor = '#183b32'): THREE.Group {
  const cr = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.08, 10), mats.darkWoodMat);
  base.position.y = 0.04;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.048, 1.75, 8), mats.darkWoodMat);
  pole.position.y = 0.88;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6), mats.brassMat);
    peg.position.set(Math.cos(a) * 0.1, 1.62, Math.sin(a) * 0.1);
    peg.rotation.z = Math.PI * 0.35;
    peg.rotation.y = -a;
    cr.add(peg);
  }
  const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.68, 0.05), new THREE.MeshStandardMaterial({ color: scarfColor, roughness: 0.9 }));
  scarf.position.set(0.16, 1.26, 0.05);
  scarf.rotation.z = 0.12;
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.18, 10), new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.85 }));
  hat.position.set(-0.08, 1.78, 0);
  cr.add(base, pole, scarf, hat);
  return cr;
}

function makeTeddyBear(coatColor = '#a67245', scarfColor = '#183b32'): THREE.Group {
  const tg = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.92 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), fur);
  body.position.y = 0.13;
  body.scale.set(0.95, 1.08, 0.88);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), fur);
  head.position.y = 0.3;
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), fur);
    ear.position.set(s * 0.075, 0.38, 0);
    const leg = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), fur);
    leg.position.set(s * 0.068, 0.05, 0.06);
    tg.add(ear, leg);
  }
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.02, 6, 10), new THREE.MeshStandardMaterial({ color: scarfColor, roughness: 0.88 }));
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.22;
  tg.add(body, head, scarf);
  return tg;
}

function makeToyTrain(): THREE.Group {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: '#8a2230', roughness: 0.48 });
  const brass = new THREE.MeshStandardMaterial({ color: '#d4a459', metalness: 0.8, roughness: 0.28 });
  const dark = new THREE.MeshStandardMaterial({ color: '#22262f', roughness: 0.55 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.16), dark);
  base.position.y = 0.08;
  const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.22, 10), red);
  boiler.rotation.z = Math.PI / 2;
  boiler.position.set(0.06, 0.17, 0);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.16), red);
  cab.position.set(-0.1, 0.2, 0);
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.1, 8), brass);
  stack.position.set(0.13, 0.25, 0);
  g.add(base, boiler, cab, stack);
  return g;
}

function makeNutcracker(): THREE.Group {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: '#7a1f2d', roughness: 0.6 });
  const gold = new THREE.MeshStandardMaterial({ color: '#d4a459', metalness: 0.78, roughness: 0.28 });
  const blk = new THREE.MeshStandardMaterial({ color: '#1c1d22', roughness: 0.6 });
  const skin = new THREE.MeshStandardMaterial({ color: '#efc9aa', roughness: 0.72 });
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.18, 8), blk);
  legs.position.y = 0.09;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.06, 0.18, 8), red);
  torso.position.y = 0.26;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.1, 8), skin);
  head.position.y = 0.39;
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.05, 0.14, 8), blk);
  hat.position.y = 0.5;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.03, 8), gold);
  belt.position.y = 0.2;
  g.add(legs, torso, head, hat, belt);
  return g;
}

function makeGiftBox(w: number, h: number, d: number, wrapColor: string, ribbonColor: string): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: wrapColor, roughness: 0.58 }));
  box.position.y = h / 2;
  const rMat = new THREE.MeshStandardMaterial({ color: ribbonColor, metalness: 0.45, roughness: 0.34 });
  const rx = new THREE.Mesh(new THREE.BoxGeometry(w + 0.015, h + 0.015, Math.min(w, d) * 0.18), rMat);
  rx.position.y = h / 2;
  const rz = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w, d) * 0.18, h + 0.015, d + 0.015), rMat);
  rz.position.y = h / 2;
  const bow = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.18, 0.024, 6, 12), rMat);
  bow.position.y = h + 0.03;
  bow.rotation.x = Math.PI / 2;
  g.add(box, rx, rz, bow);
  return g;
}

function makeBistroChair(mats: DressingMats, cushionColor = '#681d2a'): THREE.Group {
  const cg = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.06, 12), new THREE.MeshStandardMaterial({ color: cushionColor, roughness: 0.85 }));
  seat.position.y = 0.46;
  for (const [lx, lz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.46, 6), mats.darkWoodMat);
    leg.position.set(lx, 0.23, lz);
    cg.add(leg);
  }
  const backRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.022, 6, 14, Math.PI), mats.darkWoodMat);
  backRing.position.set(0, 0.72, -0.16);
  for (const sx of [-0.14, 0, 0.14]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.28, 6), mats.darkWoodMat);
    post.position.set(sx, 0.6, -0.16);
    cg.add(post);
  }
  cg.add(seat, backRing);
  return cg;
}

/**
 * 1. SUGARPLUM CAFÉ — Warm Victorian Bakery & Coffeehouse
 */
export function dressCafeInterior(g: THREE.Group, w: number, d: number, h: number, textures: TextureBundle, mats: DressingMats) {
  makeWainscotingAndBeams(g, w, d, h, 'east', '#f2e6d0', mats);

  // Decorative checkered Victorian tile floor inset in front of counter
  const tile = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 5.2),
    new THREE.MeshStandardMaterial({ map: textures.cafeTileFloor, roughness: 0.52 })
  );
  tile.rotation.x = -Math.PI / 2;
  tile.position.set(-0.2, 0.11, 0);
  g.add(tile);

  // Welcome doormat inside east doorway
  const dm = makeDoorMat(textures);
  dm.position.set(w / 2 - 0.95, 0.115, 0);
  g.add(dm);

  // Rich marble-cream countertop lip + brass footrail on existing counter
  const topSlab = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.1, 4.98), new THREE.MeshStandardMaterial({ color: '#f3ebdc', roughness: 0.24, metalness: 0.05 }));
  topSlab.position.set(-2.8, 1.03, 0);
  const footRail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 4.6, 8), mats.brassMat);
  footRail.rotation.x = Math.PI / 2;
  footRail.position.set(-1.98, 0.2, 0);
  g.add(topSlab, footRail);

  // Hand-lettered vintage chalkboard menu behind counter + glowing warm sconce
  const menuFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.52, 2.48), mats.darkWoodMat);
  menuFrame.position.set(-3.82, 2.75, 0);
  const menuBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(2.32, 1.38),
    new THREE.MeshStandardMaterial({ map: textures.cafeMenuBoard, roughness: 0.72 })
  );
  menuBoard.rotation.y = Math.PI / 2;
  menuBoard.position.set(-3.77, 2.75, 0);
  g.add(menuFrame, menuBoard);

  // Back-bar shelving lined with tea tins, syrup bottles & stacked porcelain mugs
  const backShelf = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 4.8), mats.darkWoodMat);
  backShelf.position.set(-3.68, 1.82, 0);
  g.add(backShelf);
  const bottleColors = ['#681d2a', '#183b32', '#c99d5a', '#e8d8be', '#263850', '#9c5a2c', '#8c222e'];
  for (let i = 0; i < 12; i++) {
    const z = -2.0 + i * 0.36;
    const isTin = i % 3 === 0;
    const obj = new THREE.Mesh(
      new THREE.CylinderGeometry(isTin ? 0.09 : 0.06, isTin ? 0.09 : 0.065, isTin ? 0.24 : 0.28, 10),
      new THREE.MeshStandardMaterial({ color: bottleColors[i % bottleColors.length], roughness: isTin ? 0.32 : 0.2, metalness: isTin ? 0.55 : 0.1 })
    );
    obj.position.set(-3.66, isTin ? 1.98 : 2.0, z);
    g.add(obj);
  }

  // Brass register detail & porcelain mug stack on counter
  const reg = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.32, 0.36), mats.brassMat);
  reg.position.set(-2.65, 1.24, 0.38);
  const cupStack = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.24, 10), new THREE.MeshStandardMaterial({ color: '#f6efe2', roughness: 0.22 }));
  cupStack.position.set(-2.85, 1.2, 1.88);
  g.add(reg, cupStack);

  // Espresso machine detail accents (twin portafilters & pressure gauge dial)
  const boilerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.16, 12), mats.brassMat);
  boilerCap.position.set(-2.8, 1.68, 1.45);
  const gauge = new THREE.Mesh(new THREE.CircleGeometry(0.08, 14), new THREE.MeshStandardMaterial({ color: '#fff3d8', emissive: '#ffbc58', emissiveIntensity: 0.4 }));
  gauge.rotation.y = Math.PI / 2;
  gauge.position.set(-2.46, 1.42, 1.45);
  g.add(boilerCap, gauge);

  // Cozy bistro chairs around BOTH window tables + subtle teacup edge settings
  for (const tz of [-1.8, 1.8]) {
    const chL = makeBistroChair(mats, '#681d2a');
    chL.position.set(1.22, 0.08, tz);
    chL.rotation.y = Math.PI / 2;
    const chR = makeBistroChair(mats, '#183b32');
    chR.position.set(2.0, 0.08, tz + (tz < 0 ? -0.78 : 0.78));
    chR.rotation.y = tz < 0 ? 0 : Math.PI;
    // Small porcelain saucer + cup near table edge (leaving center open for placed player items!)
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.02, 10), new THREE.MeshStandardMaterial({ color: '#f6efe2', roughness: 0.24 }));
    saucer.position.set(1.75, 0.83, tz - 0.25);
    const tinyCup = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.038, 0.07, 10), new THREE.MeshStandardMaterial({ color: '#efe6d5', roughness: 0.25 }));
    tinyCup.position.set(1.75, 0.87, tz - 0.25);
    g.add(chL, chR, saucer, tinyCup);
  }

  // Velvet curtains flanking arched east windows + moulded cream Victorian arch casings
  for (const wz of [-2.05, 2.05]) {
    const curt = makeCurtainPair(1.38, 1.78, '#681d2a', mats);
    curt.position.set(w / 2 - 0.48, 1.8, wz);
    curt.rotation.y = -Math.PI / 2;
    const archTrim = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.08, 6, 16, Math.PI), mats.creamTrimMat);
    archTrim.rotation.y = -Math.PI / 2;
    archTrim.position.set(w / 2 - 0.46, 2.58, wz);
    g.add(curt, archTrim);
  }
  const topGarland = makeGarlandSwag(4.8, 0.34, mats, 7);
  topGarland.position.set(-3.7, 3.68, 0);
  topGarland.rotation.y = Math.PI / 2;
  g.add(topGarland);

  // 3 hanging antique brass pendant lamps
  for (const [lx, lz] of [[-2.4, -1.2], [-2.4, 1.2], [1.9, 0]]) {
    const lamp = makePendantLamp(textures, mats, lz === 0 ? 0.95 : 0.72, '#d4a459');
    lamp.position.set(lx, h - 0.14, lz);
    g.add(lamp);
  }

  // Coat rack tucked cleanly in southeast corner + framed winter artwork on north/south walls
  const cr = makeCoatRack(mats, '#681d2a', '#c99d5a');
  cr.position.set(3.2, 0.08, -2.95);
  const artN = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.92), new THREE.MeshStandardMaterial({ map: textures.hearthPainting, roughness: 0.55 }));
  artN.position.set(0.2, 2.35, -d / 2 + 0.46);
  const frameN = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.08, 0.06), mats.brassMat);
  frameN.position.set(0.2, 2.35, -d / 2 + 0.42);
  g.add(cr, frameN, artN);

  // Warm interior fill light so Café glows like a storybook diorama
  const cafePt = new THREE.PointLight('#ffb85c', 18, 11, 1.5);
  cafePt.position.set(-0.6, 2.8, 0);
  g.add(cafePt);
}

/**
 * 2. THE HEARTH — Cozy Victorian Fireplace Lounge
 */
export function dressHearthInterior(g: THREE.Group, w: number, d: number, h: number, textures: TextureBundle, mats: DressingMats) {
  makeWainscotingAndBeams(g, w, d, h, 'east', '#5c3c2d', mats);

  const dm = makeDoorMat(textures);
  dm.position.set(w / 2 - 0.95, 0.115, 0);
  g.add(dm);

  // Carved walnut mantel shelf, corbels, stone firebox hood & brass fender
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.18, 1.65), mats.stoneMat);
  plinth.position.set(0, 0.14, 2.45);
  const mantel = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.16, 1.45), mats.darkWoodMat);
  mantel.position.set(0, 2.18, 2.68);
  const hoodLintel = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.24, 0.32), mats.darkWoodMat);
  hoodLintel.position.set(0, 1.46, 2.06);
  const breastHood = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.95, 0.72), mats.stoneMat);
  breastHood.position.set(0, 3.16, 2.98);
  const fender = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.08), mats.brassMat);
  fender.position.set(0, 0.3, 1.72);
  g.add(hoodLintel, breastHood);
  // Coffered Tudor oak wall pilasters along north/west walls
  for (const px of [-w * 0.36, -w * 0.12, w * 0.12, w * 0.36]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.16, h - 0.3, 0.08), mats.darkWoodMat);
    pil.position.set(px, h / 2, -d / 2 + 0.46);
    g.add(pil);
  }
  // Crossed birch logs inside firebox over glowing ember bed
  const emberBed = new THREE.Mesh(
    new THREE.BoxGeometry(1.25, 0.14, 0.45),
    new THREE.MeshStandardMaterial({ color: '#42160c', emissive: '#e64c12', emissiveIntensity: 1.5, roughness: 0.9 })
  );
  emberBed.position.set(0, 0.28, 2.2);
  for (const r of [-0.45, 0.45]) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.85, 8), new THREE.MeshStandardMaterial({ color: '#7a5a44', roughness: 0.92 }));
    log.rotation.z = Math.PI / 2;
    log.rotation.y = r;
    log.position.set(0, 0.42, 2.18);
    g.add(log);
  }
  g.add(plinth, mantel, fender, emberBed);

  // Fireplace brass tool stand & woven basket of birch firewood beside hearth
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.42, 10), new THREE.MeshStandardMaterial({ color: '#8a5d36', roughness: 0.88 }));
  basket.position.set(-1.95, 0.3, 2.25);
  for (let i = 0; i < 4; i++) {
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.48, 7), new THREE.MeshStandardMaterial({ color: '#d8cbb8', roughness: 0.9 }));
    fl.position.set(-1.95 + (i % 2 - 0.5) * 0.14, 0.52, 2.25 + (i < 2 ? -0.06 : 0.06));
    fl.rotation.z = (i - 1.5) * 0.14;
    g.add(fl);
  }
  const toolStand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.06, 10), mats.brassMat);
  toolStand.position.set(1.88, 0.14, 2.25);
  const toolRod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.78, 6), mats.brassMat);
  toolRod.position.set(1.88, 0.53, 2.25);
  g.add(basket, toolStand, toolRod);

  // Framed Alpine twilight oil painting mounted on the front face of the stone chimney breast (z = 2.1)
  const paintFrame = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.94, 0.08), mats.brassMat);
  paintFrame.position.set(0, 2.74, 2.08);
  const paint = new THREE.Mesh(
    new THREE.PlaneGeometry(1.62, 0.8),
    new THREE.MeshStandardMaterial({ map: textures.hearthPainting, roughness: 0.5 })
  );
  paint.rotation.y = Math.PI;
  paint.position.set(0, 2.74, 2.03);
  const mantelGarland = makeGarlandSwag(3.5, 0.24, mats, 6);
  mantelGarland.position.set(0, 2.28, 1.98);
  mantelGarland.rotation.y = Math.PI;
  const cL = makeCandleStick(textures, mats, 0.2);
  cL.position.set(-1.45, 2.26, 2.15);
  const cR = makeCandleStick(textures, mats, 0.2);
  cR.position.set(1.45, 2.26, 2.15);
  g.add(paintFrame, paint, mantelGarland, cL, cR);

  // Plush tartan accent pillows & cream knit throw blanket draped over existing sofas!
  const plaidMat = new THREE.MeshStandardMaterial({ map: textures.plaidFabric, roughness: 0.88 });
  const creamMat = new THREE.MeshStandardMaterial({ color: '#efe3cd', roughness: 0.92 });
  for (const px of [-0.72, 0.72]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.16), plaidMat);
    pil.position.set(px, 0.88, -1.32);
    pil.rotation.z = px < 0 ? 0.16 : -0.16;
    pil.rotation.x = 0.18;
    g.add(pil);
  }
  const throwBlanket = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.52, 0.9), creamMat);
  throwBlanket.position.set(1.06, 0.58, -1.12);
  g.add(throwBlanket);

  // Storytelling props on edge of coffee table (leaving center open for placed drinks!)
  const openBook = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.26), new THREE.MeshStandardMaterial({ color: '#f3e7cf', roughness: 0.85 }));
  openBook.position.set(-0.38, 0.47, 0.35);
  openBook.rotation.y = 0.25;
  const tableCandle = makeCandleStick(textures, mats, 0.12);
  tableCandle.position.set(0.42, 0.45, 0.12);
  g.add(openBook, tableCandle);

  // Rich multi-shelf books packing the existing west-wall bookshelf
  const bookCols = ['#681d2a', '#183b32', '#263850', '#c99d5a', '#7f382f', '#4a3228', '#d9c5a0'];
  for (const sy of [0.5, 0.96, 1.84]) {
    for (let i = 0; i < 8; i++) {
      const bh = 0.24 + (i % 3) * 0.045;
      const bk = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, bh, 0.14),
        new THREE.MeshStandardMaterial({ color: bookCols[(i + Math.round(sy * 3)) % bookCols.length], roughness: 0.78 })
      );
      bk.position.set(-3.16, sy + bh / 2, 0.35 + i * 0.2);
      g.add(bk);
    }
  }
  const brassGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), new THREE.MeshStandardMaterial({ color: '#a89268', roughness: 0.45, metalness: 0.4 }));
  brassGlobe.position.set(-3.16, 2.34, 1.65);
  g.add(brassGlobe);

  // Extra ornaments & wrapped gifts around indoor miniature tree!
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff2bd', emissive: '#ffbd52', emissiveIntensity: 2.3 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.56 : 0.36;
    const oy = i % 2 === 0 ? 0.78 : 1.38;
    const o = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), i % 3 === 0 ? mats.berryRedMat : bulbMat);
    o.position.set(2.7 + Math.cos(a) * r, oy, 1.4 + Math.sin(a) * r);
    g.add(o);
  }
  g.add(
    (() => { const b = makeGiftBox(0.38, 0.28, 0.36, '#7a1f2d', '#c99d5a'); b.position.set(2.35, 0.1, 1.88); b.rotation.y = 0.3; return b; })(),
    (() => { const b = makeGiftBox(0.32, 0.22, 0.3, '#183b32', '#e8c47a'); b.position.set(2.92, 0.1, 1.98); b.rotation.y = -0.4; return b; })()
  );

  // Forest velvet drapes framing north window + coat rack
  const drapes = makeCurtainPair(1.4, 1.78, '#183b32', mats);
  drapes.position.set(1.9, 1.8, -d / 2 + 0.48);
  const cr = makeCoatRack(mats, '#183b32', '#8c2836');
  cr.position.set(3.2, 0.08, -2.5);
  const doorGarland = makeGarlandSwag(2.6, 0.24, mats, 5);
  doorGarland.position.set(w / 2 - 0.56, 3.05, 0);
  doorGarland.rotation.y = Math.PI / 2;
  const hearthLantern = makeCandleStick(textures, mats, 0.16, '#fff4d8');
  hearthLantern.position.set(-2.9, 1.0, -2.2);
  g.add(drapes, cr, doorGarland, hearthLantern);
}

/**
 * 3. SECRET POST OFFICE — Antique Victorian Mailroom & Sorting Office
 */
export function dressPostOfficeInterior(g: THREE.Group, w: number, d: number, h: number, textures: TextureBundle, mats: DressingMats) {
  makeWainscotingAndBeams(g, w, d, h, 'east', '#1f4236', mats);

  // Crimson runner rug & entrance mat + Georgian arched fanlight trim above doorway
  const runner = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.1), new THREE.MeshStandardMaterial({ map: textures.hearthRug, roughness: 0.92 }));
  runner.rotation.x = -Math.PI / 2;
  runner.position.set(0.35, 0.115, 0);
  const dm = makeDoorMat(textures);
  dm.position.set(w / 2 - 0.95, 0.12, 0);
  const doorFanlight = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.07, 6, 18, Math.PI), mats.brassMat);
  doorFanlight.rotation.y = -Math.PI / 2;
  doorFanlight.position.set(w / 2 - 0.47, 2.75, 0);
  // Georgian cream fluted pilasters flanking the rear sorting wall
  for (const pz of [-d * 0.34, 0, d * 0.34]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.08, h - 0.35, 0.22), mats.creamTrimMat);
    pil.position.set(-w / 2 + 0.46, h / 2, pz);
    g.add(pil);
  }
  g.add(runner, dm, doorFanlight);

  // Brass teller grille bars above desk edge (with wide central pass-through arch)
  for (const gz of [-1.65, -1.25, 1.25, 1.65]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6), mats.brassMat);
    post.position.set(-1.38, 1.32, gz);
    g.add(post);
  }
  for (const bz of [-1.45, 1.45]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.56), mats.brassMat);
    bar.position.set(-1.38, 1.68, bz);
    g.add(bar);
  }

  // Emerald-shade banker's desk lamp + glowing pool + brass balance scale + inkwell + bell
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.04, 10), mats.brassMat);
  lampBase.position.set(-1.68, 0.99, -0.58);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 6), mats.brassMat);
  lampStem.position.set(-1.68, 1.14, -0.58);
  const lampShade = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.11, 0.16),
    new THREE.MeshStandardMaterial({ color: '#1b6b4c', emissive: '#2da86e', emissiveIntensity: 0.95, roughness: 0.28 })
  );
  lampShade.position.set(-1.62, 1.3, -0.58);
  addGlow(g, textures, -1.62, 1.22, -0.58, 1.4, 0.4, '#ffda88');
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), mats.brassMat);
  bell.position.set(-1.55, 0.97, 0.62);
  const waxSeal = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.015, 10), mats.berryRedMat);
  waxSeal.position.set(-1.62, 0.98, 0.18);
  g.add(lampBase, lampStem, lampShade, bell, waxSeal);

  // Stacked cream letters & twine-tied parcels filling cubby wall
  const envCols = ['#efe3cb', '#e4d2b2', '#8c2836', '#c9a672'];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 6; c++) {
      const letter = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.16 + ((r + c) % 2) * 0.06, 0.34),
        new THREE.MeshStandardMaterial({ color: envCols[(r + c) % envCols.length], roughness: 0.8 })
      );
      letter.position.set(-2.65, 0.68 + r * 0.44, -1.48 + c * 0.58);
      g.add(letter);
    }
  }

  // Plump canvas mail sacks resting cleanly beside south edge of desk
  const sackMat = new THREE.MeshStandardMaterial({ color: '#b89f7c', roughness: 0.92 });
  for (let i = 0; i < 3; i++) {
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.32 - i * 0.03, 10, 10), sackMat);
    sack.scale.set(0.95, 1.35, 0.95);
    sack.position.set(-0.35 + i * 0.46, 0.42, 2.28 - (i % 2) * 0.22);
    g.add(sack);
  }

  // Framed vintage stamp chart & hanging brass clock
  const chartFrame = new THREE.Mesh(new THREE.BoxGeometry(1.58, 1.12, 0.06), mats.darkWoodMat);
  chartFrame.position.set(0.2, 2.25, -d / 2 + 0.44);
  const chart = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.98), new THREE.MeshStandardMaterial({ map: textures.postStampChart, roughness: 0.65 }));
  chart.position.set(0.2, 2.25, -d / 2 + 0.48);
  const clock = new THREE.Mesh(new THREE.CircleGeometry(0.38, 20), new THREE.MeshStandardMaterial({ map: textures.clockFace, emissive: '#ffcf70', emissiveIntensity: 0.45 }));
  clock.rotation.y = Math.PI / 2;
  clock.position.set(-2.92, 3.05, 0);
  g.add(chartFrame, chart, clock);

  // Festive garland & hanging pendant lantern
  const gar = makeGarlandSwag(3.8, 0.28, mats, 6);
  gar.position.set(-1.38, 2.95, 0);
  gar.rotation.y = Math.PI / 2;
  const pLamp = makePendantLamp(textures, mats, 0.85, '#c99d5a');
  pLamp.position.set(0.2, h - 0.12, 0);
  g.add(gar, pLamp);

  // Warm interior lighting so Post Office feels golden & inviting
  const postPt = new THREE.PointLight('#ffbb62', 16, 10, 1.5);
  postPt.position.set(-0.5, 2.6, 0);
  g.add(postPt);
}

/**
 * 4. SANTA'S WORKSHOP — Magical Traditional Toymaker's Haven
 */
export function dressWorkshopInterior(g: THREE.Group, w: number, d: number, h: number, textures: TextureBundle, mats: DressingMats) {
  makeWainscotingAndBeams(g, w, d, h, 'south', '#5a2824', mats);

  // Braided floor rug, entrance mat & brick toymaker forge hearth alcove on west side
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.8), new THREE.MeshStandardMaterial({ map: textures.hearthRug, roughness: 0.92 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.115, 0.35);
  const dm = makeDoorMat(textures);
  dm.rotation.y = Math.PI / 2;
  dm.position.set(0, 0.12, d / 2 - 0.95);
  const forgeBack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.6, 1.45), mats.stoneMat);
  forgeBack.position.set(-w / 2 + 0.56, 1.38, -2.0);
  const forgeGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.55, 0.72),
    new THREE.MeshStandardMaterial({ color: '#ffae42', emissive: '#e85d1a', emissiveIntensity: 1.9 })
  );
  forgeGlow.position.set(-w / 2 + 0.68, 0.56, -2.0);
  g.add(rug, dm, forgeBack, forgeGlow);

  // Framed "TOYMAKER'S LIST" board on north wall above workbench
  const brdFrame = new THREE.Mesh(new THREE.BoxGeometry(2.85, 1.62, 0.08), mats.darkWoodMat);
  brdFrame.position.set(0, 2.65, -d / 2 + 0.45);
  const brd = new THREE.Mesh(new THREE.PlaneGeometry(2.68, 1.48), new THREE.MeshStandardMaterial({ map: textures.workshopBoard, roughness: 0.72 }));
  brd.position.set(0, 2.65, -d / 2 + 0.5);
  g.add(brdFrame, brd);

  // Handcrafted toys arranged along workbench & tall side shelving units
  const toyTrain = makeToyTrain();
  toyTrain.position.set(-1.35, 0.92, -1.65);
  const bearBench = makeTeddyBear('#a67245', '#183b32');
  bearBench.position.set(0.35, 0.92, -1.65);
  const nut = makeNutcracker();
  nut.position.set(1.35, 0.92, -1.72);
  const halfWrap = makeGiftBox(0.46, 0.34, 0.42, '#681d2a', '#e8c47a');
  halfWrap.position.set(2.05, 0.92, -1.68);
  g.add(toyTrain, bearBench, nut, halfWrap);

  // Tall walnut toy shelves lining west & east walls
  for (const sx of [-w / 2 + 0.85, w / 2 - 0.85]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.6, 3.2), mats.darkWoodMat);
    shelf.position.set(sx, 1.38, 0.1);
    g.add(shelf);
    const giftCols = ['#681d2a', '#183b32', '#c99d5a', '#263850', '#e8d8be'];
    for (let r = 0; r < 3; r++) {
      for (let k = 0; k < 4; k++) {
        const gz = -1.1 + k * 0.72;
        const gy = 0.65 + r * 0.75;
        if ((r + k) % 3 === 0) {
          const b = makeTeddyBear(k % 2 === 0 ? '#a87042' : '#d8c098', '#8c222e');
          b.position.set(sx + (sx < 0 ? 0.18 : -0.18), gy, gz);
          b.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
          g.add(b);
        } else if ((r + k) % 3 === 1) {
          const n = makeNutcracker();
          n.position.set(sx + (sx < 0 ? 0.18 : -0.18), gy, gz);
          g.add(n);
        } else {
          const gb = makeGiftBox(0.38, 0.28, 0.38, giftCols[(r * 2 + k) % giftCols.length], '#e8c47a');
          gb.position.set(sx + (sx < 0 ? 0.18 : -0.18), gy, gz);
          g.add(gb);
        }
      }
    }
  }

  // Stacked wrapped presents tucked into northwest & northeast corners
  const stackA = makeGiftBox(0.68, 0.48, 0.62, '#183b32', '#e8c47a');
  stackA.position.set(-2.9, 0.08, 2.25);
  const stackB = makeGiftBox(0.52, 0.36, 0.48, '#7a1f2d', '#f1e4c8');
  stackB.position.set(-2.35, 0.08, 2.5);
  const stackC = makeGiftBox(0.64, 0.52, 0.58, '#8c2836', '#d4a459');
  stackC.position.set(2.85, 0.08, 2.25);
  g.add(stackA, stackB, stackC);

  // Twin hanging pendant lamps & overhead ceiling garland
  for (const lx of [-2.0, 2.0]) {
    const lamp = makePendantLamp(textures, mats, 0.85, '#c99d5a');
    lamp.position.set(lx, h - 0.16, -0.4);
    g.add(lamp);
  }
  const gar = makeGarlandSwag(6.4, 0.42, mats, 9);
  gar.position.set(0, h - 0.48, 0.2);
  g.add(gar);

  const wsPt = new THREE.PointLight('#ffbd62', 20, 12, 1.5);
  wsPt.position.set(0, 2.9, -0.3);
  g.add(wsPt);
}

/**
 * 5. CENTRAL STATION — Alpine Express Platform Canopy, Signage & Luggage
 */
export interface StationPlatformHandle {
  updateBoard: (rows: Array<{ name: string; etaText: string; isCurrent: boolean }>, statusLine: string) => void;
}

export function dressCentralStationPlatform(root: THREE.Group, textures: TextureBundle, mats: DressingMats): StationPlatformHandle {
  const sg = new THREE.Group();
  sg.position.set(22.9, 0.72, -9.0);

  // Wrought-iron canopy columns & snow-dusted shelter roof tucked toward the station building (-X edge)
  const canopyX = -1.15;
  for (const cz of [-3.8, -1.2, 1.2, 3.8]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.25, 8), mats.ironMat);
    col.position.set(canopyX, 1.62, cz);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.32), mats.ironMat);
    foot.position.set(canopyX, 0.09, cz);
    sg.add(col, foot);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 8.8), new THREE.MeshStandardMaterial({ color: '#2b3340', roughness: 0.75 }));
  roof.position.set(canopyX + 0.15, 3.3, 0);
  const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 8.6), mats.snowRoofMat);
  roofSnow.position.set(canopyX + 0.15, 3.42, 0);
  sg.add(roof, roofSnow);

  // Enameled burgundy-and-gold "CENTRAL STATION" signboard
  const signBack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 3.4), mats.darkWoodMat);
  signBack.position.set(canopyX + 1.35, 3.05, 0);
  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(3.25, 0.76), new THREE.MeshStandardMaterial({ map: textures.stationSign, roughness: 0.35 }));
  signFace.rotation.y = Math.PI / 2;
  signFace.position.set(canopyX + 1.41, 3.05, 0);
  sg.add(signBack, signFace);

  // LIVE CanvasTexture Departure / Arrival Board driven directly by the real train schedule!
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 512;
  boardCanvas.height = 340;
  const bctx = boardCanvas.getContext('2d');
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.needsUpdate = true;

  let lastBoardKey = '';
  const updateBoard = (rows: Array<{ name: string; etaText: string; isCurrent: boolean }>, statusLine: string) => {
    const key = `${statusLine}|${rows.map((r) => `${r.name}:${r.etaText}:${r.isCurrent ? 1 : 0}`).join(',')}`;
    if (key === lastBoardKey || !bctx) return;
    lastBoardKey = key;

    bctx.fillStyle = '#171f2c';
    bctx.fillRect(0, 0, 512, 340);
    bctx.strokeStyle = '#d4a359';
    bctx.lineWidth = 8;
    bctx.strokeRect(8, 8, 496, 324);

    bctx.fillStyle = '#681d2a';
    bctx.fillRect(18, 18, 476, 56);
    bctx.fillStyle = '#f8ecd4';
    bctx.font = 'bold 26px Georgia, serif';
    bctx.textAlign = 'center';
    bctx.fillText('ALPINE EXPRESS · ARRIVALS', 256, 55);

    bctx.fillStyle = '#e8c47a';
    bctx.font = 'bold 17px Georgia, serif';
    bctx.fillText(statusLine.slice(0, 42), 256, 102);

    bctx.strokeStyle = 'rgba(212,163,89,0.45)';
    bctx.lineWidth = 2;
    bctx.beginPath();
    bctx.moveTo(28, 118);
    bctx.lineTo(484, 118);
    bctx.stroke();

    rows.slice(0, 4).forEach((row, idx) => {
      const y = 160 + idx * 44;
      bctx.fillStyle = row.isCurrent ? 'rgba(201,157,90,0.2)' : 'rgba(255,255,255,0.03)';
      bctx.fillRect(26, y - 26, 460, 36);
      bctx.textAlign = 'left';
      bctx.fillStyle = row.isCurrent ? '#ffe39c' : '#f1e8d9';
      bctx.font = `${row.isCurrent ? 'bold ' : ''}20px Georgia, serif`;
      bctx.fillText(row.name.slice(0, 22), 40, y);
      bctx.textAlign = 'right';
      bctx.fillStyle = row.isCurrent ? '#8ce8a8' : '#e8c47a';
      bctx.font = 'bold 19px monospace';
      bctx.fillText(row.etaText, 472, y);
    });

    boardTex.needsUpdate = true;
  };
  updateBoard(
    [
      { name: 'Central Station', etaText: 'NOW', isCurrent: true },
      { name: 'Pine Ridge Halt', etaText: '18s', isCurrent: false },
      { name: 'Frostbell Overlook', etaText: '36s', isCurrent: false },
      { name: 'North Gate Bridge', etaText: '52s', isCurrent: false },
    ],
    'LIVE SCHEDULE · SYNCING'
  );

  const depFrame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.12, 1.62), mats.darkWoodMat);
  depFrame.position.set(-1.92, 1.85, 2.55);
  const depFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.48, 0.98),
    new THREE.MeshStandardMaterial({
      map: boardTex,
      emissive: new THREE.Color('#ffda96'),
      emissiveMap: boardTex,
      emissiveIntensity: 0.48,
      roughness: 0.35,
    })
  );
  depFace.rotation.y = Math.PI / 2;
  depFace.position.set(-1.85, 1.85, 2.55);
  sg.add(depFrame, depFace);

  // Platform evergreen garland + warm lanterns
  const platGar = makeGarlandSwag(7.8, 0.25, mats, 9);
  platGar.position.set(canopyX + 1.25, 2.75, 0);
  platGar.rotation.y = Math.PI / 2;
  sg.add(platGar);

  // Wooden waiting benches + vintage leather suitcases stacked beside south edge
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 1.65), mats.darkWoodMat);
  seat.position.set(-1.45, 0.48, -2.5);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 1.65), mats.darkWoodMat);
  back.position.set(-1.68, 0.76, -2.5);
  const trunk1 = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.74), new THREE.MeshStandardMaterial({ color: '#6b3e24', roughness: 0.7 }));
  trunk1.position.set(-1.35, 0.17, -3.75);
  trunk1.rotation.y = 0.2;
  const trunk2 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.56), new THREE.MeshStandardMaterial({ color: '#7a222f', roughness: 0.68 }));
  trunk2.position.set(-1.35, 0.46, -3.72);
  trunk2.rotation.y = -0.15;
  sg.add(seat, back, trunk1, trunk2);

  // Hanging glowing station clock
  const clkFront = new THREE.Mesh(new THREE.CircleGeometry(0.36, 18), new THREE.MeshStandardMaterial({ map: textures.clockFace, emissive: '#ffcf72', emissiveIntensity: 0.55 }));
  clkFront.rotation.y = Math.PI / 2;
  clkFront.position.set(canopyX + 1.38, 2.25, -1.2);
  sg.add(clkFront);

  // Brass-and-gold safe boarding edge stripe along the trackside curb
  const safeCurb = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.04, 9.2),
    new THREE.MeshStandardMaterial({ color: '#e2b859', roughness: 0.55, metalness: 0.25 })
  );
  safeCurb.position.set(1.92, 0.08, 0);
  sg.add(safeCurb);

  // Framed route map board mounted facing waiting passengers
  const rmFrame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.05, 1.4), mats.darkWoodMat);
  rmFrame.position.set(-1.92, 1.85, -2.55);
  const rmFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.28, 0.94),
    new THREE.MeshStandardMaterial({ map: textures.paperMap, roughness: 0.55 })
  );
  rmFace.rotation.y = Math.PI / 2;
  rmFace.position.set(-1.86, 1.85, -2.55);
  sg.add(rmFrame, rmFace);

  // Second sheltered waiting bench + vintage brass luggage cart
  const seat2 = seat.clone();
  seat2.position.set(-1.45, 0.48, 2.45);
  const back2 = back.clone();
  back2.position.set(-1.68, 0.76, 2.45);
  const cartDeck = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 1.15), mats.darkWoodMat);
  cartDeck.position.set(-0.95, 0.24, 3.9);
  const cartRail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.92, 8), mats.brassMat);
  cartRail.position.set(-0.95, 0.72, 4.42);
  const bagOnCart = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.28, 0.56), new THREE.MeshStandardMaterial({ color: '#263850', roughness: 0.65 }));
  bagOnCart.position.set(-0.95, 0.43, 3.85);
  sg.add(seat2, back2, cartDeck, cartRail, bagOnCart);

  // Warm overhead platform lanterns
  for (const lz of [-2.8, 0, 2.8]) {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#ffe5a3', emissive: '#ffaa38', emissiveIntensity: 2.2 })
    );
    bulb.position.set(canopyX + 0.55, 2.95, lz);
    sg.add(bulb);
  }
  const stLight = new THREE.PointLight('#ffca74', 22, 12, 1.45);
  stLight.position.set(0.2, 2.8, 0);
  sg.add(stLight);

  root.add(sg);
  return { updateBoard };
}

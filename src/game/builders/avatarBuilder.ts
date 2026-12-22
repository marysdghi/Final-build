import * as THREE from 'three';
import { AvatarAppearance, EmoteId, HeldItemType, NpcDefinition } from '../types';
import { TextureBundle } from '../textures';

export type ActionPose = 'scoop' | 'throw_windup' | 'throw_release' | 'pet' | null;

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  headGroup: THREE.Group;
  heldSocket: THREE.Group;
  updateAppearance: (a: AvatarAppearance) => void;
  setHeldItem: (type: HeldItemType, color?: string, accent?: string, remaining?: number) => void;
  setConsumeRemaining: (remaining: number) => void;
  setDrinking: (drinking: boolean) => void;
  setActionPose: (pose: ActionPose) => void;
  setSnowballVisible: (visible: boolean) => void;
  animate: (
    time: number,
    speed: number,
    isSeated: boolean,
    isGrounded: boolean,
    isSkating?: boolean,
    isWaving?: boolean,
    emote?: EmoteId | null
  ) => void;
}

export function createHeldItemMesh(
  type: HeldItemType,
  color = '#efe6d5',
  textures?: TextureBundle,
  accent = '#d4ad62',
  remaining = 3
): THREE.Group {
  const g = new THREE.Group();
  if (!type) return g;

  const stageFrac = Math.max(0, Math.min(1, remaining / 3));

  if (type === 'hot_chocolate' || type === 'cinnamon_latte' || type === 'iced_drink') {
    const isIced = type === 'iced_drink';
    const cupH = isIced ? 0.17 : 0.14;
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(isIced ? 0.062 : 0.068, 0.052, cupH, 14),
      new THREE.MeshStandardMaterial({
        color: isIced ? '#e5eff7' : color,
        roughness: isIced ? 0.18 : 0.35,
        transparent: isIced,
        opacity: isIced ? 0.62 : 1,
      })
    );
    // Visible liquid level inside both iced AND hot mugs (lowers cleanly at 2/3, 1/3, 0/3!)
    const liquidMaxH = isIced ? 0.135 : 0.105;
    const liquid = new THREE.Mesh(
      new THREE.CylinderGeometry(isIced ? 0.055 : 0.059, 0.047, liquidMaxH, 12),
      new THREE.MeshStandardMaterial({
        color: isIced ? color : type === 'hot_chocolate' ? '#4c2c1d' : '#7a5233',
        roughness: 0.32,
      })
    );
    liquid.userData.liquidMaxH = liquidMaxH;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(isIced ? 0.063 : 0.069, isIced ? 0.059 : 0.063, 0.044, 14),
      new THREE.MeshStandardMaterial({ color: type === 'hot_chocolate' ? '#7a222f' : accent || '#c99d5a', roughness: 0.55 })
    );
    band.position.y = -0.01;
    const foam = new THREE.Mesh(
      new THREE.SphereGeometry(isIced ? 0.054 : 0.058, 12, 8),
      new THREE.MeshStandardMaterial({ color: '#fbf7ef', roughness: 0.78 })
    );
    foam.scale.set(1, 0.42, 1);
    // Dark inner rim cavity visible when sipping down hot drinks
    const innerRim = new THREE.Mesh(
      new THREE.CircleGeometry(isIced ? 0.056 : 0.061, 14),
      new THREE.MeshStandardMaterial({ color: '#2b1b16', roughness: 0.9 })
    );
    innerRim.rotation.x = -Math.PI / 2;
    innerRim.position.y = cupH * 0.5 + 0.001;
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.036, 0.009, 8, 14, Math.PI),
      new THREE.MeshStandardMaterial({ color, roughness: 0.35 })
    );
    handle.rotation.z = -Math.PI / 2;
    handle.position.set(0.062, 0.0, 0);
    if (type === 'hot_chocolate' || isIced) {
      const straw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, isIced ? 0.2 : 0.14, 8),
        new THREE.MeshStandardMaterial({ color: isIced ? '#215847' : '#a82230', roughness: 0.25 })
      );
      straw.position.set(0.02, 0.11, 0);
      straw.rotation.z = -0.28;
      g.add(straw);
    }
    const applyDrinkLevel = (rem: number) => {
      const f = Math.max(0, Math.min(1, rem / 3));
      const h = Math.max(0.001, liquidMaxH * f);
      liquid.visible = f > 0.02;
      foam.visible = f > 0.02;
      liquid.scale.set(1, Math.max(0.02, f), 1);
      liquid.position.y = -cupH * 0.5 + 0.012 + h * 0.5;
      foam.position.y = -cupH * 0.5 + 0.012 + h + (isIced ? 0.012 : 0.008);
      foam.scale.set(0.7 + f * 0.3, 0.22 + f * 0.22, 0.7 + f * 0.3);
    };
    applyDrinkLevel(remaining);
    g.userData.applyRemaining = applyDrinkLevel;
    g.add(cup, band, innerRim, liquid, foam);
    if (!isIced) g.add(handle);
  } else if (type === 'yule_log' || type === 'gingerbread' || type === 'pastry') {
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.095, 0.018, 16),
      new THREE.MeshStandardMaterial({ color: '#efe6d5', roughness: 0.28 })
    );
    const treatGroup = new THREE.Group();
    const treat = new THREE.Mesh(
      type === 'yule_log'
        ? new THREE.CylinderGeometry(0.045, 0.045, 0.11, 10)
        : type === 'pastry'
          ? new THREE.TorusGeometry(0.045, 0.024, 8, 14)
          : new THREE.BoxGeometry(0.09, 0.022, 0.09),
      new THREE.MeshStandardMaterial({ color: color || (type === 'yule_log' ? '#583020' : '#a66230'), roughness: 0.72 })
    );
    treat.position.y = type === 'yule_log' ? 0.055 : type === 'pastry' ? 0.032 : 0.022;
    if (type === 'yule_log') treat.rotation.z = Math.PI / 2;
    if (type === 'pastry') treat.rotation.x = Math.PI / 2;
    treatGroup.add(treat);
    if (type === 'pastry') {
      const glaze = new THREE.Mesh(
        new THREE.TorusGeometry(0.04, 0.012, 6, 12),
        new THREE.MeshStandardMaterial({ color: '#f9f2e6', roughness: 0.35 })
      );
      glaze.position.y = 0.05;
      glaze.rotation.x = Math.PI / 2;
      treatGroup.add(glaze);
    }
    // Small biscuit/cake crumbs left behind on plate after bites!
    const crumbs = new THREE.Group();
    const crumbMat = new THREE.MeshStandardMaterial({ color: color || '#8b5732', roughness: 0.92 });
    for (let i = 0; i < 6; i++) {
      const cr = new THREE.Mesh(new THREE.DodecahedronGeometry(0.008 + (i % 2) * 0.004, 0), crumbMat);
      cr.position.set(Math.cos(i * 1.1) * 0.045, 0.014, Math.sin(i * 1.3) * 0.042);
      crumbs.add(cr);
    }
    const applyFoodStage = (rem: number) => {
      const f = Math.max(0, Math.min(1, rem / 3));
      treatGroup.visible = f > 0.02;
      const sx = rem >= 3 ? 1 : rem === 2 ? 0.72 : 0.42;
      treatGroup.scale.set(sx, rem >= 3 ? 1 : rem === 2 ? 0.88 : 0.7, rem >= 3 ? 1 : rem === 2 ? 0.86 : 0.62);
      treatGroup.position.x = rem >= 3 ? 0 : (3 - rem) * -0.012;
      crumbs.visible = rem < 3;
    };
    applyFoodStage(Math.round(stageFrac * 3));
    g.userData.applyRemaining = applyFoodStage;
    g.add(plate, treatGroup, crumbs);
  } else if (type === 'gift_box') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.19, 0.16, 0.19),
      new THREE.MeshStandardMaterial({ color: color || '#681d2a', roughness: 0.65 })
    );
    const ribbonMat = new THREE.MeshStandardMaterial({ color: accent || '#d4ad62', roughness: 0.35, metalness: 0.35 });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.165, 0.035), ribbonMat);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.165, 0.20), ribbonMat);
    const bow1 = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.01, 6, 12), ribbonMat);
    bow1.position.set(-0.028, 0.095, 0);
    bow1.rotation.y = 0.5;
    const bow2 = bow1.clone();
    bow2.position.x = 0.028;
    bow2.rotation.y = -0.5;
    g.add(box, r1, r2, bow1, bow2);
  } else if (type === 'bag') {
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.2, 0.09),
      new THREE.MeshStandardMaterial({ color: color || '#8b2434', roughness: 0.72 })
    );
    bag.position.y = -0.05;
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.055, 0.008, 6, 12, Math.PI),
      new THREE.MeshStandardMaterial({ color: accent || '#c99d5a', roughness: 0.45 })
    );
    handle.position.y = 0.045;
    g.add(bag, handle);
  } else if (type === 'book') {
    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.035, 0.24),
      new THREE.MeshStandardMaterial({ color: color || '#183b32', roughness: 0.78 })
    );
    const pages = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.026, 0.22),
      new THREE.MeshStandardMaterial({ color: '#f2ead9', roughness: 0.9 })
    );
    pages.position.x = 0.008;
    g.add(cover, pages);
  } else if (type === 'letter') {
    const env = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.012, 0.15),
      new THREE.MeshStandardMaterial({ color: '#efe3cd', roughness: 0.85 })
    );
    const seal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.016, 12),
      new THREE.MeshStandardMaterial({ color: '#7e1e2b', roughness: 0.35 })
    );
    seal.position.y = 0.008;
    g.add(env, seal);
  } else if (type === 'map') {
    const mapFaceMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures?.paperMap,
      roughness: 0.84,
      side: THREE.DoubleSide,
    });
    const backMat = new THREE.MeshStandardMaterial({ color: '#c9b086', roughness: 0.9 });
    const rodMat = new THREE.MeshStandardMaterial({ color: '#4d2f22', roughness: 0.55 });
    const capMat = new THREE.MeshStandardMaterial({ color: '#d4a359', metalness: 0.8, roughness: 0.28 });

    // Left & right folded parchment leaves with real thickness so it never looks paper-thin or flat
    const leafGeo = new THREE.BoxGeometry(0.24, 0.30, 0.008);
    const leafMats = [backMat, backMat, backMat, backMat, mapFaceMat, backMat];
    const leftLeaf = new THREE.Mesh(leafGeo, leafMats);
    leftLeaf.position.set(-0.118, 0, 0.012);
    leftLeaf.rotation.y = 0.16;
    const rightLeaf = new THREE.Mesh(leafGeo, leafMats);
    rightLeaf.position.set(0.118, 0, 0.012);
    rightLeaf.rotation.y = -0.16;
    // Split UV horizontally so the left leaf shows the left half and right leaf shows the right half cleanly
    const lUv = leftLeaf.geometry.clone();
    const uvL = lUv.attributes.uv;
    for (let i = 0; i < uvL.count; i++) {
      uvL.setX(i, uvL.getX(i) * 0.5);
    }
    leftLeaf.geometry = lUv;
    const rUv = rightLeaf.geometry.clone();
    const uvR = rUv.attributes.uv;
    for (let i = 0; i < uvR.count; i++) {
      uvR.setX(i, 0.5 + uvR.getX(i) * 0.5);
    }
    rightLeaf.geometry = rUv;

    // Turned walnut scroll dowels + antique brass caps flanking left & right grip edges
    for (const s of [-1, 1]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.325, 8), rodMat);
      rod.position.set(s * 0.242, 0, 0.032);
      const topCap = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), capMat);
      topCap.position.set(s * 0.242, 0.168, 0.032);
      const botCap = topCap.clone();
      botCap.position.y = -0.168;
      g.add(rod, topCap, botCap);
    }
    g.add(leftLeaf, rightLeaf);
  }
  return g;
}

export function createCharacterRig(initial: AvatarAppearance, textures: TextureBundle): CharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Soft contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 20),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, opacity: 0.6, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const skinMat = new THREE.MeshStandardMaterial({ color: initial.skinTone, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: initial.hairColor, roughness: 0.72 });
  const coatMat = new THREE.MeshStandardMaterial({ color: initial.coatColor, roughness: 0.78 });
  const trimMat = new THREE.MeshStandardMaterial({ color: initial.trimColor, roughness: 0.92 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: initial.scarfColor, roughness: 0.88 });
  const hatMat = new THREE.MeshStandardMaterial({ color: initial.hatColor, roughness: 0.82 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: initial.gloveColor, roughness: 0.75 });
  const bootMat = new THREE.MeshStandardMaterial({ color: initial.bootColor, roughness: 0.55 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1b1412', roughness: 0.25 });

  // Legs
  const makeLeg = (side: number) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.13, 0.56, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.42, 10), bootMat);
    thigh.position.y = -0.21;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.22), bootMat);
    boot.position.set(0, -0.48, -0.04);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.07, 10), trimMat);
    cuff.position.y = -0.37;
    leg.add(thigh, boot, cuff);
    leg.traverse((m) => { if (m instanceof THREE.Mesh) m.castShadow = true; });
    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  // Coat torso + Female flared winter skirt OR Male tailored greatcoat & wool trousers
  const coatSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.34, 0.56, 14), coatMat);
  coatSkirt.position.y = 0.74;
  coatSkirt.castShadow = true;
  const skirtTrim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.042, 8, 20), trimMat);
  skirtTrim.rotation.x = Math.PI / 2;
  skirtTrim.position.y = 0.47;

  const maleCoat = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.255, 0.58, 14), coatMat);
  maleCoat.position.y = 0.8;
  maleCoat.castShadow = true;
  const maleHem = new THREE.Mesh(new THREE.TorusGeometry(0.252, 0.032, 8, 20), trimMat);
  maleHem.rotation.x = Math.PI / 2;
  maleHem.position.y = 0.52;
  const maleLapel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.04), trimMat);
  maleLapel.position.set(0, 1.18, -0.225);
  const maleTrouserMat = new THREE.MeshStandardMaterial({ color: '#2b2d36', roughness: 0.88 });
  const maleLegL = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.078, 0.36, 10), maleTrouserMat);
  maleLegL.position.set(-0.12, 0.46, 0);
  const maleLegR = maleLegL.clone();
  maleLegR.position.x = 0.12;
  const maleGroup = new THREE.Group();
  maleGroup.add(maleCoat, maleHem, maleLapel, maleLegL, maleLegR);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.46, 14), coatMat);
  torso.position.y = 1.12;
  torso.castShadow = true;
  // Brass coat buttons
  const buttonMat = new THREE.MeshStandardMaterial({ color: '#c99d5a', metalness: 0.75, roughness: 0.28 });
  for (let i = 0; i < 3; i++) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), buttonMat);
    btn.position.set(0, 1.18 - i * 0.11, -0.21);
    bodyGroup.add(btn);
  }
  const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.055, 8, 16), scarfMat);
  scarfRing.rotation.x = Math.PI / 2;
  scarfRing.position.y = 1.32;
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.32, 0.04), scarfMat);
  scarfTail.position.set(0.11, 1.14, -0.21);
  scarfTail.rotation.z = -0.18;
  bodyGroup.add(coatSkirt, skirtTrim, maleGroup, torso, scarfRing, scarfTail);

  // Arms
  const makeArm = (side: number) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.25, 1.24, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.06, 0.44, 10), coatMat);
    sleeve.position.y = -0.2;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.07, 10), trimMat);
    cuff.position.y = -0.4;
    const mitten = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), gloveMat);
    mitten.position.y = -0.47;
    arm.add(sleeve, cuff, mitten);
    arm.traverse((m) => { if (m instanceof THREE.Mesh) m.castShadow = true; });
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  const heldSocket = new THREE.Group();
  heldSocket.position.set(0, -0.46, -0.14);
  rightArm.add(heldSocket);
  bodyGroup.add(leftArm, rightArm);

  // Head + Hair + Hat
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.48, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 14), skinMat);
  head.castShadow = true;
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), eyeMat);
  eyeL.position.set(-0.06, 0.02, -0.155);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.06;
  const browMat = new THREE.MeshStandardMaterial({ color: '#3b241a', roughness: 0.85 });
  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.012, 0.012), browMat);
  browL.position.set(-0.06, 0.058, -0.158);
  const browR = browL.clone();
  browR.position.x = 0.06;
  const blushMat = new THREE.MeshBasicMaterial({ color: '#df8c8c', transparent: true, opacity: 0.32 });
  const blushL = new THREE.Mesh(new THREE.CircleGeometry(0.024, 10), blushMat);
  blushL.position.set(-0.095, -0.022, -0.146);
  blushL.rotation.y = Math.PI + 0.32;
  const blushR = blushL.clone();
  blushR.position.x = 0.095;
  blushR.rotation.y = Math.PI - 0.32;
  headGroup.add(head, eyeL, eyeR, browL, browR, blushL, blushR);

  // Strictly isolated hair variations positioned behind the crown & temples so ZERO hair ever covers face/eyes/brows!
  const hairBackMat = new THREE.MeshStandardMaterial({ color: initial.hairColor, roughness: 0.72, side: THREE.DoubleSide });
  // Crown dome covers strictly top/upper-back of head (stops above eyebrows at y >= +0.08)
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.184, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.44),
    hairBackMat
  );
  hairCap.position.set(0, 0.032, 0.02);
  // Rear scalp cover wrapping behind ears (+Z side only; -Z face side is 100% open!)
  const hairRearDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.182, 14, 12, -Math.PI * 0.48, Math.PI * 0.96, Math.PI * 0.34, Math.PI * 0.56),
    hairBackMat
  );
  hairRearDome.position.set(0, 0.015, 0.015);
  // Soft parted bangs resting strictly ABOVE eyebrows (y=0.105, clear of brows at y=0.058 & eyes at y=0.02)
  const bangL = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), hairMat);
  bangL.scale.set(1.25, 0.52, 0.65);
  bangL.position.set(-0.068, 0.115, -0.132);
  bangL.rotation.z = 0.16;
  const bangR = bangL.clone();
  bangR.position.x = 0.068;
  bangR.rotation.z = -0.16;

  // Back-only half-cylinder shells (thetaStart=-0.48π, thetaLength=+0.96π => strictly +Z rear half!)
  const hairBob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.182, 0.205, 0.22, 14, 1, true, -Math.PI * 0.48, Math.PI * 0.96),
    hairBackMat
  );
  hairBob.position.set(0, -0.055, 0.03);

  const hairLong = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.225, 0.44, 14, 1, true, -Math.PI * 0.48, Math.PI * 0.96),
    hairBackMat
  );
  hairLong.position.set(0, -0.165, 0.04);

  const hairWavyGroup = new THREE.Group();
  const wavyMain = new THREE.Mesh(
    new THREE.CylinderGeometry(0.182, 0.23, 0.36, 14, 1, true, -Math.PI * 0.5, Math.PI),
    hairBackMat
  );
  wavyMain.position.set(0, -0.125, 0.038);
  const waveL = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), hairMat);
  waveL.position.set(-0.165, -0.11, 0.06);
  const waveR = waveL.clone();
  waveR.position.x = 0.165;
  hairWavyGroup.add(wavyMain, waveL, waveR);

  const hairBraidsGroup = new THREE.Group();
  for (const s of [-1, 1]) {
    const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.032, 0.38, 8), hairMat);
    braid.position.set(s * 0.165, -0.15, 0.065);
    braid.rotation.z = s * 0.12;
    const tie = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), scarfMat);
    tie.position.set(s * 0.19, -0.33, 0.065);
    hairBraidsGroup.add(braid, tie);
  }

  const hairShortBack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.12), hairMat);
  hairShortBack.position.set(0, -0.02, 0.135);
  headGroup.add(hairCap, hairRearDome, bangL, bangR, hairBob, hairLong, hairWavyGroup, hairBraidsGroup, hairShortBack);

  // Hat styles — cleanly seated ABOVE the hairCap dome (crown top y=0.216) so zero brim or band slices the forehead/face!
  const hatBeret = new THREE.Group();
  const beretBand = new THREE.Mesh(new THREE.TorusGeometry(0.184, 0.018, 8, 20), trimMat);
  beretBand.rotation.x = Math.PI / 2;
  beretBand.position.set(0, 0.175, 0.01);
  const beretTop = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.18, 0.085, 16), hatMat);
  beretTop.position.set(0.02, 0.228, 0.01);
  beretTop.rotation.z = -0.14;
  beretTop.rotation.x = -0.06;
  const beretPom = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), trimMat);
  beretPom.position.set(0.032, 0.285, 0.005);
  hatBeret.add(beretBand, beretTop, beretPom);

  const hatBeanie = new THREE.Group();
  const beanieRim = new THREE.Mesh(new THREE.TorusGeometry(0.194, 0.036, 10, 22), trimMat);
  beanieRim.rotation.x = Math.PI / 2;
  beanieRim.position.set(0, 0.158, 0.014);
  const beanieDome = new THREE.Mesh(new THREE.SphereGeometry(0.198, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hatMat);
  beanieDome.scale.set(1.0, 0.94, 1.02);
  beanieDome.position.set(0, 0.155, 0.014);
  const beaniePom = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), trimMat);
  beaniePom.position.set(0, 0.352, 0.028);
  hatBeanie.add(beanieDome, beanieRim, beaniePom);

  const hatEarmuffs = new THREE.Group();
  const earBand = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.022, 8, 22, Math.PI), hatMat);
  earBand.rotation.z = 0;
  earBand.position.set(0, 0.03, 0.015);
  const muffL = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), trimMat);
  muffL.scale.set(0.75, 1.0, 1.0);
  muffL.position.set(-0.205, 0.015, 0.01);
  const muffR = muffL.clone();
  muffR.position.x = 0.205;
  hatEarmuffs.add(earBand, muffL, muffR);

  const hatTophat = new THREE.Group();
  const topBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.028, 20), hatMat);
  topBrim.position.set(0, 0.195, 0.012);
  const topCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.152, 0.24, 16), hatMat);
  topCrown.position.set(0, 0.315, 0.012);
  const topBand = new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.156, 0.048, 16), scarfMat);
  topBand.position.set(0, 0.232, 0.012);
  hatTophat.add(topBrim, topCrown, topBand);

  headGroup.add(hatBeret, hatBeanie, hatEarmuffs, hatTophat);
  bodyGroup.add(headGroup);

  const updateAppearance = (a: AvatarAppearance) => {
    const isMale = a.presentation === 'male';
    coatSkirt.visible = !isMale;
    skirtTrim.visible = !isMale;
    maleGroup.visible = isMale;
    torso.scale.set(isMale ? 1.14 : 1.0, 1, isMale ? 1.08 : 1.0);
    leftArm.position.x = isMale ? -0.285 : -0.25;
    rightArm.position.x = isMale ? 0.285 : 0.25;

    skinMat.color.set(a.skinTone);
    hairMat.color.set(a.hairColor);
    hairBackMat.color.set(a.hairColor);
    browMat.color.set(a.hairColor);
    eyeMat.color.set(a.eyeColor || '#1b1412');
    coatMat.color.set(a.coatColor);
    trimMat.color.set(a.trimColor);
    scarfMat.color.set(a.scarfColor);
    hatMat.color.set(a.hatColor);
    gloveMat.color.set(a.gloveColor);
    bootMat.color.set(a.bootColor);

    const face = a.faceStyle || 'classic';
    blushL.visible = face !== 'classic';
    blushR.visible = face !== 'classic';
    browL.rotation.z = face === 'cheerful' ? 0.1 : face === 'gentle' ? -0.08 : 0;
    browR.rotation.z = -browL.rotation.z;

    // Hair style ONLY switches hair meshes
    hairBob.visible = a.hairStyle === 'bob';
    hairLong.visible = a.hairStyle === 'long';
    hairWavyGroup.visible = a.hairStyle === 'wavy';
    hairBraidsGroup.visible = a.hairStyle === 'braids';
    hairShortBack.visible = a.hairStyle === 'short';

    hatBeret.visible = a.hatStyle === 'beret';
    hatBeanie.visible = a.hatStyle === 'beanie';
    hatEarmuffs.visible = a.hatStyle === 'earmuffs';
    hatTophat.visible = a.hatStyle === 'tophat';
  };
  updateAppearance(initial);

  let currentHeld: HeldItemType = null;
  let currentColor: string | undefined;
  let currentAccent: string | undefined;
  let tppDrinking = false;
  let actionPose: ActionPose = null;
  const handSnowball = new THREE.Mesh(
    new THREE.SphereGeometry(0.088, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#f3f7ff', roughness: 0.72, metalness: 0.02 })
  );
  handSnowball.position.set(0, -0.58, -0.06);
  handSnowball.visible = false;
  rightArm.add(handSnowball);
  const setHeldItem = (type: HeldItemType, color?: string, accent?: string, remaining = 3) => {
    if (type === currentHeld && color === currentColor && accent === currentAccent) {
      const mesh = heldSocket.children[0];
      if (mesh && typeof mesh.userData.applyRemaining === 'function') mesh.userData.applyRemaining(remaining);
      return;
    }
    currentHeld = type;
    currentColor = color;
    currentAccent = accent;
    while (heldSocket.children.length > 0) heldSocket.remove(heldSocket.children[0]);
    if (type) heldSocket.add(createHeldItemMesh(type, color, textures, accent, remaining));
  };
  const setConsumeRemaining = (remaining: number) => {
    const mesh = heldSocket.children[0];
    if (mesh && typeof mesh.userData.applyRemaining === 'function') {
      mesh.userData.applyRemaining(remaining);
    }
  };

  const animate = (
    time: number,
    speed: number,
    isSeated: boolean,
    isGrounded: boolean,
    isSkating = false,
    isWaving = false,
    emote: EmoteId | null = null
  ) => {
    headGroup.rotation.x *= 0.85;
    headGroup.rotation.y *= 0.85;
    bodyGroup.rotation.y = 0;

    if (isSeated) {
      bodyGroup.position.y = -0.34;
      bodyGroup.rotation.z = 0;
      bodyGroup.rotation.x = 0;
      leftLeg.rotation.x = Math.PI * 0.48;
      rightLeg.rotation.x = Math.PI * 0.48;
      leftArm.rotation.x = 0.25;
      rightArm.rotation.x = currentHeld ? 0.62 : 0.25;
      leftArm.rotation.z = 0;
      rightArm.rotation.z = 0;
      return;
    }
    bodyGroup.position.y = 0;
    if (!isGrounded) {
      leftLeg.rotation.x = -0.25;
      rightLeg.rotation.x = 0.35;
      leftArm.rotation.x = -0.35;
      rightArm.rotation.x = currentHeld ? 0.6 : -0.35;
      return;
    }

    // Physical interaction poses (scooping snow, throwing windup/release, petting animals)
    // Character forward is -Z so POSITIVE rotation.x swings hanging arms FORWARD!
    if (actionPose === 'scoop') {
      bodyGroup.position.y = -0.26;
      bodyGroup.rotation.x = 0.56;
      bodyGroup.rotation.z = 0;
      headGroup.rotation.x = 0.34;
      leftLeg.rotation.x = 0.35;
      rightLeg.rotation.x = 0.25;
      leftArm.rotation.x = 0.85;
      rightArm.rotation.x = 1.02 + Math.sin(time * 12) * 0.14;
      leftArm.rotation.z = 0.18;
      rightArm.rotation.z = -0.18 + Math.cos(time * 10) * 0.08;
      return;
    }
    if (actionPose === 'throw_windup') {
      bodyGroup.position.y = -0.04;
      bodyGroup.rotation.x = -0.06;
      bodyGroup.rotation.y = -0.34;
      bodyGroup.rotation.z = 0;
      leftArm.rotation.x = 0.55;
      leftArm.rotation.z = 0.12;
      rightArm.rotation.x = -0.68; // brief backward draw before forward release
      rightArm.rotation.z = 0.22;
      return;
    }
    if (actionPose === 'throw_release') {
      bodyGroup.position.y = -0.02;
      bodyGroup.rotation.x = 0.16;
      bodyGroup.rotation.y = 0.28;
      bodyGroup.rotation.z = 0;
      leftArm.rotation.x = 0.12;
      leftArm.rotation.z = -0.1;
      rightArm.rotation.x = 1.88; // crisp forward throw swing!
      rightArm.rotation.z = -0.08;
      return;
    }
    if (actionPose === 'pet') {
      bodyGroup.position.y = -0.22;
      bodyGroup.rotation.x = 0.44;
      bodyGroup.rotation.z = 0;
      headGroup.rotation.x = 0.28;
      leftLeg.rotation.x = 0.28;
      rightLeg.rotation.x = 0.18;
      leftArm.rotation.x = 0.24;
      leftArm.rotation.z = 0;
      rightArm.rotation.x = 1.06 + Math.sin(time * 8.5) * 0.16;
      rightArm.rotation.z = -0.12 + Math.cos(time * 8.5) * 0.1;
      return;
    }

    // Active Emote & Dance procedural poses
    // NOTE: Character forward axis is -Z! In Three.js Euler XYZ, POSITIVE rotation.x swings a hanging arm FORWARD (-Z).
    if (emote && speed < 0.35) {
      leftLeg.rotation.x *= 0.85;
      rightLeg.rotation.x *= 0.85;
      if (emote === 'wave' || emote === 'goodbye' || emote === 'merry_christmas') {
        leftArm.rotation.x = Math.sin(time * 2) * 0.05;
        leftArm.rotation.z = 0;
        rightArm.rotation.x = 2.25;
        rightArm.rotation.z = 0.34 + Math.sin(time * (emote === 'goodbye' ? 6.5 : 9.5)) * 0.28;
        bodyGroup.rotation.z = Math.sin(time * 2.2) * 0.04;
        return;
      }
      if (emote === 'handshake') {
        leftArm.rotation.x = 0.06;
        leftArm.rotation.z = 0;
        rightArm.rotation.x = 1.38 + Math.sin(time * 9) * 0.14;
        rightArm.rotation.z = -0.14;
        bodyGroup.rotation.x = 0.08;
        return;
      }
      if (emote === 'hug') {
        leftArm.rotation.x = 1.18;
        rightArm.rotation.x = 1.18;
        leftArm.rotation.z = 0.42;
        rightArm.rotation.z = -0.42;
        bodyGroup.rotation.x = 0.06;
        bodyGroup.position.y = Math.sin(time * 3) * 0.02;
        return;
      }
      if (emote === 'bow') {
        bodyGroup.rotation.x = 0.38 + Math.sin(time * 2) * 0.04;
        leftArm.rotation.x = 0.22;
        rightArm.rotation.x = 0.22;
        leftArm.rotation.z = 0;
        rightArm.rotation.z = 0;
        headGroup.rotation.x = 0.22;
        return;
      }
      if (emote === 'thank_you' || emote === 'heart') {
        leftArm.rotation.x = emote === 'heart' ? 2.05 : 1.08;
        rightArm.rotation.x = emote === 'heart' ? 2.05 : 1.08;
        leftArm.rotation.z = 0.36;
        rightArm.rotation.z = -0.36;
        bodyGroup.rotation.x = emote === 'thank_you' ? 0.16 : 0;
        bodyGroup.position.y = Math.sin(time * 4) * 0.02;
        return;
      }
      if (emote === 'clap') {
        const beat = Math.abs(Math.sin(time * 10));
        leftArm.rotation.x = 1.18;
        rightArm.rotation.x = 1.18;
        leftArm.rotation.z = 0.46 - beat * 0.24;
        rightArm.rotation.z = -0.46 + beat * 0.24;
        bodyGroup.position.y = beat * 0.02;
        return;
      }
      if (emote === 'cheer' || emote === 'happy_new_year') {
        leftArm.rotation.x = 2.48 + Math.sin(time * 9) * 0.18;
        rightArm.rotation.x = 2.48 + Math.cos(time * 9) * 0.18;
        leftArm.rotation.z = -0.30;
        rightArm.rotation.z = 0.30;
        bodyGroup.position.y = Math.abs(Math.sin(time * 6.5)) * 0.09;
        return;
      }
      if (emote === 'happy_jump') {
        const hop = Math.abs(Math.sin(time * 5.8));
        bodyGroup.position.y = hop * 0.32;
        leftArm.rotation.x = 1.9 * hop;
        rightArm.rotation.x = 1.9 * hop;
        leftLeg.rotation.x = -0.22 * hop;
        rightLeg.rotation.x = 0.22 * hop;
        return;
      }
      if (emote === 'shy') {
        bodyGroup.rotation.x = 0.08;
        bodyGroup.rotation.z = Math.sin(time * 3) * 0.06;
        headGroup.rotation.y = Math.sin(time * 2.5) * 0.28;
        leftArm.rotation.x = 0.72;
        rightArm.rotation.x = 0.72;
        leftArm.rotation.z = 0.28;
        rightArm.rotation.z = -0.28;
        return;
      }
      if (emote === 'laugh') {
        bodyGroup.rotation.x = -0.06 + Math.sin(time * 12) * 0.06;
        bodyGroup.position.y = Math.abs(Math.sin(time * 12)) * 0.035;
        leftArm.rotation.x = 0.82;
        rightArm.rotation.x = 0.82;
        leftArm.rotation.z = 0.18;
        rightArm.rotation.z = -0.18;
        return;
      }
      if (emote === 'sad') {
        bodyGroup.rotation.x = 0.22;
        headGroup.rotation.x = 0.28;
        leftArm.rotation.x = 0.08;
        rightArm.rotation.x = 0.08;
        leftArm.rotation.z = 0;
        rightArm.rotation.z = 0;
        return;
      }
      if (emote === 'come_here') {
        rightArm.rotation.x = 1.38 + Math.sin(time * 8) * 0.32;
        rightArm.rotation.z = -0.14;
        return;
      }
      if (emote === 'point') {
        rightArm.rotation.x = 1.54;
        rightArm.rotation.z = 0;
        bodyGroup.rotation.y = -0.12;
        return;
      }
      if (emote === 'dance_sway') {
        bodyGroup.rotation.z = Math.sin(time * 3.8) * 0.14;
        bodyGroup.position.y = Math.abs(Math.sin(time * 3.8)) * 0.05;
        leftArm.rotation.x = 0.65 + Math.sin(time * 3.8) * 0.3;
        rightArm.rotation.x = 0.65 - Math.sin(time * 3.8) * 0.3;
        leftArm.rotation.z = -0.32;
        rightArm.rotation.z = 0.32;
        return;
      }
      if (emote === 'dance_bounce') {
        const b = Math.abs(Math.sin(time * 6.4));
        bodyGroup.position.y = b * 0.12;
        leftLeg.rotation.x = Math.sin(time * 6.4) * 0.35;
        rightLeg.rotation.x = -Math.sin(time * 6.4) * 0.35;
        leftArm.rotation.x = 1.2 + b * 0.5;
        rightArm.rotation.x = 1.2 + (1 - b) * 0.5;
        return;
      }
      if (emote === 'dance_twirl') {
        bodyGroup.rotation.y = (time * 3.6) % (Math.PI * 2);
        bodyGroup.position.y = Math.abs(Math.sin(time * 4.2)) * 0.06;
        leftArm.rotation.z = -0.95;
        rightArm.rotation.z = 0.95;
        return;
      }
    }

    if (isWaving) {
      leftLeg.rotation.x *= 0.85;
      rightLeg.rotation.x *= 0.85;
      leftArm.rotation.x = Math.sin(time * 2) * 0.05;
      rightArm.rotation.x = 2.2;
      rightArm.rotation.z = 0.34 + Math.sin(time * 9.0) * 0.28;
      bodyGroup.rotation.x = 0;
      bodyGroup.rotation.z = Math.sin(time * 1.5) * 0.02;
      return;
    }
    rightArm.rotation.z = 0;
    leftArm.rotation.z = 0;

    if (isSkating && speed > 0.25) {
      const glide = Math.sin(time * 2.4);
      bodyGroup.rotation.x = 0.14;
      bodyGroup.rotation.z = glide * 0.11;
      leftLeg.rotation.x = Math.max(-0.45, glide * 0.45);
      rightLeg.rotation.x = Math.max(-0.45, -glide * 0.45);
      leftArm.rotation.z = -0.32;
      rightArm.rotation.z = currentHeld ? 0 : 0.32;
      leftArm.rotation.x = -glide * 0.22;
      rightArm.rotation.x = currentHeld ? (tppDrinking ? 1.85 : 0.82) : glide * 0.22;
      bodyGroup.position.y = Math.abs(Math.cos(time * 2.4)) * 0.025;
      return;
    }
    bodyGroup.rotation.x *= 0.85;
    bodyGroup.rotation.z *= 0.85;

    if (currentHeld === 'map' && !emote && !isWaving) {
      leftLeg.rotation.x *= 0.85;
      rightLeg.rotation.x *= 0.85;
      leftArm.rotation.x = 1.08;
      leftArm.rotation.z = 0.26;
      rightArm.rotation.x = 1.08;
      rightArm.rotation.z = -0.26;
      headGroup.rotation.x = 0.2;
      bodyGroup.position.y = Math.sin(time * 1.6) * 0.012;
      return;
    }

    // Smooth TPP lifting drink/food to mouth while sipping or eating!
    const drinkArmLift = currentHeld && tppDrinking ? 1.72 + Math.sin(time * 5.2) * 0.06 : 0;

    if (speed > 0.2) {
      const cycle = time * (5.2 + speed * 0.9);
      const swing = Math.min(0.68, speed * 0.11);
      leftLeg.rotation.x = Math.sin(cycle) * swing;
      rightLeg.rotation.x = -Math.sin(cycle) * swing;
      leftArm.rotation.x = -Math.sin(cycle) * swing * 0.7;
      rightArm.rotation.x = currentHeld ? (tppDrinking ? drinkArmLift : 0.82 + Math.sin(cycle) * 0.06) : Math.sin(cycle) * swing * 0.7;
      rightArm.rotation.z = tppDrinking ? -0.24 : 0;
      bodyGroup.position.y = Math.abs(Math.sin(cycle)) * 0.045;
    } else {
      leftLeg.rotation.x *= 0.85;
      rightLeg.rotation.x *= 0.85;
      leftArm.rotation.x = Math.sin(time * 1.8) * 0.04;
      rightArm.rotation.x = currentHeld ? (tppDrinking ? drinkArmLift : 0.82 + Math.sin(time * 1.8) * 0.03) : -Math.sin(time * 1.8) * 0.04;
      rightArm.rotation.z = tppDrinking ? -0.24 : 0;
      bodyGroup.position.y = Math.sin(time * 1.6) * 0.012;
    }
  };

  return {
    root,
    bodyGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    headGroup,
    heldSocket,
    updateAppearance,
    setHeldItem,
    setConsumeRemaining,
    setDrinking: (d: boolean) => { tppDrinking = d; },
    setActionPose: (pose: ActionPose) => { actionPose = pose; },
    setSnowballVisible: (visible: boolean) => { handSnowball.visible = visible; },
    animate,
  };
}

export interface FirstPersonRig {
  root: THREE.Group;
  updateAppearance: (a: AvatarAppearance) => void;
  setHeldItem: (type: HeldItemType, color?: string, accent?: string, remaining?: number) => void;
  setConsumeRemaining: (remaining: number) => void;
  triggerReach: () => void;
  setDrinking: (drinking: boolean) => void;
  setActionPose: (pose: ActionPose) => void;
  setSnowballVisible: (visible: boolean) => void;
  animate: (
    time: number,
    dt: number,
    speed: number,
    isRunning: boolean,
    motionScale: number,
    emote?: EmoteId | null
  ) => void;
}

export function createFirstPersonArms(initial: AvatarAppearance, textures: TextureBundle): FirstPersonRig {
  const root = new THREE.Group();
  const sleeveMat = new THREE.MeshStandardMaterial({ color: initial.coatColor, roughness: 0.78 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: initial.trimColor, roughness: 0.92 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: initial.gloveColor, roughness: 0.74 });

  const makeFpArm = (side: number) => {
    const arm = new THREE.Group();
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.072, 0.42, 12), sleeveMat);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, 0, 0.14);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.065, 12), cuffMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0, -0.055);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), gloveMat);
    hand.scale.set(0.95, 0.82, 1.18);
    hand.position.set(0, 0, -0.125);
    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), gloveMat);
    thumb.position.set(-side * 0.052, 0.025, -0.115);
    arm.add(sleeve, cuff, hand, thumb);
    return arm;
  };

  const leftArm = makeFpArm(-1);
  const rightArm = makeFpArm(1);
  const itemHolder = new THREE.Group();
  const fpSnowball = new THREE.Mesh(
    new THREE.SphereGeometry(0.072, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#f3f7ff', roughness: 0.72, metalness: 0.02 })
  );
  fpSnowball.position.set(-0.02, 0.03, -0.17);
  fpSnowball.visible = false;
  rightArm.add(fpSnowball);

  root.add(leftArm, rightArm, itemHolder);

  let currentItem: HeldItemType = null;
  let reachTimer = 0;
  let isDrinking = false;
  let drinkBlend = 0;
  let actionPose: ActionPose = null;

  const updateAppearance = (a: AvatarAppearance) => {
    sleeveMat.color.set(a.coatColor);
    cuffMat.color.set(a.trimColor);
    gloveMat.color.set(a.gloveColor);
  };

  const setHeldItem = (type: HeldItemType, color?: string, accent?: string, remaining = 3) => {
    currentItem = type;
    while (itemHolder.children.length > 0) itemHolder.remove(itemHolder.children[0]);
    if (type) itemHolder.add(createHeldItemMesh(type, color, textures, accent, remaining));
  };

  const setConsumeRemaining = (remaining: number) => {
    const mesh = itemHolder.children[0];
    if (mesh && typeof mesh.userData.applyRemaining === 'function') {
      mesh.userData.applyRemaining(remaining);
    }
  };

  let mapBlend = 0;

  const animate = (
    time: number,
    dt: number,
    speed: number,
    isRunning: boolean,
    motionScale: number,
    emote: EmoteId | null = null
  ) => {
    if (reachTimer > 0) reachTimer = Math.max(0, reachTimer - dt * 2.8);
    const reachAmt = Math.sin(reachTimer * Math.PI);
    drinkBlend += ((isDrinking ? 1 : 0) - drinkBlend) * (1 - Math.exp(-9 * Math.min(dt, 0.05)));
    mapBlend += ((currentItem === 'map' ? 1 : 0) - mapBlend) * (1 - Math.exp(-10 * Math.min(dt, 0.05)));

    const swayAmp = (speed > 0.2 ? (isRunning ? 0.022 : 0.012) : 0.004) * motionScale;
    const freq = speed > 0.2 ? (isRunning ? 9.5 : 6.2) : 1.8;
    const swayX = Math.cos(time * freq * 0.5) * swayAmp;
    const swayY = Math.sin(time * freq) * swayAmp;

    if (currentItem === 'map') {
      leftArm.visible = true;
      rightArm.visible = true;
      const lift = (1 - mapBlend) * -0.28;
      leftArm.position.set(-0.245 + swayX * 0.35, -0.21 + swayY * 0.35 + lift, -0.35);
      leftArm.rotation.set(0.32, -0.32, 0.14);
      rightArm.position.set(0.245 + swayX * 0.35, -0.21 + swayY * 0.35 + lift, -0.35);
      rightArm.rotation.set(0.32, 0.32, -0.14);
      itemHolder.position.set(swayX * 0.35, -0.11 + swayY * 0.35 + lift, -0.46);
      itemHolder.rotation.set(-0.24, Math.sin(time * 0.9) * 0.02, 0);
      return;
    }

    if (actionPose === 'scoop') {
      leftArm.visible = true;
      rightArm.visible = true;
      itemHolder.position.set(0, -10, 0);
      const scoop = Math.sin(time * 12) * 0.04;
      leftArm.position.set(-0.22, -0.34 + scoop, -0.44);
      leftArm.rotation.set(0.45, -0.35, 0.22);
      rightArm.position.set(0.18, -0.36 - scoop, -0.46);
      rightArm.rotation.set(0.55, 0.28, -0.2);
      return;
    }
    if (actionPose === 'throw_windup') {
      leftArm.visible = true;
      rightArm.visible = true;
      itemHolder.position.set(0, -10, 0);
      leftArm.position.set(-0.3, -0.26, -0.42);
      leftArm.rotation.set(0.24, -0.18, 0.12);
      rightArm.position.set(0.36, -0.02, -0.24);
      rightArm.rotation.set(0.52, -0.25, -0.22);
      return;
    }
    if (actionPose === 'throw_release') {
      leftArm.visible = true;
      rightArm.visible = true;
      itemHolder.position.set(0, -10, 0);
      leftArm.position.set(-0.32, -0.3, -0.44);
      leftArm.rotation.set(0.18, -0.2, 0.1);
      rightArm.position.set(0.1, -0.08, -0.64);
      rightArm.rotation.set(0.08, 0.12, -0.04);
      return;
    }
    if (actionPose === 'pet') {
      leftArm.visible = true;
      rightArm.visible = true;
      itemHolder.position.set(0, -10, 0);
      const stroke = Math.sin(time * 8.5);
      leftArm.position.set(-0.32, -0.3, -0.44);
      leftArm.rotation.set(0.2, -0.24, 0.14);
      rightArm.position.set(0.14 + stroke * 0.04, -0.22 + Math.abs(stroke) * 0.03, -0.54 - stroke * 0.05);
      rightArm.rotation.set(0.38, 0.12, -0.1);
      return;
    }

    // Real unmistakable First-Person hand/forearm animations for ALL emotes & dances!
    if (emote && !currentItem) {
      leftArm.visible = true;
      rightArm.visible = true;
      itemHolder.position.set(0, -10, 0);
      if (emote === 'wave' || emote === 'goodbye' || emote === 'merry_christmas') {
        const w = Math.sin(time * (emote === 'goodbye' ? 6.5 : 9.8));
        leftArm.position.set(-0.32 + swayX * 0.4, -0.28 + swayY * 0.4, -0.44);
        leftArm.rotation.set(0.2, -0.26, 0.1);
        rightArm.position.set(0.24 + w * 0.055, -0.02 + Math.abs(w) * 0.025, -0.38);
        rightArm.rotation.set(0.68, 0.12, -0.42 + w * 0.38);
        return;
      }
      if (emote === 'thank_you') {
        leftArm.position.set(-0.28, -0.24, -0.4);
        leftArm.rotation.set(0.3, -0.4, 0.2);
        rightArm.position.set(0.06, -0.14 + Math.sin(time * 4) * 0.015, -0.28);
        rightArm.rotation.set(0.42, 0.85, -0.25);
        return;
      }
      if (emote === 'handshake') {
        const pump = Math.sin(time * 9.5) * 0.04;
        leftArm.position.set(-0.32, -0.28, -0.44);
        leftArm.rotation.set(0.22, -0.26, 0.1);
        rightArm.position.set(0.14, -0.12 + pump, -0.58);
        rightArm.rotation.set(0.06 + pump * 1.4, 0.08, -0.04);
        return;
      }
      if (emote === 'hug') {
        const squeeze = Math.sin(time * 3.5) * 0.03;
        leftArm.position.set(-0.22 + squeeze, -0.08, -0.52);
        leftArm.rotation.set(0.18, -0.55 - squeeze, 0.22);
        rightArm.position.set(0.22 - squeeze, -0.08, -0.52);
        rightArm.rotation.set(0.18, 0.55 + squeeze, -0.22);
        return;
      }
      if (emote === 'clap') {
        const beat = Math.abs(Math.sin(time * 10.5));
        const sep = 0.055 + (1 - beat) * 0.13;
        leftArm.position.set(-sep, -0.1 + beat * 0.02, -0.42);
        leftArm.rotation.set(0.45, -0.55, 0.25);
        rightArm.position.set(sep, -0.1 + beat * 0.02, -0.42);
        rightArm.rotation.set(0.45, 0.55, -0.25);
        return;
      }
      if (emote === 'heart') {
        const bob = Math.sin(time * 4) * 0.015;
        leftArm.position.set(-0.11, 0.0 + bob, -0.42);
        leftArm.rotation.set(0.62, -0.45, -0.35);
        rightArm.position.set(0.11, 0.0 + bob, -0.42);
        rightArm.rotation.set(0.62, 0.45, 0.35);
        return;
      }
      if (emote === 'cheer' || emote === 'happy_new_year') {
        const bounce = Math.abs(Math.sin(time * 8.5)) * 0.07;
        leftArm.position.set(-0.26, 0.02 + bounce, -0.42);
        leftArm.rotation.set(0.88, -0.18, 0.28);
        rightArm.position.set(0.26, 0.02 + bounce, -0.42);
        rightArm.rotation.set(0.88, 0.18, -0.28);
        return;
      }
      if (emote === 'happy_jump') {
        const hop = Math.abs(Math.sin(time * 6.5)) * 0.12;
        leftArm.position.set(-0.25, -0.06 + hop, -0.42);
        leftArm.rotation.set(0.75, -0.18, 0.2);
        rightArm.position.set(0.25, -0.06 + hop, -0.42);
        rightArm.rotation.set(0.75, 0.18, -0.2);
        return;
      }
      if (emote === 'point') {
        leftArm.position.set(-0.32, -0.28, -0.44);
        leftArm.rotation.set(0.22, -0.26, 0.1);
        rightArm.position.set(0.12, -0.08, -0.62);
        rightArm.rotation.set(0.05, 0.05, 0);
        return;
      }
      if (emote === 'come_here') {
        const beck = Math.sin(time * 8.5) * 0.18;
        leftArm.position.set(-0.32, -0.28, -0.44);
        leftArm.rotation.set(0.22, -0.26, 0.1);
        rightArm.position.set(0.16, -0.08, -0.48);
        rightArm.rotation.set(0.35 + beck, 0.15, -0.1);
        return;
      }
      if (emote === 'bow') {
        leftArm.position.set(-0.24, -0.32, -0.36);
        leftArm.rotation.set(-0.28, -0.35, 0.18);
        rightArm.position.set(0.24, -0.32, -0.36);
        rightArm.rotation.set(-0.28, 0.35, -0.18);
        return;
      }
      if (emote === 'shy') {
        const sw = Math.sin(time * 3) * 0.025;
        leftArm.position.set(-0.14 + sw, -0.1, -0.34);
        leftArm.rotation.set(0.65, -0.65, 0.3);
        rightArm.position.set(0.14 + sw, -0.1, -0.34);
        rightArm.rotation.set(0.65, 0.65, -0.3);
        return;
      }
      if (emote === 'laugh') {
        const j = Math.abs(Math.sin(time * 12)) * 0.035;
        leftArm.position.set(-0.16, -0.2 + j, -0.34);
        leftArm.rotation.set(0.35, -0.5, 0.25);
        rightArm.position.set(0.16, -0.2 + j, -0.34);
        rightArm.rotation.set(0.35, 0.5, -0.25);
        return;
      }
      if (emote === 'sad') {
        leftArm.position.set(-0.28, -0.34, -0.44);
        leftArm.rotation.set(-0.22, -0.2, 0.1);
        rightArm.position.set(0.28, -0.34, -0.44);
        rightArm.rotation.set(-0.22, 0.2, -0.1);
        return;
      }
      if (emote === 'dance_sway' || emote === 'dance_bounce' || emote === 'dance_twirl') {
        const s = Math.sin(time * (emote === 'dance_bounce' ? 6.4 : 4.2));
        const b = Math.abs(s) * (emote === 'dance_bounce' ? 0.08 : 0.045);
        leftArm.position.set(-0.24 + s * 0.05, -0.14 + b + s * 0.04, -0.42);
        leftArm.rotation.set(0.45 + s * 0.25, -0.28, 0.22 + s * 0.18);
        rightArm.position.set(0.24 + s * 0.05, -0.14 + b - s * 0.04, -0.42);
        rightArm.rotation.set(0.45 - s * 0.25, 0.28, -0.22 + s * 0.18);
        return;
      }
    }

    if (currentItem) {
      const liftY = drinkBlend * 0.18;
      const pullZ = drinkBlend * 0.14;
      const tiltX = drinkBlend * 0.55;
      leftArm.visible = currentItem === 'gift_box';
      rightArm.visible = true;
      if (currentItem === 'gift_box') {
        leftArm.position.set(-0.18 + swayX * 0.5, -0.28 + swayY * 0.5, -0.36);
        leftArm.rotation.set(0.18, -0.32, 0.1);
        rightArm.position.set(0.18 + swayX * 0.5, -0.28 + swayY * 0.5, -0.36);
        rightArm.rotation.set(0.18, 0.32, -0.1);
        itemHolder.position.set(swayX * 0.5, -0.24 + swayY * 0.5, -0.5);
        itemHolder.rotation.set(0.14, Math.sin(time * 0.7) * 0.06, 0);
      } else {
        rightArm.position.set(0.23 + swayX, -0.27 + swayY + liftY, -0.31 + pullZ - reachAmt * 0.18);
        rightArm.rotation.set(0.24 + tiltX * 0.35, 0.25, -0.1);
        itemHolder.position.set(0.13 + swayX, -0.18 + swayY + liftY, -0.43 + pullZ - reachAmt * 0.18);
        itemHolder.rotation.set(0.08 + tiltX, -0.3, 0);
      }
    } else {
      // Natural relaxed idle hands resting softly at lower frame corners so the snowy village stays wide & inviting
      leftArm.visible = true;
      rightArm.visible = true;
      leftArm.position.set(-0.34 + swayX * 0.7, -0.34 + swayY, -0.46);
      leftArm.rotation.set(0.18, -0.24, 0.14);
      rightArm.position.set(0.34 + swayX * 0.7, -0.34 + swayY + reachAmt * 0.18, -0.46 - reachAmt * 0.24);
      rightArm.rotation.set(0.18 + reachAmt * 0.25, 0.24, -0.14);
      itemHolder.position.set(0, -10, 0);
    }
  };

  return {
    root,
    updateAppearance,
    setHeldItem,
    setConsumeRemaining,
    triggerReach: () => { reachTimer = 1; },
    setDrinking: (d) => { isDrinking = d; },
    setActionPose: (pose: ActionPose) => { actionPose = pose; },
    setSnowballVisible: (visible: boolean) => { fpSnowball.visible = visible; },
    animate,
  };
}

export function createSantaNPC(): { group: THREE.Group; sack: THREE.Mesh; armL: THREE.Group; armR: THREE.Group } {
  const group = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({ color: '#8f1b24', roughness: 0.72 });
  const furMat = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.92 });
  const beltMat = new THREE.MeshStandardMaterial({ color: '#1c1514', roughness: 0.42 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#d6ae5b', metalness: 0.8, roughness: 0.25 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#f0c5a9', roughness: 0.62 });

  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.56, 12), suitMat);
  legs.position.y = 0.42;
  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.34), beltMat);
  bootL.position.set(-0.15, 0.11, -0.05);
  const bootR = bootL.clone();
  bootR.position.x = 0.15;

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 14), suitMat);
  belly.scale.set(1.06, 1.15, 0.98);
  belly.position.y = 1.02;
  belly.castShadow = true;

  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.068, 8, 20), furMat);
  hem.rotation.x = Math.PI / 2;
  hem.position.y = 0.64;

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.435, 0.435, 0.12, 18), beltMat);
  belt.position.y = 0.96;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.15, 0.06), goldMat);
  buckle.position.set(0, 0.96, -0.43);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), skinMat);
  head.position.y = 1.62;
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.38, 12), furMat);
  beard.rotation.x = Math.PI;
  beard.position.set(0, 1.44, -0.14);
  const mustache = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), furMat);
  mustache.scale.set(1.4, 0.55, 0.7);
  mustache.position.set(0, 1.54, -0.2);

  const capRim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 8, 16), furMat);
  capRim.rotation.x = Math.PI / 2;
  capRim.position.y = 1.76;
  const capCone = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.44, 12), suitMat);
  capCone.position.set(0, 1.98, 0.04);
  capCone.rotation.x = 0.25;
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), furMat);
  pom.position.set(0, 2.15, 0.14);

  const makeArm = (side: number) => {
    const a = new THREE.Group();
    a.position.set(side * 0.42, 1.32, 0);
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.52, 10), suitMat);
    s.position.y = -0.24;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.09, 10), furMat);
    c.position.y = -0.46;
    const g = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), beltMat);
    g.position.y = -0.54;
    a.add(s, c, g);
    return a;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  const sack = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 14, 12),
    new THREE.MeshStandardMaterial({ color: '#7a5838', roughness: 0.92 })
  );
  sack.scale.set(0.95, 1.25, 0.85);
  sack.position.set(0.24, 1.26, 0.36);

  group.add(legs, bootL, bootR, belly, hem, belt, buckle, head, beard, mustache, capRim, capCone, pom, armL, armR, sack);
  return { group, sack, armL, armR };
}

export function createElfNPC(tunicColor = '#1d4c3e'): THREE.Group {
  const g = new THREE.Group();
  const tunicMat = new THREE.MeshStandardMaterial({ color: tunicColor, roughness: 0.78 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#7c202e', roughness: 0.78 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#f2ccb2', roughness: 0.65 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.24, 0.56, 12), tunicMat);
  body.position.y = 0.5;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.036, 6, 12), redMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.78;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), skinMat);
  head.position.y = 0.96;
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 10), redMat);
  hat.position.set(0, 1.2, 0.02);
  hat.rotation.x = 0.16;
  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(0.035, 8, 8),
    new THREE.MeshStandardMaterial({ color: '#e8c46a', metalness: 0.8, roughness: 0.25 })
  );
  bell.position.set(0, 1.36, 0.06);
  const footL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.2), redMat);
  footL.position.set(-0.09, 0.05, -0.02);
  const footR = footL.clone();
  footR.position.x = 0.09;
  g.add(body, collar, head, hat, bell, footL, footR);
  return g;
}

export function createTownspersonNPC(def: NpcDefinition, textures: TextureBundle): CharacterRig {
  const rig = createCharacterRig(
    {
      name: def.name,
      skinTone: def.skinTone,
      hairStyle: def.isLongSkirt ? 'long' : 'short',
      hairColor: def.hairColor,
      coatColor: def.coatColor,
      trimColor: def.trimColor,
      scarfColor: def.scarfColor,
      hatStyle: def.hatStyle === 'tophat' ? 'none' : def.hatStyle,
      hatColor: def.hatColor,
      gloveColor: '#39251f',
      bootColor: '#241713',
    },
    textures
  );

  // Add charming Victorian top hat cleanly seated above hair crown for gentlemen, stationmaster & postman
  if (def.hatStyle === 'tophat') {
    const hatMat = new THREE.MeshStandardMaterial({ color: def.hatColor, roughness: 0.65 });
    const bandMat = new THREE.MeshStandardMaterial({ color: def.scarfColor, roughness: 0.72 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.028, 20), hatMat);
    brim.position.set(0, 0.195, 0.012);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.152, 0.24, 16), hatMat);
    crown.position.set(0, 0.315, 0.012);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.156, 0.048, 16), bandMat);
    band.position.set(0, 0.232, 0.012);
    rig.headGroup.add(brim, crown, band);
  }

  // Slightly smaller silhouette for young caroler Pip
  if (def.id === 'npc_clara_child') {
    rig.root.scale.setScalar(0.76);
  }

  if (def.prop && def.prop !== 'none') {
    rig.setHeldItem(def.prop, def.prop === 'gift_box' ? '#8c222e' : def.prop === 'bag' ? '#183b32' : '#efe6d5', '#c99d5a');
  }
  return rig;
}

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RotateCcw, RotateCw } from 'lucide-react';
import {
  GiftItemConfig,
  GiftPackagingConfig,
  PaperPatternId,
  sanitizeHexColor,
} from '../game/personalizedGifts';

export type GiftPreviewMode = 'item' | 'parcel' | 'unboxing';
export type UnboxingStep = 'sealed' | 'untie' | 'unwrap' | 'revealed';

interface GiftStudioPreviewProps {
  mode: GiftPreviewMode;
  item: GiftItemConfig;
  packaging: GiftPackagingConfig;
  wrapStage?: number; // 0=item on table, 1=box/paper, 2=ribbon/bow, 3=addons, 4=wax seal
  unboxStep?: UnboxingStep;
  heightClass?: string;
  compact?: boolean;
  label?: string;
}

function makePaperTexture(baseHex: string, pattern: PaperPatternId): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = sanitizeHexColor(baseHex, '#6e1c2b');
  ctx.fillRect(0, 0, 256, 256);

  if (pattern === 'stripes') {
    ctx.fillStyle = 'rgba(244, 224, 174, 0.22)';
    for (let x = 0; x < 256; x += 24) {
      ctx.fillRect(x, 0, 6, 256);
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for (let x = 12; x < 256; x += 24) {
      ctx.fillRect(x, 0, 2, 256);
    }
  } else if (pattern === 'tartan') {
    ctx.fillStyle = 'rgba(24, 59, 50, 0.36)';
    for (let i = 0; i < 256; i += 64) {
      ctx.fillRect(i, 0, 18, 256);
      ctx.fillRect(0, i, 256, 18);
    }
    ctx.fillStyle = 'rgba(226, 189, 114, 0.45)';
    for (let i = 32; i < 256; i += 64) {
      ctx.fillRect(i, 0, 3, 256);
      ctx.fillRect(0, i, 256, 3);
    }
  } else if (pattern === 'snowflakes') {
    ctx.strokeStyle = 'rgba(255, 246, 228, 0.52)';
    ctx.lineWidth = 2;
    const pts = [
      [42, 48], [136, 36], [218, 76], [84, 128], [182, 148],
      [34, 212], [126, 218], [224, 210],
    ];
    for (const [px, py] of pts) {
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(a) * 14, py + Math.sin(a) * 14);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 246, 228, 0.72)';
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pattern === 'stars') {
    ctx.fillStyle = 'rgba(244, 214, 142, 0.65)';
    const pts = [
      [36, 38], [128, 52], [212, 42], [72, 126], [176, 116],
      [44, 206], [138, 198], [224, 204],
    ];
    for (const [px, py] of pts) {
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const r = k % 2 === 0 ? 11 : 4.2;
        const a = (k * Math.PI) / 4 - Math.PI / 2;
        if (k === 0) ctx.moveTo(px + Math.cos(a) * r, py + Math.sin(a) * r);
        else ctx.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makePlaqueTexture(text: string, bgHex: string, fgHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = fgHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 240, 80);
  ctx.fillStyle = fgHex;
  ctx.font = 'bold 30px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 18) || 'EVERMORE', 128, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMugPatternTexture(baseHex: string, accentHex: string, pattern: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = sanitizeHexColor(baseHex, '#f2e8d6');
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = sanitizeHexColor(accentHex, '#8d2232');
  if (pattern === 'gold_band') {
    ctx.fillRect(0, 18, 512, 16);
    ctx.fillRect(0, 212, 512, 12);
    ctx.fillStyle = 'rgba(201, 157, 90, 0.35)';
    ctx.fillRect(0, 118, 512, 20);
  } else if (pattern === 'holly_sprigs') {
    for (let x = 32; x < 512; x += 64) {
      ctx.fillStyle = '#255543';
      ctx.beginPath();
      ctx.ellipse(x - 10, 128, 16, 7, -0.45, 0, Math.PI * 2);
      ctx.ellipse(x + 10, 128, 16, 7, 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = sanitizeHexColor(accentHex, '#8d2232');
      ctx.beginPath();
      ctx.arc(x, 124, 5, 0, Math.PI * 2);
      ctx.arc(x - 5, 132, 4.5, 0, Math.PI * 2);
      ctx.arc(x + 5, 132, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // snowflakes
    ctx.strokeStyle = sanitizeHexColor(accentHex, '#8d2232');
    ctx.lineWidth = 3;
    for (let x = 36; x < 512; x += 64) {
      const y = x % 128 === 36 ? 98 : 156;
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * 18, y + Math.sin(a) * 18);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildGiftItemGroup(
  item: GiftItemConfig,
  disposables: { tex: THREE.Texture[] }
): { group: THREE.Group; snow?: THREE.Points; spinner?: THREE.Object3D; flame?: THREE.Mesh } {
  const g = new THREE.Group();
  const primary = sanitizeHexColor(item.primaryColor, '#5c1826');
  const accent = sanitizeHexColor(item.accentColor, '#d4a359');
  const secondary = sanitizeHexColor(item.secondaryColor, '#e8eff7');

  const brassMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.28, metalness: 0.78 });
  const primaryMat = new THREE.MeshStandardMaterial({ color: primary, roughness: 0.45, metalness: 0.08 });
  const secondaryMat = new THREE.MeshStandardMaterial({ color: secondary, roughness: 0.55 });

  let snow: THREE.Points | undefined;
  let spinner: THREE.Object3D | undefined;
  let flame: THREE.Mesh | undefined;

  if (item.catalogId === 'snow_globe') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 0.36, 32), primaryMat);
    base.position.y = 0.18;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.035, 10, 32), brassMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.35;
    const snowFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.51, 0.08, 28), new THREE.MeshStandardMaterial({ color: '#eef3f8', roughness: 0.85 }));
    snowFloor.position.y = 0.38;
    g.add(base, rim, snowFloor);

    // Interior miniature scene reacting to pattern
    if (item.pattern === 'twin_pines' || item.pattern === 'classic_village') {
      const pineMat = new THREE.MeshStandardMaterial({ color: '#1b4739', roughness: 0.82 });
      const pinePos = item.pattern === 'twin_pines' ? [[-0.18, 0.02, 0.82], [0.18, -0.05, 1.05]] : [[-0.22, -0.08, 0.88]];
      for (const [px, pz, sc] of pinePos) {
        const tree = new THREE.Mesh(new THREE.ConeGeometry(0.16 * sc, 0.46 * sc, 8), pineMat);
        tree.position.set(px, 0.42 + 0.21 * sc, pz);
        g.add(tree);
      }
    }
    if (item.pattern === 'classic_village') {
      const house = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.24), new THREE.MeshStandardMaterial({ color: '#d8c2a4', roughness: 0.7 }));
      house.position.set(0.14, 0.52, 0.02);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 4), new THREE.MeshStandardMaterial({ color: '#6e1c2b', roughness: 0.6 }));
      roof.rotation.y = Math.PI / 4;
      roof.position.set(0.14, 0.71, 0.02);
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.09), new THREE.MeshBasicMaterial({ color: '#ffd982' }));
      win.position.set(0.14, 0.52, 0.145);
      g.add(house, roof, win);
    } else if (item.pattern === 'golden_star') {
      const tree = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 10), new THREE.MeshStandardMaterial({ color: '#194538', roughness: 0.8 }));
      tree.position.y = 0.72;
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), new THREE.MeshStandardMaterial({ color: '#fff0bf', emissive: '#e8b34e', emissiveIntensity: 1.5 }));
      star.position.y = 1.08;
      spinner = star;
      g.add(tree, star);
    }

    // Swirling snow inside glass
    const count = 48;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = Math.pow(Math.random(), 0.6) * 0.48;
      const theta = Math.random() * Math.PI * 2;
      const y = 0.48 + Math.random() * 0.75;
      pos[i * 3] = Math.cos(theta) * r;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(theta) * r;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    snow = new THREE.Points(sGeo, new THREE.PointsMaterial({ color: secondary, size: 0.042, transparent: true, opacity: 0.9 }));
    g.add(snow);

    // Clear blown-glass sphere
    const glass = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 28, 22),
      new THREE.MeshPhysicalMaterial({ color: '#f0f7ff', transparent: true, opacity: 0.24, roughness: 0.08, metalness: 0.05 })
    );
    glass.position.y = 0.86;
    g.add(glass);

    if (item.accessory === 'brass_plaque' || item.engraving) {
      const plaqueTex = makePlaqueTexture(item.engraving || 'EVERMORE', accent, '#2c1914');
      disposables.tex.push(plaqueTex);
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.16), new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.35, metalness: 0.45 }));
      plaque.position.set(0, 0.18, 0.625);
      g.add(plaque);
    }
    if (item.accessory === 'velvet_rim') {
      const vRim = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.04, 8, 32), new THREE.MeshStandardMaterial({ color: '#7a1c2b', roughness: 0.9 }));
      vRim.rotation.x = Math.PI / 2;
      vRim.position.y = 0.04;
      g.add(vRim);
    }
    if (item.accessory === 'star_topper') {
      const top = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), brassMat);
      top.position.y = 1.54;
      g.add(top);
    }
  } else if (item.catalogId === 'ceramic_mug') {
    const tex = makeMugPatternTexture(primary, accent, item.pattern);
    disposables.tex.push(tex);
    if (item.accessory === 'saucer') {
      const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.56, 0.09, 32), primaryMat);
      saucer.position.y = 0.045;
      const sRim = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.018, 8, 32), secondaryMat);
      sRim.rotation.x = Math.PI / 2;
      sRim.position.y = 0.09;
      g.add(saucer, sRim);
    }
    const cupY = item.accessory === 'saucer' ? 0.52 : 0.46;
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.44, 0.39, 0.86, 32, 1, false),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.25, metalness: 0.05 })
    );
    cup.position.y = cupY;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.032, 10, 32), secondaryMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = cupY + 0.43;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 10, 20, Math.PI * 1.1), primaryMat);
    handle.rotation.z = -Math.PI * 0.55;
    handle.position.set(0.46, cupY, 0);
    const cocoa = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 24), new THREE.MeshStandardMaterial({ color: '#422215', roughness: 0.18 }));
    cocoa.position.y = cupY + 0.37;
    g.add(cup, rim, handle, cocoa);
    if (item.accessory === 'marshmallows') {
      const mMat = new THREE.MeshStandardMaterial({ color: '#fbf4e8', roughness: 0.85 });
      for (const [mx, mz] of [[-0.14, 0.08], [0.1, 0.12], [0.02, -0.14], [0.16, -0.02], [-0.12, -0.1]]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.11), mMat);
        m.position.set(mx, cupY + 0.42, mz);
        m.rotation.y = mx * 3;
        g.add(m);
      }
    } else if (item.accessory === 'cinnamon_stick') {
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.56, 8), new THREE.MeshStandardMaterial({ color: '#7d4421', roughness: 0.8 }));
      stick.position.set(0.12, cupY + 0.5, 0.02);
      stick.rotation.z = -0.5;
      g.add(stick);
    }
    if (item.engraving) {
      const plaqueTex = makePlaqueTexture(item.engraving, primary, accent);
      disposables.tex.push(plaqueTex);
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.15), new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.4 }));
      tag.position.set(0, cupY - 0.1, 0.435);
      g.add(tag);
    }
  } else if (item.catalogId === 'plush_bear') {
    const plushMat = new THREE.MeshStandardMaterial({ color: primary, roughness: 0.92 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: secondary, roughness: 0.85 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.78 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#1a1210', roughness: 0.22 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16), plushMat);
    body.scale.set(1.0, 1.08, 0.92);
    body.position.y = 0.42;
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), snoutMat);
    belly.position.set(0, 0.4, 0.27);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 16), plushMat);
    head.position.y = 0.94;
    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), plushMat);
    earL.position.set(-0.24, 1.18, 0);
    const earR = earL.clone();
    earR.position.x = 0.24;
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 12), snoutMat);
    snout.scale.set(1.1, 0.85, 0.9);
    snout.position.set(0, 0.89, 0.27);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), eyeMat);
    nose.position.set(0, 0.92, 0.365);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), eyeMat);
    eyeL.position.set(-0.11, 0.99, 0.27);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.11;
    const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.22, 6, 10), plushMat);
    legL.rotation.x = Math.PI / 2 - 0.15;
    legL.position.set(-0.24, 0.15, 0.28);
    const legR = legL.clone();
    legR.position.x = 0.24;
    const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.26, 6, 10), plushMat);
    armL.rotation.z = 0.45;
    armL.position.set(-0.42, 0.56, 0.1);
    const armR = armL.clone();
    armR.rotation.z = -0.45;
    armR.position.x = 0.42;
    g.add(body, belly, head, earL, earR, snout, nose, eyeL, eyeR, legL, legR, armL, armR);

    // Scarf / accessory
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.065, 10, 22), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.72;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 0.05), scarfMat);
    tail.position.set(0.16, 0.56, 0.24);
    tail.rotation.z = -0.18;
    g.add(scarf, tail);

    if (item.accessory === 'santa_cap') {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.38, 16), scarfMat);
      cap.position.set(0.05, 1.34, -0.02);
      cap.rotation.z = -0.22;
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 8, 18), new THREE.MeshStandardMaterial({ color: '#f7f1e6', roughness: 0.9 }));
      trim.rotation.x = Math.PI / 2;
      trim.position.set(0.02, 1.18, 0);
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), new THREE.MeshStandardMaterial({ color: '#f7f1e6', roughness: 0.9 }));
      pom.position.set(0.16, 1.5, -0.02);
      g.add(cap, trim, pom);
    } else if (item.accessory === 'ribbon_bow') {
      const bowL = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.03, 8, 14), new THREE.MeshStandardMaterial({ color: '#d4a359', roughness: 0.35, metalness: 0.4 }));
      bowL.position.set(-0.08, 0.72, 0.31);
      const bowR = bowL.clone();
      bowR.position.x = 0.08;
      g.add(bowL, bowR);
    }
    if (item.engraving) {
      const plaqueTex = makePlaqueTexture(item.engraving, '#f5ead4', '#6e1c2b');
      disposables.tex.push(plaqueTex);
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.14), new THREE.MeshStandardMaterial({ map: plaqueTex, side: THREE.DoubleSide }));
      tag.position.set(-0.28, 0.42, 0.36);
      tag.rotation.z = 0.16;
      g.add(tag);
    }
  } else if (item.catalogId === 'tree_ornament') {
    const bauble = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 32, 24),
      new THREE.MeshPhysicalMaterial({ color: primary, roughness: 0.14, metalness: 0.42, clearcoat: 0.9 })
    );
    bauble.position.y = 0.68;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.565, 0.035, 10, 32), brassMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.68;
    g.add(bauble, band);

    if (item.pattern === 'star_garland') {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), brassMat);
        star.position.set(Math.cos(a) * 0.58, 0.68 + Math.sin(i * 2) * 0.14, Math.sin(a) * 0.58);
        g.add(star);
      }
    } else if (item.pattern === 'frost_swirl') {
      const swirl = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.025, 8, 28), new THREE.MeshStandardMaterial({ color: secondary, roughness: 0.3 }));
      swirl.position.y = 0.68;
      swirl.rotation.set(0.6, 0.4, 0);
      g.add(swirl);
    }

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.18, 12), brassMat);
    cap.position.y = 1.24;
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 18), brassMat);
    loop.position.y = 1.42;
    g.add(cap, loop);

    if (item.accessory === 'bell_drop') {
      const drop = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.18, 12), brassMat);
      drop.position.y = 0.08;
      g.add(drop);
    } else if (item.accessory === 'holly_cap') {
      const leafMat = new THREE.MeshStandardMaterial({ color: '#1d4c3b', roughness: 0.7 });
      const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.09), leafMat);
      l1.position.set(-0.14, 1.19, 0.1);
      l1.rotation.z = 0.3;
      const l2 = l1.clone();
      l2.position.x = 0.14;
      l2.rotation.z = -0.3;
      g.add(l1, l2);
    }
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.1, 20), new THREE.MeshStandardMaterial({ color: '#3b241d', roughness: 0.5 }));
    stand.position.y = 0.05;
    g.add(stand);
    spinner = bauble;
  } else if (item.catalogId === 'music_box') {
    const chest = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.56, 0.88), primaryMat);
    chest.position.y = 0.32;
    const liner = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.08, 0.74), secondaryMat);
    liner.position.y = 0.58;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 0.88), primaryMat);
    lid.position.set(0, 0.94, -0.42);
    lid.rotation.x = -Math.PI * 0.44;
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.06), brassMat);
    clasp.position.set(0, 0.44, 0.45);
    g.add(chest, liner, lid, clasp);

    // Brass corner feet
    for (const fx of [-0.52, 0.52]) {
      for (const fz of [-0.38, 0.38]) {
        const foot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), brassMat);
        foot.position.set(fx, 0.04, fz);
        g.add(foot);
      }
    }
    // Wind-up key
    const keyStem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.24, 8), brassMat);
    keyStem.rotation.z = Math.PI / 2;
    keyStem.position.set(0.68, 0.32, 0);
    const keyBow = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 8, 16), brassMat);
    keyBow.position.set(0.8, 0.32, 0);
    g.add(keyStem, keyBow);

    // Spinning centerpiece
    const spinGroup = new THREE.Group();
    spinGroup.position.y = 0.62;
    if (item.accessory === 'mini_tree') {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.54, 10), new THREE.MeshStandardMaterial({ color: '#1b4e3e', roughness: 0.7 }));
      cone.position.y = 0.28;
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), brassMat);
      tip.position.y = 0.58;
      spinGroup.add(cone, tip);
    } else {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 8), brassMat);
      rod.position.y = 0.17;
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), new THREE.MeshStandardMaterial({ color: '#f9e39e', emissive: '#e6ae47', emissiveIntensity: 0.8, metalness: 0.7, roughness: 0.22 }));
      star.position.y = 0.42;
      spinGroup.add(rod, star);
    }
    spinner = spinGroup;
    g.add(spinGroup);

    if (item.engraving || item.pattern === 'star_crest') {
      const plaqueTex = makePlaqueTexture(item.engraving || '✦ EVERMORE ✦', primary, accent);
      disposables.tex.push(plaqueTex);
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.24), new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.35 }));
      pl.position.set(0, 0.26, 0.445);
      g.add(pl);
    }
  } else if (item.catalogId === 'stationery_set') {
    // Stacked cotton envelopes tied with satin ribbon + brass wax stamp & pen
    const envMat = new THREE.MeshStandardMaterial({ color: primary, roughness: 0.82 });
    const ribMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.4 });
    for (let i = 0; i < 4; i++) {
      const env = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.06, 0.78), envMat);
      env.position.set(0, 0.05 + i * 0.075, 0);
      env.rotation.y = (i - 1.5) * 0.04;
      g.add(env);
    }
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.82), ribMat);
    band.position.y = 0.18;
    const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 18), ribMat);
    seal.position.set(0, 0.37, 0);
    g.add(band, seal);
    if (item.accessory === 'fountain_pen') {
      const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.025, 0.96, 12), new THREE.MeshStandardMaterial({ color: '#2b1a16', roughness: 0.25, metalness: 0.2 }));
      pen.rotation.set(0, 0.35, Math.PI / 2);
      pen.position.set(0.05, 0.39, 0.24);
      const nib = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.13, 6), new THREE.MeshStandardMaterial({ color: secondary, metalness: 0.85, roughness: 0.2 }));
      nib.rotation.z = -Math.PI / 2;
      nib.position.set(0.56, 0.39, 0.06);
      g.add(pen, nib);
    } else if (item.accessory === 'wax_stick') {
      const stick = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.62), ribMat);
      stick.position.set(-0.34, 0.39, 0.26);
      stick.rotation.y = 0.55;
      g.add(stick);
    }
    if (item.engraving) {
      const tex = makePlaqueTexture(item.engraving, primary, accent);
      disposables.tex.push(tex);
      const card = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.3), new THREE.MeshStandardMaterial({ map: tex }));
      card.rotation.x = -Math.PI / 2 + 0.15;
      card.position.set(0, 0.42, -0.14);
      g.add(card);
    }
  } else {
    // mini_lantern
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.18, 6), primaryMat);
    base.position.y = 0.09;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.34, 6), primaryMat);
    cap.position.y = 1.16;
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.82, 6),
      new THREE.MeshPhysicalMaterial({ color: '#fff3d4', transparent: true, opacity: 0.34, roughness: 0.15 })
    );
    glass.position.y = 0.59;
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.38, 12), new THREE.MeshStandardMaterial({ color: '#f7ead2', roughness: 0.6 }));
    candle.position.y = 0.36;
    flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.065, 0.18, 10),
      new THREE.MeshBasicMaterial({ color: secondary })
    );
    flame.position.y = 0.64;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 20), brassMat);
    ring.position.y = 1.42;
    g.add(base, cap, glass, candle, flame, ring);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.84, 6), brassMat);
      bar.position.set(Math.cos(a) * 0.38, 0.59, Math.sin(a) * 0.38);
      g.add(bar);
    }
    if (item.accessory === 'holly_top') {
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshStandardMaterial({ color: '#9c1b27' }));
      berry.position.set(0.18, 1.16, 0.32);
      g.add(berry);
    }
    if (item.accessory === 'snow_dust') {
      const snowCap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.18, 6), new THREE.MeshStandardMaterial({ color: '#eef3f8', roughness: 0.9 }));
      snowCap.position.y = 1.24;
      g.add(snowCap);
    }
  }

  // Optional bundle extra resting neatly beside the main gift
  if (item.bundleAddon !== 'none') {
    const extraX = 0.88;
    if (item.bundleAddon === 'hot_cocoa_sachet') {
      const pkt = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.1), new THREE.MeshStandardMaterial({ color: '#7a222f', roughness: 0.7 }));
      pkt.position.set(extraX, 0.22, 0.14);
      pkt.rotation.y = -0.3;
      g.add(pkt);
    } else if (item.bundleAddon === 'pine_candle') {
      const cd = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 14), new THREE.MeshStandardMaterial({ color: '#245242', roughness: 0.6 }));
      cd.position.set(extraX, 0.17, 0.12);
      g.add(cd);
    } else if (item.bundleAddon === 'cinnamon_charm') {
      const ch = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: '#c99d5a', metalness: 0.7, roughness: 0.25 }));
      ch.position.set(extraX, 0.18, 0.12);
      g.add(ch);
    }
  }

  return { group: g, snow, spinner, flame };
}

function buildWrappedParcel(
  packaging: GiftPackagingConfig,
  wrapStage: number,
  disposables: { tex: THREE.Texture[] }
): { group: THREE.Group; lid: THREE.Group; ribbonGroup: THREE.Group; sealMesh: THREE.Mesh | null } {
  const g = new THREE.Group();
  const paperTex = makePaperTexture(packaging.paperColor, packaging.paperPattern);
  disposables.tex.push(paperTex);

  const paperMat = new THREE.MeshStandardMaterial({
    map: paperTex,
    roughness: packaging.boxStyle === 'velvet' ? 0.92 : packaging.boxStyle === 'wooden' ? 0.72 : 0.48,
    metalness: packaging.boxStyle === 'wooden' ? 0.08 : 0.06,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: sanitizeHexColor(packaging.ribbonColor, '#d4a359'),
    roughness: 0.32,
    metalness: 0.35,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d4a359', roughness: 0.3, metalness: 0.8 });

  const bodyW = 1.24;
  const bodyH = 0.88;
  const bodyD = 1.04;

  const lidGroup = new THREE.Group();
  const ribbonGroup = new THREE.Group();
  let sealMesh: THREE.Mesh | null = null;

  if (packaging.boxStyle === 'heart') {
    const hs = new THREE.Shape();
    hs.moveTo(0, -0.56);
    hs.bezierCurveTo(0.68, -0.1, 0.72, 0.56, 0.3, 0.62);
    hs.bezierCurveTo(0.08, 0.64, 0, 0.4, 0, 0.4);
    hs.bezierCurveTo(0, 0.4, -0.08, 0.64, -0.3, 0.62);
    hs.bezierCurveTo(-0.72, 0.56, -0.68, -0.1, 0, -0.56);
    const bodyGeo = new THREE.ExtrudeGeometry(hs, { depth: 0.72, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 });
    bodyGeo.rotateX(Math.PI / 2);
    const body = new THREE.Mesh(bodyGeo, paperMat);
    body.position.y = 0.74;
    g.add(body);

    const lidGeo = new THREE.ExtrudeGeometry(hs, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.035, bevelSegments: 2 });
    lidGeo.rotateX(Math.PI / 2);
    const lidMesh = new THREE.Mesh(lidGeo, paperMat);
    lidMesh.scale.set(1.04, 1.0, 1.04);
    lidMesh.position.y = 0.16;
    lidGroup.position.set(0, 0.74, 0);
    lidGroup.add(lidMesh);
  } else if (packaging.boxStyle === 'star') {
    const ss = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.78 : 0.38;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      if (i === 0) ss.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ss.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ss.closePath();
    const bodyGeo = new THREE.ExtrudeGeometry(ss, { depth: 0.72, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 1 });
    bodyGeo.rotateX(Math.PI / 2);
    const body = new THREE.Mesh(bodyGeo, paperMat);
    body.position.y = 0.74;
    g.add(body);

    const lidGeo = new THREE.ExtrudeGeometry(ss, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
    lidGeo.rotateX(Math.PI / 2);
    const lidMesh = new THREE.Mesh(lidGeo, paperMat);
    lidMesh.scale.set(1.04, 1.0, 1.04);
    lidMesh.position.y = 0.16;
    lidGroup.position.set(0, 0.74, 0);
    lidGroup.add(lidMesh);
  } else {
    const base = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyD), paperMat);
    base.position.y = bodyH / 2;
    g.add(base);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.09, 0.2, bodyD + 0.09), paperMat);
    lid.position.y = 0.1;
    lidGroup.position.set(0, bodyH - 0.04, 0);
    lidGroup.add(lid);

    if (packaging.boxStyle === 'wooden') {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const corner = new THREE.Mesh(new THREE.BoxGeometry(0.11, bodyH + 0.04, 0.11), brassMat);
          corner.position.set(sx * (bodyW / 2 - 0.02), bodyH / 2, sz * (bodyD / 2 - 0.02));
          g.add(corner);
        }
      }
    }
  }
  g.add(lidGroup);

  // Ribbon + Bow (wrapStage >= 2)
  if (wrapStage >= 2) {
    const rb1 = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.13, bodyH + 0.19, 0.18), ribMat);
    rb1.position.y = bodyH / 2 + 0.09;
    const rb2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, bodyH + 0.19, bodyD + 0.13), ribMat);
    rb2.position.y = bodyH / 2 + 0.09;
    ribbonGroup.add(rb1, rb2);

    const bowY = bodyH + 0.22;
    const loopCount = packaging.bowStyle === 'rosette' ? 6 : packaging.bowStyle === 'double' ? 4 : 2;
    for (let i = 0; i < loopCount; i++) {
      const a = (i / loopCount) * Math.PI * 2;
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.048, 8, 18), ribMat);
      loop.position.set(Math.cos(a) * 0.14, bowY, Math.sin(a) * 0.14);
      loop.rotation.set(Math.PI * 0.38, -a, 0.35);
      ribbonGroup.add(loop);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), ribMat);
    knot.position.y = bowY;
    ribbonGroup.add(knot);
  }
  g.add(ribbonGroup);

  // Optional Add-on (wrapStage >= 3)
  if (wrapStage >= 3 && packaging.addon !== 'none') {
    const topY = bodyH + 0.18;
    if (packaging.addon === 'pine_sprig' || packaging.addon === 'holly') {
      const leafMat = new THREE.MeshStandardMaterial({ color: '#1b4f3b', roughness: 0.75 });
      for (const a of [-0.5, 0.4, 1.3]) {
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.11), leafMat);
        leaf.position.set(0.18 + Math.cos(a) * 0.12, topY + 0.02, 0.18 + Math.sin(a) * 0.1);
        leaf.rotation.y = a;
        g.add(leaf);
      }
      if (packaging.addon === 'holly') {
        const berryMat = new THREE.MeshStandardMaterial({ color: '#a11b2a', roughness: 0.3 });
        for (const [bx, bz] of [[0.14, 0.18], [0.22, 0.22], [0.18, 0.12]]) {
          const b = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), berryMat);
          b.position.set(bx, topY + 0.06, bz);
          g.add(b);
        }
      }
    } else if (packaging.addon === 'tiny_bell') {
      const bell = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 14), brassMat);
      bell.position.set(0.26, topY + 0.08, 0.24);
      g.add(bell);
    } else if (packaging.addon === 'star_charm') {
      const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), brassMat);
      st.position.set(0.24, topY + 0.11, 0.22);
      g.add(st);
    } else if (packaging.addon === 'gift_tag') {
      const tagTex = makePlaqueTexture(packaging.tagText || 'For You', '#f6ecd7', '#6e1c2b');
      disposables.tex.push(tagTex);
      const tag = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.02, 0.18), new THREE.MeshStandardMaterial({ map: tagTex, roughness: 0.7 }));
      tag.position.set(0.28, topY + 0.03, 0.28);
      tag.rotation.y = -0.35;
      g.add(tag);
    }
  }

  // Wax seal medallion (wrapStage >= 4)
  if (wrapStage >= 4) {
    const sealMat = new THREE.MeshStandardMaterial({
      color: sanitizeHexColor(packaging.waxSealColor, '#8f1b28'),
      roughness: 0.36,
      metalness: 0.15,
    });
    sealMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.15, 0.04, 18), sealMat);
    sealMesh.position.set(0, bodyH + 0.185, 0.34);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.015, 6, 18), brassMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.022;
    sealMesh.add(rim);
    lidGroup.add(sealMesh);
  }

  return { group: g, lid: lidGroup, ribbonGroup, sealMesh };
}

export const GiftStudioPreview: React.FC<GiftStudioPreviewProps> = ({
  mode,
  item,
  packaging,
  wrapStage = 4,
  unboxStep = 'revealed',
  heightClass = 'h-60 sm:h-72',
  compact = false,
  label,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const targetYawRef = useRef(0.35);
  const currentYawRef = useRef(0.35);
  const unboxStepRef = useRef(unboxStep);
  unboxStepRef.current = unboxStep;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(container.clientWidth, 200);
    const height = Math.max(container.clientHeight, 200);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'default' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#211116');

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 20);
    camera.position.set(0, compact ? 1.55 : 1.72, compact ? 3.2 : 3.45);
    camera.lookAt(0, 0.65, 0);

    // Warm atelier lighting
    const key = new THREE.DirectionalLight('#ffe4b8', 2.4);
    key.position.set(2.8, 4.2, 3.2);
    const rim = new THREE.DirectionalLight('#8ab4e6', 1.1);
    rim.position.set(-2.8, 2.2, -2.5);
    const fill = new THREE.HemisphereLight('#f2dec2', '#3a221c', 1.0);
    scene.add(key, rim, fill);

    // Honeyed wood display turntable with brass rim
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(1.08, 1.18, 0.16, 36),
      new THREE.MeshStandardMaterial({ color: '#42281f', roughness: 0.48, metalness: 0.18 })
    );
    ped.position.y = -0.08;
    const brassRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.09, 0.025, 10, 42),
      new THREE.MeshStandardMaterial({ color: '#c99d5a', roughness: 0.28, metalness: 0.8 })
    );
    brassRing.rotation.x = Math.PI / 2;
    brassRing.position.y = 0;
    const cloth = new THREE.Mesh(
      new THREE.CircleGeometry(1.04, 32),
      new THREE.MeshStandardMaterial({ color: '#5c1d28', roughness: 0.92 })
    );
    cloth.rotation.x = -Math.PI / 2;
    cloth.position.y = 0.005;
    scene.add(ped, brassRing, cloth);

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const disposables: { tex: THREE.Texture[] } = { tex: [] };
    let itemBuilt: ReturnType<typeof buildGiftItemGroup> | null = null;
    let parcelBuilt: ReturnType<typeof buildWrappedParcel> | null = null;

    if (mode === 'item' || (mode === 'parcel' && wrapStage === 0)) {
      itemBuilt = buildGiftItemGroup(item, disposables);
      stageGroup.add(itemBuilt.group);
    } else if (mode === 'parcel') {
      parcelBuilt = buildWrappedParcel(packaging, wrapStage, disposables);
      stageGroup.add(parcelBuilt.group);
    } else {
      // Unboxing: both parcel & customized item staged together
      parcelBuilt = buildWrappedParcel(packaging, 4, disposables);
      itemBuilt = buildGiftItemGroup(item, disposables);
      itemBuilt.group.position.y = 0.18;
      stageGroup.add(parcelBuilt.group, itemBuilt.group);
    }

    // Soft floating gold sparkle particles for reveal & magical mood
    const spCount = 28;
    const spPos = new Float32Array(spCount * 3);
    for (let i = 0; i < spCount; i++) {
      const a = (i / spCount) * Math.PI * 2;
      const r = 0.75 + Math.random() * 0.65;
      spPos[i * 3] = Math.cos(a) * r;
      spPos[i * 3 + 1] = 0.25 + Math.random() * 1.4;
      spPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    const sparkles = new THREE.Points(
      spGeo,
      new THREE.PointsMaterial({ color: '#f6d98c', size: 0.055, transparent: true, opacity: mode === 'unboxing' ? 0.85 : 0.45 })
    );
    stageGroup.add(sparkles);

    let dragging = false;
    let lastX = 0;
    let autoSpin = true;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      autoSpin = false;
      lastX = e.clientX;
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      targetYawRef.current += dx * 0.015;
    };
    const onUp = () => { dragging = false; };
    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const ro = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, 180);
      const h = Math.max(container.clientHeight, 180);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      if (autoSpin) targetYawRef.current += dt * 0.35;
      currentYawRef.current += (targetYawRef.current - currentYawRef.current) * Math.min(1, dt * 8);
      stageGroup.rotation.y = currentYawRef.current;

      if (itemBuilt?.spinner) {
        itemBuilt.spinner.rotation.y = elapsed * 0.9;
      }
      if (itemBuilt?.flame) {
        const s = 0.92 + Math.sin(elapsed * 9.5) * 0.12;
        itemBuilt.flame.scale.set(1, s, 1);
      }
      if (itemBuilt?.snow) {
        const attr = itemBuilt.snow.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < attr.count; i++) {
          let y = attr.getY(i) - dt * 0.18;
          if (y < 0.45) y = 1.24;
          attr.setY(i, y);
        }
        attr.needsUpdate = true;
      }

      if (mode === 'unboxing' && parcelBuilt && itemBuilt) {
        const st = unboxStepRef.current;
        const ribT = st === 'sealed' ? 0 : 1;
        const lidT = st === 'sealed' || st === 'untie' ? 0 : 1;
        const revealT = st === 'revealed' ? 1 : 0;

        if (st === 'revealed') {
          parcelBuilt.ribbonGroup.visible = false;
          parcelBuilt.group.visible = false;
          itemBuilt.group.visible = true;
          itemBuilt.group.position.y = 0.04 + Math.sin(elapsed * 2.1) * 0.03;
          itemBuilt.group.scale.lerp(new THREE.Vector3(1.06, 1.06, 1.06), Math.min(1, dt * 10));
          camera.position.lerp(new THREE.Vector3(0, compact ? 1.52 : 1.65, compact ? 3.25 : 3.5), Math.min(1, dt * 6));
          camera.lookAt(0, 0.68, 0);
        } else {
          parcelBuilt.ribbonGroup.position.y += (ribT * 1.4 - parcelBuilt.ribbonGroup.position.y) * Math.min(1, dt * 6);
          parcelBuilt.ribbonGroup.visible = st !== 'unwrap';
          parcelBuilt.lid.position.y += (0.84 + lidT * 1.15 - parcelBuilt.lid.position.y) * Math.min(1, dt * 6);
          parcelBuilt.lid.rotation.x += (-lidT * 0.85 - parcelBuilt.lid.rotation.x) * Math.min(1, dt * 6);
          parcelBuilt.group.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 8));
          parcelBuilt.group.visible = true;

          itemBuilt.group.position.y += ((revealT ? 0.05 : 0.12) - itemBuilt.group.position.y) * Math.min(1, dt * 6);
          itemBuilt.group.scale.lerp(new THREE.Vector3(0.01, 0.01, 0.01), Math.min(1, dt * 8));
          itemBuilt.group.visible = itemBuilt.group.scale.x > 0.05;
        }
      }

      sparkles.rotation.y = -elapsed * 0.2;
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      stageGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
      disposables.tex.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, [mode, item, packaging, wrapStage, compact]);

  return (
    <div className="space-y-1.5">
      <div
        data-testid="gift-3d-preview"
        className={`relative w-full ${heightClass} overflow-hidden rounded-xl border border-[#d4a359]/45 bg-[#211116]`}
        style={{ cursor: 'grab' }}
      >
        <div ref={mountRef} className="h-full w-full" />
        <div className="pointer-events-none absolute right-2 bottom-2 left-2 flex items-center justify-between text-[10px] text-[#f3e4c3]">
          <span className="rounded-full bg-[#1a0b0e]/85 border border-[#c99d5a]/35 px-2.5 py-0.5">
            Drag to rotate 360°
          </span>
          {label && (
            <span className="rounded-full bg-[#1a0b0e]/85 border border-[#c99d5a]/35 px-2.5 py-0.5 font-medium truncate max-w-[55%]">
              {label}
            </span>
          )}
        </div>
      </div>
      <div className="flex items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={() => { targetYawRef.current -= Math.PI / 4; }}
          className="evermore-btn-secondary flex h-7 items-center gap-1 rounded-md px-2 text-[10px]"
          aria-label="Rotate gift left"
        >
          <RotateCcw className="h-3 w-3" /> Left
        </button>
        <button
          type="button"
          onClick={() => { targetYawRef.current = 0.35; }}
          className="evermore-btn-secondary h-7 rounded-md px-2.5 text-[10px]"
        >
          Reset View
        </button>
        <button
          type="button"
          onClick={() => { targetYawRef.current += Math.PI / 4; }}
          className="evermore-btn-secondary flex h-7 items-center gap-1 rounded-md px-2 text-[10px]"
          aria-label="Rotate gift right"
        >
          Right <RotateCw className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
};

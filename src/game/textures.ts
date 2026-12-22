import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface TextureBundle {
  cobble: THREE.CanvasTexture;
  cobbleBump: THREE.CanvasTexture;
  snowBump: THREE.CanvasTexture;
  woodFloor: THREE.CanvasTexture;
  walnutDark: THREE.CanvasTexture;
  roofSlate: THREE.CanvasTexture;
  stoneWall: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  brickWall: THREE.CanvasTexture;
  pondIce: THREE.CanvasTexture;
  windowLit: THREE.CanvasTexture;
  windowArched: THREE.CanvasTexture;
  clockFace: THREE.CanvasTexture;
  awningRed: THREE.CanvasTexture;
  awningGreen: THREE.CanvasTexture;
  medallion: THREE.CanvasTexture;
  hearthRug: THREE.CanvasTexture;
  paperMap: THREE.CanvasTexture;
  softGlow: THREE.CanvasTexture;
  snowflakeSprite: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  cafeMenuBoard: THREE.CanvasTexture;
  cafeTileFloor: THREE.CanvasTexture;
  hearthPainting: THREE.CanvasTexture;
  workshopBoard: THREE.CanvasTexture;
  postStampChart: THREE.CanvasTexture;
  stationSign: THREE.CanvasTexture;
  stationBoard: THREE.CanvasTexture;
  squareSignLeft: THREE.CanvasTexture;
  squareSignRight: THREE.CanvasTexture;
  plaidFabric: THREE.CanvasTexture;
  doorMat: THREE.CanvasTexture;
  leatherBookCover: THREE.CanvasTexture;
  leatherBookSpine: THREE.CanvasTexture;
  parlorWindow: THREE.CanvasTexture;
  cloudSoft: THREE.CanvasTexture;
  shopSigns: Record<string, THREE.CanvasTexture>;
  dispose: () => void;
}

export function createTextureBundle(): TextureBundle {
  const rand = seededRand(20261225);

  // 1. Rich twilight cobblestone with warm bronze reflections & snowy dark mortar
  const [cobC, cobCtx] = makeCanvas(512, 512);
  const [cobBC, cobBCtx] = makeCanvas(512, 512);
  cobCtx.fillStyle = '#2d3340';
  cobCtx.fillRect(0, 0, 512, 512);
  cobBCtx.fillStyle = '#181818';
  cobBCtx.fillRect(0, 0, 512, 512);

  const cRows = 12;
  const rh = 512 / cRows;
  for (let r = 0; r < cRows; r++) {
    const cCols = 8;
    const cw = 512 / cCols;
    const offset = (r % 2 === 0 ? 0 : cw / 2) + (rand() - 0.5) * 6;
    for (let c = -1; c <= cCols + 1; c++) {
      const jitterW = (rand() - 0.5) * 5;
      const jitterH = (rand() - 0.5) * 3;
      const x = c * cw + offset + 4;
      const y = r * rh + 4;
      const w = cw - 8 + jitterW;
      const h = rh - 8 + jitterH;

      // Subtle mix of cool slate-grey, warm taupe, and plum-grey stones like the reference
      const tintPick = rand();
      const base = 74 + Math.floor(rand() * 34);
      let cr = base;
      let cg = base - 2;
      let cb = base + 8;
      if (tintPick > 0.65) {
        cr += 18;
        cg += 8;
        cb -= 4;
      } else if (tintPick < 0.25) {
        cr -= 8;
        cg -= 4;
        cb += 16;
      }

      const grad = cobCtx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, `rgb(${cr + 16}, ${cg + 14}, ${cb + 16})`);
      grad.addColorStop(0.55, `rgb(${cr}, ${cg}, ${cb})`);
      grad.addColorStop(1, `rgb(${cr - 18}, ${cg - 18}, ${cb - 14})`);
      cobCtx.fillStyle = grad;
      cobCtx.beginPath();
      cobCtx.roundRect(x, y, w, h, 9);
      cobCtx.fill();

      // Occasional snow dust tucked into top edges of stones
      if (rand() > 0.45) {
        cobCtx.strokeStyle = 'rgba(206, 222, 240, 0.36)';
        cobCtx.lineWidth = 2.6;
        cobCtx.beginPath();
        cobCtx.moveTo(x + 5, y + 2);
        cobCtx.lineTo(x + w - 5, y + 2);
        cobCtx.stroke();
      }

      const bv = 165 + Math.floor(rand() * 55);
      cobBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      cobBCtx.beginPath();
      cobBCtx.roundRect(x + 1, y + 1, w - 2, h - 2, 8);
      cobBCtx.fill();
    }
  }
  const cobble = finalizeTexture(cobC, 3, 3, true);
  const cobbleBump = finalizeTexture(cobBC, 3, 3, false);

  // 2. Sculpted snow grain bump map
  const [snC, snCtx] = makeCanvas(256, 256);
  snCtx.fillStyle = '#808080';
  snCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 65; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const rr = 14 + rand() * 34;
    const dg = snCtx.createRadialGradient(x, y, 1, x, y, rr);
    const v = 105 + Math.floor(rand() * 65);
    dg.addColorStop(0, `rgba(${v},${v},${v},0.35)`);
    dg.addColorStop(1, 'rgba(128,128,128,0)');
    snCtx.fillStyle = dg;
    snCtx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  for (let i = 0; i < 1600; i++) {
    const v = 110 + Math.floor(rand() * 75);
    snCtx.fillStyle = `rgb(${v},${v},${v})`;
    snCtx.fillRect(rand() * 256, rand() * 256, 1.5, 1.5);
  }
  const snowBump = finalizeTexture(snC, 6, 6, false);

  // 3. Dark slate scalloped roof shingles
  const [rfC, rfCtx] = makeCanvas(256, 256);
  rfCtx.fillStyle = '#1d222d';
  rfCtx.fillRect(0, 0, 256, 256);
  const shRows = 10;
  const shH = 256 / shRows;
  for (let r = 0; r < shRows; r++) {
    const shCols = 8;
    const shW = 256 / shCols;
    const off = r % 2 === 0 ? 0 : shW / 2;
    for (let c = -1; c <= shCols; c++) {
      const shade = 40 + Math.floor(rand() * 24);
      rfCtx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 16})`;
      rfCtx.beginPath();
      rfCtx.roundRect(c * shW + off + 1, r * shH, shW - 2, shH + 2, [0, 0, 7, 7]);
      rfCtx.fill();
      rfCtx.strokeStyle = 'rgba(12, 16, 24, 0.7)';
      rfCtx.lineWidth = 1.5;
      rfCtx.stroke();
      // Subtle frost rim along bottom edge
      if (rand() > 0.62) {
        rfCtx.fillStyle = 'rgba(188, 206, 232, 0.22)';
        rfCtx.fillRect(c * shW + off + 4, r * shH + shH - 3, shW - 8, 2);
      }
    }
  }
  const roofSlate = finalizeTexture(rfC, 2, 2, true);

  // 4. Dressed Victorian Alpine stone masonry (viaduct arches, Clock Tower, plinths)
  const [stC, stCtx] = makeCanvas(256, 256);
  const [stBC, stBCtx] = makeCanvas(256, 256);
  stCtx.fillStyle = '#332e2c';
  stCtx.fillRect(0, 0, 256, 256);
  stBCtx.fillStyle = '#202020';
  stBCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    const y = r * 32;
    let x = r % 2 === 0 ? 0 : -24;
    while (x < 256) {
      const w = 38 + Math.floor(rand() * 28);
      const base = 98 + Math.floor(rand() * 32);
      stCtx.fillStyle = `rgb(${base + 12}, ${base + 2}, ${base - 8})`;
      stCtx.beginPath();
      stCtx.roundRect(x + 2, y + 2, w - 4, 28, 3);
      stCtx.fill();
      stCtx.fillStyle = 'rgba(255, 236, 210, 0.1)';
      stCtx.fillRect(x + 3, y + 3, w - 6, 4);

      const bv = 155 + Math.floor(rand() * 65);
      stBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      stBCtx.beginPath();
      stBCtx.roundRect(x + 2, y + 2, w - 4, 28, 3);
      stBCtx.fill();
      x += w;
    }
  }
  const stoneWall = finalizeTexture(stC, 2, 2, true);
  const stoneBump = finalizeTexture(stBC, 2, 2, false);

  // 5. Warm aged Victorian brick wall
  const [brC, brCtx] = makeCanvas(256, 256);
  brCtx.fillStyle = '#5c4b42';
  brCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 16; r++) {
    const y = r * 16;
    const off = r % 2 === 0 ? 0 : 16;
    for (let c = -1; c < 9; c++) {
      const v = rand();
      brCtx.fillStyle = v > 0.65 ? '#7c362c' : v > 0.3 ? '#6c2e26' : '#582722';
      brCtx.fillRect(c * 32 + off + 1, y + 1, 30, 14);
    }
  }
  const brickWall = finalizeTexture(brC, 2, 2, true);

  // 6. Warm wooden interior floorboards
  const [wdC, wdCtx] = makeCanvas(256, 256);
  wdCtx.fillStyle = '#4a2e20';
  wdCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    const y = i * 32;
    wdCtx.fillStyle = i % 2 === 0 ? '#5c3926' : '#4a2d1e';
    wdCtx.fillRect(0, y + 1, 256, 30);
    wdCtx.strokeStyle = 'rgba(20,10,6,0.55)';
    wdCtx.beginPath();
    wdCtx.moveTo(0, y);
    wdCtx.lineTo(256, y);
    wdCtx.stroke();
    for (let g = 0; g < 6; g++) {
      wdCtx.fillStyle = 'rgba(255,215,170,0.06)';
      wdCtx.fillRect(0, y + 4 + g * 4, 256, 1.5);
    }
  }
  const woodFloor = finalizeTexture(wdC, 2, 2, true);

  // 7. Rich polished antique dark walnut (snow globe base & parlor table)
  const [walC, walCtx] = makeCanvas(512, 256);
  const walG = walCtx.createLinearGradient(0, 0, 0, 256);
  walG.addColorStop(0, '#44261c');
  walG.addColorStop(0.5, '#331a12');
  walG.addColorStop(1, '#24120c');
  walCtx.fillStyle = walG;
  walCtx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 72; i++) {
    const y = (i / 72) * 256;
    walCtx.strokeStyle = i % 3 === 0 ? 'rgba(98, 56, 36, 0.38)' : 'rgba(18, 9, 6, 0.42)';
    walCtx.lineWidth = 1.5 + (i % 3);
    walCtx.beginPath();
    walCtx.moveTo(0, y);
    walCtx.bezierCurveTo(170, y + Math.sin(i * 0.6) * 5, 340, y - Math.cos(i * 0.5) * 5, 512, y);
    walCtx.stroke();
  }
  const walnutDark = finalizeTexture(walC, 2, 1, true);

  // 8. Deep twilight frosted pond ice with crystalline veins
  const [iceC, iceCtx] = makeCanvas(256, 256);
  const ig = iceCtx.createRadialGradient(128, 128, 12, 128, 128, 148);
  ig.addColorStop(0, '#80a8d4');
  ig.addColorStop(0.55, '#4c73a4');
  ig.addColorStop(1, '#2b476e');
  iceCtx.fillStyle = ig;
  iceCtx.fillRect(0, 0, 256, 256);
  // Subtle frost rings & skate scratches
  iceCtx.strokeStyle = 'rgba(220, 236, 252, 0.28)';
  for (let i = 0; i < 18; i++) {
    iceCtx.lineWidth = 0.8 + rand() * 1.4;
    iceCtx.beginPath();
    const sx = rand() * 256;
    const sy = rand() * 256;
    iceCtx.arc(sx, sy, 12 + rand() * 34, rand() * Math.PI, rand() * Math.PI + 1.4);
    iceCtx.stroke();
  }
  // Soft warm gold sheen reflecting gazebo/square lanterns
  const wgIce = iceCtx.createRadialGradient(168, 72, 4, 168, 72, 85);
  wgIce.addColorStop(0, 'rgba(255, 206, 120, 0.34)');
  wgIce.addColorStop(1, 'rgba(255, 206, 120, 0)');
  iceCtx.fillStyle = wgIce;
  iceCtx.fillRect(0, 0, 256, 256);
  const pondIce = finalizeTexture(iceC, 1, 1, true);

  // 9. Richly glowing Victorian mullioned window (warm candlelit amber interior!)
  const [winC, winCtx] = makeCanvas(128, 192);
  const wg = winCtx.createLinearGradient(0, 0, 0, 192);
  wg.addColorStop(0, '#fff2be');
  wg.addColorStop(0.35, '#ffca6b');
  wg.addColorStop(0.75, '#e89032');
  wg.addColorStop(1, '#b5561c');
  winCtx.fillStyle = wg;
  winCtx.fillRect(0, 0, 128, 192);
  // Soft cozy curtain drape silhouettes on sides
  winCtx.fillStyle = 'rgba(92, 34, 18, 0.48)';
  winCtx.beginPath();
  winCtx.moveTo(0, 0);
  winCtx.lineTo(34, 0);
  winCtx.quadraticCurveTo(18, 95, 28, 192);
  winCtx.lineTo(0, 192);
  winCtx.fill();
  winCtx.beginPath();
  winCtx.moveTo(128, 0);
  winCtx.lineTo(94, 0);
  winCtx.quadraticCurveTo(110, 95, 100, 192);
  winCtx.lineTo(128, 192);
  winCtx.fill();
  // Dark wood frame & leaded mullions
  winCtx.fillStyle = '#2d1a14';
  winCtx.fillRect(0, 0, 128, 10);
  winCtx.fillRect(0, 182, 128, 10);
  winCtx.fillRect(0, 0, 10, 192);
  winCtx.fillRect(118, 0, 10, 192);
  winCtx.fillRect(61, 0, 6, 192);
  winCtx.fillRect(0, 62, 128, 6);
  winCtx.fillRect(0, 124, 128, 6);
  const windowLit = finalizeTexture(winC, 1, 1, true);

  // 10. Gothic arched glowing window (for Clock Tower, Station, Hearth)
  const [waC, waCtx] = makeCanvas(128, 192);
  waCtx.fillStyle = '#2a1b16';
  waCtx.fillRect(0, 0, 128, 192);
  waCtx.save();
  waCtx.beginPath();
  waCtx.moveTo(12, 184);
  waCtx.lineTo(12, 74);
  waCtx.arc(64, 74, 52, Math.PI, 0, false);
  waCtx.lineTo(116, 184);
  waCtx.closePath();
  waCtx.clip();
  const wag = waCtx.createRadialGradient(64, 108, 10, 64, 108, 92);
  wag.addColorStop(0, '#fff5cc');
  wag.addColorStop(0.55, '#f6b34e');
  wag.addColorStop(1, '#c46a22');
  waCtx.fillStyle = wag;
  waCtx.fillRect(0, 0, 128, 192);
  waCtx.fillStyle = '#2d1a14';
  waCtx.fillRect(61, 20, 6, 170);
  waCtx.fillRect(10, 82, 108, 6);
  waCtx.fillRect(10, 134, 108, 6);
  waCtx.restore();
  waCtx.strokeStyle = '#6c5138';
  waCtx.lineWidth = 5;
  waCtx.beginPath();
  waCtx.moveTo(12, 184);
  waCtx.lineTo(12, 74);
  waCtx.arc(64, 74, 52, Math.PI, 0, false);
  waCtx.lineTo(116, 184);
  waCtx.stroke();
  const windowArched = finalizeTexture(waC, 1, 1, true);

  // 11. Clock Tower glowing Roman numeral clock face
  const [clkC, clkCtx] = makeCanvas(256, 256);
  clkCtx.fillStyle = '#2a1f1a';
  clkCtx.fillRect(0, 0, 256, 256);
  const cg = clkCtx.createRadialGradient(128, 128, 8, 128, 128, 118);
  cg.addColorStop(0, '#fff6d6');
  cg.addColorStop(0.76, '#f2c872');
  cg.addColorStop(1, '#a9742c');
  clkCtx.beginPath();
  clkCtx.arc(128, 128, 114, 0, Math.PI * 2);
  clkCtx.fillStyle = cg;
  clkCtx.fill();
  clkCtx.lineWidth = 10;
  clkCtx.strokeStyle = '#5c4020';
  clkCtx.stroke();
  clkCtx.lineWidth = 3;
  clkCtx.strokeStyle = '#3b2816';
  clkCtx.beginPath();
  clkCtx.arc(128, 128, 98, 0, Math.PI * 2);
  clkCtx.stroke();
  clkCtx.fillStyle = '#211612';
  clkCtx.font = 'bold 24px Georgia, serif';
  clkCtx.textAlign = 'center';
  clkCtx.textBaseline = 'middle';
  const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  numerals.forEach((n, idx) => {
    const a = (idx / 12) * Math.PI * 2 - Math.PI / 2;
    clkCtx.fillText(n, 128 + Math.cos(a) * 80, 128 + Math.sin(a) * 80);
  });
  clkCtx.strokeStyle = '#18100d';
  clkCtx.lineCap = 'round';
  clkCtx.lineWidth = 9;
  clkCtx.beginPath();
  clkCtx.moveTo(128, 128);
  clkCtx.lineTo(128 - 14, 74);
  clkCtx.stroke();
  clkCtx.lineWidth = 5;
  clkCtx.beginPath();
  clkCtx.moveTo(128, 128);
  clkCtx.lineTo(128 - 22, 46);
  clkCtx.stroke();
  clkCtx.fillStyle = '#4a3219';
  clkCtx.beginPath();
  clkCtx.arc(128, 128, 9, 0, Math.PI * 2);
  clkCtx.fill();
  const clockFace = finalizeTexture(clkC, 1, 1, true);

  // 12. Striped scalloped festive awnings (rich burgundy/cream & pine/cream)
  const makeAwning = (stripe: string) => {
    const [c, ctx] = makeCanvas(128, 128);
    ctx.fillStyle = '#f2e6d0';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = stripe;
    for (let x = 0; x < 128; x += 32) {
      ctx.fillRect(x, 0, 16, 128);
    }
    // subtle fabric fold shading
    const sh = ctx.createLinearGradient(0, 0, 0, 128);
    sh.addColorStop(0, 'rgba(0,0,0,0.22)');
    sh.addColorStop(0.7, 'rgba(0,0,0,0)');
    sh.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = sh;
    ctx.fillRect(0, 0, 128, 128);
    return finalizeTexture(c, 2, 1, true);
  };
  const awningRed = makeAwning('#821f2b');
  const awningGreen = makeAwning('#1a4a3c');

  // 13. Front snowflake medallion crest on snow globe base (rich gold relief!)
  const [medC, medCtx] = makeCanvas(256, 256);
  const mg = medCtx.createRadialGradient(128, 128, 8, 128, 128, 126);
  mg.addColorStop(0, '#5a1924');
  mg.addColorStop(0.72, '#3d111a');
  mg.addColorStop(0.82, '#e8c277');
  mg.addColorStop(0.92, '#a77631');
  mg.addColorStop(1, '#583b18');
  medCtx.fillStyle = mg;
  medCtx.fillRect(0, 0, 256, 256);
  medCtx.strokeStyle = '#f2d089';
  medCtx.lineWidth = 7;
  medCtx.beginPath();
  medCtx.arc(128, 128, 99, 0, Math.PI * 2);
  medCtx.stroke();
  medCtx.save();
  medCtx.translate(128, 128);
  medCtx.strokeStyle = '#ffe09b';
  medCtx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    medCtx.save();
    medCtx.rotate((i * Math.PI) / 4);
    medCtx.lineWidth = 7.5;
    medCtx.beginPath();
    medCtx.moveTo(0, 0);
    medCtx.lineTo(0, -78);
    medCtx.stroke();
    medCtx.lineWidth = 4.5;
    medCtx.beginPath();
    medCtx.moveTo(0, -48);
    medCtx.lineTo(-18, -64);
    medCtx.moveTo(0, -48);
    medCtx.lineTo(18, -64);
    medCtx.moveTo(0, -26);
    medCtx.lineTo(-13, -38);
    medCtx.moveTo(0, -26);
    medCtx.lineTo(13, -38);
    medCtx.stroke();
    medCtx.fillStyle = '#fff0c4';
    medCtx.beginPath();
    medCtx.arc(0, -78, 4.5, 0, Math.PI * 2);
    medCtx.fill();
    medCtx.restore();
  }
  medCtx.restore();
  const medallion = finalizeTexture(medC, 1, 1, true);

  // 14. Woven Victorian burgundy Hearth rug
  const [rugC, rugCtx] = makeCanvas(256, 256);
  rugCtx.fillStyle = '#5a1622';
  rugCtx.fillRect(0, 0, 256, 256);
  rugCtx.strokeStyle = '#c99d5a';
  rugCtx.lineWidth = 10;
  rugCtx.strokeRect(18, 18, 220, 220);
  rugCtx.strokeStyle = '#e7d5b2';
  rugCtx.lineWidth = 3;
  rugCtx.strokeRect(32, 32, 192, 192);
  rugCtx.strokeStyle = '#183b32';
  rugCtx.lineWidth = 14;
  rugCtx.strokeRect(48, 48, 160, 160);
  rugCtx.fillStyle = '#792634';
  rugCtx.beginPath();
  rugCtx.ellipse(128, 128, 52, 42, 0, 0, Math.PI * 2);
  rugCtx.fill();
  const hearthRug = finalizeTexture(rugC, 1, 1, true);

  // 15. Hand-drawn Victorian cartographic "Evermore Village Guide" held in FPP & TPP hands
  const [mpC, mpCtx] = makeCanvas(1024, 768);
  const pg = mpCtx.createRadialGradient(512, 384, 80, 512, 384, 620);
  pg.addColorStop(0, '#faf0dc');
  pg.addColorStop(0.7, '#efe0c2');
  pg.addColorStop(1, '#d8c096');
  mpCtx.fillStyle = pg;
  mpCtx.fillRect(0, 0, 1024, 768);
  // Subtle parchment grain
  for (let i = 0; i < 420; i++) {
    const rx = (i * 197) % 1024;
    const ry = (i * 353) % 768;
    mpCtx.fillStyle = i % 2 === 0 ? 'rgba(120,82,42,0.045)' : 'rgba(255,250,238,0.08)';
    mpCtx.fillRect(rx, ry, 18 + (i % 24), 2);
  }
  // Double Victorian decorative border + flourishes
  mpCtx.strokeStyle = '#681d2a';
  mpCtx.lineWidth = 8;
  mpCtx.strokeRect(22, 22, 980, 724);
  mpCtx.strokeStyle = '#a77a45';
  mpCtx.lineWidth = 3;
  mpCtx.strokeRect(36, 36, 952, 696);
  // Center fold crease shadow
  const foldG = mpCtx.createLinearGradient(492, 0, 532, 0);
  foldG.addColorStop(0, 'rgba(60,40,20,0)');
  foldG.addColorStop(0.5, 'rgba(60,40,20,0.16)');
  foldG.addColorStop(1, 'rgba(60,40,20,0)');
  mpCtx.fillStyle = foldG;
  mpCtx.fillRect(492, 22, 40, 724);
  // Title ribbon
  mpCtx.fillStyle = '#681d2a';
  mpCtx.fillRect(292, 48, 440, 56);
  mpCtx.strokeStyle = '#d9b166';
  mpCtx.lineWidth = 3;
  mpCtx.strokeRect(296, 52, 432, 48);
  mpCtx.fillStyle = '#faf0dc';
  mpCtx.font = 'bold 28px Georgia, serif';
  mpCtx.textAlign = 'center';
  mpCtx.textBaseline = 'middle';
  mpCtx.fillText('EVERMORE VILLAGE GUIDE', 512, 76);
  // Coordinate mapper matching real Evermore worldData.ts (-34..34 -> map canvas)
  const mapX = (wx: number) => 512 + wx * 9.8;
  const mapZ = (wz: number) => 410 + wz * 8.1;
  // Snow globe outer ring & Alpine Express dashed loop
  mpCtx.strokeStyle = 'rgba(24,59,50,0.35)';
  mpCtx.lineWidth = 4;
  mpCtx.beginPath();
  mpCtx.arc(512, 410, 310, 0, Math.PI * 2);
  mpCtx.stroke();
  mpCtx.save();
  mpCtx.setLineDash([12, 8]);
  mpCtx.strokeStyle = '#7a222f';
  mpCtx.lineWidth = 5;
  mpCtx.beginPath();
  mpCtx.ellipse(mapX(0), mapZ(-1), 285, 225, 0, 0, Math.PI * 2);
  mpCtx.stroke();
  mpCtx.restore();
  // Cobble plaza roads
  mpCtx.fillStyle = '#dfd0b4';
  mpCtx.beginPath();
  mpCtx.arc(mapX(0), mapZ(0), 102, 0, Math.PI * 2);
  mpCtx.fill();
  mpCtx.strokeStyle = '#9c7c56';
  mpCtx.lineWidth = 3;
  mpCtx.stroke();
  // Frostbell Pond at (11.2, 13.6)
  mpCtx.fillStyle = '#89acc8';
  mpCtx.beginPath();
  mpCtx.ellipse(mapX(11.2), mapZ(13.6), 62, 40, 0, 0, Math.PI * 2);
  mpCtx.fill();
  mpCtx.strokeStyle = '#4f6d86';
  mpCtx.lineWidth = 3;
  mpCtx.stroke();
  mpCtx.fillStyle = '#2c465c';
  mpCtx.font = 'italic 16px Georgia, serif';
  mpCtx.fillText('Frostbell Pond', mapX(11.2), mapZ(13.6) + 5);
  // Real landmark pins matching worldData.ts coordinates!
  const pins: Array<[number, number, string, string]> = [
    [0, 0, 'Grand Tree', '#183b32'],
    [-12.5, 3.0, 'Sugarplum Café', '#681d2a'],
    [-10.8, 15.0, 'The Hearth', '#8c3b20'],
    [-10.2, -10.0, 'Post Office', '#263850'],
    [1.4, -14.0, 'Workshop', '#681d2a'],
    [22.5, -9.0, 'Central Station', '#3b241d'],
    [10.6, -2.0, 'Radio Parlour', '#681d2a'],
    [10.8, 6.8, 'Dance Hall', '#183b32'],
    [-2.2, -10.8, 'Conservatory', '#1f5143'],
    [-3.2, 16.5, 'Snowman Garden', '#355a7d'],
    [2.4, 15.6, 'Photo Atelier', '#5e2f38'],
    [-5.8, 7.4, 'Gift Shop', '#8a2335'],
  ];
  for (const [wx, wz, label, col] of pins) {
    const px = mapX(wx);
    const py = mapZ(wz);
    mpCtx.fillStyle = col;
    mpCtx.beginPath();
    mpCtx.arc(px, py, 10, 0, Math.PI * 2);
    mpCtx.fill();
    mpCtx.strokeStyle = '#faf0dc';
    mpCtx.lineWidth = 3;
    mpCtx.stroke();
    mpCtx.fillStyle = '#2b1b15';
    mpCtx.font = 'bold 16px Georgia, serif';
    mpCtx.fillText(label, px, py - 18);
  }
  // Ornate compass rose (bottom-left)
  const cx = 128;
  const cy = 635;
  mpCtx.strokeStyle = '#681d2a';
  mpCtx.lineWidth = 3;
  mpCtx.beginPath();
  mpCtx.arc(cx, cy, 44, 0, Math.PI * 2);
  mpCtx.stroke();
  mpCtx.fillStyle = '#681d2a';
  mpCtx.beginPath();
  mpCtx.moveTo(cx, cy - 54);
  mpCtx.lineTo(cx + 12, cy);
  mpCtx.lineTo(cx, cy + 54);
  mpCtx.lineTo(cx - 12, cy);
  mpCtx.closePath();
  mpCtx.fill();
  mpCtx.fillStyle = '#a77a45';
  mpCtx.beginPath();
  mpCtx.moveTo(cx - 52, cy);
  mpCtx.lineTo(cx, cy - 11);
  mpCtx.lineTo(cx + 52, cy);
  mpCtx.lineTo(cx, cy + 11);
  mpCtx.closePath();
  mpCtx.fill();
  mpCtx.fillStyle = '#2b1b15';
  mpCtx.font = 'bold 20px Georgia, serif';
  mpCtx.fillText('N', cx, cy - 68);
  // Miniature legend (bottom-right)
  mpCtx.fillStyle = 'rgba(250,240,220,0.88)';
  mpCtx.fillRect(745, 588, 224, 120);
  mpCtx.strokeStyle = '#a77a45';
  mpCtx.lineWidth = 2;
  mpCtx.strokeRect(745, 588, 224, 120);
  mpCtx.textAlign = 'left';
  mpCtx.font = 'bold 16px Georgia, serif';
  mpCtx.fillStyle = '#681d2a';
  mpCtx.fillText('LEGEND', 762, 614);
  mpCtx.font = '15px Georgia, serif';
  mpCtx.fillStyle = '#2b1b15';
  mpCtx.fillText('● Shops & Attractions', 762, 642);
  mpCtx.fillText('● Landmarks & Parks', 762, 668);
  mpCtx.fillStyle = '#7a222f';
  mpCtx.fillText('--- Alpine Express', 762, 692);
  const paperMap = finalizeTexture(mpC, 1, 1, true);

  // 16. Soft warm amber halo glow / bokeh sprite
  const [glC, glCtx] = makeCanvas(128, 128);
  const gg = glCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gg.addColorStop(0, 'rgba(255,248,220,1)');
  gg.addColorStop(0.18, 'rgba(255,212,126,0.88)');
  gg.addColorStop(0.5, 'rgba(242,158,64,0.34)');
  gg.addColorStop(1, 'rgba(242,158,64,0)');
  glCtx.fillStyle = gg;
  glCtx.fillRect(0, 0, 128, 128);
  const softGlow = finalizeTexture(glC, 1, 1, true);

  // 17. Crisp delicate snowflake sprite
  const [sfC, sfCtx] = makeCanvas(48, 48);
  const sfg = sfCtx.createRadialGradient(24, 24, 1, 24, 24, 22);
  sfg.addColorStop(0, 'rgba(255,255,255,1)');
  sfg.addColorStop(0.35, 'rgba(232,242,255,0.85)');
  sfg.addColorStop(1, 'rgba(220,234,252,0)');
  sfCtx.fillStyle = sfg;
  sfCtx.fillRect(0, 0, 48, 48);
  const snowflakeSprite = finalizeTexture(sfC, 1, 1, true);

  // 18. Soft radial contact shadow
  const [csC, csCtx] = makeCanvas(64, 64);
  const csg = csCtx.createRadialGradient(32, 32, 4, 32, 32, 31);
  csg.addColorStop(0, 'rgba(8,12,24,0.58)');
  csg.addColorStop(0.65, 'rgba(8,12,24,0.22)');
  csg.addColorStop(1, 'rgba(8,12,24,0)');
  csCtx.fillStyle = csg;
  csCtx.fillRect(0, 0, 64, 64);
  const contactShadow = finalizeTexture(csC, 1, 1, true);

  // 19. Sugarplum Café hand-lettered chalkboard menu
  const [cmC, cmCtx] = makeCanvas(512, 320);
  cmCtx.fillStyle = '#1f2b27';
  cmCtx.fillRect(0, 0, 512, 320);
  cmCtx.strokeStyle = '#c99d5a';
  cmCtx.lineWidth = 6;
  cmCtx.strokeRect(14, 14, 484, 292);
  cmCtx.strokeStyle = 'rgba(232, 196, 122, 0.45)';
  cmCtx.lineWidth = 2;
  cmCtx.strokeRect(24, 24, 464, 272);
  cmCtx.fillStyle = '#f5e6c8';
  cmCtx.font = 'bold 34px Georgia, serif';
  cmCtx.textAlign = 'center';
  cmCtx.fillText('SUGARPLUM CAFÉ', 256, 66);
  cmCtx.fillStyle = '#d8b46c';
  cmCtx.font = 'italic 16px Georgia, serif';
  cmCtx.fillText('— Winter Specials —', 256, 94);
  cmCtx.textAlign = 'left';
  cmCtx.fillStyle = '#efe5d2';
  cmCtx.font = '20px Georgia, serif';
  const menuLines = [
    ['Peppermint Cocoa', '4 SF'],
    ['Spiced Cinnamon Latte', '4 SF'],
    ['Snowfall White Mocha', '5 SF'],
    ['Iced Alpine Chocolate', '4 SF'],
    ['Yule Log Slice', '5 SF'],
    ['Warm Cinnamon Roll', '4 SF'],
  ];
  menuLines.forEach(([label, price], i) => {
    const yy = 134 + i * 28;
    cmCtx.fillText(label, 52, yy);
    cmCtx.fillStyle = '#e8c277';
    cmCtx.textAlign = 'right';
    cmCtx.fillText(price, 460, yy);
    cmCtx.textAlign = 'left';
    cmCtx.fillStyle = '#efe5d2';
  });
  const cafeMenuBoard = finalizeTexture(cmC, 1, 1, true);

  // 20. Victorian cream & dusty-burgundy café floor tile inlay
  const [ctC, ctCtx] = makeCanvas(256, 256);
  const ts = 64;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      ctCtx.fillStyle = (x + y) % 2 === 0 ? '#e6dac4' : '#73353e';
      ctCtx.fillRect(x * ts, y * ts, ts, ts);
      ctCtx.strokeStyle = 'rgba(56, 32, 24, 0.25)';
      ctCtx.lineWidth = 2;
      ctCtx.strokeRect(x * ts, y * ts, ts, ts);
    }
  }
  const cafeTileFloor = finalizeTexture(ctC, 3, 2, true);

  // 21. Hearth framed Alpine twilight oil painting
  const [hpC, hpCtx] = makeCanvas(384, 240);
  const skyG = hpCtx.createLinearGradient(0, 0, 0, 175);
  skyG.addColorStop(0, '#162544');
  skyG.addColorStop(0.55, '#3b4e78');
  skyG.addColorStop(1, '#d6a47c');
  hpCtx.fillStyle = skyG;
  hpCtx.fillRect(0, 0, 384, 240);
  // Moon & stars
  hpCtx.fillStyle = '#fff3cf';
  hpCtx.beginPath();
  hpCtx.arc(305, 54, 18, 0, Math.PI * 2);
  hpCtx.fill();
  for (let i = 0; i < 24; i++) {
    hpCtx.fillStyle = 'rgba(255, 248, 224, 0.8)';
    hpCtx.fillRect((i * 47) % 370, (i * 29) % 90, 2, 2);
  }
  // Distant peaks
  hpCtx.fillStyle = '#2d3b5c';
  hpCtx.beginPath();
  hpCtx.moveTo(0, 165);
  hpCtx.lineTo(75, 92);
  hpCtx.lineTo(148, 138);
  hpCtx.lineTo(222, 68);
  hpCtx.lineTo(310, 142);
  hpCtx.lineTo(384, 108);
  hpCtx.lineTo(384, 240);
  hpCtx.lineTo(0, 240);
  hpCtx.closePath();
  hpCtx.fill();
  // Snow caps
  hpCtx.fillStyle = '#d4e2f2';
  hpCtx.beginPath();
  hpCtx.moveTo(222, 68);
  hpCtx.lineTo(192, 106);
  hpCtx.lineTo(220, 96);
  hpCtx.lineTo(250, 109);
  hpCtx.closePath();
  hpCtx.fill();
  // Rolling snow hill & cozy glowing cabin
  hpCtx.fillStyle = '#c8d6e8';
  hpCtx.beginPath();
  hpCtx.moveTo(0, 178);
  hpCtx.quadraticCurveTo(192, 142, 384, 182);
  hpCtx.lineTo(384, 240);
  hpCtx.lineTo(0, 240);
  hpCtx.closePath();
  hpCtx.fill();
  hpCtx.fillStyle = '#5c3424';
  hpCtx.fillRect(156, 152, 54, 34);
  hpCtx.fillStyle = '#2d3744';
  hpCtx.beginPath();
  hpCtx.moveTo(146, 154);
  hpCtx.lineTo(183, 128);
  hpCtx.lineTo(220, 154);
  hpCtx.closePath();
  hpCtx.fill();
  hpCtx.fillStyle = '#ffcb6b';
  hpCtx.fillRect(168, 162, 12, 14);
  hpCtx.fillRect(188, 162, 12, 14);
  // Dark pines
  [36, 70, 104, 276, 316, 352].forEach((px, idx) => {
    hpCtx.fillStyle = '#18332a';
    hpCtx.beginPath();
    hpCtx.moveTo(px, 128 + (idx % 2) * 12);
    hpCtx.lineTo(px - 18, 198);
    hpCtx.lineTo(px + 18, 198);
    hpCtx.closePath();
    hpCtx.fill();
  });
  const hearthPainting = finalizeTexture(hpC, 1, 1, true);

  // 22. Santa's Workshop Toymaker List chalkboard
  const [wbC, wbCtx] = makeCanvas(448, 256);
  wbCtx.fillStyle = '#1b382d';
  wbCtx.fillRect(0, 0, 448, 256);
  wbCtx.strokeStyle = '#c99d5a';
  wbCtx.lineWidth = 6;
  wbCtx.strokeRect(12, 12, 424, 232);
  wbCtx.fillStyle = '#f5e8cc';
  wbCtx.font = 'bold 28px Georgia, serif';
  wbCtx.textAlign = 'center';
  wbCtx.fillText("TOYMAKER'S LIST", 224, 56);
  wbCtx.font = '18px Georgia, serif';
  wbCtx.textAlign = 'left';
  ['✓ Painted Wooden Trains — 12', '✓ Plush Scarf Teddy Bears — 9', '✓ Starlight Music Boxes — 7', '✓ Pocket Snow Globes — 14', '★ Wrap Ribbons & Wax Seals!'].forEach((t, i) => {
    wbCtx.fillStyle = i === 4 ? '#f2cb72' : '#ebe0c9';
    wbCtx.fillText(t, 44, 102 + i * 30);
  });
  const workshopBoard = finalizeTexture(wbC, 1, 1, true);

  // 23. Post Office framed vintage stamp chart
  const [psC, psCtx] = makeCanvas(320, 224);
  psCtx.fillStyle = '#efe3c8';
  psCtx.fillRect(0, 0, 320, 224);
  psCtx.strokeStyle = '#6b222e';
  psCtx.lineWidth = 5;
  psCtx.strokeRect(10, 10, 300, 204);
  psCtx.fillStyle = '#3a221c';
  psCtx.font = 'bold 18px Georgia, serif';
  psCtx.textAlign = 'center';
  psCtx.fillText('EVERMORE ROYAL POST', 160, 38);
  const stCols = ['#681d2a', '#183b32', '#263850', '#9b6b2b'];
  for (let i = 0; i < 4; i++) {
    const sx = 34 + i * 66;
    psCtx.fillStyle = stCols[i];
    psCtx.fillRect(sx, 62, 52, 66);
    psCtx.strokeStyle = '#faf3e4';
    psCtx.lineWidth = 3;
    psCtx.strokeRect(sx + 4, 66, 44, 58);
    psCtx.fillStyle = '#f5e8cc';
    psCtx.font = 'bold 16px Georgia, serif';
    psCtx.fillText('✦', sx + 26, 100);
  }
  psCtx.fillStyle = '#5c3b2c';
  psCtx.font = 'italic 14px Georgia, serif';
  psCtx.fillText('Express Dispatch · Sealed with Wax', 160, 168);
  psCtx.fillText('Est. 1894 — Grand Christmas Square', 160, 192);
  const postStampChart = finalizeTexture(psC, 1, 1, true);

  // 24. Central Station enameled burgundy-and-gold signboard
  const [ssC, ssCtx] = makeCanvas(512, 128);
  ssCtx.fillStyle = '#5a1622';
  ssCtx.fillRect(0, 0, 512, 128);
  ssCtx.strokeStyle = '#d9b164';
  ssCtx.lineWidth = 8;
  ssCtx.strokeRect(8, 8, 496, 112);
  ssCtx.fillStyle = '#f7ecd6';
  ssCtx.font = 'bold 42px Georgia, serif';
  ssCtx.textAlign = 'center';
  ssCtx.fillText('CENTRAL STATION', 256, 68);
  ssCtx.fillStyle = '#e8c47a';
  ssCtx.font = 'italic 18px Georgia, serif';
  ssCtx.fillText('ALPINE EXPRESS · EST. 1894', 256, 100);
  const stationSign = finalizeTexture(ssC, 1, 1, true);

  // 25. Vintage railway departure timetable board
  const [sbC, sbCtx] = makeCanvas(320, 224);
  sbCtx.fillStyle = '#181e27';
  sbCtx.fillRect(0, 0, 320, 224);
  sbCtx.strokeStyle = '#c99d5a';
  sbCtx.lineWidth = 6;
  sbCtx.strokeRect(8, 8, 304, 208);
  sbCtx.fillStyle = '#e8c47a';
  sbCtx.font = 'bold 20px Georgia, serif';
  sbCtx.textAlign = 'center';
  sbCtx.fillText('DEPARTURES', 160, 38);
  sbCtx.font = '16px Georgia, serif';
  sbCtx.textAlign = 'left';
  [['Central Station', 'LOOP'], ['Frostbell Halt', 'NEXT'], ['Whispering Pines', '14s'], ['Clocktower Viaduct', '28s']].forEach(([n, t], i) => {
    sbCtx.fillStyle = '#f2e8d4';
    sbCtx.fillText(n, 24, 80 + i * 34);
    sbCtx.fillStyle = i === 1 ? '#ffd068' : '#b8c8dc';
    sbCtx.textAlign = 'right';
    sbCtx.fillText(t, 294, 80 + i * 34);
    sbCtx.textAlign = 'left';
  });
  const stationBoard = finalizeTexture(sbC, 1, 1, true);

  // 26. Hand-painted village direction signboards
  const makeDirSign = (text: string) => {
    const [c, ctx] = makeCanvas(320, 64);
    ctx.fillStyle = '#efe2c8';
    ctx.fillRect(0, 0, 320, 64);
    ctx.strokeStyle = '#5c3824';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, 314, 58);
    ctx.fillStyle = '#331c16';
    ctx.font = 'bold 22px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 160, 33);
    return finalizeTexture(c, 1, 1, true);
  };
  const squareSignLeft = makeDirSign('← Café · The Hearth');
  const squareSignRight = makeDirSign('Express · Pond →');

  // 27. Cozy tartan plaid wool texture for throws & accent pillows
  const [plC, plCtx] = makeCanvas(128, 128);
  plCtx.fillStyle = '#681d2a';
  plCtx.fillRect(0, 0, 128, 128);
  plCtx.fillStyle = 'rgba(24, 59, 50, 0.72)';
  plCtx.fillRect(0, 24, 128, 22);
  plCtx.fillRect(24, 0, 22, 128);
  plCtx.fillRect(0, 88, 128, 18);
  plCtx.fillRect(88, 0, 18, 128);
  plCtx.fillStyle = 'rgba(232, 196, 122, 0.78)';
  plCtx.fillRect(0, 34, 128, 3);
  plCtx.fillRect(34, 0, 3, 128);
  plCtx.fillRect(0, 96, 128, 2);
  plCtx.fillRect(96, 0, 2, 128);
  const plaidFabric = finalizeTexture(plC, 2, 2, true);

  // 28. Woven coir doormat with antique snowflake crest
  const [dmC, dmCtx] = makeCanvas(256, 128);
  dmCtx.fillStyle = '#78563a';
  dmCtx.fillRect(0, 0, 256, 128);
  dmCtx.strokeStyle = '#3b2416';
  dmCtx.lineWidth = 8;
  dmCtx.strokeRect(8, 8, 240, 112);
  dmCtx.strokeStyle = '#d4aa62';
  dmCtx.lineWidth = 3;
  dmCtx.strokeRect(20, 20, 216, 88);
  dmCtx.fillStyle = '#f2e4c8';
  dmCtx.font = 'bold 26px Georgia, serif';
  dmCtx.textAlign = 'center';
  dmCtx.textBaseline = 'middle';
  dmCtx.fillText('EVERMORE', 128, 66);
  const doorMat = finalizeTexture(dmC, 1, 1, true);

  // 29. Embossed Burgundy Leather Book Cover & Spine with Gold Snowflake Filigree
  const [bkC, bkCtx] = makeCanvas(512, 384);
  bkCtx.fillStyle = '#4e131e';
  bkCtx.fillRect(0, 0, 512, 384);
  const bkRand = seededRand(812);
  for (let i = 0; i < 1600; i++) {
    bkCtx.fillStyle = bkRand() > 0.5 ? 'rgba(98, 28, 40, 0.25)' : 'rgba(30, 6, 12, 0.25)';
    bkCtx.fillRect(bkRand() * 512, bkRand() * 384, 3, 2);
  }
  bkCtx.strokeStyle = '#d4a657';
  bkCtx.lineWidth = 6;
  bkCtx.strokeRect(20, 20, 472, 344);
  bkCtx.lineWidth = 2;
  bkCtx.strokeRect(32, 32, 448, 320);
  // Central gold snowflake crest
  bkCtx.save();
  bkCtx.translate(256, 192);
  bkCtx.strokeStyle = '#e6c278';
  bkCtx.lineWidth = 4;
  for (let i = 0; i < 6; i++) {
    bkCtx.save();
    bkCtx.rotate((i * Math.PI) / 3);
    bkCtx.beginPath();
    bkCtx.moveTo(0, 0);
    bkCtx.lineTo(0, -68);
    bkCtx.moveTo(0, -34);
    bkCtx.lineTo(-16, -48);
    bkCtx.moveTo(0, -34);
    bkCtx.lineTo(16, -48);
    bkCtx.moveTo(0, -52);
    bkCtx.lineTo(-10, -62);
    bkCtx.moveTo(0, -52);
    bkCtx.lineTo(10, -62);
    bkCtx.stroke();
    bkCtx.restore();
  }
  bkCtx.restore();
  const leatherBookCover = finalizeTexture(bkC, 1, 1, true);

  const [bsC, bsCtx] = makeCanvas(512, 128);
  bsCtx.fillStyle = '#47111b';
  bsCtx.fillRect(0, 0, 512, 128);
  // Raised ribs & gold filigree bands along the leather book spine
  [92, 148, 364, 420].forEach((bx) => {
    bsCtx.fillStyle = '#2d080f';
    bsCtx.fillRect(bx - 6, 0, 12, 128);
    bsCtx.fillStyle = '#d9ae62';
    bsCtx.fillRect(bx - 2, 0, 4, 128);
  });
  bsCtx.strokeStyle = '#d9ae62';
  bsCtx.lineWidth = 3;
  bsCtx.strokeRect(10, 10, 492, 108);
  bsCtx.save();
  bsCtx.translate(256, 64);
  for (let i = 0; i < 8; i++) {
    bsCtx.rotate(Math.PI / 4);
    bsCtx.beginPath();
    bsCtx.moveTo(0, 0);
    bsCtx.lineTo(0, -28);
    bsCtx.stroke();
  }
  bsCtx.restore();
  bsCtx.fillStyle = '#e8c47a';
  bsCtx.font = 'italic 18px Georgia, serif';
  bsCtx.textAlign = 'center';
  bsCtx.fillText('✦', 120, 70);
  bsCtx.fillText('✦', 392, 70);
  const leatherBookSpine = finalizeTexture(bsC, 1, 1, true);

  // 30. Tall Mullioned Winter Study Window showing soft twilight blue sky & snowy pine silhouettes
  const [pwC, pwCtx] = makeCanvas(512, 768);
  const skyGrad = pwCtx.createLinearGradient(0, 0, 0, 768);
  skyGrad.addColorStop(0, '#1e3252');
  skyGrad.addColorStop(0.55, '#466a94');
  skyGrad.addColorStop(0.84, '#92b4d6');
  skyGrad.addColorStop(1, '#c8dcee');
  pwCtx.fillStyle = skyGrad;
  pwCtx.fillRect(0, 0, 512, 768);
  // Distant misty Alpine slope
  pwCtx.fillStyle = '#2d4669';
  pwCtx.beginPath();
  pwCtx.moveTo(0, 520);
  pwCtx.lineTo(130, 390);
  pwCtx.lineTo(250, 470);
  pwCtx.lineTo(380, 350);
  pwCtx.lineTo(512, 460);
  pwCtx.lineTo(512, 768);
  pwCtx.lineTo(0, 768);
  pwCtx.closePath();
  pwCtx.fill();
  // Soft snowy pine silhouettes outside
  const drawPanePine = (px: number, py: number, s: number, col: string) => {
    pwCtx.fillStyle = col;
    for (let t = 0; t < 4; t++) {
      pwCtx.beginPath();
      pwCtx.moveTo(px, py - s * (2.6 - t * 0.45));
      pwCtx.lineTo(px - s * (0.95 - t * 0.14), py - s * (1.2 - t * 0.42));
      pwCtx.lineTo(px + s * (0.95 - t * 0.14), py - s * (1.2 - t * 0.42));
      pwCtx.closePath();
      pwCtx.fill();
    }
    pwCtx.fillStyle = 'rgba(222, 236, 250, 0.55)';
    pwCtx.beginPath();
    pwCtx.moveTo(px, py - s * 2.6);
    pwCtx.lineTo(px - s * 0.4, py - s * 2.0);
    pwCtx.lineTo(px + s * 0.4, py - s * 2.0);
    pwCtx.closePath();
    pwCtx.fill();
  };
  drawPanePine(92, 660, 76, '#1a2d47');
  drawPanePine(210, 690, 58, '#233b59');
  drawPanePine(388, 675, 84, '#182840');
  // Gentle snowfall bokeh dots outside the panes
  const pwRand = seededRand(1225);
  for (let i = 0; i < 110; i++) {
    const r = 1.5 + pwRand() * 4.5;
    pwCtx.fillStyle = `rgba(240, 248, 255, ${0.22 + pwRand() * 0.5})`;
    pwCtx.beginPath();
    pwCtx.arc(pwRand() * 512, pwRand() * 768, r, 0, Math.PI * 2);
    pwCtx.fill();
  }
  // Frost vignette around outer glass edges
  const frost = pwCtx.createRadialGradient(256, 360, 110, 256, 384, 460);
  frost.addColorStop(0, 'rgba(255,255,255,0)');
  frost.addColorStop(1, 'rgba(205,228,248,0.28)');
  pwCtx.fillStyle = frost;
  pwCtx.fillRect(0, 0, 512, 768);
  const parlorWindow = finalizeTexture(pwC, 1, 1, true);

  // 31. Soft painterly twilight cloud puff for Alpine backdrop
  const [clC, clCtx] = makeCanvas(256, 128);
  const clGrad = clCtx.createRadialGradient(128, 64, 10, 128, 64, 118);
  clGrad.addColorStop(0, 'rgba(176, 198, 232, 0.55)');
  clGrad.addColorStop(0.5, 'rgba(104, 128, 168, 0.28)');
  clGrad.addColorStop(1, 'rgba(30, 44, 72, 0)');
  clCtx.fillStyle = clGrad;
  clCtx.fillRect(0, 0, 256, 128);
  const cloudSoft = finalizeTexture(clC, 1, 1, true);

  // 32. Distinctive Hand-Painted English Commercial Shopfront Signs
  const makeShopSign = (title: string, subtitle: string, bg: string, border: string, fg: string) => {
    const [c, ctx] = makeCanvas(512, 128);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = border;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, 476, 92);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 42px Georgia, serif';
    ctx.fillText(title, 256, subtitle ? 52 : 66);
    if (subtitle) {
      ctx.font = 'italic 20px Georgia, serif';
      ctx.fillStyle = border;
      ctx.fillText(subtitle, 256, 90);
    }
    return finalizeTexture(c, 1, 1, true);
  };
  const shopSigns: Record<string, THREE.CanvasTexture> = {
    sugarplum_cafe: makeShopSign('SUGARPLUM CAFÉ', 'Cocoa · Pastries · Tea', '#5e1724', '#dfc080', '#fbf3e3'),
    the_hearth: makeShopSign('THE HEARTH', 'Warm Fire & Old Tales', '#2d1b15', '#d4a657', '#f7ead3'),
    secret_post: makeShopSign('POST OFFICE', 'Letters & Royal Mail', '#5e1a24', '#e3c07a', '#faf0dd'),
    santas_workshop: makeShopSign('TOYMAKER SHOP', 'Wooden Toys & Wrapping', '#163c31', '#dfc080', '#fbf3e3'),
    house_nw1: makeShopSign('CHRISTMAS BAKERY', 'Mince Pies & Gingerbread', '#521922', '#e0be78', '#fcf3e3'),
    house_ne1: makeShopSign('GIFT & NUTCRACKER', 'Ribbons · Keepsakes', '#183a30', '#dfc080', '#faf2e2'),
    house_mid_w: makeShopSign('FLOWER & WREATH', 'Holly · Pine · Candles', '#233c32', '#d7b46a', '#f7eedd'),
    house_e1: makeShopSign('BOOKSHOP & INN', 'Fireside Stories & Tea', '#262b38', '#d9b46d', '#faf1df'),
    house_w1: makeShopSign('GENERAL STORE', 'Wool · Spice · Lanterns', '#3c241b', '#dab36c', '#faf0dd'),
  };

  const all = [
    cobble, cobbleBump, snowBump, woodFloor, walnutDark, roofSlate, stoneWall,
    stoneBump, brickWall, pondIce, windowLit, windowArched, clockFace,
    awningRed, awningGreen, medallion, hearthRug, paperMap, softGlow,
    snowflakeSprite, contactShadow, cafeMenuBoard, cafeTileFloor,
    hearthPainting, workshopBoard, postStampChart, stationSign, stationBoard,
    squareSignLeft, squareSignRight, plaidFabric, doorMat,
    leatherBookCover, leatherBookSpine, parlorWindow, cloudSoft,
    ...Object.values(shopSigns),
  ];

  return {
    cobble,
    cobbleBump,
    snowBump,
    woodFloor,
    walnutDark,
    roofSlate,
    stoneWall,
    stoneBump,
    brickWall,
    pondIce,
    windowLit,
    windowArched,
    clockFace,
    awningRed,
    awningGreen,
    medallion,
    hearthRug,
    paperMap,
    softGlow,
    snowflakeSprite,
    contactShadow,
    cafeMenuBoard,
    cafeTileFloor,
    hearthPainting,
    workshopBoard,
    postStampChart,
    stationSign,
    stationBoard,
    squareSignLeft,
    squareSignRight,
    plaidFabric,
    doorMat,
    leatherBookCover,
    leatherBookSpine,
    parlorWindow,
    cloudSoft,
    shopSigns,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}

import * as THREE from 'three';

export const GIFT_ATELIER_ORIGIN = new THREE.Vector3(-120, 0, 0);

export interface GiftAtelierHandles {
  root: THREE.Group;
  origin: THREE.Vector3;
  setActive: (active: boolean) => void;
  update: (elapsed: number) => void;
  dispose: () => void;
}

/**
 * Connected Twin-Wing Interior Chamber:
 * - West Wing (-128..-120): The Gift Atelier (wrapping table, shelves of 3D gifts, paper rolls, tree, snowy windows, fireplace)
 * - East Wing (-120..-112): Evermore Post Office Wing (teller counter, brass scales, stamp station, parcel pickup shelf, Creator Gift Desk, dispatch trays)
 * Located at (-120, 0, 0) so town map / village buildings / 94 pines remain 100% undisturbed.
 */
export function buildGiftAtelierInterior(): GiftAtelierHandles {
  const root = new THREE.Group();
  root.position.copy(GIFT_ATELIER_ORIGIN);
  root.visible = false;

  const woodDark = new THREE.MeshStandardMaterial({ color: '#3b231b', roughness: 0.62 });
  const woodHoney = new THREE.MeshStandardMaterial({ color: '#7a4d30', roughness: 0.56 });
  const floorMat = new THREE.MeshStandardMaterial({ color: '#5c3823', roughness: 0.72 });
  const wallCream = new THREE.MeshStandardMaterial({ color: '#e6d7be', roughness: 0.85 });
  const wallBurgundy = new THREE.MeshStandardMaterial({ color: '#591c28', roughness: 0.88 });
  const wallPine = new THREE.MeshStandardMaterial({ color: '#1b3e33', roughness: 0.86 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d4a359', roughness: 0.28, metalness: 0.8 });
  const velvetRed = new THREE.MeshStandardMaterial({ color: '#7d1c2b', roughness: 0.9 });
  const creamTrim = new THREE.MeshStandardMaterial({ color: '#f3e7d0', roughness: 0.75 });
  const snowGlass = new THREE.MeshBasicMaterial({ color: '#1f3659' });
  const snowSill = new THREE.MeshStandardMaterial({ color: '#eef3f9', roughness: 0.9 });

  const W = 16; // local x: -8 .. +8
  const D = 10; // local z: -5 .. +5
  const H = 5.2;

  // Floor & Ceiling
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.2, D), floorMat);
  floor.position.set(0, -0.1, 0);
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(W, 0.2, D), woodDark);
  ceiling.position.set(0, H, 0);
  root.add(floor, ceiling);

  // Exterior enclosing walls
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.3), wallCream);
  northWall.position.set(0, H / 2, -D / 2);
  const southWall = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.3), wallCream);
  southWall.position.set(0, H / 2, D / 2);
  const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, H, D), wallBurgundy);
  westWall.position.set(-W / 2, H / 2, 0);
  const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, H, D), wallPine);
  eastWall.position.set(W / 2, H / 2, 0);
  root.add(northWall, southWall, westWall, eastWall);

  // Lower wood wainscoting around perimeter
  const wainN = new THREE.Mesh(new THREE.BoxGeometry(W, 1.35, 0.38), woodDark);
  wainN.position.set(0, 0.675, -D / 2 + 0.04);
  const wainS = new THREE.Mesh(new THREE.BoxGeometry(W, 1.35, 0.38), woodDark);
  wainS.position.set(0, 0.675, D / 2 - 0.04);
  root.add(wainN, wainS);

  // Warm crimson runners connecting Atelier & Post Office through central arch
  const runner = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.03, 2.2), velvetRed);
  runner.position.set(0, 0.015, 0.4);
  const runnerTrim = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.025, 2.38), brassMat);
  runnerTrim.position.set(0, 0.01, 0.4);
  root.add(runnerTrim, runner);

  // Central Dividing Archway separating Gift Atelier (west) and Post Office (east)
  const archLeft = new THREE.Mesh(new THREE.BoxGeometry(0.36, H, 2.4), woodDark);
  archLeft.position.set(0, H / 2, -3.8);
  const archRight = new THREE.Mesh(new THREE.BoxGeometry(0.36, H, 2.0), woodDark);
  archRight.position.set(0, H / 2, 4.0);
  const archTop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.15, 6.2), woodDark);
  archTop.position.set(0, H - 0.58, 0.2);
  const archTrim = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 6.3), brassMat);
  archTrim.position.set(0, H - 1.18, 0.2);
  root.add(archLeft, archRight, archTop, archTrim);

  // Snowy Arched Windows along North Wall
  for (const wx of [-5.2, -2.4, 2.6, 5.4]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.35, 0.18), woodDark);
    frame.position.set(wx, 2.75, -D / 2 + 0.18);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 2.08), snowGlass);
    pane.position.set(wx, 2.75, -D / 2 + 0.28);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.16, 0.34), snowSill);
    sill.position.set(wx, 1.56, -D / 2 + 0.26);
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.08, 0.08), creamTrim);
    mullionV.position.set(wx, 2.75, -D / 2 + 0.3);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 0.08), creamTrim);
    mullionH.position.set(wx, 2.75, -D / 2 + 0.3);
    root.add(frame, pane, sill, mullionV, mullionH);
  }

  // Ceiling timber beams & warm hanging brass pendant lamps
  const flameMeshes: THREE.Mesh[] = [];
  for (const bx of [-4.0, 4.0]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, D - 0.3), woodDark);
    beam.position.set(bx, H - 0.22, 0);
    root.add(beam);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.25, 6), brassMat);
    cord.position.set(bx, H - 0.72, 0);
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.55, 0.34, 14, 1, true),
      new THREE.MeshStandardMaterial({ color: '#c99d5a', metalness: 0.7, roughness: 0.3, side: THREE.DoubleSide })
    );
    shade.position.set(bx, H - 1.38, 0);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 10),
      new THREE.MeshBasicMaterial({ color: '#ffe5a8' })
    );
    bulb.position.set(bx, H - 1.48, 0);
    root.add(cord, shade, bulb);
  }

  // ── WEST WING: THE GIFT ATELIER (local x: -8..0) ──
  // Main Wrapping Table (interactive primary station at world -123.8, 0, -0.3)
  const wTableTop = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.65), woodHoney);
  wTableTop.position.set(-3.8, 0.92, -0.3);
  const wTableBase = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.86, 1.35), woodDark);
  wTableBase.position.set(-3.8, 0.43, -0.3);
  const runnerCloth = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.02, 0.88), velvetRed);
  runnerCloth.position.set(-3.8, 1.0, -0.3);
  root.add(wTableTop, wTableBase, runnerCloth);

  // Paper rolls, ribbon spools & finished display boxes on wrapping table
  const rollColors = ['#7a1c2b', '#1b4f3e', '#d4a359', '#f3e7d0', '#263e60'];
  rollColors.forEach((col, i) => {
    const roll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.62, 10),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.55 })
    );
    roll.rotation.x = Math.PI / 2;
    roll.position.set(-4.95 + i * 0.24, 1.08, -0.78);
    root.add(roll);
  });
  // Sample wrapped gift boxes on table
  const sampleGift = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.4), new THREE.MeshStandardMaterial({ color: '#1b4f3e', roughness: 0.5 }));
  sampleGift.position.set(-2.95, 1.16, -0.2);
  const sampleRib = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.36, 0.08), brassMat);
  sampleRib.position.set(-2.95, 1.16, -0.2);
  const sampleGlobe = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 14, 12),
    new THREE.MeshPhysicalMaterial({ color: '#dcecfb', transparent: true, opacity: 0.55, roughness: 0.1 })
  );
  sampleGlobe.position.set(-3.85, 1.24, -0.24);
  const sampleGlobeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.14, 14), woodDark);
  sampleGlobeBase.position.set(-3.85, 1.07, -0.24);
  root.add(sampleGift, sampleRib, sampleGlobe, sampleGlobeBase);

  // West Wall Display Shelves filled with gift examples
  for (let row = 0; row < 3; row++) {
    const sy = 1.25 + row * 0.92;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 6.2), woodHoney);
    shelf.position.set(-7.55, sy, -0.2);
    root.add(shelf);
    for (let k = 0; k < 5; k++) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.28 + (k % 2) * 0.1, 0.38),
        new THREE.MeshStandardMaterial({ color: rollColors[(row + k) % rollColors.length], roughness: 0.58 })
      );
      box.position.set(-7.5, sy + 0.2, -2.5 + k * 1.18);
      root.add(box);
    }
  }

  // Decorated Atelier Christmas Tree (SW corner)
  const treeX = -6.4;
  const treeZ = -3.4;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.55, 8), woodDark);
  trunk.position.set(treeX, 0.28, treeZ);
  root.add(trunk);
  const pineMat = new THREE.MeshStandardMaterial({ color: '#184234', roughness: 0.85 });
  for (let t = 0; t < 3; t++) {
    const tier = new THREE.Mesh(new THREE.ConeGeometry(1.15 - t * 0.26, 1.35 - t * 0.15, 10), pineMat);
    tier.position.set(treeX, 1.1 + t * 0.82, treeZ);
    root.add(tier);
  }
  const starTop = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshStandardMaterial({ color: '#fff0bf', emissive: '#e8b34e', emissiveIntensity: 1.6 })
  );
  starTop.position.set(treeX, 3.45, treeZ);
  root.add(starTop);

  // Cozy Candle Alcove Hearth on West-South edge
  const fpStone = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 2.0), new THREE.MeshStandardMaterial({ color: '#786b60', roughness: 0.88 }));
  fpStone.position.set(-7.35, 1.1, 3.2);
  const fpGlow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.65, 1.1), new THREE.MeshBasicMaterial({ color: '#ffad45' }));
  fpGlow.position.set(-6.75, 0.52, 3.2);
  flameMeshes.push(fpGlow);
  root.add(fpStone, fpGlow);

  // ── EAST WING: EVERMORE POST OFFICE WING (local x: 0..+8) ──
  // Post Teller Counter (world x = -115.6, z = -1.2)
  const pCounter = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.02, 4.4), woodHoney);
  pCounter.position.set(4.4, 0.51, -1.2);
  const pCounterTop = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.12, 4.6), woodDark);
  pCounterTop.position.set(4.4, 1.06, -1.2);
  // Brass Balance Scales on counter
  const scaleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.08, 12), brassMat);
  scaleBase.position.set(4.4, 1.16, -0.35);
  const scaleStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), brassMat);
  scaleStem.position.set(4.4, 1.38, -0.35);
  const scaleArm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.56), brassMat);
  scaleArm.position.set(4.4, 1.56, -0.35);
  const panL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.04, 12), brassMat);
  panL.position.set(4.4, 1.32, -0.62);
  const panR = panL.clone();
  panR.position.z = -0.08;
  // Wax Seal & Stamp Station
  const stampPad = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.05, 14), velvetRed);
  stampPad.position.set(4.4, 1.15, -2.05);
  root.add(pCounter, pCounterTop, scaleBase, scaleStem, scaleArm, panL, panR, stampPad);

  // Sorting Cubby Wall on East wall
  const cubbyBack = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.2, 6.2), woodDark);
  cubbyBack.position.set(7.55, 1.6, -0.6);
  root.add(cubbyBack);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 6; c++) {
      const env = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.2, 0.42),
        new THREE.MeshStandardMaterial({ color: (r + c) % 2 === 0 ? '#f3e7d0' : '#8c2836', roughness: 0.78 })
      );
      env.position.set(7.22, 0.9 + r * 0.56, -2.8 + c * 0.88);
      root.add(env);
    }
  }

  // Personal Parcel Pickup Shelf (world x = -114.6, z = 3.2)
  const pickupShelf = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 1.15), woodHoney);
  pickupShelf.position.set(5.4, 0.475, 3.2);
  for (let i = 0; i < 4; i++) {
    const pkg = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.36 + (i % 2) * 0.12, 0.42),
      new THREE.MeshStandardMaterial({ color: rollColors[i % rollColors.length], roughness: 0.52 })
    );
    pkg.position.set(4.55 + i * 0.55, 1.14, 3.2);
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.38 + (i % 2) * 0.12, 0.08), brassMat);
    rib.position.copy(pkg.position);
    root.add(pkg, rib);
  }
  root.add(pickupShelf);

  // Creator Gift Desk (world x = -118.2, z = -3.4)
  const cDesk = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.84, 1.0), woodDark);
  cDesk.position.set(1.8, 0.42, -3.4);
  const cLedger = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.48), creamTrim);
  cLedger.position.set(1.8, 0.88, -3.4);
  const cCandle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.24, 8), creamTrim);
  cCandle.position.set(2.45, 0.96, -3.4);
  const cFlame = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 8), new THREE.MeshBasicMaterial({ color: '#ffcb6b' }));
  cFlame.position.set(2.45, 1.13, -3.4);
  flameMeshes.push(cFlame);
  root.add(cDesk, cLedger, cCandle, cFlame);

  // Exit Archway Door back to Village Post Office Lane (local x = 0, z = +4.8)
  const exitDoor = new THREE.Mesh(new THREE.BoxGeometry(1.85, 2.85, 0.18), velvetRed);
  exitDoor.position.set(0, 1.425, D / 2 - 0.18);
  const exitFrame = new THREE.Mesh(new THREE.BoxGeometry(2.15, 3.05, 0.24), brassMat);
  exitFrame.position.set(0, 1.525, D / 2 - 0.22);
  const exitKnob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), brassMat);
  exitKnob.position.set(0.68, 1.25, D / 2 - 0.34);
  root.add(exitFrame, exitDoor, exitKnob);

  // Warm interior lighting (golden honey glow, zero town bleeding)
  const lightW = new THREE.PointLight('#ffcc7a', 24, 16, 1.3);
  lightW.position.set(-4.0, 3.6, 0.2);
  const lightE = new THREE.PointLight('#ffd28c', 22, 16, 1.3);
  lightE.position.set(4.0, 3.6, 0.2);
  const fillLight = new THREE.HemisphereLight('#ffe5c0', '#381e18', 0.95);
  root.add(lightW, lightE, fillLight);

  return {
    root,
    origin: GIFT_ATELIER_ORIGIN,
    setActive(active: boolean) {
      root.visible = active;
    },
    update(elapsed: number) {
      if (!root.visible) return;
      flameMeshes.forEach((fm, idx) => {
        fm.scale.y = 0.9 + Math.sin(elapsed * 8.5 + idx * 1.9) * 0.14;
      });
      starTop.rotation.y = elapsed * 0.8;
    },
    dispose() {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    },
  };
}

import * as THREE from 'three';
import { TextureBundle } from '../textures';

export interface GlobeAssembly {
  root: THREE.Group;
  domeMesh: THREE.Mesh;
  parlorGroup: THREE.Group;
  setExteriorOpacity: (factor: number) => void;
  animateParlor: (time: number) => void;
}

/**
 * Reference-locked antique Victorian snow globe assembly matching EVERMORE_Visual_Reference.webp.
 * Features a Fresnel optical glass dome with curved top-left reflection sweep, turned walnut
 * & burnished bronze pedestal with baroque filigree scrolls, plush pleated burgundy velvet bow
 * clasping the gold snowflake medallion crest, and an atmospheric candlelit Victorian parlor backdrop.
 */
export function createSnowGlobeAssembly(textures: TextureBundle, isSoftwareGl: boolean): GlobeAssembly {
  const root = new THREE.Group();

  const walnutMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: textures.walnutDark,
    roughness: 0.34,
    metalness: 0.08,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#d4a359',
    roughness: 0.24,
    metalness: 0.88,
  });

  const antiqueBrassMat = new THREE.MeshStandardMaterial({
    color: '#a87c3b',
    roughness: 0.38,
    metalness: 0.78,
  });

  const velvetMat = new THREE.MeshPhysicalMaterial({
    color: '#6e1423',
    roughness: 0.76,
    metalness: 0.04,
    sheen: 0.9,
    sheenColor: new THREE.Color('#c83b54'),
    sheenRoughness: 0.42,
  });

  // 1. Museum-grade stepped antique carved walnut pedestal (LatheGeometry, y from -20.6 to -0.3)
  const baseProfile = [
    new THREE.Vector2(0, -20.6),
    new THREE.Vector2(43.8, -20.6),
    new THREE.Vector2(44.8, -19.8),
    new THREE.Vector2(44.6, -18.6),
    new THREE.Vector2(43.2, -17.8),
    new THREE.Vector2(43.6, -16.6),
    new THREE.Vector2(41.4, -15.4),
    new THREE.Vector2(39.4, -13.9),
    new THREE.Vector2(38.2, -12.8),
    new THREE.Vector2(37.75, -10.8),
    new THREE.Vector2(37.75, -7.2),
    new THREE.Vector2(38.35, -5.4),
    new THREE.Vector2(39.75, -3.9),
    new THREE.Vector2(40.1, -2.9),
    new THREE.Vector2(39.6, -1.75),
    new THREE.Vector2(38.5, -0.95),
    new THREE.Vector2(37.5, -0.32),
    new THREE.Vector2(34.5, -0.32),
    new THREE.Vector2(0, -0.32),
  ];
  const baseMesh = new THREE.Mesh(new THREE.LatheGeometry(baseProfile, 96), walnutMat);
  baseMesh.receiveShadow = true;
  root.add(baseMesh);

  // Horizontal turned antique brass & burnished gold molding rings with stepped transition
  const ringSpecs = [
    { y: -0.95, r: 38.65, tube: 0.44, mat: brassMat },
    { y: -1.72, r: 39.65, tube: 0.52, mat: antiqueBrassMat },
    { y: -3.0, r: 40.15, tube: 0.62, mat: brassMat },
    { y: -4.15, r: 39.6, tube: 0.32, mat: antiqueBrassMat },
    { y: -5.45, r: 38.45, tube: 0.42, mat: brassMat },
    { y: -12.95, r: 38.45, tube: 0.48, mat: brassMat },
    { y: -14.2, r: 39.65, tube: 0.54, mat: antiqueBrassMat },
    { y: -16.45, r: 43.25, tube: 0.54, mat: brassMat },
    { y: -18.55, r: 44.55, tube: 0.72, mat: brassMat },
    { y: -19.85, r: 44.75, tube: 0.46, mat: antiqueBrassMat },
  ];
  for (const rs of ringSpecs) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rs.r, rs.tube, 14, 96), rs.mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = rs.y;
    root.add(ring);
  }

  // Refined engraved antique brass frieze band wrapping the pedestal waist
  const friezeCanvas = document.createElement('canvas');
  friezeCanvas.width = 1024;
  friezeCanvas.height = 96;
  const fctx = friezeCanvas.getContext('2d');
  if (fctx) {
    const bgGrad = fctx.createLinearGradient(0, 0, 0, 96);
    bgGrad.addColorStop(0, '#5a3f1a');
    bgGrad.addColorStop(0.18, '#c89b4e');
    bgGrad.addColorStop(0.5, '#e2bc71');
    bgGrad.addColorStop(0.82, '#b9893d');
    bgGrad.addColorStop(1, '#4f3514');
    fctx.fillStyle = bgGrad;
    fctx.fillRect(0, 0, 1024, 96);
    fctx.strokeStyle = 'rgba(58, 36, 12, 0.58)';
    fctx.lineWidth = 3;
    fctx.strokeRect(0, 10, 1024, 76);
    fctx.fillStyle = 'rgba(58, 36, 12, 0.45)';
    for (let x = 16; x < 1024; x += 64) {
      fctx.beginPath();
      fctx.arc(x, 48, 8, 0, Math.PI * 2);
      fctx.fill();
      fctx.beginPath();
      fctx.moveTo(x + 14, 48);
      fctx.quadraticCurveTo(x + 32, 20, x + 50, 48);
      fctx.quadraticCurveTo(x + 32, 76, x + 14, 48);
      fctx.stroke();
    }
  }
  const friezeTex = new THREE.CanvasTexture(friezeCanvas);
  friezeTex.wrapS = THREE.RepeatWrapping;
  friezeTex.repeat.set(3, 1);
  friezeTex.colorSpace = THREE.SRGBColorSpace;
  const friezeMat = new THREE.MeshStandardMaterial({
    map: friezeTex,
    roughness: 0.3,
    metalness: 0.84,
  });
  const friezeBand = new THREE.Mesh(
    new THREE.CylinderGeometry(37.92, 37.92, 1.35, 96, 1, true),
    friezeMat
  );
  friezeBand.position.y = -11.95;
  root.add(friezeBand);

  // Subtle carved vertical flutes & antique brass gadroon beads on the lower pedestal flare
  const fluteCount = 36;
  const fluteGeo = new THREE.CapsuleGeometry(0.42, 1.45, 4, 8);
  const darkWalnutFluteMat = new THREE.MeshStandardMaterial({
    color: '#2c170f',
    roughness: 0.45,
    metalness: 0.08,
  });
  for (let i = 0; i < fluteCount; i++) {
    const a = (i / fluteCount) * Math.PI * 2;
    const fx = Math.sin(a) * 41.35;
    const fz = Math.cos(a) * 41.35;
    const flute = new THREE.Mesh(fluteGeo, darkWalnutFluteMat);
    flute.position.set(fx, -15.35, fz);
    flute.rotation.y = a;
    flute.rotation.x = 0.62;
    root.add(flute);
  }

  // Refined delicate brass beading ring framing the glass-to-base transition
  const beadCount = 64;
  const beadGeo = new THREE.SphereGeometry(0.36, 8, 6);
  for (let i = 0; i < beadCount; i++) {
    const a = (i / beadCount) * Math.PI * 2;
    const bead = new THREE.Mesh(beadGeo, brassMat);
    bead.position.set(Math.sin(a) * 39.25, -0.58, Math.cos(a) * 39.25);
    root.add(bead);
  }

  // Subtle carved antique brass corner feet integrated cleanly along the bottom edge
  const footGeo = new THREE.SphereGeometry(1.45, 14, 10);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const foot = new THREE.Mesh(footGeo, antiqueBrassMat);
    foot.scale.set(1.45, 0.42, 1.0);
    foot.position.set(Math.sin(a) * 43.2, -20.25, Math.cos(a) * 43.2);
    foot.rotation.y = a;
    root.add(foot);
  }

  // Ornate baroque brass scroll appliqués wrapping around the base cylinder
  const numScrolls = 8;
  for (let i = 0; i < numScrolls; i++) {
    // Skip exact front center where the velvet bow sits
    const ang = (i / numScrolls) * Math.PI * 2;
    if (Math.abs(Math.sin(ang)) < 0.3 && Math.cos(ang) > 0.8) continue;
    const sg = new THREE.Group();
    const r = 38.2;
    sg.position.set(Math.sin(ang) * r, -9.05, Math.cos(ang) * r);
    sg.rotation.y = ang;
    for (const s of [-1, 1]) {
      const curl = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.32, 8, 20, Math.PI * 1.25), brassMat);
      curl.position.set(s * 2.2, 0.15, 0.3);
      curl.rotation.z = s > 0 ? -0.45 : Math.PI + 0.45;
      sg.add(curl);
      const tear = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.22, 6, 16, Math.PI * 1.2), antiqueBrassMat);
      tear.position.set(s * 1.2, -1.65, 0.35);
      tear.rotation.z = s > 0 ? 1.0 : -1.0;
      sg.add(tear);
    }
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), brassMat);
    diamond.scale.set(0.85, 1.45, 0.45);
    diamond.position.z = 0.45;
    sg.add(diamond);
    root.add(sg);
  }

  // 2. Plush Burgundy Velvet Bow + Gold Snowflake Medallion Crest clasped at front center
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0, -9.4, 38.8);

  // Sculpted ribbon band wrapping gently along sides behind bow
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(38.15, 0.85, 8, 48, Math.PI * 0.46),
    velvetMat
  );
  band.rotation.x = Math.PI / 2;
  band.rotation.z = Math.PI * 0.27;
  band.position.set(0, 0, -38.8);
  bowGroup.add(band);

  // Sculpted billowing bow loops (double-pleated left & right using ExtrudeGeometry)
  const makePleatedLoop = (side: number) => {
    const loopG = new THREE.Group();
    const outerShape = new THREE.Shape();
    outerShape.moveTo(0, -1.8);
    outerShape.bezierCurveTo(side * 5.2, -3.4, side * 12.2, -6.2, side * 13.4, -0.4);
    outerShape.bezierCurveTo(side * 14.0, 4.8, side * 8.4, 6.2, side * 2.4, 3.2);
    outerShape.quadraticCurveTo(side * 0.6, 2.2, 0, 1.9);
    outerShape.closePath();

    const geo = new THREE.ExtrudeGeometry(outerShape, {
      depth: 2.3,
      bevelEnabled: true,
      bevelThickness: 0.75,
      bevelSize: 0.5,
      bevelSegments: 4,
      curveSegments: 20,
    });
    const mesh = new THREE.Mesh(geo, velvetMat);
    mesh.position.set(side * 1.4, -0.1, -0.4);
    mesh.rotation.y = side * -0.18;
    loopG.add(mesh);

    // Subtle darker shadow fold crease inside each loop
    const fold = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.85, 7.6, 10),
      new THREE.MeshStandardMaterial({ color: '#3b0811', roughness: 0.9 })
    );
    fold.rotation.z = side * 1.32;
    fold.position.set(side * 7.6, 0.2, 1.5);
    fold.scale.set(1, 1, 0.35);
    loopG.add(fold);
    return loopG;
  };
  bowGroup.add(makePleatedLoop(-1), makePleatedLoop(1));

  // Notched velvet ribbon tails draping proudly down OVER the flared lower brass molding
  const makeNotchedTail = (side: number) => {
    const s = new THREE.Shape();
    s.moveTo(side * 1.4, -1.4);
    s.quadraticCurveTo(side * 6.5, -5.2, side * 11.4, -10.8);
    // Crisp swallow-tail V notch
    s.lineTo(side * 7.6, -10.2);
    s.lineTo(side * 6.0, -12.6);
    s.quadraticCurveTo(side * 3.0, -7.2, side * 0.4, -2.2);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 1.25,
      bevelEnabled: true,
      bevelThickness: 0.42,
      bevelSize: 0.28,
      bevelSegments: 3,
    });
    const tail = new THREE.Mesh(geo, velvetMat);
    tail.position.set(0, -0.35, 3.35);
    tail.rotation.x = -0.32;
    return tail;
  };
  bowGroup.add(makeNotchedTail(-1), makeNotchedTail(1));

  // Center velvet knot pillow supporting the medallion crest
  const knot = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 3.7, 3.2, 22), velvetMat);
  knot.rotation.x = Math.PI / 2;
  knot.position.set(0, -0.1, 1.55);
  bowGroup.add(knot);

  // Gilded snowflake crest medallion embedded cleanly right at the bow center!
  const medRim = new THREE.Mesh(new THREE.TorusGeometry(4.35, 0.62, 16, 40), brassMat);
  medRim.position.set(0, -0.1, 3.35);
  const medDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(4.1, 4.1, 0.85, 40),
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.medallion,
      roughness: 0.26,
      metalness: 0.65,
    })
  );
  medDisc.rotation.x = Math.PI / 2;
  medDisc.position.set(0, -0.1, 3.08);
  bowGroup.add(medRim, medDisc);

  // Tiny sculpted golden holly leaves/berries peeking underneath the bow
  for (const side of [-1, 1]) {
    const sprig = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3.4, 6), antiqueBrassMat);
    sprig.position.set(side * 12.6, -7.8, -0.8);
    sprig.rotation.z = side * -1.15;
    sprig.scale.set(1, 1, 0.28);
    bowGroup.add(sprig);
  }
  root.add(bowGroup);

  // 3. Outer brass collar bezel gripping the spherical glass dome
  const rimCollar = new THREE.Mesh(new THREE.TorusGeometry(37.45, 0.96, 14, 72), brassMat);
  rimCollar.rotation.x = Math.PI / 2;
  rimCollar.position.y = -0.35;
  root.add(rimCollar);

  // 4. Optical Crystal Glass Dome using custom Fresnel Rim + Curved Highlight Shader
  // Keeps the interior village razor-sharp & vibrant while giving unmistakable thick spherical glass!
  const domeUniforms = {
    uOpacity: { value: 1.0 },
    uRimColor: { value: new THREE.Color('#c9e4ff') },
    uWarmTint: { value: new THREE.Color('#ffd391') },
    uSpecDir: { value: new THREE.Vector3(-0.56, 0.64, 0.52).normalize() },
    uSpecDir2: { value: new THREE.Vector3(0.66, 0.28, 0.69).normalize() },
  };
  const domeMat = new THREE.ShaderMaterial({
    uniforms: domeUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vViewDirW;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDirW = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform vec3 uRimColor;
      uniform vec3 uWarmTint;
      uniform vec3 uSpecDir;
      uniform vec3 uSpecDir2;
      varying vec3 vNormalW;
      varying vec3 vViewDirW;
      varying vec3 vLocalPos;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDirW);
        float ndotv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndotv, 2.8);
        float sharpRim = pow(1.0 - ndotv, 6.2);

        // Primary curved snowy window reflection (top-left sweeping highlight)
        vec3 H1 = normalize(uSpecDir + V);
        float spec1 = pow(max(dot(N, H1), 0.0), 42.0) * 0.78;
        // Soft curved highlight crescent on upper left dome
        float crescent = smoothstep(0.42, 0.72, dot(N, normalize(vec3(-0.65, 0.62, 0.44)))) * pow(1.0 - ndotv, 1.35) * 0.36;

        // Warm amber fireplace glow reflection along right and lower-right rim
        vec3 H2 = normalize(uSpecDir2 + V);
        float spec2 = pow(max(dot(N, H2), 0.0), 22.0) * 0.52;
        vec3 H3 = normalize(normalize(vec3(-0.72, 0.14, 0.68)) + V);
        float spec3 = pow(max(dot(N, H3), 0.0), 28.0) * 0.24;

        // Thick lower glass meniscus rim near the brass collar
        float bottomBand = smoothstep(-2.0, -9.5, vLocalPos.y) * 0.28;

        vec3 col = mix(uRimColor, uWarmTint, smoothstep(0.18, -0.52, N.y) * 0.56);
        col += vec3(0.95, 0.98, 1.0) * (spec1 + crescent + sharpRim * 0.78);
        col += uWarmTint * (spec2 + spec3 + bottomBand * 0.62);

        float alpha = (0.04 + fresnel * 0.48 + sharpRim * 0.44 + spec1 * 0.66 + crescent * 0.78 + spec2 * 0.46 + spec3 * 0.26 + bottomBand * 0.40) * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
      }
    `,
  });

  const domeGeo = new THREE.SphereGeometry(40.9, isSoftwareGl ? 40 : 64, isSoftwareGl ? 28 : 48, 0, Math.PI * 2, 0, Math.PI * 0.64);
  const domeMesh = new THREE.Mesh(domeGeo, domeMat);
  domeMesh.position.y = 6.2;
  domeMesh.renderOrder = 25;
  root.add(domeMesh);

  // Rich elliptical contact shadow grounding the pedestal firmly onto the parlor tabletop photo
  const baseShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(156, 132),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
    })
  );
  baseShadow.rotation.x = -Math.PI / 2;
  baseShadow.position.set(0, -20.54, -2);

  // 5. Minimal Luxury Backdrop (STRICTLY STATIC — never inside globe.root!)
  // Absolute Table Rule: the snow globe is the ONLY object on the clean dark walnut tabletop.
  // Background contains ONLY one softly out-of-focus warm fireplace with restrained golden bokeh.
  const parlorGroup = new THREE.Group();
  parlorGroup.name = 'evermore_static_parlor';
  parlorGroup.add(baseShadow);

  // Clean dark walnut tabletop (hidden when 360 Alpine landing scene renders its own table)
  const tableMat = new THREE.MeshStandardMaterial({
    color: '#6b4d37',
    map: textures.walnutDark,
    roughness: 0.28,
    metalness: 0.1,
  });
  const tabletop = new THREE.Mesh(new THREE.CylinderGeometry(245, 245, 4, 64), tableMat);
  tabletop.position.set(0, -22.5, -18);
  tabletop.receiveShadow = true;
  tabletop.visible = false;
  parlorGroup.add(tabletop);

  // Restrained warm hearth reflection sheen on the polished walnut surface behind & beneath the globe
  const tableBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 130),
    new THREE.MeshBasicMaterial({
      map: textures.softGlow,
      color: '#cf9552',
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  tableBounce.rotation.x = -Math.PI / 2;
  tableBounce.position.set(0, -20.36, -12);
  parlorGroup.add(tableBounce);

  const makeGlowPane = (x: number, y: number, z: number, w: number, h: number, op: number, col: string, name?: string) => {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.softGlow,
        color: col,
        transparent: true,
        opacity: op,
        depthWrite: false,
      })
    );
    if (name) sp.name = name;
    sp.position.set(x, y, z);
    sp.scale.set(w, h, 1);
    parlorGroup.add(sp);
    return sp;
  };

  // Legacy parlor backdrop slab kept invisible so the 360 Alpine night sky dome shows through
  const backWallMat = new THREE.MeshStandardMaterial({
    color: '#1b1411',
    roughness: 0.94,
    metalness: 0.02,
  });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(420, 220), backWallMat);
  backWall.position.set(0, 52, -162);
  backWall.visible = false;
  parlorGroup.add(backWall);

  const wallWarmWash = makeGlowPane(0, 22, -156, 260, 170, 0.22, '#4a2e1e', 'evermore_wall_wash');
  wallWarmWash.renderOrder = -2;
  wallWarmWash.visible = false;

  // ── SINGLE SOFTLY OUT-OF-FOCUS TRADITIONAL FIREPLACE ──
  // Layered soft translucent forms avoid crisp hard edges so the hearth reads as gentle cinematic bokeh.
  const fireplace = new THREE.Group();
  fireplace.name = 'evermore_fireplace';
  fireplace.position.set(42, -20.4, -142);
  fireplace.rotation.y = -0.18;

  // Soft dark carved surround fading into the chocolate wall
  const surroundMat = new THREE.MeshStandardMaterial({
    color: '#2c1f19',
    roughness: 0.95,
    metalness: 0.02,
    transparent: true,
    opacity: 0.72,
  });
  const surroundBody = new THREE.Mesh(new THREE.BoxGeometry(92, 68, 6), surroundMat);
  surroundBody.position.set(0, 34, 0);
  const surroundMantle = new THREE.Mesh(
    new THREE.BoxGeometry(106, 6.5, 11),
    new THREE.MeshStandardMaterial({
      color: '#3a2921',
      roughness: 0.88,
      transparent: true,
      opacity: 0.68,
    })
  );
  surroundMantle.position.set(0, 69, 2.5);
  const fireboxDark = new THREE.Mesh(
    new THREE.PlaneGeometry(54, 44),
    new THREE.MeshBasicMaterial({ color: '#140b08', transparent: true, opacity: 0.85 })
  );
  fireboxDark.position.set(0, 24, 3.2);
  fireplace.add(surroundBody, surroundMantle, fireboxDark);
  fireplace.visible = false;
  parlorGroup.add(fireplace);

  // Soft blurred glowing fire plumes inside the hearth (no harsh geometry cones or crisp edges)
  const fireOuterGlow = makeGlowPane(42, 4, -133, 128, 96, 0.34, '#c97834', 'evermore_fireplace_glow');
  fireOuterGlow.renderOrder = -1;
  const fireHeartA = makeGlowPane(40, 2, -132, 62, 52, 0.42, '#e89d46', 'evermore_fireplace_heart_a');
  fireHeartA.renderOrder = -1;
  const fireHeartB = makeGlowPane(45, -1, -131, 38, 34, 0.36, '#ffd282', 'evermore_fireplace_heart_b');
  fireHeartB.renderOrder = -1;
  // Soft distant warm ember balance echoing softly on the far left of the room
  const ambientBalanceGlow = makeGlowPane(-52, 16, -148, 120, 90, 0.14, '#7d4d2c');
  ambientBalanceGlow.renderOrder = -2;

  // Very restrained distant golden Christmas lights / soft bokeh orbs
  const bokehOrbs: Array<{ sprite: THREE.Sprite; baseOp: number; phase: number }> = [];
  const bokehSpecs: Array<[number, number, number, number, number, string]> = [
    [-82, 58, -146, 20, 0.16, '#e5c17d'],
    [-64, 40, -144, 15, 0.18, '#d9ab64'],
    [-92, 26, -148, 22, 0.13, '#caa05f'],
    [-46, 68, -149, 14, 0.15, '#f0d295'],
    [76, 62, -144, 22, 0.19, '#e6be78'],
    [94, 42, -146, 17, 0.21, '#dca75e'],
    [62, 50, -145, 13, 0.16, '#f2d396'],
    [104, 20, -148, 18, 0.14, '#c9934c'],
    [22, 74, -150, 14, 0.13, '#e8c484'],
    [-16, 78, -151, 16, 0.11, '#d8b474'],
  ];
  for (let i = 0; i < bokehSpecs.length; i++) {
    const [bx, by, bz, bs, bop, bcol] = bokehSpecs[i];
    const sp = makeGlowPane(bx, by, bz, bs, bs, bop, bcol);
    sp.renderOrder = -1;
    bokehOrbs.push({ sprite: sp, baseOp: bop, phase: i * 1.15 });
  }

  // Very restrained atmospheric golden motes drifting lazily in the warm background air
  const moteCount = isSoftwareGl ? 16 : 28;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = Math.sin(i * 19.3) * 95;
    motePos[i * 3 + 1] = -8 + (i / moteCount) * 86;
    motePos[i * 3 + 2] = -60 - (i % 7) * 11;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motePoints = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      map: textures.softGlow,
      color: '#f2d29a',
      size: 2.4,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  parlorGroup.add(motePoints);
  // Hide legacy parlor ambient sprites when superseded by landingSceneBuilder
  tableBounce.visible = false;
  fireOuterGlow.visible = false;
  fireHeartA.visible = false;
  fireHeartB.visible = false;
  ambientBalanceGlow.visible = false;
  motePoints.visible = false;
  for (const orb of bokehOrbs) orb.sprite.visible = false;

  root.name = 'evermore_globe_moving_root';

  const setExteriorOpacity = (factor: number) => {
    const f = Math.max(0, Math.min(1, factor));
    domeUniforms.uOpacity.value = f;
    domeMesh.visible = f > 0.02;
    parlorGroup.visible = f > 0.05;
    baseShadow.visible = f > 0.05;
  };

  const animateParlor = (time: number) => {
    if (!parlorGroup.visible) return;
    const waveA = Math.sin(time * 5.2) * 0.045 + Math.sin(time * 8.7) * 0.025;
    const waveB = Math.cos(time * 6.4) * 0.05 + Math.sin(time * 10.1) * 0.025;
    (fireOuterGlow.material as THREE.SpriteMaterial).opacity = 0.32 + waveA;
    (fireHeartA.material as THREE.SpriteMaterial).opacity = 0.4 + waveB;
    (fireHeartB.material as THREE.SpriteMaterial).opacity = 0.34 + waveA * 1.2;
    fireHeartA.scale.set(62 + waveA * 38, 52 + waveB * 46, 1);
    fireHeartB.scale.set(38 + waveB * 28, 34 + waveA * 34, 1);
    (tableBounce.material as THREE.MeshBasicMaterial).opacity = 0.12 + waveA * 0.45;
    for (let i = 0; i < bokehOrbs.length; i++) {
      const orb = bokehOrbs[i];
      (orb.sprite.material as THREE.SpriteMaterial).opacity =
        orb.baseOp + Math.sin(time * 1.45 + orb.phase) * 0.045;
    }
    motePoints.position.y = Math.sin(time * 0.35) * 1.8;
  };

  return { root, domeMesh, parlorGroup, setExteriorOpacity, animateParlor };
}

import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createAmbientBirds,
  createPineTree,
  createSculptedSnowMountainRange,
  createSharedScoreboardCanvas,
  createSkyShaderDome,
  createWindIndicator,
  fbm2D,
  ridgedFbm2D,
} from './VenueCommon.js';

/**
 * Venue #8: AlpineCloudCourt (⑧ 高山雲海球場 — 台灣百岳箭竹草原稜線＋峭壁岩峰實景重製)
 * - Faithfully modeled after Taiwan's iconic high-altitude mountain ridges (合歡山 / 奇萊箭竹草原):
 *   * ONE SINGLE continuous high-res 360° Ring Mountain Terrain Mesh (42 x 180 smooth shaded, ZERO Z-fighting!)
 *   * Slope- & elevation-driven realistic biome coloring:
 *     - Rolling ridges (gentle slope): Velvety olive-green & golden alpine bamboo-grass (箭竹草原)
 *     - Sheer steep cliff faces (steep slope): Exposed dark gray alpine slate rock & scree streaks
 *     - Valley saddles: Deep dark alpine fir/pine forest bands (高山冷杉林帶)
 *     - Far rugged outer range: Hazy blue-gray towering crags framed by drifting white mountain clouds!
 *   * Crisp cobalt-blue alpine sky + unified rolling valley Sea of Clouds + gliding mountain birds!
 */

function createStoneCourtTexture(baseHex = '#94a3b8') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.07)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 10, 6 + Math.random() * 10);
  }
  ctx.strokeStyle = 'rgba(30,41,59,0.16)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-Resolution Dual-Map Alpine Mountain Surface Textures (512x512 Albedo Detail + Bump Map):
 * - Captures velvety mottled bamboo-grass tufts, vertical slope erosion striations, scree gravel,
 *   and jagged dark rock fracture fissures so sunlight carves crisp micro-relief across every mountain face!
 */
function createAlpineSlopeTextures() {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 512;
  colorCanvas.height = 512;
  const cCtx = colorCanvas.getContext('2d');
  cCtx.fillStyle = '#dcdcdc';
  cCtx.fillRect(0, 0, 512, 512);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d');
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);

  // 1. Broad mottled alpine tussock / rocky outcrop tonal patches
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 16 + Math.random() * 44;
    const bright = i % 2 === 0;
    const g = cCtx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, bright ? 'rgba(255,255,255,0.16)' : 'rgba(65,70,60,0.18)');
    g.addColorStop(1, 'rgba(220,220,220,0)');
    cCtx.fillStyle = g;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    const bg = bCtx.createRadialGradient(x, y, 2, x, y, r);
    bg.addColorStop(0, bright ? 'rgba(225,225,225,0.28)' : 'rgba(30,30,30,0.32)');
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    bCtx.fillStyle = bg;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // 2. Sculpted vertical erosion gullies, slate cliff striations & scree runoff ribs!
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const len = 24 + Math.random() * 84;
    const sway = (Math.random() - 0.5) * 18;
    const dark = i % 2 === 0;
    cCtx.strokeStyle = dark ? 'rgba(72,76,70,0.20)' : 'rgba(252,250,242,0.18)';
    cCtx.lineWidth = 1.2 + Math.random() * 2.8;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.quadraticCurveTo(x + sway * 0.5, y + len * 0.5, x + sway, y + len);
    cCtx.stroke();

    bCtx.strokeStyle = dark ? 'rgba(22,22,22,0.42)' : 'rgba(232,232,232,0.38)';
    bCtx.lineWidth = 1.4 + Math.random() * 3.0;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.quadraticCurveTo(x + sway * 0.5, y + len * 0.5, x + sway, y + len);
    bCtx.stroke();
  }

  // 3. Fine velvety bamboo-grass & gravel micro-grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = 152 + Math.floor(Math.random() * 102);
    cCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    cCtx.fillRect(x, y, 1.8 + Math.random() * 2.8, 2 + Math.random() * 4.5);

    const bShade = 55 + Math.floor(Math.random() * 155);
    bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    bCtx.fillRect(x, y, 1.8 + Math.random() * 2.6, 2 + Math.random() * 4.2);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(28, 12);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(28, 12);

  return { map, bumpMap };
}

/**
 * Generates high-altitude cumulus cloud puff texture (transparent rgba(0,0,0,0) background!)
 */
function createCumulusCloudTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 128);
  const puffs = [
    [72, 74, 52],
    [118, 58, 62],
    [164, 68, 54],
    [198, 80, 42],
    [48, 84, 38],
  ];
  puffs.forEach(([x, y, r]) => {
    const g = ctx.createRadialGradient(x, y - r * 0.15, 4, x, y, r);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
    g.addColorStop(0.55, 'rgba(236, 245, 255, 0.56)');
    g.addColorStop(1.0, 'rgba(220, 236, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class AlpineCloudCourt {
  constructor(scene) {
    this.id = 'alpine_clouds';
    this.displayName = '高山雲海球場';
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.elapsed = 0;
    this.cloudSeaMesh = null;
    this.cloudSeaBaseY = null;
    this.skyClouds = [];

    this._buildAlpineSky();
    this._buildMountainTerrace();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0x78350f, padColor: 0x0ea5e9, tapeColor: 0xffffff });
    this.windIndicator = createWindIndicator(this.group, 6.2, -3.5);
    this._buildTaiwanAlpineMountainTerrain();
    this._buildDistantSnowPeakMassif();
    this._buildUnifiedSeaOfClouds();
    this._buildHighAltitudeClouds();
    this._buildScoreboard();
    this.birds = createAmbientBirds(this.group, 9, 13.5, 26);
  }

  _buildAlpineSky() {
    this.scene.background = new THREE.Color(0x1655b5);
    // Crisp high-altitude mountain mist softly blending far crags & valley clouds!
    this.scene.fog = new THREE.Fog(0xbcdbf7, 54, 178);

    // Rich deep cobalt-blue high-altitude sky matching the reference mountain & snow-peak photos!
    const skyDome = createSkyShaderDome({
      radius: 185,
      zenithColor: 0x0d439c,
      midColor: 0x2f7ad6,
      horizonColor: 0xdbeeff,
      sunColor: 0xffffff,
      sunGlowColor: 0xfef9c3,
      sunDirection: new THREE.Vector3(-0.48, 0.54, -0.69),
      sunSize: 0.026,
      sunGlowPower: 8.5,
      sunIntensity: 0.92,
      showSun: true,
    });
    this.skyDomeMesh = skyDome.mesh;
    this.skyUniforms = skyDome.uniforms;
    this.skyFlareSprite = skyDome.flareSprite;
    this.group.add(skyDome.mesh);

    const hemi = new THREE.HemisphereLight(0xf0f8ff, 0x3b4d26, 1.05);
    this.group.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff9e6, 2.38);
    sun.position.set(-18, 22, -14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 56;
    sun.shadow.camera.left = -15;
    sun.shadow.camera.right = 15;
    sun.shadow.camera.top = 16;
    sun.shadow.camera.bottom = -16;
    sun.shadow.bias = -0.0005;
    this.group.add(sun);
  }

  _buildMountainTerrace() {
    // Grass-and-rock mountain peak crest beneath the scenic plateau
    const rockMat = createCelMaterial({ color: 0x4b5c34, bands: 2, shadowTint: 0x242e1b, side: THREE.FrontSide });
    const cliff = new THREE.Mesh(new THREE.CylinderGeometry(20.5, 31.0, 15.0, 16), rockMat);
    cliff.position.y = -8.35;
    this.group.add(cliff);

    const deckMat = createCelMaterial({
      map: createStoneCourtTexture('#7c8c9e'),
      bands: 2,
      shadowTint: 0x334155,
    });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(24, 0.8, 32), deckMat);
    deck.position.y = -0.42;
    deck.receiveShadow = true;
    addInvertedHullOutline(deck, { color: 0x0f172a, thickness: 0.035, distanceScale: 0 });
    this.group.add(deck);

    const courtMat = createCelMaterial({
      map: createStoneCourtTexture('#2b7a78'),
      bands: 3,
      shadowTint: 0x134e4a,
      highlightBoost: 1.14,
      specStrength: 0.14,
    });
    const court = new THREE.Mesh(new THREE.BoxGeometry(COURT.WIDTH + 0.14, 0.04, COURT.LENGTH + 0.14), courtMat);
    court.position.y = -0.015;
    court.receiveShadow = true;
    addInvertedHullOutline(court, { color: 0x090d16, thickness: 0.025, distanceScale: 0.001 });
    this.group.add(court);

    addStandardCourtLines(this.group, 0xffffff, 0.078, 0.008);

    // Rustic Alpine Timber Guardrails
    const railMat = createCelMaterial({ color: 0x78350f, bands: 2 });
    const rx = 11.6;
    const rz = 15.6;
    [-rx, rx].forEach((x) => {
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, rz * 2), railMat);
      top.position.set(x, 1.05, 0);
      this.group.add(top);
      for (let z = -rz; z <= rz + 0.1; z += 3.9) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.1, 0.16), railMat);
        post.position.set(x, 0.55, z);
        this.group.add(post);
      }
    });
    [-rz, rz].forEach((z) => {
      const top = new THREE.Mesh(new THREE.BoxGeometry(rx * 2, 0.12, 0.14), railMat);
      top.position.set(0, 1.05, z);
      this.group.add(top);
      for (let x = -rx; x <= rx + 0.1; x += 3.86) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.1, 0.16), railMat);
        post.position.set(x, 0.55, z);
        this.group.add(post);
      }
    });

    // Dense Tall Slender Alpine Conifer / Spruce-Fir Groves nestled in the saddles & flanks around the terrace
    // (Matching the lush dark conifer forest pockets tucked into the mountain saddles in the reference photos!)
    const coniferSpecs = [
      // Far northern saddle grove (right in front of the player's serving/spiking vista!)
      [-12.2, -21.2, 10.6, -2.6],
      [-9.4, -22.6, 11.4, -3.1],
      [-6.8, -21.8, 9.4, -2.8],
      [-4.2, -23.0, 10.2, -3.2],
      [-1.5, -22.4, 8.8, -3.0],
      [1.8, -22.8, 9.6, -3.1],
      [4.9, -22.2, 10.8, -2.9],
      [7.6, -21.6, 11.2, -2.7],
      [10.4, -21.2, 9.8, -2.6],
      [13.2, -20.4, 8.6, -2.4],
      // Left mountain flank conifer grove
      [-15.6, -15.8, 10.8, -2.0],
      [-17.2, -12.6, 9.6, -2.5],
      [-15.4, -8.2, 11.2, -1.9],
      [-16.8, -2.4, 9.2, -2.3],
      [-15.6, 4.8, 10.4, -2.0],
      [-16.5, 10.6, 9.0, -2.3],
      // Right mountain flank conifer grove
      [15.4, -14.8, 10.4, -2.0],
      [17.0, -11.4, 9.2, -2.4],
      [15.2, -6.5, 11.0, -1.9],
      [16.8, 0.8, 9.4, -2.3],
      [15.5, 6.8, 10.6, -2.0],
      [16.4, 12.2, 8.8, -2.4],
      // Behind player baseline flanks
      [-11.8, 19.8, 9.6, -2.4],
      [11.4, 19.6, 10.0, -2.4],
    ];
    coniferSpecs.forEach(([px, pz, ph, py], idx) => {
      const shade = idx % 3 === 0 ? 0xd9f2c8 : idx % 3 === 1 ? 0xc2e6b0 : 0xe4f7d8;
      const tree = createPineTree(ph, shade);
      tree.position.set(px, py, pz);
      tree.rotation.y = idx * 1.17;
      this.group.add(tree);
    });
  }

  /**
   * INTRICATELY SCULPTED SINGLE CONTINUOUS 360° Taiwan Alpine Bamboo-Grass & Slate Cliff Terrain (ZERO Z-fighting!):
   * - High-resolution 88 x 260 continuous ring geometry sculpted with Ridged Multifractal FBM:
   *   1. Sharp knife-edge green bamboo-grass arêtes (合歡山／奇萊稜線) with branching radial buttress spurs,
   *      deep V-shaped eroded gullies, protruding dark rock outcrops, pale gray scree slides & subtle ridge hiking trails!
   *   2. Sheer mid-rear dark slate-and-fir mountain wall with deep vertical rock flutes & dark conifer forest ribbons!
   *   3. Far rugged hazy blue-gray crag massif rising behind the saddles!
   * - Paired with 512x512 Albedo + Bump Map on MeshStandardMaterial for razor-sharp sunlight & shadow chiseling!
   */
  _buildTaiwanAlpineMountainTerrain() {
    const radialSegs = 88;
    const angularSegs = 260;
    const rMin = 27;
    const rMax = 122;

    const vertCount = (radialSegs + 1) * (angularSegs + 1);
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const uCoords = new Float32Array(vertCount);
    const ridgeCrestMeta = new Float32Array(vertCount);
    const gullyMeta = new Float32Array(vertCount);
    const screeMeta = new Float32Array(vertCount);
    const trailMeta = new Float32Array(vertCount);
    const indices = [];

    let ptr = 0;
    for (let ir = 0; ir <= radialSegs; ir++) {
      const u = ir / radialSegs; // 0 (inner valley) -> 1 (outer rugged crag massif)
      const r = THREE.MathUtils.lerp(rMin, rMax, u);

      // 3-zone alpine composition matching the reference mountain photo:
      // Zone A: Sweeping grassy foreground hills & iconic twin-framing bamboo-grass ridges (u ~ 0.14..0.52)
      const foreKnollEnv = Math.exp(-Math.pow((u - 0.14) / 0.10, 2));
      const grassRidgeEnv = Math.exp(-Math.pow((u - 0.36) / 0.17, 2));
      // Zone B: Dramatic sheer dark slate-and-fir cliff wall right behind the saddle (u ~ 0.60..0.78)
      const cliffWallEnv = Math.exp(-Math.pow((u - 0.64) / 0.14, 2));
      // Zone C: Far jagged blue-gray rear crags framing the horizon (u ~ 0.80..0.98)
      const farCragEnv = Math.exp(-Math.pow((u - 0.87) / 0.14, 2));
      const innerFade = THREE.MathUtils.smoothstep(u, 0.02, 0.14);

      for (let ia = 0; ia <= angularSegs; ia++) {
        const v = ia / angularSegs;
        const ang = v * Math.PI * 2;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const x = cosA * r;
        const z = sinA * r;

        // World-space noise coordinates so angular seam at v=0 / v=1 is 100% seamless!
        const wx = x * 0.026;
        const wz = z * 0.026;

        // 1. Multi-octave Ridged Multifractal FBM -> sharp knife-edge arêtes & branching secondary spurs!
        const macroRidge = ridgedFbm2D(wx * 1.15 + 4.3, wz * 1.15 - 2.7, 5);
        const spurRibs = ridgedFbm2D(wx * 2.6 - 7.1, wz * 2.6 + 3.4, 4);
        const fineCrags = ridgedFbm2D(wx * 5.8 + 1.9, wz * 5.8 - 5.2, 3);
        const organicRoll = fbm2D(wx * 1.7 + 9.2, wz * 1.7 + 1.4, 4);

        // 2. Deliberate heroic framing directly in front of the player (-Z is ang = -PI/2 = 1.5*PI):
        //    * Soaring grassy bamboo peak on the left-north (-Z, -X) & crisp sweeping peak on right-north (-Z, +X)
        //    * Dramatic open valley saddle straight ahead (-Z) revealing the dark cliff wall, clouds & distant snow peak!
        const angDiff = (target) => {
          let d = ang - target;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          return d;
        };
        const northLeftPeak = Math.exp(-Math.pow(angDiff(-Math.PI * 0.68) / 0.34, 2)) * 18.5;
        const northRightPeak = Math.exp(-Math.pow(angDiff(-Math.PI * 0.31) / 0.30, 2)) * 15.8;
        const eastPeak = Math.exp(-Math.pow(angDiff(0.28) / 0.44, 2)) * 16.5;
        const southPeak = Math.exp(-Math.pow(angDiff(Math.PI * 0.56) / 0.48, 2)) * 17.0;
        const westPeak = Math.exp(-Math.pow(angDiff(Math.PI * 0.94) / 0.40, 2)) * 16.2;
        const saddleDip = 1.0 - Math.exp(-Math.pow(angDiff(-Math.PI * 0.50) / 0.17, 2)) * 0.46;

        const heroFrontPeaks = (northLeftPeak + northRightPeak + eastPeak + southPeak + westPeak) * saddleDip;

        // 3. Radial erosion gullies (V-shaped chutes running down mountain flanks!) & scree fans
        const gullyNoise = ridgedFbm2D(cosA * 6.5 + u * 2.8, sinA * 6.5 + u * 2.8, 3);
        const gullyCarve = Math.pow(Math.max(0, 0.52 - gullyNoise), 1.6) * 11.5;

        // 4. Sculpted height per alpine zone
        const foreKnolls = foreKnollEnv * (6.2 + organicRoll * 6.5 + spurRibs * 2.6);
        const grassyMain =
          grassRidgeEnv *
          (7.5 + heroFrontPeaks + macroRidge * 14.5 + spurRibs * 5.2 + fineCrags * 1.6 - gullyCarve * 0.65);

        // Sheer fluted dark slate-and-fir cliff wall behind the green saddle (iconic mid-back wall in Image 3!)
        const wallFlutes = ridgedFbm2D(cosA * 10.5 + 3.1, sinA * 10.5 - 1.8, 4);
        const cliffWallMask = 0.65 + 0.55 * Math.sin(ang * 2.0 + 2.2) + 0.35 * Math.cos(ang * 3.0 - 0.8);
        const sheerCliffWall =
          cliffWallEnv * (14.5 + cliffWallMask * 9.5 + macroRidge * 15.0 + wallFlutes * 6.2 - gullyCarve * 0.45);

        // Far serrated blue-gray crags (slightly dipped right in center-north so the sacred snow massif towers behind!)
        const snowWindowDip = 1.0 - Math.exp(-Math.pow(angDiff(-Math.PI * 0.47) / 0.22, 2)) * 0.42;
        const farCrags =
          farCragEnv * snowWindowDip * (16.5 + macroRidge * 21.0 + spurRibs * 9.5 + fineCrags * 3.8);

        const baseFloor = -16.5;
        const y = baseFloor + (foreKnolls + grassyMain + sheerCliffWall + farCrags) * innerFade;

        positions[ptr * 3] = x;
        positions[ptr * 3 + 1] = y;
        positions[ptr * 3 + 2] = z;
        uvs[ptr * 2] = v * 3.0;
        uvs[ptr * 2 + 1] = u * 1.4;
        uCoords[ptr] = u;
        ridgeCrestMeta[ptr] = macroRidge * 0.65 + spurRibs * 0.35;
        gullyMeta[ptr] = gullyCarve;
        screeMeta[ptr] = fineCrags;

        // Subtle alpine ridge hiking trail ribbon winding naturally along the foreground-mid green crests!
        const trailLine = Math.abs(u - (0.35 + Math.sin(ang * 3.0 + 0.6) * 0.045));
        trailMeta[ptr] = trailLine < 0.009 && u > 0.28 && u < 0.44 ? 1.0 - trailLine / 0.009 : 0.0;
        ptr++;
      }
    }

    const rowStride = angularSegs + 1;
    for (let ir = 0; ir < radialSegs; ir++) {
      for (let ia = 0; ia < angularSegs; ia++) {
        const a = ir * rowStride + ia;
        const b = a + 1;
        const c = (ir + 1) * rowStride + ia;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    // Compute Intricate Photo-Faithful Biome & Geological Vertex Coloring!
    const normAttr = geo.attributes.normal;
    const colors = new Float32Array(vertCount * 3);

    const colFirDeep = new THREE.Color(0x182e17);      // Dense dark alpine fir/conifer forest in valley saddles & cliff belts
    const colGrassShade = new THREE.Color(0x3f5e20);   // Shaded velvety olive bamboo grass
    const colGrassSun = new THREE.Color(0x6e8f30);     // Iconic sunlit Hehuanshan bamboo-grass green
    const colGrassGold = new THREE.Color(0xa6a544);    // Golden-straw sunlit tussock crests & foreground knolls
    const colTrailDirt = new THREE.Color(0xc5b899);    // Subtle narrow alpine mountain trail
    const colDarkSlate = new THREE.Color(0x343e47);    // Sheer exposed dark alpine slate cliff faces
    const colMidRock = new THREE.Color(0x5b666e);      // Rocky crag outcrops jutting through grassy flanks
    const colPaleScree = new THREE.Color(0x8e9599);    // Pale gray scree slides & eroded gravel chutes
    const colFarMassif = new THREE.Color(0x4b607a);    // Hazy cool blue-gray outer mountain range
    const sunDir = new THREE.Vector3(-0.60, 0.58, -0.54).normalize();
    const nVec = new THREE.Vector3();
    const tmp = new THREE.Color();

    for (let i = 0; i < vertCount; i++) {
      const x = positions[i * 3];
      const y = positions[i * 3 + 1];
      const z = positions[i * 3 + 2];
      const u = uCoords[i];
      nVec.fromBufferAttribute(normAttr, i).normalize();

      const ny = Math.abs(nVec.y); // 1.0 = gentle ridge, < 0.78 = steep sheer cliff
      const sunFace = THREE.MathUtils.clamp(nVec.dot(sunDir) * 0.5 + 0.5, 0, 1);
      const mottle = fbm2D(x * 0.085 + 2.1, z * 0.085 - 3.4, 3);
      const outcropNoise = ridgedFbm2D(x * 0.12 - 1.5, z * 0.12 + 4.7, 3);
      const ridgeVal = ridgeCrestMeta[i];
      const gully = gullyMeta[i];

      // 1. Base bamboo-grass & valley conifer vegetation
      if (y < -4.2) {
        tmp.copy(colFirDeep);
      } else if (y < 2.2) {
        const t = (y + 4.2) / 6.4;
        tmp.copy(colFirDeep).lerp(colGrassShade, THREE.MathUtils.smoothstep(t, 0.0, 1.0));
      } else if (y < 14.0) {
        const t = (y - 2.2) / 11.8;
        tmp.copy(colGrassShade).lerp(colGrassSun, THREE.MathUtils.clamp(t * 0.8 + sunFace * 0.35, 0, 1));
      } else {
        tmp.copy(colGrassSun).lerp(colGrassGold, THREE.MathUtils.clamp((y - 12.0) / 13.0, 0, 1));
      }

      // Mottled natural bamboo-grass golden/olive tonal variation (matching Image 3's foreground & sunlit slopes!)
      const goldPatch = THREE.MathUtils.smoothstep(mottle, 0.48, 0.78) * (u < 0.24 ? 0.65 : 0.32);
      tmp.lerp(colGrassGold, goldPatch * sunFace);
      if (mottle < 0.36 && u < 0.54) {
        tmp.lerp(colGrassShade, (0.36 - mottle) * 1.1);
      }

      // 2. Protruding rocky crag outcrops & eroded pale scree chutes on grassy mid-slopes!
      const steepness = THREE.MathUtils.smoothstep(0.86 - ny, 0.0, 0.26);
      const outcropMask = THREE.MathUtils.smoothstep(outcropNoise, 0.64, 0.82) * THREE.MathUtils.smoothstep(0.92 - ny, 0.0, 0.18);
      if (steepness > 0.01 || outcropMask > 0.01) {
        const rockTone = y > 13.5 && screeMeta[i] > 0.55 ? colPaleScree : steepness > 0.55 ? colDarkSlate : colMidRock;
        tmp.lerp(rockTone, Math.min(0.94, Math.max(steepness * 1.15, outcropMask * 0.85)));
      }
      // Pale gray scree gravel slides nestled inside deep eroded V-gullies
      if (gully > 1.25 && u < 0.58) {
        const screeStrength = THREE.MathUtils.clamp((gully - 1.25) / 2.2, 0, 0.78);
        tmp.lerp(colPaleScree, screeStrength);
      }

      // 3. Mid-rear sheer dark slate-and-fir cliff wall (interlaced dark charcoal rock & vertical deep fir strips!)
      const wallBand = THREE.MathUtils.smoothstep(u, 0.48, 0.62) * (1.0 - THREE.MathUtils.smoothstep(u, 0.75, 0.88));
      if (wallBand > 0.01) {
        const forestRibbon = fbm2D(x * 0.16 + 7.2, z * 0.16 - 5.1, 3);
        const wallCol = forestRibbon > 0.50 && ny > 0.56 ? colFirDeep : ny < 0.68 ? colDarkSlate : colMidRock;
        tmp.lerp(wallCol, wallBand * 0.88);
      }

      // 4. Subtle narrow sandy hiking trail line hugging green mountain ridge crests
      if (trailMeta[i] > 0.05 && ny > 0.75) {
        tmp.lerp(colTrailDirt, trailMeta[i] * 0.62);
      }

      // 5. Outer jagged rear range fades into atmospheric cool blue-gray alpine rock!
      const farMix = THREE.MathUtils.smoothstep(u, 0.72, 0.94);
      if (farMix > 0.01) {
        // Subtle ridge crest highlights on distant crags
        const farCol = ridgeVal > 0.66 ? colPaleScree : colFarMassif;
        tmp.lerp(farCol, farMix * 0.82);
      }

      // Subtle directional ambient occlusion darkening deep gullies & lifting sunlit arêtes
      const reliefAO = THREE.MathUtils.clamp(0.84 + ridgeVal * 0.24 - gully * 0.04, 0.68, 1.12);
      colors[i * 3] = Math.min(1, tmp.r * reliefAO);
      colors[i * 3 + 1] = Math.min(1, tmp.g * reliefAO);
      colors[i * 3 + 2] = Math.min(1, tmp.b * reliefAO);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const { map, bumpMap } = createAlpineSlopeTextures();
    const terrainMat = new THREE.MeshStandardMaterial({
      map,
      bumpMap,
      bumpScale: 1.45,
      vertexColors: true,
      roughness: 0.93,
      metalness: 0.0,
      flatShading: false,
      side: THREE.FrontSide,
    });
    const terrainMesh = new THREE.Mesh(geo, terrainMat);
    this.group.add(terrainMesh);
  }

  /**
   * Distant Sacred Jagged Snow-Capped Alpine Massif (參考雪山實景重製):
   * - Placed cleanly OUTSIDE the green bamboo-grass ring terrain (r ~ 134..144, ZERO geometric overlap / ZERO Z-fighting!)
   * - Rises majestically through the far saddle clouds with razor-sharp glacial flutes, dazzling snow-white sunlit faces,
   *   and crisp cobalt-blue shadow crevices against the deep cobalt high-altitude sky!
   */
  _buildDistantSnowPeakMassif() {
    const heroSnowRange = createSculptedSnowMountainRange({
      width: 155,
      depth: 40,
      heightScale: 52,
      segX: 132,
      segZ: 40,
      heroOffsetX: 0.14,
      baseY: -6.0,
      fogAffected: false,
      sunDir: new THREE.Vector3(-0.62, 0.56, 0.55),
    });
    heroSnowRange.position.set(6, 4.0, -142);
    heroSnowRange.rotation.y = -0.06;
    this.group.add(heroSnowRange);

    // Secondary distant snow-dusted ridge on the far eastern-north skyline for 360° alpine grandeur!
    const sideSnowRange = createSculptedSnowMountainRange({
      width: 118,
      depth: 32,
      heightScale: 38,
      segX: 90,
      segZ: 28,
      heroOffsetX: -0.18,
      baseY: -6.0,
      fogAffected: false,
      sunDir: new THREE.Vector3(-0.55, 0.58, 0.60),
    });
    sideSnowRange.position.set(118, 2.0, -86);
    sideSnowRange.rotation.y = -Math.PI * 0.34;
    this.group.add(sideSnowRange);
  }

  _buildUnifiedSeaOfClouds() {
    const geo = new THREE.PlaneGeometry(250, 250, 44, 44);
    geo.rotateX(-Math.PI / 2);
    const posAttr = geo.attributes.position;
    this.cloudSeaBaseY = new Float32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const billow = Math.sin(x * 0.065) * 1.15 + Math.cos(z * 0.058) * 1.05 + Math.sin((x + z) * 0.04) * 0.85;
      this.cloudSeaBaseY[i] = -8.4 + billow;
      posAttr.setY(i, this.cloudSeaBaseY[i]);
    }
    geo.computeVertexNormals();

    const cloudMat = new THREE.MeshLambertMaterial({
      color: 0xf4f9ff,
      emissive: 0xdbeafe,
      emissiveIntensity: 0.45,
      side: THREE.FrontSide,
    });
    this.cloudSeaMesh = new THREE.Mesh(geo, cloudMat);
    this.group.add(this.cloudSeaMesh);
  }

  /**
   * Billowing High-Altitude White Mountain Clouds drifting across the green mountain passes & snow peak shoulders
   * (Matching the dramatic clouds hugging the mid-elevation snow slopes in Image 1 & the right pass in Image 3!)
   */
  _buildHighAltitudeClouds() {
    const cloudTex = createCumulusCloudTexture();
    const specs = [
      // Clouds hugging the saddle & lower snow-peak shoulders directly ahead (-Z vista!)
      { ang: -1.48, dist: 124, y: 18, sx: 64, sy: 24, op: 0.82 },
      { ang: -1.24, dist: 118, y: 23, sx: 58, sy: 24, op: 0.88 },
      { ang: -1.78, dist: 126, y: 26, sx: 54, sy: 22, op: 0.80 },
      { ang: -1.02, dist: 108, y: 22, sx: 62, sy: 26, op: 0.90 },
      // Surrounding panoramic cumulus cloud banks
      { ang: -2.35, dist: 112, y: 28, sx: 48, sy: 20, op: 0.84 },
      { ang: -0.45, dist: 116, y: 27, sx: 54, sy: 22, op: 0.84 },
      { ang: 0.65, dist: 114, y: 28, sx: 52, sy: 21, op: 0.82 },
      { ang: 2.15, dist: 110, y: 26, sx: 48, sy: 19, op: 0.80 },
    ];
    specs.forEach((sp, i) => {
      const mat = new THREE.SpriteMaterial({
        map: cloudTex,
        color: 0xffffff,
        transparent: true,
        opacity: sp.op,
        alphaTest: 0.01,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(Math.cos(sp.ang) * sp.dist, sp.y, Math.sin(sp.ang) * sp.dist);
      sprite.scale.set(sp.sx, sp.sy, 1);
      this.group.add(sprite);
      this.skyClouds.push({ sprite, ang: sp.ang, dist: sp.dist, baseY: sp.y, speed: 0.0065 + i * 0.0012 });
    });
  }

  _buildScoreboard() {
    this.sb = createSharedScoreboardCanvas();
    const wood = createCelMaterial({ color: 0x78350f, bands: 2 });
    const board = new THREE.Group();
    board.position.set(7.6, 2.3, -0.5);
    board.rotation.y = -Math.PI / 2;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.25, 0.2), wood);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.35, 1.05), new THREE.MeshBasicMaterial({ map: this.sb.tex }));
    screen.position.z = 0.11;
    board.add(frame, screen);
    this.group.add(board);
    this.updateScoreboard3D(0, 0, 'ALPINE CLOUDS', 0, 0);
  }

  updateScoreboard3D(pScore, oScore, label = 'ALPINE CLOUDS', pSets = 0, oSets = 0) {
    this.sb.draw(pScore, oScore, label, pSets, oSets, '#38bdf8');
  }

  triggerNetWobble(impactPos = null) {
    this.net.trigger(impactPos);
  }

  triggerCrowdCheer() {}

  update(dt, env = null) {
    this.elapsed += dt;
    this.net.update(dt);
    this.birds.update(dt, this.elapsed);
    this.windIndicator.update(this.elapsed, env?.windVec);

    if (this.cloudSeaMesh && this.cloudSeaBaseY) {
      const posAttr = this.cloudSeaMesh.geometry.attributes.position;
      const t = this.elapsed * (0.55 + (env ? env.windSpeed * 0.08 : 0));
      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i);
        const z = posAttr.getZ(i);
        posAttr.setY(i, this.cloudSeaBaseY[i] + Math.sin(x * 0.05 + t) * 0.45 + Math.cos(z * 0.05 - t * 0.7) * 0.35);
      }
      posAttr.needsUpdate = true;
    }

    // Drift high-altitude white mountain clouds slowly across the alpine ridges!
    const cloudBoost = env ? 1 + env.windSpeed * 0.22 : 1;
    for (const c of this.skyClouds) {
      c.ang += dt * c.speed * cloudBoost;
      c.sprite.position.set(
        Math.cos(c.ang) * c.dist,
        c.baseY + Math.sin(this.elapsed * 0.3 + c.ang) * 0.8,
        Math.sin(c.ang) * c.dist
      );
    }
  }

  dispose() {
    this.scene.remove(this.group);
  }
}

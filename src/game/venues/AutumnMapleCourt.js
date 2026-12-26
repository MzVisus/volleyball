import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createCrowdController,
  createSharedScoreboardCanvas,
  createSkyShaderDome,
  createWindIndicator,
  fbm2D,
  ridgedFbm2D,
} from './VenueCommon.js';

/**
 * Venue #12 (Outdoor): AutumnMapleCourt (秋楓紅葉球場 — 室外場・楓樹群＋三款楓葉飄落＋地面落葉累積＋完整天候物理)
 * - 14 sculpted gnarled autumn maple trees ringing all 4 sides with rich crimson (#b91c1c),
 *   maple-orange (#ea580c), and warm golden-yellow (#eab308) palmate leaf clusters.
 * - Vintage brick-red & warm stone-gray outdoor hard-court (MeshStandardMaterial so EnvironmentSystem
 *   smoothly drives progressive Rain glossy wetness [roughness 0.85 -> 0.15] & Snow whitening!).
 * - 4 corner campus floodlight towers automatically activating in 🌙 月亮 (Night) & 🌇 黃昏 (Sunset) modes.
 * - 3 distinct transparent <canvas> Maple Leaf Textures (5-lobe crimson, fiery orange-red, golden autumn)
 *   tumbling & swaying in 3D wind + volleyball slipstream, landing strictly at y <= 0.02 into a 1,800-leaf
 *   Ground Maple Accumulation Pool with strong-wind gust lift-off!
 */

function createAutumnHardCourtTexture(baseHex, addSubtleLeaves = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle matte acrylic outdoor court grain
  for (let i = 0; i < 620; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,236,0.045)' : 'rgba(24,18,16,0.05)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3 + Math.random() * 5, 3 + Math.random() * 5);
  }

  // Warm autumn dappled sunlight spots & subtle stone patina on outer apron
  if (addSubtleLeaves) {
    for (let i = 0; i < 22; i++) {
      const gx = Math.random() * 512;
      const gy = Math.random() * 512;
      const gr = 28 + Math.random() * 52;
      const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
      grad.addColorStop(0, 'rgba(255, 226, 172, 0.16)');
      grad.addColorStop(1, 'rgba(255, 226, 172, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }
    const leafCols = ['rgba(185,28,28,0.58)', 'rgba(234,88,12,0.58)', 'rgba(234,179,8,0.62)', 'rgba(154,52,18,0.50)'];
    for (let i = 0; i < 160; i++) {
      ctx.save();
      ctx.translate(Math.random() * 512, Math.random() * 512);
      ctx.rotate(Math.random() * Math.PI * 2);
      ctx.fillStyle = leafCols[i % leafCols.length];
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.5 + Math.random() * 3.5, 3.2 + Math.random() * 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(addSubtleLeaves ? 5 : 4, addSubtleLeaves ? 6 : 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createAutumnParkGroundTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  // Warm muted autumn olive-moss park grass ground
  ctx.fillStyle = '#5a6830';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 42; i++) {
    const gx = Math.random() * 512;
    const gy = Math.random() * 512;
    const gr = 32 + Math.random() * 68;
    const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
    grad.addColorStop(0, i % 3 === 0 ? 'rgba(180, 120, 42, 0.22)' : 'rgba(62, 74, 30, 0.24)');
    grad.addColorStop(1, 'rgba(90, 104, 48, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fill();
  }

  const bladeCols = ['#485424', '#637032', '#7a843a', '#9c863a', '#b95c26', '#9e2b20'];
  for (let i = 0; i < 4800; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const ang = Math.random() * Math.PI * 2;
    const len = 5 + Math.random() * 8;
    ctx.strokeStyle = bladeCols[i % 12 === 0 ? 4 + (i % 2) : i % 4];
    ctx.lineWidth = 1.0 + Math.random() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Helper: Draws a crisp botanical 5-lobed Japanese Maple leaf (五裂楓葉) onto a Canvas 2D context!
 */
function drawPalmateMapleLeaf(ctx, cx, cy, size, fillStyle, veinStyle, rot = 0, aspect = 1.0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.scale(aspect, 1.0);

  // 5 radiating pointed lobes (classic Japanese Momiji silhouette!)
  const lobes = [
    { ang: -Math.PI * 0.5, len: 1.05, spread: 0.24 }, // Center tall lobe
    { ang: -Math.PI * 0.80, len: 0.86, spread: 0.22 }, // Upper-left lobe
    { ang: -Math.PI * 0.20, len: 0.86, spread: 0.22 }, // Upper-right lobe
    { ang: -Math.PI * 1.08, len: 0.56, spread: 0.20 }, // Lower-left lobe
    { ang: Math.PI * 0.08, len: 0.56, spread: 0.20 }, // Lower-right lobe
  ];

  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.24);
  // Build continuous serrated palmate contour going clockwise from bottom-left -> top -> bottom-right
  const ordered = [lobes[3], lobes[1], lobes[0], lobes[2], lobes[4]];
  ordered.forEach((lb, idx) => {
    const tipX = Math.cos(lb.ang) * size * lb.len;
    const tipY = Math.sin(lb.ang) * size * lb.len;
    const leftX = Math.cos(lb.ang - lb.spread) * size * lb.len * 0.44;
    const leftY = Math.sin(lb.ang - lb.spread) * size * lb.len * 0.44;
    const rightX = Math.cos(lb.ang + lb.spread) * size * lb.len * 0.44;
    const rightY = Math.sin(lb.ang + lb.spread) * size * lb.len * 0.44;
    if (idx === 0) {
      ctx.quadraticCurveTo(leftX * 0.7, leftY * 0.7 + size * 0.14, tipX, tipY);
    } else {
      ctx.quadraticCurveTo(leftX, leftY, tipX, tipY);
    }
    ctx.quadraticCurveTo(rightX, rightY, Math.cos(lb.ang + lb.spread * 1.35) * size * 0.26, Math.sin(lb.ang + lb.spread * 1.35) * size * 0.26);
  });
  ctx.lineTo(0, size * 0.24);
  ctx.closePath();
  ctx.fill();

  // Delicate leaf veins & tiny stem
  if (veinStyle) {
    ctx.strokeStyle = veinStyle;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.0, size * 0.055);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.54);
    ctx.lineTo(0, size * 0.16);
    ordered.forEach((lb) => {
      ctx.moveTo(0, size * 0.16);
      ctx.lineTo(Math.cos(lb.ang) * size * lb.len * 0.72, Math.sin(lb.ang) * size * lb.len * 0.72);
    });
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Generates 3 Distinct Transparent Maple Leaf CanvasTextures (128x128, strictly transparent rgba(0,0,0,0) background!)
 *   0: Classic 5-lobe Crimson Red Maple Leaf (#b91c1c)
 *   1: Fiery Orange-Red Japanese Maple Leaf (#ea580c)
 *   2: Warm Golden-Yellow Autumn Leaf (#eab308)
 */
function createThreeMapleLeafTextures() {
  const makeLeafTex = (kind) => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);

    if (kind === 'crimson') {
      const grad = ctx.createRadialGradient(64, 68, 6, 64, 58, 56);
      grad.addColorStop(0.0, '#dc2626');
      grad.addColorStop(0.55, '#b91c1c');
      grad.addColorStop(1.0, '#7f1d1d');
      drawPalmateMapleLeaf(ctx, 64, 68, 52, grad, 'rgba(254, 202, 202, 0.52)', 0, 1.0);
    } else if (kind === 'orange') {
      const grad = ctx.createRadialGradient(64, 70, 6, 64, 58, 54);
      grad.addColorStop(0.0, '#fb923c');
      grad.addColorStop(0.52, '#ea580c');
      grad.addColorStop(1.0, '#b91c1c');
      drawPalmateMapleLeaf(ctx, 64, 68, 50, grad, 'rgba(255, 237, 213, 0.56)', 0.08, 0.92);
    } else {
      // Warm Golden-Yellow Autumn Maple / Ginkgo-tinted serrated autumn leaf
      const grad = ctx.createRadialGradient(64, 70, 6, 64, 58, 54);
      grad.addColorStop(0.0, '#fde047');
      grad.addColorStop(0.58, '#eab308');
      grad.addColorStop(1.0, '#ca8a04');
      drawPalmateMapleLeaf(ctx, 64, 68, 49, grad, 'rgba(133, 77, 14, 0.52)', -0.06, 1.08);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return [makeLeafTex('crimson'), makeLeafTex('orange'), makeLeafTex('gold')];
}

/**
 * Generates Lush Painterly Autumn Maple Canopy Spray Textures (256x256, transparent background!)
 * Mixing Crimson (#b91c1c), Maple Orange (#ea580c), and Warm Golden-Yellow (#eab308) with airy sunlit gaps!
 */
function createMapleCanopySprayTexture(variant = 'crimson') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  const palettes = {
    crimson: ['#7f1d1d', '#991b1b', '#b91c1c', '#dc2626', '#ea580c', '#ef4444'],
    orange: ['#9a3412', '#c2410c', '#ea580c', '#f97316', '#b91c1c', '#eab308'],
    gold: ['#a16207', '#ca8a04', '#eab308', '#facc15', '#f59e0b', '#ea580c'],
  };
  const palette = palettes[variant] || palettes.crimson;

  // Delicate dark brown maple twig skeleton visible through foliage gaps
  ctx.strokeStyle = 'rgba(58, 36, 26, 0.78)';
  ctx.lineCap = 'round';
  for (let t = 0; t < 6; t++) {
    const ang = (t / 6) * Math.PI * 2 + 0.35;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(128, 134);
    ctx.quadraticCurveTo(
      128 + Math.cos(ang + 0.22) * 44,
      128 + Math.sin(ang + 0.22) * 44,
      128 + Math.cos(ang) * 86,
      128 + Math.sin(ang) * 86
    );
    ctx.stroke();
  }

  // Soft warm foliage interior glow core (kept lacy so gnarled branches shine through!)
  const coreCols = {
    crimson: 'rgba(185, 28, 28, 0.36)',
    orange: 'rgba(234, 88, 12, 0.36)',
    gold: 'rgba(234, 179, 8, 0.36)',
  };
  const haze = ctx.createRadialGradient(128, 128, 10, 128, 128, 100);
  haze.addColorStop(0.0, coreCols[variant] || coreCols.crimson);
  haze.addColorStop(0.65, 'rgba(234, 88, 12, 0.12)');
  haze.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = haze;
  ctx.beginPath();
  ctx.arc(128, 128, 100, 0, Math.PI * 2);
  ctx.fill();

  // Layer 62 crisp 5-lobed maple leaves organically across the cluster!
  for (let i = 0; i < 62; i++) {
    const rNorm = Math.pow(Math.random(), 0.72);
    const rad = rNorm * 100;
    const ang = Math.random() * Math.PI * 2;
    const lx = 128 + Math.cos(ang) * rad;
    const ly = 128 + Math.sin(ang) * rad;
    const leafR = (13.5 + Math.random() * 9.5) * (1.06 - rNorm * 0.22);
    const col = palette[Math.floor(Math.random() * palette.length)];
    drawPalmateMapleLeaf(ctx, lx, ly, leafR, col, null, Math.random() * Math.PI * 2, 0.92 + Math.random() * 0.16);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a graceful gnarled Japanese Autumn Maple Tree (dark brown twisting trunk & spreading boughs)
 * and appends mixed Crimson / Orange / Golden foliage cluster transforms into shared InstancedMesh buckets!
 */
function buildAutumnMapleTree(worldX, worldZ, scale, yaw, dominantVariant, barkMat, foliageBuckets) {
  const tree = new THREE.Group();
  tree.position.set(worldX, 0, worldZ);
  tree.rotation.y = yaw;

  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  const toWorld = (lx, ly, lz) => {
    const sx = lx * scale;
    const sy = ly * scale;
    const sz = lz * scale;
    return new THREE.Vector3(worldX + sx * cosY + sz * sinY, sy, worldZ - sx * sinY + sz * cosY);
  };

  // Pick foliage cluster color: mostly the tree's dominant autumn shade with natural multi-color transitions!
  const pickBucket = () => {
    const r = Math.random();
    if (r < 0.68) return foliageBuckets[dominantVariant];
    if (dominantVariant === 'crimson') return r < 0.88 ? foliageBuckets.orange : foliageBuckets.gold;
    if (dominantVariant === 'orange') return r < 0.85 ? foliageBuckets.crimson : foliageBuckets.gold;
    return r < 0.85 ? foliageBuckets.orange : foliageBuckets.crimson;
  };

  const makeBranchTube = (pts, rStart, rEnd, radialSegs = 6, tubularSegs = 7) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x * scale, y * scale, z * scale)));
    const geo = new THREE.TubeGeometry(curve, tubularSegs, 1.0, radialSegs, false);
    const pos = geo.attributes.position;
    const center = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i <= tubularSegs; i++) {
      const t = i / tubularSegs;
      const rad = THREE.MathUtils.lerp(rStart, rEnd, t) * scale;
      curve.getPointAt(t, center);
      for (let j = 0; j <= radialSegs; j++) {
        const idx = i * (radialSegs + 1) + j;
        v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(rad).add(center);
        pos.setXYZ(idx, v.x, v.y, v.z);
      }
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, barkMat);
    mesh.castShadow = true;
    return mesh;
  };

  // 1. Gnarled curving dark-brown Japanese maple trunk forking organically at ~2.1m
  const leanX = (Math.random() - 0.5) * 0.38;
  const leanZ = (Math.random() - 0.5) * 0.38;
  tree.add(
    makeBranchTube(
      [
        [0, 0, 0],
        [leanX * 0.45, 0.88, leanZ * 0.45],
        [leanX * 0.88, 1.72, leanZ * 0.88],
        [leanX, 2.42, leanZ],
      ],
      0.32,
      0.20,
      7,
      6
    )
  );

  // 2. Six sweeping layered umbrella boughs with secondary forks & fluffy fiery autumn maple clusters
  const boughCount = 6;
  for (let b = 0; b < boughCount; b++) {
    const baseAng = (b / boughCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.34;
    const spread = 3.1 + Math.random() * 1.25;
    const apexY = 4.9 + Math.random() * 1.25;
    const startY = 1.85 + (b % 3) * 0.26;
    const dx = Math.cos(baseAng);
    const dz = Math.sin(baseAng);

    const p0 = [leanX * 0.85, startY, leanZ * 0.85];
    const p1 = [leanX + dx * spread * 0.38, startY + (apexY - startY) * 0.55, leanZ + dz * spread * 0.38];
    const p2 = [leanX + dx * spread * 0.74, apexY * 0.94, leanZ + dz * spread * 0.74];
    const p3 = [leanX + dx * spread, apexY + 0.08, leanZ + dz * spread];

    tree.add(makeBranchTube([p0, p1, p2, p3], 0.145, 0.044, 5, 6));

    for (let s = 0; s < 2; s++) {
      const forkAng = baseAng + (s === 0 ? -0.50 : 0.50) + (Math.random() - 0.5) * 0.22;
      const fLen = 1.55 + Math.random() * 0.85;
      const sx = p1[0] + Math.cos(forkAng) * fLen * 0.54;
      const sz = p1[2] + Math.sin(forkAng) * fLen * 0.54;
      const sy = p1[1] + 1.05 + Math.random() * 0.70;
      const ex = p1[0] + Math.cos(forkAng) * fLen;
      const ez = p1[2] + Math.sin(forkAng) * fLen;
      const ey = sy + 0.42;

      tree.add(makeBranchTube([p1, [sx, sy, sz], [ex, ey, ez]], 0.08, 0.026, 4, 5));

      [
        [ex, ey, ez, 2.0 + Math.random() * 0.52],
        [sx, sy + 0.22, sz, 1.72 + Math.random() * 0.42],
      ].forEach(([bx, by, bz, bSize]) => {
        pickBucket().push({
          pos: toWorld(bx, by, bz),
          size: bSize * scale,
          rotY: Math.random() * Math.PI,
          tilt: (Math.random() - 0.5) * 0.36,
          phase: Math.random() * Math.PI * 2,
        });
      });
    }

    [p2, p3].forEach(([bx, by, bz], idx) => {
      pickBucket().push({
        pos: toWorld(bx, by + 0.1, bz),
        size: (idx === 1 ? 2.15 : 1.88) * scale * (0.88 + Math.random() * 0.25),
        rotY: Math.random() * Math.PI,
        tilt: (Math.random() - 0.5) * 0.34,
        phase: Math.random() * Math.PI * 2,
      });
    });
  }

  // 3. Central tall crown shoot & warm autumn crown canopy
  const crownTop = [leanX + 0.1, 6.25, leanZ - 0.08];
  tree.add(
    makeBranchTube(
      [
        [leanX, 2.32, leanZ],
        [leanX - 0.18, 4.12, leanZ + 0.14],
        crownTop,
      ],
      0.125,
      0.036,
      5,
      5
    )
  );
  for (let c = 0; c < 4; c++) {
    const a = (c / 4) * Math.PI * 2 + 0.45;
    pickBucket().push({
      pos: toWorld(crownTop[0] + Math.cos(a) * 1.25, crownTop[1] + (c % 2) * 0.45, crownTop[2] + Math.sin(a) * 1.25),
      size: (2.1 + Math.random() * 0.48) * scale,
      rotY: Math.random() * Math.PI,
      tilt: (Math.random() - 0.5) * 0.30,
      phase: Math.random() * Math.PI * 2,
    });
  }

  return tree;
}

export class AutumnMapleCourt {
  constructor(scene) {
    this.id = 'autumn_maple';
    this.displayName = '秋楓紅葉球場';
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.elapsed = 0;
    this.canopyLayers = [];
    this.floodlightCones = [];
    this.floodlightLamps = [];
    // 3 airborne maple leaf groups + 3 ground accumulation pool groups (crimson / orange / gold!)
    this.airLeafGroups = [];
    this.groundLeafGroups = [];
    this.groundLeafActiveTotal = 0;
    this._dummy = new THREE.Object3D();

    this._buildAutumnSkyAndLighting();
    this._buildBrickRedAutumnCourt();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0x44403c, padColor: 0xb91c1c, tapeColor: 0xfef3c7 });
    this.windIndicator = createWindIndicator(this.group, 6.2, -3.5);
    this._buildFloodlightTowers();
    this._buildMapleGroveAndAutumnHills();
    this._buildMapleLeafParticleAndGroundPools();
    this._buildScoreboard();
    this._buildAutumnStudents();
  }

  _buildAutumnSkyAndLighting() {
    this.scene.background = new THREE.Color(0x5b8ec9);
    this.scene.fog = new THREE.Fog(0xead9c5, 48, 152);

    // Crisp, clear autumn sky warming gently toward golden-amber on the horizon
    const skyDome = createSkyShaderDome({
      radius: 145,
      zenithColor: 0x1d4e89,
      midColor: 0x6ea8d8,
      horizonColor: 0xfde2b8,
      sunColor: 0xfff8dc,
      sunGlowColor: 0xf59e0b,
      sunDirection: new THREE.Vector3(-0.56, 0.34, -0.76),
      sunSize: 0.032,
      sunGlowPower: 7.0,
      sunIntensity: 0.96,
      showSun: true,
    });
    this.skyDomeMesh = skyDome.mesh;
    this.skyUniforms = skyDome.uniforms;
    this.skyFlareSprite = skyDome.flareSprite;
    this.group.add(skyDome.mesh);

    const hemi = new THREE.HemisphereLight(0xfff1d6, 0x5c3c24, 1.08);
    this.group.add(hemi);

    // Warm autumn oblique golden sunlight casting long crisp shadows across the brick-red court!
    const sun = new THREE.DirectionalLight(0xffe4b5, 2.25);
    sun.position.set(-18, 14.5, -14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 56;
    sun.shadow.camera.left = -16;
    sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 17;
    sun.shadow.camera.bottom = -17;
    sun.shadow.bias = -0.0005;
    this.group.add(sun);
  }

  _buildBrickRedAutumnCourt() {
    // Surrounding autumn park lawn (MeshStandardMaterial -> automatically responds to Rain wet & Snow accumulation!)
    const parkGroundMat = new THREE.MeshStandardMaterial({
      map: createAutumnParkGroundTexture(),
      roughness: 0.90,
      metalness: 0.0,
    });
    const parkGround = new THREE.Mesh(new THREE.PlaneGeometry(175, 175), parkGroundMat);
    parkGround.rotation.x = -Math.PI / 2;
    parkGround.position.y = -0.04;
    parkGround.receiveShadow = true;
    this.group.add(parkGround);

    // Warm Stone-Gray Outer Hard-Court Apron (暖灰戶外硬地圍邊)
    const warmGrayApronMat = new THREE.MeshStandardMaterial({
      map: createAutumnHardCourtTexture('#8c857d', true),
      roughness: 0.85,
      metalness: 0.02,
    });
    const apron = new THREE.Mesh(new THREE.BoxGeometry(24, 0.04, 32), warmGrayApronMat);
    apron.position.y = -0.022;
    apron.receiveShadow = true;
    this.group.add(apron);

    // Vintage Brick-Red Outdoor Hard-Court Playing Surface (復古磚紅戶外硬地球場)
    const brickRedCourtMat = new THREE.MeshStandardMaterial({
      map: createAutumnHardCourtTexture('#a34334', false),
      roughness: 0.84,
      metalness: 0.02,
    });
    const courtSlab = new THREE.Mesh(
      new THREE.BoxGeometry(COURT.WIDTH + 0.14, 0.036, COURT.LENGTH + 0.14),
      brickRedCourtMat
    );
    courtSlab.position.y = -0.014;
    courtSlab.receiveShadow = true;
    addInvertedHullOutline(courtSlab, { color: 0x2b1612, thickness: 0.022, distanceScale: 0.001 });
    this.group.add(courtSlab);

    addStandardCourtLines(this.group, 0xfefce8, 0.078, 0.008);

    // Soft Warm Crimson-Orange Fallen Leaf Drifts tucked into outer court corners
    const driftCols = [0xb91c1c, 0xea580c, 0xd97706];
    [
      [-9.5, -12.4, 4.6, 3.3, 0],
      [9.4, -11.6, 4.2, 3.6, 1],
      [-9.8, 3.8, 3.8, 5.2, 2],
      [9.6, 8.4, 4.1, 4.2, 0],
      [0, -14.4, 8.6, 2.2, 1],
    ].forEach(([dx, dz, dw, dl, ci]) => {
      const driftMat = new THREE.MeshBasicMaterial({
        color: driftCols[ci],
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      const patch = new THREE.Mesh(new THREE.CircleGeometry(1, 14), driftMat);
      patch.rotation.x = -Math.PI / 2;
      patch.scale.set(dw, dl, 1);
      patch.position.set(dx, 0.0025, dz);
      this.group.add(patch);
    });
  }

  /**
   * 4 Campus Corner Stadium Floodlight Towers:
   * - Automatically toggle ON with warm glowing floodlight beams when player switches to 🌙 月亮 (Night) or 🌇 黃昏!
   */
  _buildFloodlightTowers() {
    const poleMat = createCelMaterial({ color: 0x475569, bands: 2, shadowTint: 0x1e293b });
    const headMat = createCelMaterial({ color: 0x1e293b, bands: 2 });

    const towers = [
      [-11.2, -14.6, Math.PI * 0.22],
      [11.2, -14.6, -Math.PI * 0.22],
      [-11.2, 14.6, Math.PI * 0.78],
      [11.2, 14.6, -Math.PI * 0.78],
    ];
    towers.forEach(([tx, tz, yaw]) => {
      const tower = new THREE.Group();
      tower.position.set(tx, 0, tz);
      tower.rotation.y = yaw;

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 10.6, 8), poleMat);
      pole.position.y = 5.3;
      pole.castShadow = true;
      tower.add(pole);

      const crossbar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.16), headMat);
      crossbar.position.set(0, 10.55, 0.15);
      tower.add(crossbar);

      [-0.65, 0.65].forEach((lx) => {
        const housing = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.24), headMat);
        housing.position.set(lx, 10.72, 0.22);
        housing.rotation.x = 0.42;
        tower.add(housing);

        const lamp = new THREE.Mesh(
          new THREE.PlaneGeometry(0.48, 0.26),
          new THREE.MeshBasicMaterial({ color: 0x64748b })
        );
        lamp.position.set(lx, 10.68, 0.35);
        lamp.rotation.x = 0.42;
        tower.add(lamp);
        this.floodlightLamps.push(lamp);
      });

      // Soft volumetric light beam cone (shown in Night / Sunset mode via EnvironmentSystem!)
      const coneGeo = new THREE.ConeGeometry(5.6, 11.8, 16, 1, true);
      const coneMat = new THREE.MeshBasicMaterial({
        color: 0xfff3c4,
        transparent: true,
        opacity: 0.085,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(0, 5.2, 2.7);
      cone.rotation.x = -0.42;
      cone.visible = false;
      tower.add(cone);
      this.floodlightCones.push(cone);

      this.group.add(tower);
    });
  }

  _buildMapleGroveAndAutumnHills() {
    // Low Japanese campus brick-and-stone garden curb + wooden benches
    const stoneMat = createCelMaterial({ color: 0xa8a29e, bands: 2, shadowTint: 0x57534e });
    const woodMat = createCelMaterial({ color: 0x92400e, bands: 2, shadowTint: 0x451a03 });
    const hedgeMat = createCelMaterial({ color: 0x854d0e, bands: 2, shadowTint: 0x451a03 });

    [-12.2, 12.2].forEach((x) => {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.45, 32.4), stoneMat);
      curb.position.set(x, 0.225, 0);
      this.group.add(curb);

      // Autumn-tinted low campus shrubbery strip outside curb
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.52, 29), hedgeMat);
      strip.position.set(x + (x < 0 ? -1.25 : 1.25), 0.26, 0);
      this.group.add(strip);
    });
    [-16.2, 16.2].forEach((z) => {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(24.8, 0.45, 0.38), stoneMat);
      curb.position.set(0, 0.225, z);
      this.group.add(curb);
    });

    [-4.5, 4.5].forEach((bz) => {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.46, 3.8), woodMat);
      bench.position.set(8.6, 0.23, bz);
      this.group.add(bench);
    });

    // === 14 Sculpted Japanese Autumn Maple Trees Ringing All 4 Sides! ===
    // Mixing Deep Crimson (#b91c1c), Maple Orange (#ea580c) & Warm Golden-Yellow (#eab308)!
    const barkMat = createCelMaterial({ color: 0x3b261c, bands: 2, shadowTint: 0x1a100b, rimStrength: 0.16 });
    const foliageBuckets = { crimson: [], orange: [], gold: [] };

    const treeSpecs = [
      [-15.8, -14.2, 1.24, 'crimson'],
      [-16.2, -5.8, 1.20, 'orange'],
      [-16.0, 2.8, 1.25, 'gold'],
      [-15.5, 11.8, 1.18, 'crimson'],
      [15.6, -13.5, 1.22, 'gold'],
      [16.2, -4.5, 1.28, 'crimson'],
      [15.8, 5.2, 1.20, 'orange'],
      [15.4, 13.0, 1.16, 'gold'],
      [-10.4, -21.0, 1.32, 'crimson'],
      [-2.4, -21.8, 1.35, 'orange'],
      [6.4, -21.2, 1.32, 'gold'],
      [13.4, -20.5, 1.26, 'crimson'],
      [-7.2, 20.6, 1.16, 'orange'],
      [7.2, 20.2, 1.20, 'crimson'],
    ];
    treeSpecs.forEach(([tx, tz, sc, variant]) => {
      const t = buildAutumnMapleTree(tx, tz, sc, Math.random() * Math.PI * 2, variant, barkMat, foliageBuckets);
      this.group.add(t);
    });

    // Crossed 3-plane foliage cluster geometry for rich 3D volume from all viewing angles!
    const buildCrossedSprayGeometry = () => {
      const p1 = new THREE.PlaneGeometry(1, 1);
      const p2 = new THREE.PlaneGeometry(1, 1);
      p2.rotateY(Math.PI * 0.5);
      const p3 = new THREE.PlaneGeometry(1, 1);
      p3.rotateX(Math.PI * 0.34);

      const geos = [p1, p2, p3];
      const positions = [];
      const normals = [];
      const uvs = [];
      const indices = [];
      let vOff = 0;
      geos.forEach((g) => {
        const p = g.attributes.position;
        const n = g.attributes.normal;
        const u = g.attributes.uv;
        for (let i = 0; i < p.count; i++) {
          positions.push(p.getX(i), p.getY(i), p.getZ(i));
          normals.push(n.getX(i), n.getY(i), n.getZ(i));
          uvs.push(u.getX(i), u.getY(i));
        }
        const idx = g.index;
        for (let i = 0; i < idx.count; i++) {
          indices.push(idx.getX(i) + vOff);
        }
        vOff += p.count;
      });
      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      merged.setIndex(indices);
      return merged;
    };

    const sprayGeo = buildCrossedSprayGeometry();
    const emissiveHex = { crimson: 0x5c1414, orange: 0x6b2808, gold: 0x634a06 };
    const mountCanopyLayer = (items, variant) => {
      if (!items.length) return;
      const mat = new THREE.MeshLambertMaterial({
        map: createMapleCanopySprayTexture(variant),
        alphaTest: 0.22,
        side: THREE.DoubleSide,
        emissive: emissiveHex[variant],
        emissiveIntensity: 0.24,
      });
      const im = new THREE.InstancedMesh(sprayGeo, mat, items.length);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      const dummy = this._dummy;
      items.forEach((it, idx) => {
        dummy.position.copy(it.pos);
        dummy.rotation.set(it.tilt, it.rotY, it.tilt * 0.6);
        dummy.scale.setScalar(it.size);
        dummy.updateMatrix();
        im.setMatrixAt(idx, dummy.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      this.group.add(im);
      this.canopyLayers.push({ mesh: im, items });
    };

    mountCanopyLayer(foliageBuckets.crimson, 'crimson');
    mountCanopyLayer(foliageBuckets.orange, 'orange');
    mountCanopyLayer(foliageBuckets.gold, 'gold');

    // Distant Autumn Foliage-Clad Mountain Backdrop + Classic Campus Pavilion Silhouette
    this._buildDistantAutumnMountains();
  }

  _buildDistantAutumnMountains() {
    // Single continuous sculpted autumn-foliage ridge on the far northern horizon (-Z = -96, ZERO Z-fighting!)
    const segX = 88;
    const segZ = 24;
    const w = 152;
    const d = 44;
    const geo = new THREE.PlaneGeometry(w, d, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const colPineBase = new THREE.Color(0x2d4026);
    const colCrimsonPatch = new THREE.Color(0x9e2a20);
    const colOrangePatch = new THREE.Color(0xc95b1e);
    const colGoldPatch = new THREE.Color(0xcfa029);
    const colSlateCrest = new THREE.Color(0x525c69);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const nx = x / (w * 0.5);
      const nz = z / (d * 0.5);
      const envZ = Math.pow(Math.max(0, 1 - nz * nz), 1.3);
      const ridge = ridgedFbm2D(nx * 4.5 + 1.8, nz * 3.0 - 1.2, 4);
      const leftMtn = Math.exp(-Math.pow((nx + 0.34) / 0.30, 2)) * 24.0;
      const rightMtn = Math.exp(-Math.pow((nx - 0.28) / 0.34, 2)) * 27.0;
      const midSaddle = Math.exp(-Math.pow(nx / 0.55, 2)) * 12.0;
      const y = (Math.max(leftMtn, rightMtn, midSaddle) + ridge * 10.5) * envZ - 2.0;
      pos.setY(i, y);

      // Rich Japanese Kyoto-style autumn patchwork mountainside (紅葉山景!)
      const patch = fbm2D(x * 0.075 + 2.4, z * 0.075 - 1.9, 3);
      if (patch < 0.34) tmp.copy(colPineBase);
      else if (patch < 0.52) tmp.copy(colCrimsonPatch);
      else if (patch < 0.70) tmp.copy(colOrangePatch);
      else tmp.copy(colGoldPatch);

      if (y > 22) tmp.lerp(colSlateCrest, THREE.MathUtils.clamp((y - 22) / 10, 0, 0.55));
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mtn = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.0, flatShading: false })
    );
    mtn.position.set(0, 0, -96);
    this.group.add(mtn);

    // Classic Japanese school campus tiled-roof pavilion peeking behind the maple grove
    const roofMat = createCelMaterial({ color: 0x3b2f2f, bands: 2, shadowTint: 0x1c1414 });
    const wallMat = createCelMaterial({ color: 0xf3e9d7, bands: 2, shadowTint: 0xa89b88 });
    const pav = new THREE.Group();
    pav.position.set(-14.5, 0, -34);
    const body = new THREE.Mesh(new THREE.BoxGeometry(11, 5.2, 7), wallMat);
    body.position.y = 2.6;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(8.5, 3.6, 4), roofMat);
    roof.position.y = 6.9;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.25, 1.0, 0.85);
    pav.add(body, roof);
    this.group.add(pav);
  }

  /**
   * 3-Texture Airborne Falling Maple Leaves (360 leaves) + 1,800-Leaf Ground Accumulation Pool:
   * - Strictly transparent <canvas> textures (Crimson 5-lobe, Orange-Red, Golden Autumn) with alphaTest & depthWrite: false!
   * - Leaves sway side-to-side, tumble slowly in 3D, tilt dynamically with Wind Speed, react to volleyball slipstream,
   *   and deposit onto the Ground Maple Pool strictly upon touching y <= 0.02!
   */
  _buildMapleLeafParticleAndGroundPools() {
    const leafTextures = createThreeMapleLeafTextures();
    const leafQuadGeo = new THREE.PlaneGeometry(0.24, 0.24);
    const dummy = this._dummy;

    const airPerType = 120; // 360 airborne maple leaves total
    const groundPerType = 600; // 1,800 settled ground maple leaves total

    leafTextures.forEach((tex, typeIdx) => {
      // 1. Airborne tumbling maple leaves for this leaf texture
      const airMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.14,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const airMesh = new THREE.InstancedMesh(leafQuadGeo, airMat, airPerType);
      airMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      airMesh.frustumCulled = false;

      const airData = [];
      for (let i = 0; i < airPerType; i++) {
        airData.push({
          pos: new THREE.Vector3((Math.random() - 0.5) * 28, 0.3 + Math.random() * 11.5, (Math.random() - 0.5) * 34),
          vel: new THREE.Vector3(0, 0, 0),
          rot: new THREE.Euler(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28),
          rotSpd: new THREE.Vector3(
            (Math.random() - 0.5) * 1.8,
            (Math.random() - 0.5) * 2.1,
            (Math.random() - 0.5) * 1.5
          ),
          fallSpeed: 0.44 + Math.random() * 0.36 + typeIdx * 0.03,
          swayPhase: Math.random() * Math.PI * 2,
          swayFreq: 1.15 + Math.random() * 0.65,
          scale: 0.78 + Math.random() * 0.58,
        });
      }
      this.group.add(airMesh);
      this.airLeafGroups.push({ mesh: airMesh, data: airData, typeIdx });

      // 2. Ground Maple Leaf Accumulation Pool for this leaf texture (600 slots each -> 1,800 total!)
      const groundMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.14,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const groundMesh = new THREE.InstancedMesh(leafQuadGeo, groundMat, groundPerType);
      groundMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      groundMesh.frustumCulled = false;

      const slots = [];
      const initialSeed = 42; // 126 lightly scattered fallen maple leaves at match start -> thickens progressively!
      for (let i = 0; i < groundPerType; i++) {
        const slot = { active: false, x: 0, z: 0, yaw: Math.random() * 6.28, scale: 0.85 + Math.random() * 0.62 };
        if (i < initialSeed) {
          const spot = this._pickNaturalLeafRestingSpot((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 32);
          slot.active = true;
          slot.x = spot.x;
          slot.z = spot.z;
          dummy.position.set(slot.x, 0.004 + ((i + typeIdx) % 6) * 0.0007, slot.z);
          dummy.rotation.set(-Math.PI / 2, slot.yaw, 0);
          dummy.scale.setScalar(slot.scale);
          this.groundLeafActiveTotal++;
        } else {
          dummy.position.set(0, -10, 0);
          dummy.scale.setScalar(0.0001);
        }
        dummy.updateMatrix();
        groundMesh.setMatrixAt(i, dummy.matrix);
        slots.push(slot);
      }
      groundMesh.instanceMatrix.needsUpdate = true;
      this.group.add(groundMesh);
      this.groundLeafGroups.push({ mesh: groundMesh, slots, cursor: initialSeed, typeIdx });
    });
  }

  /**
   * Biases accumulated fallen maple leaves toward court perimeter, net pole bases & under the maple trees,
   * while still letting a tasteful sparse scattering settle on the brick-red court surface!
   */
  _pickNaturalLeafRestingSpot(rawX, rawZ) {
    let x = THREE.MathUtils.clamp(rawX, -15.4, 15.4);
    let z = THREE.MathUtils.clamp(rawZ, -17.6, 17.6);
    const insideCourt = Math.abs(x) < COURT.HALF_WIDTH - 0.15 && Math.abs(z) < COURT.HALF_LENGTH - 0.15;
    if (insideCourt && Math.random() < 0.74) {
      const r = Math.random();
      if (r < 0.24) {
        const side = x < 0 ? -1 : 1;
        x = side * (COURT.HALF_WIDTH + 0.55) + (Math.random() - 0.5) * 2.0;
        z = (Math.random() - 0.5) * 2.6;
      } else if (r < 0.76) {
        const side = x < 0 ? -1 : 1;
        x = side * (COURT.HALF_WIDTH + 0.35 + Math.random() * 6.8);
      } else {
        const end = z < 0 ? -1 : 1;
        z = end * (COURT.HALF_LENGTH + 0.35 + Math.random() * 6.5);
      }
    }
    return { x, z };
  }

  _depositGroundLeaf(typeIdx, rawX, rawZ) {
    const grp = this.groundLeafGroups[typeIdx];
    if (!grp) return;
    const idx = grp.cursor % grp.slots.length;
    grp.cursor = (grp.cursor + 1) % grp.slots.length;

    const spot = this._pickNaturalLeafRestingSpot(rawX, rawZ);
    const slot = grp.slots[idx];
    if (!slot.active) this.groundLeafActiveTotal++;
    slot.active = true;
    slot.x = spot.x;
    slot.z = spot.z;
    slot.yaw = Math.random() * Math.PI * 2;

    const dummy = this._dummy;
    dummy.position.set(slot.x, 0.004 + ((idx + typeIdx) % 6) * 0.0007, slot.z);
    dummy.rotation.set(-Math.PI / 2, slot.yaw, 0);
    dummy.scale.setScalar(slot.scale);
    dummy.updateMatrix();
    grp.mesh.setMatrixAt(idx, dummy.matrix);
    grp.mesh.instanceMatrix.needsUpdate = true;
  }

  _buildScoreboard() {
    this.sb = createSharedScoreboardCanvas();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 1.6, 0.22),
      createCelMaterial({ color: 0x291811, bands: 2 })
    );
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(4.5, 1.38),
      new THREE.MeshBasicMaterial({ map: this.sb.tex })
    );
    screen.position.z = 0.12;
    const board = new THREE.Group();
    board.position.set(0, 3.8, -14.2);
    board.add(frame, screen);
    this.group.add(board);
    this.updateScoreboard3D(0, 0, 'AUTUMN MAPLE 3v3', 0, 0);
  }

  _buildAutumnStudents() {
    this.crowd = createCrowdController(
      this.group,
      [0xb91c1c, 0xea580c, 0xeab308, 0x334155, 0xfef3c7, 0x7c2d12, 0x1e293b],
      0xfdba74
    );
    // Left sideline: 3 organic rows (Row 1 dense seated -> Row 2 standing -> Row 3 sparse standing)
    this.crowd.spawnOrganicGallery({
      axis: 'z',
      range: [-10.0, 10.0],
      frontCoord: -7.8,
      outwardSign: -1,
      faceYaw: Math.PI / 2,
      baseY: 0,
      rows: 3,
      rowSpacing: 1.05,
      rowDensities: [0.84, 0.56, 0.30],
      rowBaseSteps: [0.95, 1.18, 1.48],
      stickProb: 0.24,
      rowPostures: ['seated', 'standing', 'standing'],
    });
    // Right sideline: benches at x=8.6 seated + 2 organic standing rows behind!
    [-5.6, -4.4, -3.3, 3.3, 4.4, 5.6].forEach((bz) => {
      if (Math.random() < 0.88) {
        this.crowd.spawn(8.55 + (Math.random() - 0.5) * 0.14, 0.46, bz + (Math.random() - 0.5) * 0.25, -Math.PI / 2, 0.2, 'seated');
      }
    });
    this.crowd.spawnOrganicGallery({
      axis: 'z',
      range: [-10.0, 10.0],
      frontCoord: 9.6,
      outwardSign: 1,
      faceYaw: -Math.PI / 2,
      baseY: 0,
      rows: 2,
      rowSpacing: 1.05,
      rowDensities: [0.66, 0.34],
      rowBaseSteps: [1.06, 1.45],
      stickProb: 0.22,
      rowPostures: ['standing', 'standing'],
    });
    // Far baseline: 2 organic rows (Row 1 seated -> Row 2 standing)
    this.crowd.spawnOrganicGallery({
      axis: 'x',
      range: [-6.5, 6.5],
      frontCoord: -12.6,
      outwardSign: -1,
      faceYaw: 0,
      baseY: 0,
      rows: 2,
      rowSpacing: 1.05,
      rowDensities: [0.74, 0.42],
      rowBaseSteps: [1.02, 1.35],
      stickProb: 0.22,
      rowPostures: ['seated', 'standing'],
    });
  }

  updateScoreboard3D(pScore, oScore, label = 'AUTUMN MAPLE 3v3', pSets = 0, oSets = 0) {
    this.sb.draw(pScore, oScore, label, pSets, oSets, '#ea580c');
  }

  triggerNetWobble(impactPos = null) {
    this.net.trigger(impactPos);
  }

  triggerCrowdCheer(intensity = 1.0, triggerWave = false) {
    this.crowd.triggerCheer(intensity, triggerWave);
  }

  update(dt, env = null, ballInfo = null) {
    this.elapsed += dt;
    this.net.update(dt);
    this.crowd.update(dt, this.elapsed);
    this.windIndicator.update(this.elapsed, env?.windVec);

    const wx = env?.windVec ? env.windVec.x : 0.35;
    const wz = env?.windVec ? env.windVec.z : 0.08;
    const windMag = env ? env.windSpeed : 0.4;
    const dummy = this._dummy;

    // 1. Gentle autumn wind rustling across all maple canopy foliage clusters
    const swayAmp = 0.032 + windMag * 0.016;
    for (const layer of this.canopyLayers) {
      const items = layer.items;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const w = Math.sin(this.elapsed * (1.65 + windMag * 0.26) + it.phase) * swayAmp;
        dummy.position.set(it.pos.x + w * 1.4, it.pos.y, it.pos.z + w * 0.8);
        dummy.rotation.set(it.tilt + w, it.rotY, it.tilt * 0.6 - w);
        dummy.scale.setScalar(it.size);
        dummy.updateMatrix();
        layer.mesh.setMatrixAt(i, dummy.matrix);
      }
      layer.mesh.instanceMatrix.needsUpdate = true;
    }

    // 2. Update 360 tumbling 3-texture airborne Maple Leaves (wind drift + wind tilt + ball slipstream wake!)
    const hasBall = Boolean(ballInfo && ballInfo.active && ballInfo.pos && ballInfo.vel);
    const ballSpd = hasBall ? ballInfo.vel.length() : 0;
    const windLeanX = THREE.MathUtils.clamp(wz * 0.12, -0.55, 0.55);
    const windLeanZ = THREE.MathUtils.clamp(-wx * 0.12, -0.55, 0.55);

    for (const grp of this.airLeafGroups) {
      const data = grp.data;
      for (let i = 0; i < data.length; i++) {
        const leaf = data[i];

        if (hasBall && ballSpd > 3.5) {
          const dx = leaf.pos.x - ballInfo.pos.x;
          const dy = leaf.pos.y - ballInfo.pos.y;
          const dz = leaf.pos.z - ballInfo.pos.z;
          const distSq = dx * dx + dy * dy + dz * dz;
          if (distSq < 8.5) {
            const dist = Math.max(0.25, Math.sqrt(distSq));
            const falloff = (1 - dist / 2.92) * THREE.MathUtils.clamp(ballSpd / 14, 0.35, 1.6);
            leaf.vel.x += (ballInfo.vel.x * 0.38 + (dx / dist) * 3.8) * falloff * dt * 10;
            leaf.vel.y += (ballInfo.vel.y * 0.25 + 2.2) * falloff * dt * 10;
            leaf.vel.z += (ballInfo.vel.z * 0.38 + (dz / dist) * 3.8) * falloff * dt * 10;
          }
        }

        leaf.vel.multiplyScalar(Math.max(0, 1 - dt * 2.5));

        // Signature autumn maple leaf side-to-side flutter & slow 3D tumbling!
        const swayX = Math.sin(this.elapsed * leaf.swayFreq + leaf.swayPhase) * (0.55 + windMag * 0.08);
        const swayZ = Math.cos(this.elapsed * (leaf.swayFreq * 0.86) + leaf.swayPhase) * (0.42 + windMag * 0.06);

        leaf.pos.x += (wx * 0.88 + swayX + leaf.vel.x) * dt;
        leaf.pos.y += (-leaf.fallSpeed + leaf.vel.y) * dt;
        leaf.pos.z += (wz * 0.88 + swayZ + leaf.vel.z) * dt;

        leaf.rot.x += leaf.rotSpd.x * dt * (1 + windMag * 0.24);
        leaf.rot.y += leaf.rotSpd.y * dt * (1 + windMag * 0.24);
        leaf.rot.z += leaf.rotSpd.z * dt;

        // Strict ground contact check (y <= 0.02): deposit onto Ground Maple Pool before respawning!
        if (leaf.pos.y <= 0.02) {
          this._depositGroundLeaf(grp.typeIdx, leaf.pos.x, leaf.pos.z);
          leaf.pos.set((Math.random() - 0.5) * 28, 9.6 + Math.random() * 3.4, (Math.random() - 0.5) * 34);
          leaf.vel.set(0, 0, 0);
        }
        if (leaf.pos.x > 15.5) leaf.pos.x = -15.5;
        if (leaf.pos.x < -15.5) leaf.pos.x = 15.5;
        if (leaf.pos.z > 18.2) leaf.pos.z = -18.2;
        if (leaf.pos.z < -18.2) leaf.pos.z = 18.2;

        dummy.position.copy(leaf.pos);
        dummy.rotation.set(leaf.rot.x + windLeanX, leaf.rot.y, leaf.rot.z + windLeanZ);
        dummy.scale.setScalar(leaf.scale);
        dummy.updateMatrix();
        grp.mesh.setMatrixAt(i, dummy.matrix);
      }
      grp.mesh.instanceMatrix.needsUpdate = true;
    }

    // 3. Strong Wind Gust Lift-Off: Medium/Strong winds pick up settled ground maple leaves back into flight!
    if (windMag >= 2.8 && this.groundLeafActiveTotal > 45) {
      const liftChance = THREE.MathUtils.clamp((windMag - 2.4) * 0.18, 0.05, 0.68);
      if (Math.random() < liftChance) {
        const typeIdx = Math.floor(Math.random() * this.groundLeafGroups.length);
        const gGrp = this.groundLeafGroups[typeIdx];
        const gIdx = Math.floor(Math.random() * gGrp.slots.length);
        const slot = gGrp.slots[gIdx];
        if (slot.active) {
          slot.active = false;
          this.groundLeafActiveTotal = Math.max(0, this.groundLeafActiveTotal - 1);
          dummy.position.set(0, -10, 0);
          dummy.scale.setScalar(0.0001);
          dummy.updateMatrix();
          gGrp.mesh.setMatrixAt(gIdx, dummy.matrix);
          gGrp.mesh.instanceMatrix.needsUpdate = true;

          const aGrp = this.airLeafGroups[typeIdx];
          const airLeaf = aGrp.data[Math.floor(Math.random() * aGrp.data.length)];
          airLeaf.pos.set(slot.x, 0.08, slot.z);
          airLeaf.vel.set(
            wx * 0.98 + (Math.random() - 0.5) * 1.4,
            2.3 + windMag * 0.36,
            wz * 0.98 + (Math.random() - 0.5) * 1.4
          );
        }
      }
    }
  }

  dispose() {
    this.scene.remove(this.group);
  }
}

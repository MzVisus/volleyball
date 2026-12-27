import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createAtmosphericHillsRing,
  createCrowdController,
  createMatchSidelineProps,
  createOuterFoothillWoodlandAndBushes,
  createRiverPebbleBank,
  createSharedScoreboardCanvas,
  createSkyShaderDome,
  createWindIndicator,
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
 * Helper: Draws the exact Photo-Faithful Serrated 5-Lobed Maple Leaf (鋸齒尖裂楓葉＋細長微彎葉柄＋清晰葉脈)
 * matching the user's reference photo (3 sharp cusps on each main upper lobe, deep curved sinuses & branching veins!).
 */
function drawPalmateMapleLeaf(ctx, cx, cy, size, fillStyle, veinStyle, rot = 0, aspect = 1.0, options = {}) {
  const { withStem = false, edgeTint = null, stemColor = '#7c2d12', stemCurveDir = 1 } = options;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.scale(aspect, 1.0);

  // Build exact jagged Sugar/Norway Maple contour in normalized units (origin = petiole attachment point!)
  // Symmetric right half traced bottom-base -> basal lobe -> side lobe (3 teeth) -> top lobe (3 teeth) -> apex,
  // then mirrored cleanly onto the left half for crisp botanical symmetry!
  const rightContour = [
    [0.0, 0.18],    // Base notch at stem attachment
    [0.14, 0.24],   // Basal lobe bottom edge
    [0.34, 0.30],   // Basal lobe small lower cusp
    [0.29, 0.20],
    [0.52, 0.22],   // Basal lobe outer tip
    [0.34, 0.08],   // Deep sinus between basal & main side lobe
    [0.56, 0.06],   // Main side lobe lower cusp
    [0.52, -0.02],
    [0.88, -0.14],  // Main side lobe sharp outer tip!
    [0.64, -0.22],
    [0.72, -0.32],  // Main side lobe upper cusp
    [0.44, -0.26],  // Deep U-sinus between side lobe & central crown lobe
    [0.54, -0.44],  // Central lobe right-lower shoulder tooth
    [0.36, -0.46],
    [0.39, -0.66],  // Central lobe right-upper sharp tooth
    [0.20, -0.64],
    [0.0, -1.04],   // Tall slender central apex tip!
  ];

  // Combine mirrored left half + right half into one smooth closed botanical path
  const pts = [];
  for (let i = rightContour.length - 1; i >= 0; i--) {
    pts.push([-rightContour[i][0] * size, rightContour[i][1] * size]);
  }
  for (let i = 1; i < rightContour.length; i++) {
    pts.push([rightContour[i][0] * size, rightContour[i][1] * size]);
  }

  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();

  ctx.fillStyle = fillStyle;
  ctx.fill();

  // Subtle organic mottled edge shading inside clipped maple silhouette (matching the photo's warm backlit depth!)
  if (edgeTint) {
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = edgeTint;
    ctx.lineWidth = Math.max(2.0, size * 0.11);
    ctx.stroke();
    ctx.restore();
  }

  // Crisp Primary & Secondary Branching Leaf Veins + Long Slender Curved Petiole Stem (just like the photo!)
  if (veinStyle) {
    ctx.save();
    ctx.strokeStyle = veinStyle;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 5 Primary radiating veins from base attachment (0, 0.16*size)
    const baseY = 0.15 * size;
    const primaryTargets = [
      [0, -0.92 * size, 0.032],        // Center main midrib
      [-0.78 * size, -0.12 * size, 0.026], // Left main lobe vein
      [0.78 * size, -0.12 * size, 0.026],  // Right main lobe vein
      [-0.44 * size, 0.20 * size, 0.020],  // Left basal lobe vein
      [0.44 * size, 0.20 * size, 0.020],   // Right basal lobe vein
    ];
    primaryTargets.forEach(([tx, ty, wFrac]) => {
      ctx.lineWidth = Math.max(0.9, size * wFrac);
      ctx.beginPath();
      ctx.moveTo(0, baseY);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      // Delicate side lateral veins branching off each primary vein!
      ctx.lineWidth = Math.max(0.65, size * wFrac * 0.56);
      const vx = tx;
      const vy = ty - baseY;
      const px = -vy * 0.26;
      const py = vx * 0.26;
      [0.34, 0.58, 0.78].forEach((f) => {
        const sx = vx * f;
        const sy = baseY + vy * f;
        const scaleBr = 1.0 - f * 0.42;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + (vx * 0.20 + px) * scaleBr, sy + (vy * 0.20 + py) * scaleBr);
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + (vx * 0.20 - px) * scaleBr, sy + (vy * 0.20 - py) * scaleBr);
        ctx.stroke();
      });
    });

    // Long slender gracefully curved reddish-brown petiole stem (葉柄) matching reference photo!
    if (withStem) {
      ctx.strokeStyle = stemColor;
      ctx.lineWidth = Math.max(1.6, size * 0.044);
      ctx.beginPath();
      ctx.moveTo(0, baseY);
      ctx.quadraticCurveTo(
        stemCurveDir * size * 0.14,
        baseY + size * 0.42,
        stemCurveDir * size * 0.30,
        baseY + size * 0.78
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Generates 3 High-Resolution Photo-Faithful Transparent Maple Leaf CanvasTextures (256x256, strictly transparent!)
 *   0: Right Reference Leaf — Deep Burnt-Crimson / Fiery Rust-Orange with glowing golden heart & dark veins
 *   1: Mid-Autumn Blend     — Vivid Vermilion-Orange with warm sunset amber gradient & crisp branching veins
 *   2: Left Reference Leaf  — Luminous Golden-Yellow with warm amber serrated edges & cinnamon-brown veins
 */
function createThreeMapleLeafTextures() {
  const makeLeafTex = (kind) => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    if (kind === 'crimson') {
      // Photo Right Leaf: warm amber-gold base glowing outward into rich burnt orange & deep rust-crimson tips!
      const grad = ctx.createRadialGradient(128, 128, 8, 128, 112, 98);
      grad.addColorStop(0.0, '#f5b027');
      grad.addColorStop(0.28, '#d9531e');
      grad.addColorStop(0.68, '#b52e12');
      grad.addColorStop(1.0, '#7c1a0d');
      drawPalmateMapleLeaf(ctx, 128, 120, 88, grad, 'rgba(92, 22, 10, 0.72)', 0.06, 0.98, {
        withStem: true,
        edgeTint: 'rgba(110, 24, 12, 0.42)',
        stemColor: '#7c2412',
        stemCurveDir: -0.7,
      });
    } else if (kind === 'orange') {
      // Vibrant Sunset Vermilion-Orange Maple Leaf
      const grad = ctx.createRadialGradient(128, 128, 10, 128, 112, 96);
      grad.addColorStop(0.0, '#fde047');
      grad.addColorStop(0.35, '#f97316');
      grad.addColorStop(0.75, '#dc4814');
      grad.addColorStop(1.0, '#9a2610');
      drawPalmateMapleLeaf(ctx, 128, 120, 86, grad, 'rgba(120, 36, 12, 0.68)', -0.05, 1.0, {
        withStem: true,
        edgeTint: 'rgba(154, 42, 16, 0.36)',
        stemColor: '#8c2d14',
        stemCurveDir: 0.8,
      });
    } else {
      // Photo Left Leaf: Sunny luminous golden-yellow heart transitioning to warm amber-orange serrated margins!
      const grad = ctx.createRadialGradient(128, 130, 10, 128, 112, 96);
      grad.addColorStop(0.0, '#fef08a');
      grad.addColorStop(0.45, '#facc15');
      grad.addColorStop(0.78, '#f59e0b');
      grad.addColorStop(1.0, '#d96612');
      drawPalmateMapleLeaf(ctx, 128, 120, 86, grad, 'rgba(146, 64, 14, 0.64)', -0.10, 1.02, {
        withStem: true,
        edgeTint: 'rgba(194, 78, 14, 0.34)',
        stemColor: '#9a3412',
        stemCurveDir: 1.0,
      });
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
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
 * Procedural Kyoto Mountain Forest Stone Flagstone Trail Texture (森林石板步道貼圖)
 */
function createForestStonePathTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  // Mossy damp mountain-earth mortar base
  ctx.fillStyle = '#5c594f';
  ctx.fillRect(0, 0, 512, 512);

  // Irregular weathered Kyoto granite flagstones
  const stoneCols = ['#9c978d', '#aba69c', '#8b867d', '#b5afa4', '#948f85'];
  const rows = 8;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    let x = -(r % 2) * 32;
    while (x < 512) {
      const w = 68 + Math.random() * 54;
      const pad = 5;
      ctx.fillStyle = stoneCols[(r * 5 + Math.floor(x)) % stoneCols.length];
      ctx.beginPath();
      ctx.roundRect(x + pad, r * rowH + pad, w - pad * 2, rowH - pad * 2, 6);
      ctx.fill();
      // Subtle surface speckle
      ctx.fillStyle = 'rgba(255,250,240,0.08)';
      ctx.fillRect(x + pad + 4, r * rowH + pad + 4, (w - pad * 2) * 0.6, (rowH - pad * 2) * 0.35);
      x += w;
    }
  }

  // Moss patches & fallen crimson/gold maple leaves along the stone joints
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(92,114,52,0.34)' : i % 3 === 1 ? 'rgba(185,28,28,0.48)' : 'rgba(234,88,12,0.46)';
    ctx.beginPath();
    ctx.ellipse(Math.random() * 512, Math.random() * 512, 4 + Math.random() * 7, 2.5 + Math.random() * 4.5, Math.random() * 3.14, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Builds a GRAND Wide-Spreading Japanese Autumn Maple Tree (大型寬傘冠日本紅楓)
 * - Significantly wider overhead canopy radius (spread 4.6~6.6m, 7 spreading boughs + larger lush foliage clusters)
 *   forming a sweeping Kyoto mountain autumn foliage sea overhead!
 */
function buildAutumnMapleTree(worldX, worldZ, scale, yaw, dominantVariant, barkMat, foliageBuckets, baseY = 0) {
  const tree = new THREE.Group();
  tree.position.set(worldX, baseY, worldZ);
  tree.rotation.y = yaw;

  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  const toWorld = (lx, ly, lz) => {
    const sx = lx * scale;
    const sy = ly * scale;
    const sz = lz * scale;
    return new THREE.Vector3(worldX + sx * cosY + sz * sinY, baseY + sy, worldZ - sx * sinY + sz * cosY);
  };

  // Pick foliage cluster color: mostly the tree's dominant autumn shade with fiery multi-color depth!
  const pickBucket = () => {
    const r = Math.random();
    if (r < 0.66) return foliageBuckets[dominantVariant];
    if (dominantVariant === 'crimson') return r < 0.88 ? foliageBuckets.orange : foliageBuckets.gold;
    if (dominantVariant === 'orange') return r < 0.84 ? foliageBuckets.crimson : foliageBuckets.gold;
    return r < 0.84 ? foliageBuckets.orange : foliageBuckets.crimson;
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

  // 1. Sturdy gnarled dark-brown ancient maple trunk forking organically at ~2.5m
  const leanX = (Math.random() - 0.5) * 0.45;
  const leanZ = (Math.random() - 0.5) * 0.45;
  tree.add(
    makeBranchTube(
      [
        [0, 0, 0],
        [leanX * 0.45, 0.96, leanZ * 0.45],
        [leanX * 0.88, 1.92, leanZ * 0.88],
        [leanX, 2.72, leanZ],
      ],
      0.38,
      0.24,
      7,
      6
    )
  );

  // 2. Seven GRAND sweeping horizontal umbrella boughs (much larger top canopy radius!)
  const boughCount = 7;
  for (let b = 0; b < boughCount; b++) {
    const baseAng = (b / boughCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.30;
    const spread = 4.65 + Math.random() * 1.95; // Wide lush maple canopy radius!
    const apexY = 5.45 + Math.random() * 1.45;
    const startY = 2.05 + (b % 3) * 0.28;
    const dx = Math.cos(baseAng);
    const dz = Math.sin(baseAng);

    const p0 = [leanX * 0.85, startY, leanZ * 0.85];
    const p1 = [leanX + dx * spread * 0.38, startY + (apexY - startY) * 0.56, leanZ + dz * spread * 0.38];
    const p2 = [leanX + dx * spread * 0.74, apexY * 0.95, leanZ + dz * spread * 0.74];
    const p3 = [leanX + dx * spread, apexY + 0.05, leanZ + dz * spread];

    tree.add(makeBranchTube([p0, p1, p2, p3], 0.165, 0.048, 5, 6));

    for (let s = 0; s < 2; s++) {
      const forkAng = baseAng + (s === 0 ? -0.48 : 0.48) + (Math.random() - 0.5) * 0.22;
      const fLen = 2.15 + Math.random() * 1.05;
      const sx = p1[0] + Math.cos(forkAng) * fLen * 0.54;
      const sz = p1[2] + Math.sin(forkAng) * fLen * 0.54;
      const sy = p1[1] + 1.12 + Math.random() * 0.75;
      const ex = p1[0] + Math.cos(forkAng) * fLen;
      const ez = p1[2] + Math.sin(forkAng) * fLen;
      const ey = sy + 0.44;

      tree.add(makeBranchTube([p1, [sx, sy, sz], [ex, ey, ez]], 0.09, 0.028, 4, 5));

      [
        [ex, ey, ez, 2.75 + Math.random() * 0.72],
        [sx, sy + 0.24, sz, 2.40 + Math.random() * 0.62],
      ].forEach(([bx, by, bz, bSize]) => {
        pickBucket().push({
          pos: toWorld(bx, by, bz),
          size: bSize * scale,
          rotY: Math.random() * Math.PI,
          tilt: (Math.random() - 0.5) * 0.34,
          phase: Math.random() * Math.PI * 2,
        });
      });
    }

    // Lush broad outer-rim & mid-bough maple canopy clouds
    [p2, p3].forEach(([bx, by, bz], idx) => {
      pickBucket().push({
        pos: toWorld(bx, by + 0.12, bz),
        size: (idx === 1 ? 3.05 : 2.68) * scale * (0.88 + Math.random() * 0.26),
        rotY: Math.random() * Math.PI,
        tilt: (Math.random() - 0.5) * 0.32,
        phase: Math.random() * Math.PI * 2,
      });
    });
  }

  // 3. Broad billowing upper maple crown dome
  const crownTop = [leanX + 0.12, 6.95, leanZ - 0.10];
  tree.add(
    makeBranchTube(
      [
        [leanX, 2.55, leanZ],
        [leanX - 0.20, 4.55, leanZ + 0.16],
        crownTop,
      ],
      0.145,
      0.04,
      5,
      5
    )
  );
  for (let c = 0; c < 6; c++) {
    const a = (c / 6) * Math.PI * 2 + 0.35;
    const rad = c < 2 ? 0.95 : 2.15;
    pickBucket().push({
      pos: toWorld(
        crownTop[0] + Math.cos(a) * rad,
        crownTop[1] + (c < 2 ? 0.55 : (c % 2) * 0.35 - 0.15),
        crownTop[2] + Math.sin(a) * rad
      ),
      size: (2.85 + Math.random() * 0.65) * scale,
      rotY: Math.random() * Math.PI,
      tilt: (Math.random() - 0.5) * 0.28,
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
    this.strollingVisitors = [];
    this.stageSightseers = [];
    this.pondUniforms = null;
    this.lanternGlowMats = [];
    this._dummy = new THREE.Object3D();
    this._tmpPt = new THREE.Vector3();
    this._tmpTan = new THREE.Vector3();

    this._buildAutumnSkyAndLighting();
    this._buildBrickRedAutumnCourt();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0x44403c, padColor: 0xb91c1c, tapeColor: 0xfef3c7 });
    this.windIndicator = createWindIndicator(this.group, 6.2, -3.5);
    this._buildFloodlightTowers();
    this._buildMapleGroveAndAutumnHills();
    this._buildForestTrailsAndWalkers();
    this._buildJapaneseGardenGazeboPondAndSideline();
    this._buildMapleLeafParticleAndGroundPools();
    this._buildScoreboard();
    this._buildAutumnStudents();
  }

  _buildAutumnSkyAndLighting() {
    this.scene.background = new THREE.Color(0x5b8ec9);
    // Lighter golden-autumn haze so both Midground Autumn Hills (65~95m) & Distant Peaks (120~160m) stay crisp & enveloping!
    this.scene.fog = new THREE.Fog(0xead9c5, 135, 340);

    // Crisp Kyoto autumn sky warming gently toward golden-amber on the western valley horizon
    const skyDome = createSkyShaderDome({
      radius: 305,
      zenithColor: 0x1d4e89,
      midColor: 0x6ea8d8,
      horizonColor: 0xfde2b8,
      sunColor: 0xfff8dc,
      sunGlowColor: 0xf59e0b,
      sunDirection: new THREE.Vector3(-0.62, 0.30, -0.72),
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
    const parkGround = new THREE.Mesh(new THREE.PlaneGeometry(265, 265), parkGroundMat);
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

    // === 40 GRAND Wide-Canopy Japanese Autumn Maple Trees (大片紅橘金楓林海!) ===
    // Arranged around the court perimeter, arching over the winding forest trails, and surging up beneath the Kiyomizu-dera wooden stage!
    const barkMat = createCelMaterial({ color: 0x3b261c, bands: 2, shadowTint: 0x1a100b, rimStrength: 0.16 });
    const foliageBuckets = { crimson: [], orange: [], gold: [] };

    // [x, z, scale, variant, baseY]
    const treeSpecs = [
      // Inner court-flanking giant maples (wide canopies framing the court without intruding inside!)
      [-17.2, -14.8, 1.38, 'crimson', 0],
      [-17.6, -4.6, 1.34, 'orange', 0],
      [-17.4, 5.2, 1.38, 'gold', 0],
      [-16.8, 14.5, 1.30, 'crimson', 0],
      [17.2, -14.0, 1.42, 'orange', 0],
      [17.8, -3.5, 1.40, 'crimson', 0],
      [17.4, 6.4, 1.34, 'gold', 0],
      [16.8, 15.2, 1.30, 'orange', 0],

      // Mid-forest maple canopy lining the winding west & east stone trails (森林步道楓葉拱廊)
      [-26.5, -18.5, 1.50, 'orange', 0],
      [-27.8, -7.2, 1.46, 'crimson', 0],
      [-26.8, 4.0, 1.42, 'gold', 0],
      [-25.5, 15.5, 1.38, 'orange', 0],
      [27.2, -18.2, 1.52, 'crimson', 0],
      [28.5, -6.5, 1.48, 'orange', 0],
      [27.6, 5.5, 1.44, 'crimson', 0],
      [26.2, 16.5, 1.38, 'gold', 0],

      // Dramatic North Valley Maple Sea right in front of & beneath the Kiyomizu-dera wooden stage!
      // (Leaving a scenic framed sightline corridor down the center-right toward the towering wooden lattice stage!)
      [-14.5, -24.5, 1.48, 'crimson', 0],
      [-6.5, -23.8, 1.32, 'orange', 0],
      [16.5, -23.5, 1.48, 'crimson', 0],
      [24.5, -25.8, 1.56, 'orange', 0],
      [-22.5, -29.5, 1.58, 'gold', 0],
      [-12.0, -33.2, 1.52, 'orange', 0],
      [-32.5, -27.0, 1.55, 'crimson', 0],
      [-36.5, -15.5, 1.48, 'orange', 0],
      [-35.0, -2.5, 1.45, 'crimson', 0],
      [-34.5, 11.0, 1.42, 'gold', 0],
      [34.5, -26.5, 1.58, 'crimson', 1.2],
      [36.5, -13.5, 1.52, 'orange', 0.4],
      [35.5, -0.5, 1.46, 'gold', 0],
      [35.0, 12.0, 1.42, 'crimson', 0],

      // Hillside & Foreground-of-Stage blazing autumn maples (just like the crimson maples hugging the Kiyomizu stilt stage!)
      [-2.5, -35.8, 1.46, 'crimson', 0.2],
      [5.5, -33.2, 1.38, 'orange', 0.5],
      [18.5, -31.8, 1.54, 'crimson', 1.8],
      [29.5, -34.5, 1.56, 'orange', 3.6],
      [-18.5, -40.5, 1.62, 'crimson', 0.8],
      [-30.5, -38.5, 1.60, 'orange', 0.6],

      // Rear South Forest Trail maples (+Z)
      [-10.5, 22.8, 1.34, 'orange', 0],
      [-1.0, 24.5, 1.36, 'crimson', 0],
      [9.5, 23.2, 1.38, 'gold', 0],
      [19.5, 24.0, 1.34, 'crimson', 0],
    ];
    this.treeCanopies = treeSpecs.map(([tx, tz, sc, , by]) => ({
      x: tx,
      z: tz,
      radius: 5.4 * sc,
      minY: (by || 0) + 4.0 * sc,
      maxY: (by || 0) + 8.6 * sc,
    }));
    treeSpecs.forEach(([tx, tz, sc, variant, by]) => {
      const t = buildAutumnMapleTree(tx, tz, sc, Math.random() * Math.PI * 2, variant, barkMat, foliageBuckets, by || 0);
      this.group.add(t);
    });

    // Dark-Green Japanese Cedar & Pine Accents (日本杉／松樹) tucked behind the temple & lower valley, just like the reference photo!
    const cedarFoliageMat = new THREE.MeshStandardMaterial({ color: 0x264023, roughness: 0.92 });
    const cedarDarkMat = new THREE.MeshStandardMaterial({ color: 0x1a2e18, roughness: 0.94 });
    const buildKyotoCedar = (cx, cz, cy, h) => {
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, h * 0.55, 7), barkMat);
      trunk.position.y = h * 0.275;
      cg.add(trunk);
      for (let tier = 0; tier < 4; tier++) {
        const tNorm = tier / 3;
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(h * (0.28 - tNorm * 0.13), h * 0.34, 8),
          tier % 2 === 0 ? cedarFoliageMat : cedarDarkMat
        );
        cone.position.y = h * (0.36 + tier * 0.17);
        cg.add(cone);
      }
      this.group.add(cg);
    };
    [
      [-28, -14, 0, 11.5],
      [-33, -21, 0, 13.0],
      [34, -46, 8.5, 16.5],
      [39, -39, 7.2, 15.0],
      [42, -52, 9.8, 17.5],
      [25, -56, 11.0, 16.0],
      [-40, -32, 0.5, 12.8],
    ].forEach(([cx, cz, cy, ch]) => buildKyotoCedar(cx, cz, cy, ch));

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

    // Iconic Kyoto Kiyomizu-dera Cliffside Temple & Towering Wooden Stage + Soft Atmospheric Autumn Mountains!
    this._buildKiyomizuTempleAndKyotoValley();
  }

  /**
   * Reference Photo: Iconic Kyoto Kiyomizu-dera Cliffside Wooden Temple (清水寺本堂＋懸空木造舞台)
   * - Towering 5-story criss-crossing dark cedar timber stilt lattice (懸造り) jutting out over the crimson maple valley!
   * - Grand sweeping dark cypress-bark Irimoya roof (檜皮葺大屋頂) + twin projecting side-wing gable roofs.
   * - Elevated panoramic wooden stage balcony packed with sightseers admiring the autumn valley!
   * - Distant Kyoto valley town silhouette on the left + soft atmospheric perspective mountain ring.
   */
  _buildKiyomizuTempleAndKyotoValley() {
    // 1. Procedural Dark Cypress-Bark Shingled Roof Texture (檜皮葺屋頂貼圖 — deep warm espresso brown!)
    const cypressRoofTex = (() => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#3c291e';
      ctx.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 256; y += 6) {
        ctx.fillStyle = y % 12 === 0 ? '#4d3527' : '#2d1e15';
        ctx.fillRect(0, y, 256, 3);
      }
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(130,96,70,0.16)' : 'rgba(20,12,8,0.20)';
        ctx.fillRect(Math.random() * 256, Math.random() * 256, 12 + Math.random() * 24, 2);
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(6, 4);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();

    const cedarMat = new THREE.MeshStandardMaterial({ color: 0x3b2518, roughness: 0.90 });
    const darkTimberMat = new THREE.MeshStandardMaterial({ color: 0x24150d, roughness: 0.92 });
    const deckWoodMat = new THREE.MeshStandardMaterial({ color: 0x6b4e38, roughness: 0.88 });
    const railWoodMat = new THREE.MeshStandardMaterial({ color: 0x876b54, roughness: 0.86 });
    const roofMat = new THREE.MeshStandardMaterial({ map: cypressRoofTex, roughness: 0.78, metalness: 0.04 });
    const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x5c473a, roughness: 0.80 });
    const plasterMat = new THREE.MeshStandardMaterial({ color: 0xece4d8, roughness: 0.88 });
    const cliffStoneMat = new THREE.MeshStandardMaterial({ color: 0x6b675f, roughness: 0.94 });
    const hillMossMat = new THREE.MeshStandardMaterial({ color: 0x545d2c, roughness: 0.95 });
    const lanternGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd584 });

    // === A. Forested Hillside Slope Supporting the Rear of Kiyomizu-dera (+X / -Z ridge) ===
    const hillGeo = new THREE.ConeGeometry(46, 20, 20);
    hillGeo.scale(1.25, 0.72, 0.92);
    const hillMesh = new THREE.Mesh(hillGeo, hillMossMat);
    hillMesh.position.set(27, 5.2, -55);
    hillMesh.receiveShadow = true;
    this.group.add(hillMesh);

    // Mossy stone retaining wall footing tucked beneath the cliffside timber stilts
    const retainingWall = new THREE.Mesh(new THREE.BoxGeometry(22, 6.2, 10), cliffStoneMat);
    retainingWall.position.set(17.5, 3.0, -49.5);
    retainingWall.rotation.y = -0.34;
    this.group.add(retainingWall);

    // === B. Kiyomizu-dera Main Hall & Towering Wooden Lattice Stage (清水寺本堂＋高架清水舞台) ===
    const temple = new THREE.Group();
    temple.position.set(11.5, 0, -44.5);
    temple.rotation.y = -0.34; // Angled gracefully toward the court & western sunset, matching the photo!

    const stageY = 12.8; // Iconic towering wooden stage deck elevation!
    const stageW = 22.0;
    const stageD = 12.4;

    // 1. Towering 5-Story Criss-Crossing Timber Stilt Lattice (懸造り — Kiyomizu-dera's signature wooden scaffolding!)
    const colXs = [-9.6, -6.4, -3.2, 0.0, 3.2, 6.4, 9.6];
    const colZs = [5.4, 2.2, -1.0, -4.2];
    colXs.forEach((cx) => {
      colZs.forEach((cz) => {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, stageY + 0.6, 8), darkTimberMat);
        pillar.position.set(cx, stageY * 0.5, cz);
        pillar.castShadow = true;
        temple.add(pillar);
      });
    });

    // Horizontal criss-crossing tie-beams (貫木) on 5 stacked stories — creates the unmistakable Kiyomizu grid!
    for (let lvl = 1; lvl <= 5; lvl++) {
      const ly = (lvl / 5.4) * stageY;
      // Front-to-back & left-to-right beams
      colZs.forEach((cz) => {
        const beamX = new THREE.Mesh(new THREE.BoxGeometry(stageW + 0.6, 0.24, 0.26), cedarMat);
        beamX.position.set(0, ly, cz);
        temple.add(beamX);
      });
      colXs.forEach((cx) => {
        const beamZ = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, stageD - 1.4), cedarMat);
        beamZ.position.set(cx, ly + 0.14, 0.6);
        temple.add(beamZ);
      });
    }

    // 2. Elevated Wooden Viewing Stage Deck (清水舞台甲板) + Traditional Wooden Railings (欄干)
    const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(stageW + 1.8, 0.55, stageD + 1.4), deckWoodMat);
    stageDeck.position.set(0, stageY + 0.28, 0.6);
    stageDeck.receiveShadow = true;
    temple.add(stageDeck);

    // Front, Left & Right Balcony Railings with vertical balusters
    const frontTopRail = new THREE.Mesh(new THREE.BoxGeometry(stageW + 1.6, 0.16, 0.16), railWoodMat);
    frontTopRail.position.set(0, stageY + 1.48, 7.15);
    const frontMidRail = new THREE.Mesh(new THREE.BoxGeometry(stageW + 1.6, 0.12, 0.12), railWoodMat);
    frontMidRail.position.set(0, stageY + 1.02, 7.15);
    temple.add(frontTopRail, frontMidRail);

    for (let rx = -10.8; rx <= 10.85; rx += 1.35) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.02, 0.14), railWoodMat);
      post.position.set(rx, stageY + 1.02, 7.15);
      temple.add(post);
    }
    [-11.3, 11.3].forEach((sx) => {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, stageD + 1.2), railWoodMat);
      sideRail.position.set(sx, stageY + 1.48, 0.6);
      temple.add(sideRail);
      for (let rz = -5.2; rz <= 6.8; rz += 1.6) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.02, 0.14), railWoodMat);
        sp.position.set(sx, stageY + 1.02, rz);
        temple.add(sp);
      }
    });

    // 3. Main Temple Hall Upper Pavilion Body (本堂木構建築) behind the front open stage
    const hallY = stageY + 0.55;
    const hallBody = new THREE.Mesh(new THREE.BoxGeometry(20.6, 5.4, 9.6), darkTimberMat);
    hallBody.position.set(0, hallY + 2.7, -3.2);
    temple.add(hallBody);

    // Front open-corridor colonnade pillars & warm glowing temple interior lanterns
    for (let px = -9.6; px <= 9.65; px += 2.4) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 5.4, 8), cedarMat);
      col.position.set(px, hallY + 2.7, 2.2);
      temple.add(col);
    }
    // Warm recessed inner sanctuary lights + hanging lanterns under the eaves
    [-6.0, -2.0, 2.0, 6.0].forEach((lx) => {
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.55, 8), lanternGlowMat);
      lantern.position.set(lx, hallY + 4.2, 2.55);
      temple.add(lantern);
    });

    // 4. Grand Sweeping Cypress-Bark Irimoya Roof (宏偉檜皮葺大屋頂 — iconic huge sloping Kyoto roof!)
    // Lower sweeping eaves skirt
    const lowerRoof = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 19.8, 5.4, 4), roofMat);
    lowerRoof.rotation.y = Math.PI / 4;
    lowerRoof.scale.set(1.22, 1.0, 0.78);
    lowerRoof.position.set(0, hallY + 7.4, -1.6);
    temple.add(lowerRoof);

    // Upper steeper hipped roof crown + central ridge beam with upward-curved end ornaments (鯱瓦 / 鬼瓦)
    const upperRoof = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 11.4, 4.4, 4), roofMat);
    upperRoof.rotation.y = Math.PI / 4;
    upperRoof.scale.set(1.26, 1.0, 0.64);
    upperRoof.position.set(0, hallY + 11.6, -1.8);
    temple.add(upperRoof);

    const mainRidge = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.68, 0.72), ridgeMat);
    mainRidge.position.set(0, hallY + 13.85, -1.8);
    temple.add(mainRidge);
    [-5.8, 5.8].forEach((rx) => {
      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.25, 6), ridgeMat);
      finial.position.set(rx, hallY + 14.35, -1.8);
      temple.add(finial);
    });

    // 5. Twin Forward-Projecting Wing Gables (左右突出破風軒屋頂 — signature Kiyomizu-dera twin front gables!)
    [-7.6, 7.6].forEach((gx) => {
      const wingRoof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 3.6, 4), roofMat);
      wingRoof.rotation.y = Math.PI / 4;
      wingRoof.scale.set(1.05, 1.0, 1.15);
      wingRoof.position.set(gx, hallY + 6.9, 2.4);
      temple.add(wingRoof);

      const gableAccent = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.85, 0.24), plasterMat);
      gableAccent.position.set(gx, hallY + 5.7, 5.3);
      temple.add(gableAccent);
    });

    // 6. Left Secondary Stilt Wing (左側延伸木造副露台 — matching the photo's smaller stilt balcony extending left!)
    const wingY = 10.6;
    const subDeck = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.42, 6.2), deckWoodMat);
    subDeck.position.set(-15.5, wingY, -1.5);
    const subRail = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.14, 0.14), railWoodMat);
    subRail.position.set(-15.5, wingY + 1.05, 1.45);
    temple.add(subDeck, subRail);
    [-19.2, -16.2, -13.2].forEach((sx) => {
      [-3.5, 0.8].forEach((sz) => {
        const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, wingY, 7), darkTimberMat);
        sp.position.set(sx, wingY * 0.5, sz);
        temple.add(sp);
      });
    });
    for (let sl = 1; sl <= 3; sl++) {
      const sb = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.20, 0.20), cedarMat);
      sb.position.set(-15.5, (sl / 3.4) * wingY, 0.8);
      temple.add(sb);
    }
    const subHall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.4, 4.6), darkTimberMat);
    subHall.position.set(-16.0, wingY + 1.9, -2.5);
    const subRoof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 2.8, 4), roofMat);
    subRoof.rotation.y = Math.PI / 4;
    subRoof.scale.set(1.18, 1.0, 0.88);
    subRoof.position.set(-16.0, wingY + 4.7, -2.5);
    temple.add(subHall, subRoof);

    // 7. 32 Sightseers Standing Packed Along the Kiyomizu Wooden Stage Balcony (舞台上賞楓人潮!)
    const coatCols = [0x1e293b, 0x334155, 0x7c2d12, 0x991b1b, 0xd97706, 0xe2e8f0, 0x475569, 0x1e3a5f];
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xf5d0b5 });
    const hairMat = new THREE.MeshLambertMaterial({ color: 0x1c1917 });
    for (let i = 0; i < 32; i++) {
      const sg = new THREE.Group();
      const sx = -9.6 + (i / 31) * 19.2 + (Math.random() - 0.5) * 0.35;
      const sz = i % 3 === 0 ? 6.25 : 6.62 + (Math.random() - 0.5) * 0.18;
      const cMat = new THREE.MeshLambertMaterial({ color: coatCols[i % coatCols.length] });
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.65, 4, 6), cMat);
      body.position.y = 0.72;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 7, 7), skinMat);
      head.position.y = 1.32;
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
      hair.position.set(0, 1.35, -0.02);
      sg.add(body, head, hair);
      sg.position.set(sx, stageY + 0.55, sz);
      sg.scale.setScalar(0.90 + (i % 3) * 0.06);
      temple.add(sg);
      this.stageSightseers.push({ group: sg, baseY: stageY + 0.55, phase: Math.random() * Math.PI * 2 });
    }

    this.group.add(temple);

    // === C. Distant Kyoto Valley Cityscape Silhouette (左後方京都盆地遠景微光城市) ===
    const valleyCityMat = new THREE.MeshStandardMaterial({
      color: 0xb9c0cc,
      emissive: 0x3b3530,
      emissiveIntensity: 0.16,
      roughness: 0.94,
    });
    const cityGroup = new THREE.Group();
    for (let i = 0; i < 42; i++) {
      const bw = 2.4 + Math.random() * 4.5;
      const bh = 1.6 + Math.random() * 4.8;
      const bd = 2.4 + Math.random() * 4.2;
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), valleyCityMat);
      b.position.set(-92 + Math.random() * 68, bh * 0.5 - 0.5, -108 + Math.random() * 32);
      cityGroup.add(b);
    }
    this.group.add(cityGroup);

    // === D. Dual-Layer Enveloping Kyoto Autumn Mountain Ranges (中景秋意丘陵 r=65..95 + 遠景秋霧主峰 r=120..160!) ===
    // Layer 1: Midground warm autumn-leaf brown & olive-gold rolling hills right behind the maple forest (15~28m tall)
    const midAutumnHills = createAtmosphericHillsRing({
      innerRadius: 65,
      outerRadius: 95,
      baseHeight: 20.0,
      northBoost: 4.5,
      heightVariance: 1.45,
      footColor: 0x785a3c,
      midColor: 0x80623d,
      peakColor: 0x85683d,
      hazeEmissive: 0x2b2218,
      hazeEmissiveIntensity: 0.18,
      phaseOffset: 0.9,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    this.group.add(midAutumnHills);

    // Layer 2: Distant soaring autumn-mist purple-gray main mountain peaks (r = 120..162m, 35~55m tall, ZERO black/red blotches!)
    const farAutumnPeaks = createAtmosphericHillsRing({
      innerRadius: 120,
      outerRadius: 162,
      baseHeight: 41.0,
      northBoost: 9.0,
      heightVariance: 2.2,
      footColor: 0x6b6870,
      midColor: 0x6b7280,
      peakColor: 0x82889a,
      hazeEmissive: 0x272b38,
      hazeEmissiveIntensity: 0.22,
      phaseOffset: 2.65,
      polygonOffsetFactor: 3,
      polygonOffsetUnits: 3,
    });
    this.group.add(farAutumnPeaks);
  }

  /**
   * Winding Kyoto Forest Stone Walking Trails (森林石板步道＋石燈籠＋木造護欄＋漫步賞楓遊客!)
   * - Just like the forested stone footpath curving through the crimson maple ravine below Kiyomizu-dera!
   */
  _buildForestTrailsAndWalkers() {
    const stonePathTex = createForestStonePathTexture();
    const trailMat = new THREE.MeshStandardMaterial({
      map: stonePathTex,
      roughness: 0.90,
      metalness: 0.0,
    });
    const curbStoneMat = new THREE.MeshStandardMaterial({ color: 0x78736a, roughness: 0.94 });
    const railWoodMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.90 });
    const lanternStoneMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.92 });
    const lanternCoreMat = new THREE.MeshStandardMaterial({
      color: 0xfff3c4,
      emissive: new THREE.Color(0xffb74d),
      emissiveIntensity: 0.45,
      roughness: 0.4,
    });
    this.lanternGlowMats.push(lanternCoreMat);

    // Helper: Build a smooth ribbon stone trail following a CatmullRomCurve3 + optional rustic wooden posts/stones
    const buildStoneTrailRibbon = (waypoints, width = 3.2, samples = 36, addFenceSide = 0) => {
      const curve = new THREE.CatmullRomCurve3(waypoints.map(([x, z]) => new THREE.Vector3(x, 0.015, z)));
      const positions = [];
      const uvs = [];
      const indices = [];
      const halfW = width * 0.5;
      let accDist = 0;
      let prevPt = curve.getPoint(0);

      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const pt = curve.getPoint(t);
        const tan = curve.getTangent(t);
        if (i > 0) accDist += pt.distanceTo(prevPt);
        prevPt = pt;
        // Perpendicular horizontal normal
        const nx = -tan.z;
        const nz = tan.x;
        const nLen = Math.hypot(nx, nz) || 1;
        const rx = (nx / nLen) * halfW;
        const rz = (nz / nLen) * halfW;

        positions.push(pt.x - rx, 0.018, pt.z - rz);
        positions.push(pt.x + rx, 0.018, pt.z + rz);
        uvs.push(0, accDist * 0.24);
        uvs.push(1, accDist * 0.24);

        if (i < samples) {
          const base = i * 2;
          indices.push(base, base + 1, base + 2);
          indices.push(base + 1, base + 3, base + 2);
        }

        // Optional low rustic wooden trail posts & mossy stepping edge stones along curve
        if (addFenceSide !== 0 && i % 4 === 0 && i > 0 && i < samples) {
          const fx = pt.x + (rx * 1.12) * addFenceSide;
          const fz = pt.z + (rz * 1.12) * addFenceSide;
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.88, 6), railWoodMat);
          post.position.set(fx, 0.44, fz);
          this.group.add(post);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, trailMat);
      mesh.receiveShadow = true;
      this.group.add(mesh);

      return curve;
    };

    // 1. Main Kyoto Maple Ravine Forest Trail (西側→北側溪谷石板步道，一路蜿蜒延伸至清水舞台下方，完美呼應照片左下角步道!)
    const mainRavineCurve = buildStoneTrailRibbon(
      [
        [-22.0, 26.0],
        [-21.2, 12.0],
        [-21.8, -4.0],
        [-19.5, -18.5],
        [-10.5, -28.0],
        [-3.5, -36.5],
        [4.5, -43.5],
      ],
      3.4,
      46,
      -1
    );

    // 2. East Maple Forest Loop Trail (東側紅楓林間步道)
    const eastForestCurve = buildStoneTrailRibbon(
      [
        [22.0, 26.0],
        [22.5, 11.0],
        [22.8, -5.0],
        [20.2, -19.5],
        [10.0, -25.8],
        [-10.5, -28.0],
      ],
      3.0,
      40,
      1
    );

    // 3. South Rear Woodland Path (南側林間小徑)
    const southPathCurve = buildStoneTrailRibbon(
      [
        [-22.0, 21.8],
        [-9.0, 20.6],
        [4.0, 21.4],
        [22.2, 21.8],
      ],
      2.8,
      26,
      0
    );

    // 4. Outer West Deep-Forest Strolling Branch (西側深林賞楓小徑)
    const westOuterCurve = buildStoneTrailRibbon(
      [
        [-30.5, 18.0],
        [-32.0, 2.0],
        [-30.5, -16.0],
        [-22.5, -28.5],
        [-10.5, -28.0],
      ],
      2.5,
      30,
      0
    );

    // 5. Traditional Japanese Stone Lanterns (石燈籠) & Mossy Forest Boulders lining the trails!
    const buildStoneLantern = (lx, lz) => {
      const lg = new THREE.Group();
      lg.position.set(lx, 0, lz);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.26, 6), lanternStoneMat);
      base.position.y = 0.13;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.92, 6), lanternStoneMat);
      shaft.position.y = 0.72;
      const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.14, 6), lanternStoneMat);
      tray.position.y = 1.24;
      const lightBox = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.34, 6), lanternCoreMat);
      lightBox.position.y = 1.48;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.30, 6), lanternStoneMat);
      cap.position.y = 1.78;
      lg.add(base, shaft, tray, lightBox, cap);
      this.group.add(lg);
    };
    [
      [-18.2, -16.8],
      [-12.6, -26.2],
      [-5.8, -33.2],
      [18.2, -17.5],
      [12.2, -24.2],
      [-19.2, 8.5],
      [19.6, 8.5],
      [-18.5, 20.0],
      [18.5, 20.0],
    ].forEach(([lx, lz]) => buildStoneLantern(lx, lz));

    // Mossy forest boulders tucked beside trail curves
    [
      [-24.2, -13.5, 0.95],
      [-15.5, -28.5, 1.10],
      [24.8, -11.0, 0.88],
      [15.2, -26.8, 1.05],
      [-24.5, 14.2, 0.82],
      [25.2, 13.5, 0.92],
    ].forEach(([rx, rz, rs]) => {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 1), curbStoneMat);
      rock.scale.set(1.3, 0.65, 1.05);
      rock.position.set(rx, rs * 0.28, rz);
      rock.rotation.y = Math.random() * Math.PI;
      this.group.add(rock);
    });

    // 6. 18 Animated Strolling Forest Visitors Walking Smoothly Along the Curved Maple Trails (森林步道漫步遊客!)
    const skinPalette = [0xf8d4ba, 0xf2c2a2, 0xfce0c8];
    const hairPalette = [0x1c1917, 0x3b2416, 0x5c3a21, 0x262626];
    const jacketPalette = [0x991b1b, 0x1e293b, 0xb45309, 0x334155, 0xe2e8f0, 0x0f766e, 0x7c2d12, 0x475569, 0xd97706];

    const buildTrailWalker = (idx) => {
      const root = new THREE.Group();
      const skinM = createCelMaterial({ color: skinPalette[idx % skinPalette.length], bands: 2 });
      const hairM = createCelMaterial({ color: hairPalette[(idx + 1) % hairPalette.length], bands: 2 });
      const coatM = createCelMaterial({ color: jacketPalette[idx % jacketPalette.length], bands: 2 });
      const pantsM = createCelMaterial({ color: idx % 2 === 0 ? 0x1e293b : 0x3f3f46, bands: 2 });

      const leftLeg = new THREE.Group();
      leftLeg.position.set(-0.11, 0.78, 0);
      const lMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.60, 4, 8), pantsM);
      lMesh.position.y = -0.36;
      leftLeg.add(lMesh);

      const rightLeg = new THREE.Group();
      rightLeg.position.set(0.11, 0.78, 0);
      const rMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.60, 4, 8), pantsM);
      rMesh.position.y = -0.36;
      rightLeg.add(rMesh);

      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.175, 0.42, 5, 10), coatM);
      torso.position.y = 1.06;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 9), skinM);
      head.position.y = 1.48;
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.168, 10, 9, 0, Math.PI * 2, 0, Math.PI * 0.62), hairM);
      hair.position.set(0, 1.50, -0.02);

      const leftArm = new THREE.Group();
      leftArm.position.set(-0.22, 1.24, 0);
      const laMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.42, 4, 8), coatM);
      laMesh.position.y = -0.22;
      leftArm.add(laMesh);

      const rightArm = new THREE.Group();
      rightArm.position.set(0.22, 1.24, 0);
      const raMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.42, 4, 8), coatM);
      raMesh.position.y = -0.22;
      rightArm.add(raMesh);

      root.add(leftLeg, rightLeg, torso, head, hair, leftArm, rightArm);
      root.scale.setScalar(0.90 + (idx % 3) * 0.05);
      this.group.add(root);
      return { root, leftLeg, rightLeg, leftArm, rightArm };
    };

    const trailConfigs = [
      // Main Ravine Trail (7 visitors strolling both directions, some walking in pairs!)
      { curve: mainRavineCurve, t: 0.12, dir: 1, speed: 0.96, latOff: -0.45 },
      { curve: mainRavineCurve, t: 0.14, dir: 1, speed: 0.96, latOff: 0.42 },
      { curve: mainRavineCurve, t: 0.42, dir: 1, speed: 0.88, latOff: -0.35 },
      { curve: mainRavineCurve, t: 0.56, dir: -1, speed: 0.92, latOff: 0.50 },
      { curve: mainRavineCurve, t: 0.72, dir: 1, speed: 0.86, latOff: -0.40 },
      { curve: mainRavineCurve, t: 0.82, dir: -1, speed: 0.94, latOff: 0.35 },
      { curve: mainRavineCurve, t: 0.84, dir: -1, speed: 0.94, latOff: -0.48 },
      // East Forest Loop Trail (5 visitors)
      { curve: eastForestCurve, t: 0.10, dir: 1, speed: 0.92, latOff: -0.38 },
      { curve: eastForestCurve, t: 0.32, dir: -1, speed: 0.86, latOff: 0.42 },
      { curve: eastForestCurve, t: 0.54, dir: 1, speed: 0.90, latOff: -0.32 },
      { curve: eastForestCurve, t: 0.56, dir: 1, speed: 0.90, latOff: 0.44 },
      { curve: eastForestCurve, t: 0.82, dir: -1, speed: 0.95, latOff: 0.28 },
      // South Woodland Trail (3 visitors)
      { curve: southPathCurve, t: 0.18, dir: 1, speed: 0.88, latOff: -0.30 },
      { curve: southPathCurve, t: 0.58, dir: -1, speed: 0.92, latOff: 0.35 },
      { curve: southPathCurve, t: 0.84, dir: -1, speed: 0.84, latOff: -0.25 },
      // West Deep Forest Branch (3 visitors)
      { curve: westOuterCurve, t: 0.15, dir: 1, speed: 0.86, latOff: 0.25 },
      { curve: westOuterCurve, t: 0.50, dir: -1, speed: 0.90, latOff: -0.30 },
      { curve: westOuterCurve, t: 0.78, dir: 1, speed: 0.84, latOff: 0.20 },
    ];

    trailConfigs.forEach((cfg, idx) => {
      const rig = buildTrailWalker(idx);
      const totalLen = Math.max(8, cfg.curve.getLength());
      this.strollingVisitors.push({
        ...rig,
        curve: cfg.curve,
        totalLen,
        t: cfg.t,
        dir: cfg.dir,
        speed: cfg.speed,
        latOff: cfg.latOff,
        stridePhase: Math.random() * Math.PI * 2,
      });
    });
  }

  /**
   * Traditional Japanese Wooden Gazebo (木造日式涼亭), Vermilion Arched Wooden Bridge & Maple-Reflecting Pond/Stream
   * (朱紅色木橋與楓紅倒影小溪／池塘), Trail Wooden Benches & Fences, Match Sideline Props & Foothill Autumn Woods!
   */
  _buildJapaneseGardenGazeboPondAndSideline() {
    const cedarMat = new THREE.MeshStandardMaterial({ color: 0x452718, roughness: 0.88 });
    const deckWoodMat = new THREE.MeshStandardMaterial({ color: 0x7c4d2b, roughness: 0.86 });
    const roofShingleMat = new THREE.MeshStandardMaterial({ color: 0x3b261c, roughness: 0.80 });
    const vermilionMat = new THREE.MeshStandardMaterial({ color: 0xc22b23, roughness: 0.58, metalness: 0.08 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.35, metalness: 0.72 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x87837a, roughness: 0.93 });
    const lanternMat = this.lanternGlowMats[0] || new THREE.MeshStandardMaterial({
      color: 0xfff3c4,
      emissive: new THREE.Color(0xffb74d),
      emissiveIntensity: 0.45,
    });

    // === A. Traditional Japanese Wooden Garden Pavilion / Gazebo (木造日式涼亭 — x = -38.5, z = 15.5) ===
    const gazebo = new THREE.Group();
    gazebo.position.set(-38.5, 0, 15.5);
    gazebo.rotation.y = 0.42;

    const gPlinth = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.38, 6.8), stoneMat);
    gPlinth.position.y = 0.19;
    const gDeck = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.18, 6.2), deckWoodMat);
    gDeck.position.y = 0.47;
    gDeck.receiveShadow = true;
    gazebo.add(gPlinth, gDeck);

    // 4 Corner Cedar Posts + Built-in Perimeter Wooden Benches
    [
      [-2.55, -2.55],
      [2.55, -2.55],
      [-2.55, 2.55],
      [2.55, 2.55],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.6, 8), cedarMat);
      post.position.set(px, 2.34, pz);
      post.castShadow = true;
      gazebo.add(post);
    });
    // 3-sided perimeter benches leaving front side open to the trail!
    [
      [0, -2.3, 4.8, 0.56],
      [-2.3, 0, 0.56, 4.8],
      [2.3, 0, 0.56, 4.8],
    ].forEach(([bx, bz, bw, bd]) => {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.10, bd), deckWoodMat);
      seat.position.set(bx, 0.96, bz);
      gazebo.add(seat);
    });

    // Sweeping 4-Sided Japanese Hipped Pavilion Roof + Top Finial + Warm Hanging Lantern!
    const gRoofLower = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 5.8, 1.9, 4), roofShingleMat);
    gRoofLower.rotation.y = Math.PI / 4;
    gRoofLower.position.y = 4.95;
    gRoofLower.castShadow = true;
    const gRoofTop = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.35, 4), roofShingleMat);
    gRoofTop.rotation.y = Math.PI / 4;
    gRoofTop.position.y = 6.35;
    const gFinial = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), brassMat);
    gFinial.position.y = 7.12;
    const hangLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.48, 8), lanternMat);
    hangLantern.position.set(0, 3.55, 0);
    gazebo.add(gRoofLower, gRoofTop, gFinial, hangLantern);
    this.group.add(gazebo);

    // === B. Maple-Reflecting Garden Pond & Winding Stream (楓紅倒影池塘與小溪 — East side x = 31..46, z = -22..+6) ===
    // Pure ShaderMaterial (fog: false!) reflecting shimmering crimson, fiery orange & gold maple leaves!
    this.pondUniforms = {
      uTime: { value: 0 },
      uWaterBase: { value: new THREE.Color(0x1e3a34) },
      uRedRefl: { value: new THREE.Color(0xb91c1c) },
      uOrangeRefl: { value: new THREE.Color(0xea580c) },
      uGoldRefl: { value: new THREE.Color(0xeab308) },
      uSkyRefl: { value: new THREE.Color(0x93c5fd) },
    };
    const pondMat = new THREE.ShaderMaterial({
      uniforms: this.pondUniforms,
      fog: false,
      transparent: true,
      depthWrite: true,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uWaterBase;
        uniform vec3 uRedRefl;
        uniform vec3 uOrangeRefl;
        uniform vec3 uGoldRefl;
        uniform vec3 uSkyRefl;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          // Soft organic kidney-pond / stream edge mask
          vec2 p = vUv * 2.0 - 1.0;
          float wobble = sin(p.y * 3.8 + 0.6) * 0.22 + cos(p.y * 6.2) * 0.08;
          float d = length(vec2((p.x - wobble) * 1.18, p.y * 0.96));
          float alpha = smoothstep(1.0, 0.78, d);
          if (alpha < 0.02) discard;

          float rip = sin(vWorldPos.x * 2.4 + uTime * 1.7 + sin(vWorldPos.z * 1.9)) * 0.5 + 0.5;
          float rip2 = cos(vWorldPos.z * 3.1 - uTime * 1.3 + vWorldPos.x * 1.1) * 0.5 + 0.5;
          float patA = sin(vWorldPos.x * 0.52 + vWorldPos.z * 0.44 + rip * 0.65) * 0.5 + 0.5;
          float patB = cos(vWorldPos.x * 0.36 - vWorldPos.z * 0.58 + rip2 * 0.55) * 0.5 + 0.5;

          vec3 col = mix(uWaterBase, uSkyRefl, 0.22 + rip * 0.10);
          col = mix(col, uRedRefl, smoothstep(0.32, 0.78, patA) * 0.52);
          col = mix(col, uOrangeRefl, smoothstep(0.45, 0.85, patB) * 0.44);
          col = mix(col, uGoldRefl, smoothstep(0.68, 0.94, patA * patB * 1.35) * 0.42);
          // Delicate specular ripple shimmer
          col += vec3(1.0, 0.95, 0.82) * pow(rip * rip2, 3.0) * 0.16;
          gl_FragColor = vec4(col, alpha * 0.94);
        }
      `,
    });
    const pondMesh = new THREE.Mesh(new THREE.PlaneGeometry(18.5, 30.0, 1, 1), pondMat);
    pondMesh.rotation.x = -Math.PI / 2;
    pondMesh.position.set(37.5, 0.022, -8.0); // Cleanly above parkGround (-0.04) -> ZERO Z-fighting!
    this.group.add(pondMesh);

    // Natural mossy garden boulders + Photo #2 Dense Multi-Tone Smooth River Pebbles edging the maple pond & stream!
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const rx = 37.5 + Math.cos(a) * (7.6 + Math.sin(a * 3) * 1.0);
      const rz = -8.0 + Math.sin(a) * (13.0 + Math.cos(a * 2) * 0.9);
      if (Math.abs(rz - -8.5) < 2.2) continue;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.50 + (i % 4) * 0.22, 1), stoneMat);
      rock.scale.set(1.35, 0.58, 1.1);
      rock.position.set(rx, 0.22, rz);
      rock.rotation.y = i * 0.9;
      this.group.add(rock);
    }

    // Scatter ~380 smooth multi-tone river pebbles & cobblestones right along the winding stream & pond rim (Photo #2!)
    const streamPebbles = [];
    for (let i = 0; i < 380; i++) {
      const a = Math.random() * Math.PI * 2;
      const bandRad = 6.2 + Math.random() * 2.8;
      const rx = 37.5 + Math.cos(a) * (bandRad + Math.sin(a * 3) * 0.9);
      const rz = -8.0 + Math.sin(a) * (bandRad * 1.65 + Math.cos(a * 2) * 0.8);
      // Keep vermilion bridge approaches walkable
      if (Math.abs(rz - -8.5) < 1.9 && rx > 29.0 && rx < 43.5) continue;
      streamPebbles.push({
        x: rx,
        y: -0.01,
        z: rz,
        r: 0.13 + Math.pow(Math.random(), 1.45) * 0.30,
      });
    }
    createRiverPebbleBank(this.group, streamPebbles, 53);

    // === C. Iconic Vermilion-Red Arched Japanese Wooden Bridge (朱紅色太鼓橋 spanning the stream at x=36.5, z=-8.5!) ===
    const bridge = new THREE.Group();
    bridge.position.set(36.5, 0, -8.5);
    bridge.rotation.y = 0.08;

    const span = 12.4;
    const bridgeW = 2.8;
    const archH = 1.65;
    const plankCount = 24;
    for (let i = 0; i <= plankCount; i++) {
      const t = i / plankCount;
      const bx = (t - 0.5) * span;
      const by = 0.14 + Math.sin(t * Math.PI) * archH;
      const slope = Math.cos(t * Math.PI) * (archH * Math.PI / span);
      const plank = new THREE.Mesh(new THREE.BoxGeometry(span / plankCount + 0.06, 0.12, bridgeW), deckWoodMat);
      plank.position.set(bx, by, 0);
      plank.rotation.z = Math.atan(slope);
      plank.castShadow = true;
      bridge.add(plank);

      // Vermilion side beam & arched handrail posts every 3 planks!
      if (i % 3 === 0) {
        [-bridgeW * 0.46, bridgeW * 0.46].forEach((bz) => {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.08, 0.14), vermilionMat);
          post.position.set(bx, by + 0.56, bz);
          bridge.add(post);
          // Classic Golden Giboshi finial cap (擬寶珠) on bridge ends & crest!
          if (i === 0 || i === plankCount || i === plankCount / 2) {
            const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), brassMat);
            cap.scale.set(1, 1.3, 1);
            cap.position.set(bx, by + 1.18, bz);
            bridge.add(cap);
          }
        });
      }
    }
    // Smooth arched vermilion top & mid handrails along both sides of the bridge!
    [-bridgeW * 0.46, bridgeW * 0.46].forEach((bz) => {
      const topPts = [];
      const midPts = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const bx = (t - 0.5) * span;
        const by = 0.14 + Math.sin(t * Math.PI) * archH;
        topPts.push(new THREE.Vector3(bx, by + 1.06, bz));
        midPts.push(new THREE.Vector3(bx, by + 0.60, bz));
      }
      const topRail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(topPts), 24, 0.075, 6, false), vermilionMat);
      const midRail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(midPts), 24, 0.05, 6, false), vermilionMat);
      bridge.add(topRail, midRail);
    });
    this.group.add(bridge);

    // === D. Additional Glowing Stone Lanterns, Wooden Trail Benches (木製長椅) & Rustic Wooden Fences (木柵欄圍籬) ===
    const buildTrailBench = (x, z, rotY) => {
      const bg = new THREE.Group();
      bg.position.set(x, 0.02, z);
      bg.rotation.y = rotY;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.52), deckWoodMat);
      seat.position.y = 0.46;
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.36, 0.07), deckWoodMat);
      back.position.set(0, 0.78, -0.24);
      back.rotation.x = -0.14;
      [-0.75, 0.75].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.46, 0.46), cedarMat);
        leg.position.set(lx, 0.23, 0);
        bg.add(leg);
      });
      bg.add(seat, back);
      this.group.add(bg);
    };
    [
      [-23.6, 5.0, Math.PI * 0.5],
      [-23.8, -11.5, Math.PI * 0.52],
      [25.2, 4.5, -Math.PI * 0.5],
      [25.5, -14.5, -Math.PI * 0.48],
      [-5.5, 23.8, Math.PI],
      [8.5, 23.8, Math.PI],
      [29.0, -4.2, -0.35],
    ].forEach(([bx, bz, ry]) => buildTrailBench(bx, bz, ry));

    // Rustic Japanese 2-rail wooden garden fence segments along outer perimeter trails
    const buildWoodenFence = (x1, z1, x2, z2) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const yaw = Math.atan2(x2 - x1, z2 - z1);
      const fg = new THREE.Group();
      fg.position.set((x1 + x2) * 0.5, 0.02, (z1 + z2) * 0.5);
      fg.rotation.y = yaw;
      [0.44, 0.84].forEach((ry) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, len), cedarMat);
        rail.position.y = ry;
        fg.add(rail);
      });
      const n = Math.max(2, Math.round(len / 2.6));
      for (let i = 0; i <= n; i++) {
        const pz = -len * 0.5 + (i / n) * len;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.02, 6), cedarMat);
        post.position.set(0, 0.51, pz);
        fg.add(post);
      }
      this.group.add(fg);
    };
    buildWoodenFence(-34.5, 22.0, -34.5, -18.0);
    buildWoodenFence(-26.0, 26.8, 26.0, 26.8);
    buildWoodenFence(27.5, 24.0, 27.5, 6.0);

    // === E. Match Sideline Props (排球推車＋計分翻牌架＋秋楓色系選手休息遮陽棚與長椅!) ===
    createMatchSidelineProps(this.group, {
      canopyColor: 0x991b1b,
      trimColor: 0xfef3c7,
      benchWoodColor: 0x7c4d2b,
      cartCanvasColor: 0x7f1d1d,
    });

    // === F. Outer Foothill Autumn Forest (Photo #2 Towering Evergreen Conifers + Photo #1 Autumn Broadleaf Trees!) ===
    createOuterFoothillWoodlandAndBushes(this.group, {
      innerRadius: 38,
      outerRadius: 68,
      treeCount: 74,
      coniferRatio: 0.42, // ~42% towering evergreen spruce/fir needle conifers + ~58% Photo #1 broad autumn deciduous trees!
      bushCount: 280,
      tuftCount: 360,
      season: 'autumn',
      northCutoutWidth: 0.0,
      excludeZones: [
        { x: 11.5, z: -44.5, rx: 22.0, rz: 16.0 }, // Kiyomizu-dera Cliffside Temple & Wooden Stage
        { x: 37.5, z: -8.0, rx: 12.5, rz: 17.0 },  // Maple-Reflecting Pond & Vermilion Bridge
        { x: -38.5, z: 15.5, rx: 7.0, rz: 7.0 },   // Japanese Wooden Gazebo
      ],
      // Photo #2 authentic mixed autumn broadleaf palette (burnt orange, rust-red, golden yellow, sunlit birch-tan & olive!)
      treeColors: [0xc2410c, 0xd9621a, 0xb8381c, 0xeab308, 0xd4a024, 0xcab286, 0x64782e],
      bushColors: [0xffffff, 0xfef3c7, 0xecfccb, 0xfde68a],
      tuftColors: [0xffffff, 0xfef3c7, 0xd9f99d],
      seedBase: 73,
    });
  }

  /**
   * 100% Maple-Canopy Origin Spawn!
   * - ZERO maple leaves ever spawn over the middle of the playable court!
   * - Calm weather: leaves gently drop right beneath & around the 14 maple trees.
   * - Windy weather: upwind maple trees shed heavily so gusts sweep autumn leaves across the court!
   */
  _pickTreeCanopySpawn(wx = 0, wz = 0, windMag = 0, initialSpreadY = false) {
    const trees = this.treeCanopies || [];
    if (trees.length === 0) return new THREE.Vector3(-15, 5.5, -14);

    let chosen = trees[Math.floor(Math.random() * trees.length)];
    if (windMag >= 1.2) {
      const wLen = Math.hypot(wx, wz) || 1;
      const wnx = wx / wLen;
      const wnz = wz / wLen;
      let totalW = 0;
      const weights = trees.map((t) => {
        const tLen = Math.hypot(t.x, t.z) || 1;
        const upwindDot = -(t.x / tLen) * wnx - (t.z / tLen) * wnz;
        const w = Math.max(0.12, 0.45 + upwindDot * (0.75 + windMag * 0.30));
        totalW += w;
        return w;
      });
      let pick = Math.random() * totalW;
      for (let i = 0; i < trees.length; i++) {
        pick -= weights[i];
        if (pick <= 0) {
          chosen = trees[i];
          break;
        }
      }
    }
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * chosen.radius;
    const y = initialSpreadY
      ? 0.4 + Math.random() * (chosen.maxY - 0.4)
      : chosen.minY + Math.random() * (chosen.maxY - chosen.minY);
    return new THREE.Vector3(chosen.x + Math.cos(ang) * rad, y, chosen.z + Math.sin(ang) * rad);
  }

  /**
   * 3-Texture Airborne Falling Maple Leaves (288 leaves) + 1,800-Leaf Ground Accumulation Pool:
   * - Concentrated naturally around the 14 maple trees; strong winds blow autumn leaves from upwind trees across the court!
   */
  _buildMapleLeafParticleAndGroundPools() {
    const leafTextures = createThreeMapleLeafTextures();
    // Crisp 0.30m quad so the serrated 5-lobe maple leaf teeth, branching veins & slender stem read clearly!
    const leafQuadGeo = new THREE.PlaneGeometry(0.30, 0.30);
    const dummy = this._dummy;

    // Exact same density & pool size as SpringSakuraCourt (282 airborne leaves + 1,800 ground leaves!)
    const airPerType = 94;
    const groundPerType = 600;

    leafTextures.forEach((tex, typeIdx) => {
      // 1. Airborne tumbling maple leaves for this leaf texture
      const airMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.94,
        alphaTest: 0.12,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const airMesh = new THREE.InstancedMesh(leafQuadGeo, airMat, airPerType);
      airMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      airMesh.frustumCulled = false;

      const airData = [];
      for (let i = 0; i < airPerType; i++) {
        airData.push({
          pos: this._pickTreeCanopySpawn(0, 0, 0, true),
          vel: new THREE.Vector3(0, 0, 0),
          rot: new THREE.Euler(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28),
          rotSpd: new THREE.Vector3(
            (Math.random() - 0.5) * 2.2,
            (Math.random() - 0.5) * 2.6,
            (Math.random() - 0.5) * 1.8
          ),
          fallSpeed: 0.44 + Math.random() * 0.34,
          swayPhase: Math.random() * Math.PI * 2,
          scale: 0.85 + Math.random() * 0.65,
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
      const initialSeed = 54; // 162 fallen maple leaves seeded densely under trees + sparse court edges!
      for (let i = 0; i < groundPerType; i++) {
        const slot = { active: false, x: 0, z: 0, yaw: Math.random() * 6.28, scale: 0.85 + Math.random() * 0.62 };
        if (i < initialSeed) {
          const seedPos = this._pickTreeCanopySpawn(0, 0, 0, false);
          const spot = this._pickNaturalLeafRestingSpot(seedPos.x, seedPos.z, 0);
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
   * Keeps the playable court completely clean when there is no wind — fallen maple leaves stay strictly under the trees!
   * When wind blows leaves across from the maple grove (windMag >= 1.2), those wind-blown leaves settle naturally where they land.
   */
  _pickNaturalLeafRestingSpot(rawX, rawZ, windMag = 0) {
    let x = THREE.MathUtils.clamp(rawX, -44.5, 44.5);
    let z = THREE.MathUtils.clamp(rawZ, -44.5, 32.5);
    const insideCourt = Math.abs(x) < COURT.HALF_WIDTH + 0.6 && Math.abs(z) < COURT.HALF_LENGTH + 0.6;
    if (insideCourt && windMag < 1.2) {
      const trees = this.treeCanopies || [];
      if (trees.length > 0) {
        const t = trees[Math.floor(Math.random() * trees.length)];
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random()) * (t.radius * 1.1);
        x = THREE.MathUtils.clamp(t.x + Math.cos(ang) * rad, -44.5, 44.5);
        z = THREE.MathUtils.clamp(t.z + Math.sin(ang) * rad, -44.5, 32.5);
      }
    }
    return { x, z };
  }

  _depositGroundLeaf(typeIdx, rawX, rawZ, windMag = 0) {
    const grp = this.groundLeafGroups[typeIdx];
    if (!grp) return;
    const idx = grp.cursor % grp.slots.length;
    grp.cursor = (grp.cursor + 1) % grp.slots.length;

    const spot = this._pickNaturalLeafRestingSpot(rawX, rawZ, windMag);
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

    // Animate 18 strolling forest hikers smoothly along the curved stone footpaths!
    const tmpPt = this._tmpPt;
    const tmpTan = this._tmpTan;
    for (const w of this.strollingVisitors) {
      w.t += (w.speed / w.totalLen) * dt * w.dir;
      if (w.t >= 0.985) {
        w.t = 0.985;
        w.dir = -1;
      } else if (w.t <= 0.015) {
        w.t = 0.015;
        w.dir = 1;
      }
      w.curve.getPointAt(w.t, tmpPt);
      w.curve.getTangentAt(w.t, tmpTan);
      const nx = -tmpTan.z;
      const nz = tmpTan.x;
      const nLen = Math.hypot(nx, nz) || 1;
      const px = tmpPt.x + (nx / nLen) * w.latOff;
      const pz = tmpPt.z + (nz / nLen) * w.latOff;
      w.stridePhase += dt * w.speed * 5.8;
      const swing = Math.sin(w.stridePhase) * 0.48;
      w.root.position.set(px, 0.02 + Math.abs(Math.cos(w.stridePhase)) * 0.04, pz);
      w.root.rotation.y = Math.atan2(tmpTan.x * w.dir, tmpTan.z * w.dir);
      w.leftLeg.rotation.x = swing;
      w.rightLeg.rotation.x = -swing;
      w.leftArm.rotation.x = -swing * 0.72;
      w.rightArm.rotation.x = swing * 0.72;
    }

    // Subtle gentle breathing / swaying of sightseers standing on the Kiyomizu-dera wooden stage!
    for (const s of this.stageSightseers) {
      s.group.position.y = s.baseY + Math.sin(this.elapsed * 1.6 + s.phase) * 0.025;
      s.group.rotation.y = Math.sin(this.elapsed * 0.6 + s.phase) * 0.14;
    }

    // Update Maple Garden Pond reflection shimmer & Night/Sunset Stone Lantern glow!
    if (this.pondUniforms) {
      this.pondUniforms.uTime.value = this.elapsed;
      if (env?.isNight) {
        this.pondUniforms.uWaterBase.value.setHex(0x0b1620);
        this.pondUniforms.uRedRefl.value.setHex(0x6b1818);
        this.pondUniforms.uOrangeRefl.value.setHex(0x7c3412);
        this.pondUniforms.uGoldRefl.value.setHex(0x9a6d14);
        this.pondUniforms.uSkyRefl.value.setHex(0x1e3a5f);
      } else if (env?.timeOfDay === 'sunset') {
        this.pondUniforms.uWaterBase.value.setHex(0x1f2f30);
        this.pondUniforms.uRedRefl.value.setHex(0xdc2626);
        this.pondUniforms.uOrangeRefl.value.setHex(0xf97316);
        this.pondUniforms.uGoldRefl.value.setHex(0xfacc15);
        this.pondUniforms.uSkyRefl.value.setHex(0xfdba74);
      } else {
        this.pondUniforms.uWaterBase.value.setHex(0x1e3a34);
        this.pondUniforms.uRedRefl.value.setHex(0xb91c1c);
        this.pondUniforms.uOrangeRefl.value.setHex(0xea580c);
        this.pondUniforms.uGoldRefl.value.setHex(0xeab308);
        this.pondUniforms.uSkyRefl.value.setHex(0x93c5fd);
      }
    }
    if (this.lanternGlowMats && this.lanternGlowMats.length > 0) {
      const lanternGlow = env?.isNight ? 1.85 : env?.timeOfDay === 'sunset' ? 1.15 : 0.35;
      for (const lm of this.lanternGlowMats) {
        lm.emissiveIntensity = lanternGlow;
      }
    }

    const wx = env?.windVec ? env.windVec.x : 0.0;
    const wz = env?.windVec ? env.windVec.z : 0.0;
    const windMag = env ? env.windSpeed : 0.0;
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

    // 2. Update 282 tumbling 3-texture airborne Maple Leaves (identical drift, wake & wind-lift logic as SpringSakuraCourt!)
    const hasBall = Boolean(ballInfo && ballInfo.active && ballInfo.pos && ballInfo.vel);
    const ballSpd = hasBall ? ballInfo.vel.length() : 0;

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

        leaf.vel.multiplyScalar(Math.max(0, 1 - dt * 2.6));

        // Exact same gentle flutter, wind carry & tumbling physics as SpringSakuraCourt!
        const swayX = Math.sin(this.elapsed * 1.4 + leaf.swayPhase) * (0.28 + windMag * 0.08);
        const swayZ = Math.cos(this.elapsed * 1.2 + leaf.swayPhase) * (0.24 + windMag * 0.06);
        // Stronger wind carries maple leaves cleanly from the upwind trees across the court!
        const windCarry = windMag >= 1.8 ? 1.55 : 0.95;
        const fallScale = Math.max(0.55, 1.0 - windMag * 0.075);

        leaf.pos.x += (wx * windCarry + swayX + leaf.vel.x) * dt;
        leaf.pos.y += (-leaf.fallSpeed * fallScale + leaf.vel.y) * dt;
        leaf.pos.z += (wz * windCarry + swayZ + leaf.vel.z) * dt;

        leaf.rot.x += leaf.rotSpd.x * dt * (1 + windMag * 0.22);
        leaf.rot.y += leaf.rotSpd.y * dt * (1 + windMag * 0.22);
        leaf.rot.z += leaf.rotSpd.z * dt;

        // Strict ground contact check (y <= 0.02): deposit onto Ground Maple Pool (skip pond surface!) before respawning in a tree!
        if (leaf.pos.y <= 0.02) {
          const inPond = leaf.pos.x > 30.0 && leaf.pos.x < 45.0 && leaf.pos.z > -21.5 && leaf.pos.z < 5.5;
          if (!inPond) {
            this._depositGroundLeaf(grp.typeIdx, leaf.pos.x, leaf.pos.z, windMag);
          }
          leaf.pos.copy(this._pickTreeCanopySpawn(wx, wz, windMag, false));
          leaf.vel.set(wx * (windMag >= 1.8 ? 0.55 : 0.1), 0, wz * (windMag >= 1.8 ? 0.55 : 0.1));
        } else if (Math.abs(leaf.pos.x) > 54.0 || Math.abs(leaf.pos.z) > 52.0) {
          // Out of grove bounds -> respawn cleanly inside an upwind maple canopy (zero center-court teleport!)
          leaf.pos.copy(this._pickTreeCanopySpawn(wx, wz, windMag, false));
          leaf.vel.set(wx * 0.45, 0, wz * 0.45);
        }

        dummy.position.copy(leaf.pos);
        dummy.rotation.copy(leaf.rot);
        dummy.scale.setScalar(leaf.scale);
        dummy.updateMatrix();
        grp.mesh.setMatrixAt(i, dummy.matrix);
      }
      grp.mesh.instanceMatrix.needsUpdate = true;
    }

    // 3. Strong Wind Gust Lift-Off (identical to SpringSakuraCourt!): blow settled ground leaves back into swirling air!
    if (windMag >= 2.8 && this.groundLeafActiveTotal > 40) {
      const liftChance = THREE.MathUtils.clamp((windMag - 2.4) * 0.16, 0.04, 0.65);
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
            wx * 0.95 + (Math.random() - 0.5) * 1.2,
            2.2 + windMag * 0.35,
            wz * 0.95 + (Math.random() - 0.5) * 1.2
          );
        }
      }
    }
  }

  dispose() {
    this.scene.remove(this.group);
  }
}

import * as THREE from 'three';

/**
 * Procedural Dual-Gender Anime Skin Texture & Normal Map Generator
 *
 * - Male ('male'):
 *   * Forearm flexor/brachioradialis subtle shading + subcutaneous branching vein network
 *   * Dorsal hand extensor tendons & venous arch
 *   * True Tangent-Space Normal Maps generated via Sobel heightfield gradients so veins & tendons
 *     catch stadium light in 3D and bulge dynamically under exertion (Jump / Charge / Perfect Spike)!
 *
 * - Female ('female'):
 *   * Luminous porcelain-ivory velvety skin base with ZERO blocky muscle shadows
 *   * Delicate rose-peach blush gradients on knuckles, fingertips, wrists & inner elbows
 *   * Ultra-smooth satin micro-normal map for soft porcelain specular sheen
 */

const _cache = {
  male: null,
  female: null,
};

/**
 * Convert a single-channel grayscale heightfield canvas (0..255) into a crisp RGB tangent-space Normal Map!
 */
function heightCanvasToNormalTexture(heightCanvas, strength = 2.6) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d');
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x, y) => {
    const cx = ((x % w) + w) % w;
    const cy = Math.max(0, Math.min(h - 1, y));
    return srcData[(cy * w + cx) * 4] / 255.0;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Sobel 3x3 gradient for clean, organic vein & tendon ridges
      const tl = sample(x - 1, y - 1);
      const t  = sample(x,     y - 1);
      const tr = sample(x + 1, y - 1);
      const l  = sample(x - 1, y);
      const r  = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b  = sample(x,     y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx]     = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function drawBranchingVein(ctx, points, width, strokeStyle, blurPx = 2) {
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (blurPx > 0) ctx.filter = `blur(${blurPx}px)`;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length - 1; i++) {
    const mx = (points[i][0] + points[i + 1][0]) * 0.5;
    const my = (points[i][1] + points[i + 1][1]) * 0.5;
    ctx.quadraticCurveTo(points[i][0], points[i][1], mx, my);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last[0], last[1]);
  ctx.stroke();
  ctx.restore();
}

function generateMaleSkinMaps() {
  const size = 512;

  // === 1. MALE FOREARM (Color Albedo Multiplier + Height/Normal Map + Vein Mask) ===
  const armCol = document.createElement('canvas');
  armCol.width = size;
  armCol.height = size;
  const ac = armCol.getContext('2d');
  // Pure white base so material.color (custom skinHex!) multiplies cleanly!
  ac.fillStyle = '#ffffff';
  ac.fillRect(0, 0, size, size);

  // Subtle sculpted forearm muscle contour shading (brachioradialis + flexor groove)
  const muscleGrad = ac.createLinearGradient(0, 0, size, 0);
  muscleGrad.addColorStop(0.0, 'rgba(182, 138, 122, 0.10)');
  muscleGrad.addColorStop(0.22, 'rgba(255, 250, 245, 0.08)');
  muscleGrad.addColorStop(0.42, 'rgba(155, 108, 94, 0.14)'); // Flexor tendon groove
  muscleGrad.addColorStop(0.64, 'rgba(255, 248, 240, 0.07)');
  muscleGrad.addColorStop(0.84, 'rgba(162, 118, 104, 0.12)');
  muscleGrad.addColorStop(1.0, 'rgba(182, 138, 122, 0.10)');
  ac.fillStyle = muscleGrad;
  ac.fillRect(0, 0, size, size);

  // Warm elbow & wrist subtle blood-tone tint
  const wristTint = ac.createLinearGradient(0, 0, 0, size);
  wristTint.addColorStop(0.0, 'rgba(225, 145, 125, 0.14)');
  wristTint.addColorStop(0.25, 'rgba(255, 255, 255, 0)');
  wristTint.addColorStop(0.82, 'rgba(255, 255, 255, 0)');
  wristTint.addColorStop(1.0, 'rgba(218, 132, 118, 0.16)');
  ac.fillStyle = wristTint;
  ac.fillRect(0, 0, size, size);

  // Heightfield canvas for Normal Map (mid-gray = flat, lighter = raised vein/muscle ridge)
  const armH = document.createElement('canvas');
  armH.width = size;
  armH.height = size;
  const ah = armH.getContext('2d');
  ah.fillStyle = '#808080';
  ah.fillRect(0, 0, size, size);

  // Broad muscular forearm belly height sculpting
  const bellyGrad = ah.createLinearGradient(0, 0, size, 0);
  bellyGrad.addColorStop(0.0, '#787878');
  bellyGrad.addColorStop(0.24, '#a2a2a2'); // Brachioradialis bulge
  bellyGrad.addColorStop(0.44, '#666666'); // Forearm central flexor furrow
  bellyGrad.addColorStop(0.68, '#9e9e9e'); // Flexor carpi bulge
  bellyGrad.addColorStop(1.0, '#787878');
  ah.fillStyle = bellyGrad;
  ah.fillRect(0, 0, size, size);

  // Anatomical branching forearm veins (cephalic + median antebrachial + basilic branches)
  const forearmVeins = [
    // Primary inner forearm vein running elbow -> wrist
    { pts: [[190, 48], [206, 132], [186, 224], [218, 318], [204, 412], [222, 492]], w: 8.5 },
    // Forking side branch toward outer wrist
    { pts: [[186, 224], [154, 276], [134, 344], [148, 438]], w: 5.8 },
    // Secondary medial vein
    { pts: [[312, 62], [292, 152], [318, 242], [286, 338], [298, 456]], w: 7.4 },
    // Cross anastomosis connecting vein
    { pts: [[212, 165], [254, 204], [296, 232]], w: 4.8 },
    // Fine athletic wrist tendon veins
    { pts: [[204, 412], [248, 452], [268, 500]], w: 4.5 },
    { pts: [[134, 344], [96, 392], [108, 474]], w: 4.2 },
    // Outer forearm lateral vein
    { pts: [[412, 90], [392, 198], [418, 306], [386, 428]], w: 6.2 },
  ];

  forearmVeins.forEach((v) => {
    // Subtle cool-teal subcutaneous tint in albedo (intensified dynamically by shader exertion!)
    drawBranchingVein(ac, v.pts, v.w * 1.15, 'rgba(66, 98, 114, 0.24)', 2.2);
    drawBranchingVein(ac, v.pts, v.w * 0.52, 'rgba(48, 78, 98, 0.22)', 1.0);
    // Raised soft ridge in heightfield for true 3D normal-mapped bulge!
    drawBranchingVein(ah, v.pts, v.w * 1.65, 'rgba(222, 222, 222, 0.52)', 3.2);
    drawBranchingVein(ah, v.pts, v.w * 0.78, 'rgba(255, 255, 255, 0.75)', 1.4);
  });

  // Subtle longitudinal wrist flexor tendons near the wrist end (y = 330..500)
  [215, 252, 288].forEach((tx) => {
    drawBranchingVein(ah, [[tx, 320], [tx - 4, 415], [tx, 508]], 9, 'rgba(235, 235, 235, 0.42)', 3.5);
    drawBranchingVein(ac, [[tx + 7, 330], [tx + 4, 420], [tx + 6, 505]], 4, 'rgba(138, 92, 82, 0.14)', 2.0);
  });

  const forearmColorMap = new THREE.CanvasTexture(armCol);
  forearmColorMap.colorSpace = THREE.SRGBColorSpace;
  forearmColorMap.wrapS = THREE.RepeatWrapping;
  forearmColorMap.wrapT = THREE.ClampToEdgeWrapping;
  const forearmNormalMap = heightCanvasToNormalTexture(armH, 3.0);

  // === 2. MALE HAND (Dorsal Tendons + Dorsal Venous Arch + Knuckle Definition) ===
  const handCol = document.createElement('canvas');
  handCol.width = size;
  handCol.height = size;
  const hc = handCol.getContext('2d');
  hc.fillStyle = '#ffffff';
  hc.fillRect(0, 0, size, size);

  const handH = document.createElement('canvas');
  handH.width = size;
  handH.height = size;
  const hh = handH.getContext('2d');
  hh.fillStyle = '#808080';
  hh.fillRect(0, 0, size, size);

  // 4 extensor tendons fanning from wrist (y=470) to knuckles (y=90)
  const tendonXs = [132, 212, 294, 376];
  tendonXs.forEach((kx, idx) => {
    const startX = 210 + idx * 32;
    const pts = [[startX, 490], [(startX + kx) * 0.5, 295], [kx, 96]];
    drawBranchingVein(hh, pts, 14, 'rgba(242, 242, 242, 0.55)', 4.2);
    drawBranchingVein(hc, pts, 7, 'rgba(255, 246, 238, 0.28)', 2.2);
    // Slight shadow crease beside each tendon
    const shPts = pts.map(([px, py]) => [px + 10, py]);
    drawBranchingVein(hc, shPts, 6, 'rgba(148, 96, 84, 0.18)', 2.5);

    // Subtle warm knuckle shading
    const kGrad = hc.createRadialGradient(kx, 96, 4, kx, 96, 36);
    kGrad.addColorStop(0, 'rgba(222, 126, 110, 0.22)');
    kGrad.addColorStop(1, 'rgba(222, 126, 110, 0)');
    hc.fillStyle = kGrad;
    hc.fillRect(kx - 40, 56, 80, 80);
  });

  // Dorsal venous arch across the back of the hand!
  const handVeins = [
    { pts: [[160, 445], [176, 326], [244, 248], [326, 268], [362, 382]], w: 7.2 },
    { pts: [[244, 248], [218, 178], [186, 134]], w: 5.0 },
    { pts: [[326, 268], [344, 192], [358, 138]], w: 4.8 },
  ];
  handVeins.forEach((v) => {
    drawBranchingVein(hc, v.pts, v.w * 1.15, 'rgba(62, 94, 112, 0.28)', 2.0);
    drawBranchingVein(hh, v.pts, v.w * 1.6, 'rgba(250, 250, 250, 0.72)', 2.5);
  });

  const handColorMap = new THREE.CanvasTexture(handCol);
  handColorMap.colorSpace = THREE.SRGBColorSpace;
  const handNormalMap = heightCanvasToNormalTexture(handH, 3.2);

  return { forearmColorMap, forearmNormalMap, handColorMap, handNormalMap };
}

function generateFemaleSkinMaps() {
  const size = 512;

  // === 1. FEMALE FOREARM (Smooth Porcelain Ivory + Soft Rose-Peach Elbow & Wrist Blush!) ===
  const armCol = document.createElement('canvas');
  armCol.width = size;
  armCol.height = size;
  const ac = armCol.getContext('2d');
  ac.fillStyle = '#ffffff';
  ac.fillRect(0, 0, size, size);

  // Delicate rose-pink elbow blush (top) & warm soft wrist blush (bottom) — ZERO harsh muscle shadow!
  const elbowBlush = ac.createLinearGradient(0, 0, 0, size);
  elbowBlush.addColorStop(0.0, 'rgba(248, 148, 170, 0.30)');
  elbowBlush.addColorStop(0.22, 'rgba(252, 185, 198, 0.10)');
  elbowBlush.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
  elbowBlush.addColorStop(0.84, 'rgba(250, 172, 188, 0.12)');
  elbowBlush.addColorStop(1.0, 'rgba(246, 142, 166, 0.26)');
  ac.fillStyle = elbowBlush;
  ac.fillRect(0, 0, size, size);

  // Subtle soft silk radial warmth in the inner elbow crease
  const crease = ac.createRadialGradient(256, 78, 12, 256, 78, 115);
  crease.addColorStop(0, 'rgba(244, 134, 160, 0.24)');
  crease.addColorStop(1, 'rgba(244, 134, 160, 0)');
  ac.fillStyle = crease;
  ac.fillRect(0, 0, size, 220);

  // Ultra-smooth satin normal map (nearly flat for silky luminous skin!)
  const armH = document.createElement('canvas');
  armH.width = size;
  armH.height = size;
  const ah = armH.getContext('2d');
  ah.fillStyle = '#808080';
  ah.fillRect(0, 0, size, size);

  const forearmColorMap = new THREE.CanvasTexture(armCol);
  forearmColorMap.colorSpace = THREE.SRGBColorSpace;
  forearmColorMap.wrapS = THREE.RepeatWrapping;
  forearmColorMap.wrapT = THREE.ClampToEdgeWrapping;
  const forearmNormalMap = heightCanvasToNormalTexture(armH, 0.35);

  // === 2. FEMALE HAND & FINGERS (Soft Knuckle & Fingertip Rose Blush!) ===
  const handCol = document.createElement('canvas');
  handCol.width = size;
  handCol.height = size;
  const hc = handCol.getContext('2d');
  hc.fillStyle = '#ffffff';
  hc.fillRect(0, 0, size, size);

  // Soft blush across knuckle band & fingertips
  const tipGrad = hc.createLinearGradient(0, 0, 0, size);
  tipGrad.addColorStop(0.0, 'rgba(246, 134, 162, 0.34)');  // Pinkish fingertips & knuckles
  tipGrad.addColorStop(0.28, 'rgba(250, 168, 188, 0.16)');
  tipGrad.addColorStop(0.62, 'rgba(255, 255, 255, 0)');
  tipGrad.addColorStop(1.0, 'rgba(246, 152, 174, 0.20)');  // Soft heel of palm / wrist blush
  hc.fillStyle = tipGrad;
  hc.fillRect(0, 0, size, size);

  // Individual delicate knuckle blush dots
  [124, 210, 298, 384].forEach((kx) => {
    const g = hc.createRadialGradient(kx, 108, 6, kx, 108, 48);
    g.addColorStop(0, 'rgba(244, 126, 158, 0.28)');
    g.addColorStop(1, 'rgba(244, 126, 158, 0)');
    hc.fillStyle = g;
    hc.fillRect(kx - 55, 50, 110, 120);
  });

  const handColorMap = new THREE.CanvasTexture(handCol);
  handColorMap.colorSpace = THREE.SRGBColorSpace;
  const handNormalMap = forearmNormalMap;

  return { forearmColorMap, forearmNormalMap, handColorMap, handNormalMap };
}

export function getSkinTextureSet(gender = 'male') {
  const key = gender === 'female' ? 'female' : 'male';
  if (!_cache[key]) {
    _cache[key] = key === 'female' ? generateFemaleSkinMaps() : generateMaleSkinMaps();
  }
  return _cache[key];
}

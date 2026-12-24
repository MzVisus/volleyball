import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createCelMaterial, addInvertedHullOutline } from './ToonShader.js';

/**
 * CharacterModelLibrary — Unified VRM / GLB / FBX Loader & Anime Team Styling
 *
 * - Scans `public/models/manifest.json` for `maleModel` and `femaleModel` (.vrm / .glb / .fbx).
 * - Note: `.vrm` files are standard glTF 2.0 binary containers, loaded natively via Three.js `GLTFLoader`!
 * - Provides SkeletonUtils cloning, automatic Anime Toon Shader + Black Inverted Hull Outline conversion,
 *   randomized anime hair/eye color tinting, unified Team Jersey palettes (Player: Orange/Black vs Opp: Blue/White),
 *   and dynamic 0–99 front+back jersey number plates.
 */

export const ANIME_HAIR_COLORS = [
  0x181c2a, // 漆黑 (Jet Black)
  0x6b3e26, // 栗棕 (Chestnut Brown)
  0xf97316, // 熱血橘 (Hinata Orange)
  0xfacc15, // 閃耀金 (Golden Blonde)
  0x1d4ed8, // 深海藍 (Deep Royal Blue)
  0x9f1239, // 緋紅棕 (Crimson Brown)
  0x94a3b8, // 銀灰 (Ash Silver)
  0x0f766e, // 墨綠 (Deep Teal)
];

export const ANIME_EYE_COLORS = [
  '#b45309', // 琥珀棕
  '#eab308', // 金瞳
  '#0284c7', // 湛藍瞳
  '#059669', // 翡翠綠
  '#dc2626', // 緋紅瞳
  '#7c3aed', // 紫羅蘭
];

export const HERO_SKIN_TONES = [
  { id: 'porcelain', label: '白皙', hex: '#ffe6d4' },
  { id: 'fair', label: '明亮', hex: '#fde0c8' },
  { id: 'natural', label: '自然', hex: '#f7c9a2' },
  { id: 'warm', label: '陽光小麥', hex: '#dda272' },
  { id: 'tan', label: '健康古銅', hex: '#b87b52' },
];

export const HERO_HAIR_STYLES = [
  { id: 'spiky', label: '熱血短刺' },
  { id: 'long', label: '飄逸長髮' },
  { id: 'ponytail', label: '活力馬尾' },
  { id: 'bob', label: '俐落短髮' },
  { id: 'twintail', label: '雙馬尾' },
];

export const HERO_FACE_STYLES = [
  { id: 'fierce', label: '🔥 熱血燃燒' },
  { id: 'confident', label: '😏 自信微笑' },
  { id: 'cool', label: '⚡ 專注冷靜' },
  { id: 'sweat', label: '💦 流汗緊張' },
];

export const HERO_JERSEY_PRESETS = {
  orange_black: {
    id: 'orange_black',
    label: '熱血橘黑',
    main: '#f97316',
    accent: '#0f172a',
    trim: '#fef08a',
    numFill: '#ffffff',
    numStroke: '#0f172a',
    shorts: 0x0f172a,
    tagBg: 'rgba(234, 88, 12, 0.92)',
  },
  crimson_gold: {
    id: 'crimson_gold',
    label: '烈焰紅金',
    main: '#dc2626',
    accent: '#1e1b4b',
    trim: '#facc15',
    numFill: '#fef08a',
    numStroke: '#1e1b4b',
    shorts: 0x1e1b4b,
    tagBg: 'rgba(220, 38, 38, 0.92)',
  },
  navy_cyan: {
    id: 'navy_cyan',
    label: '疾風青藍',
    main: '#0284c7',
    accent: '#0f172a',
    trim: '#38bdf8',
    numFill: '#ffffff',
    numStroke: '#0f172a',
    shorts: 0x0f172a,
    tagBg: 'rgba(2, 132, 199, 0.92)',
  },
  emerald_white: {
    id: 'emerald_white',
    label: '青葉翠綠',
    main: '#059669',
    accent: '#f8fafc',
    trim: '#a7f3d0',
    numFill: '#ffffff',
    numStroke: '#064e3b',
    shorts: 0x064e3b,
    tagBg: 'rgba(5, 150, 105, 0.92)',
  },
  white_gold: {
    id: 'white_gold',
    label: '王者白金',
    main: '#f8fafc',
    accent: '#1e293b',
    trim: '#f59e0b',
    numFill: '#f59e0b',
    numStroke: '#0f172a',
    shorts: 0x0f172a,
    tagBg: 'rgba(217, 119, 6, 0.92)',
  },
  midnight_violet: {
    id: 'midnight_violet',
    label: '漆黑紫電',
    main: '#1e1b4b',
    accent: '#a855f7',
    trim: '#facc15',
    numFill: '#f5d0fe',
    numStroke: '#090d16',
    shorts: 0x090d16,
    tagBg: 'rgba(126, 34, 206, 0.92)',
  },
};

// Unified Team Uniform Palettes:
// - Our Team ('player'): 熱血橘黑配色 (Fiery Orange & Jet Black)
// - Opponent Team ('opp'): 冷酷藍白配色 (Cool Royal Blue & Crisp White)
export const TEAM_PALETTES = {
  player: {
    main: '#f97316',      // 熱血橘
    accent: '#0f172a',    // 漆黑
    trim: '#fef08a',      // 金白滾邊
    numFill: '#ffffff',
    numStroke: '#0f172a',
    shorts: 0x0f172a,
    liberoMain: '#0f172a',   // 自由球員反色：黑底橘條
    liberoAccent: '#f97316',
    liberoNumFill: '#f97316',
    tagBg: 'rgba(234, 88, 12, 0.90)',
  },
  opp: {
    main: '#0284c7',      // 冷酷藍
    accent: '#ffffff',    // 純白
    trim: '#bae6fd',      // 冰藍滾邊
    numFill: '#ffffff',
    numStroke: '#0c2444',
    shorts: 0x172554,
    liberoMain: '#f8fafc',   // 敵方自由球員反色：白底藍條
    liberoAccent: '#0284c7',
    liberoNumFill: '#0284c7',
    tagBg: 'rgba(2, 132, 199, 0.88)',
  },
};

export function createJerseyFaceTexture(team, numberText, isLibero = false, isFront = true, customPalette = null) {
  const pal = customPalette || TEAM_PALETTES[team] || TEAM_PALETTES.player;
  const bg = isLibero && pal.liberoMain ? pal.liberoMain : pal.main;
  const stripe = isLibero && pal.liberoAccent ? pal.liberoAccent : pal.accent;
  const numFill = isLibero && pal.liberoNumFill ? pal.liberoNumFill : pal.numFill;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Base jersey fill
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Athletic side stripes
  ctx.fillStyle = stripe;
  ctx.fillRect(0, 0, 26, 256);
  ctx.fillRect(230, 0, 26, 256);

  // V-neck collar / shoulder yoke trim
  ctx.fillStyle = stripe;
  ctx.fillRect(0, 0, 256, 22);
  ctx.fillStyle = pal.trim;
  ctx.fillRect(0, 22, 256, 6);

  if (isFront) {
    // Chest V-neck accent
    ctx.fillStyle = stripe;
    ctx.beginPath();
    ctx.moveTo(96, 22);
    ctx.lineTo(160, 22);
    ctx.lineTo(128, 54);
    ctx.closePath();
    ctx.fill();
  }

  // Dynamic 0–99 Jersey Number (slightly larger on back, crisp outlined comic typography!)
  const numStr = String(numberText);
  const fontSize = isFront ? (numStr.length > 1 ? 104 : 114) : numStr.length > 1 ? 124 : 138;
  ctx.font = `900 ${fontSize}px "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = pal.numStroke;
  ctx.lineJoin = 'round';
  const yCenter = isFront ? 148 : 138;
  ctx.strokeText(numStr, 128, yCenter);
  ctx.fillStyle = numFill;
  ctx.fillText(numStr, 128, yCenter);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNumberPlateTexture(team, numberText, isLibero = false) {
  const pal = TEAM_PALETTES[team] || TEAM_PALETTES.player;
  const numFill = isLibero ? pal.liberoNumFill : pal.numFill;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  const numStr = String(numberText);
  ctx.font = `900 ${numStr.length > 1 ? 74 : 86}px "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = pal.numStroke;
  ctx.lineJoin = 'round';
  ctx.strokeText(numStr, 64, 68);
  ctx.fillStyle = numFill;
  ctx.fillText(numStr, 64, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWrapJerseyTexture(team, numberText, isLibero = false, customPalette = null) {
  const pal = customPalette || TEAM_PALETTES[team] || TEAM_PALETTES.player;
  const bg = isLibero && pal.liberoMain ? pal.liberoMain : pal.main;
  const stripe = isLibero && pal.liberoAccent ? pal.liberoAccent : pal.accent;
  const numFill = isLibero && pal.liberoNumFill ? pal.liberoNumFill : pal.numFill;

  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle athletic fabric contour gradient
  const sideGrad = ctx.createLinearGradient(0, 0, w, 0);
  sideGrad.addColorStop(0.0, 'rgba(0,0,0,0.06)');
  sideGrad.addColorStop(0.25, 'rgba(0,0,0,0.14)');
  sideGrad.addColorStop(0.50, 'rgba(255,255,255,0.05)');
  sideGrad.addColorStop(0.75, 'rgba(0,0,0,0.14)');
  sideGrad.addColorStop(1.0, 'rgba(0,0,0,0.06)');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, w, h);

  // Side flank stripes
  ctx.fillStyle = stripe;
  ctx.fillRect(w * 0.225, 0, w * 0.05, h);
  ctx.fillRect(w * 0.725, 0, w * 0.05, h);
  ctx.fillStyle = pal.trim;
  ctx.fillRect(w * 0.220, 0, 5, h);
  ctx.fillRect(w * 0.275, 0, 5, h);
  ctx.fillRect(w * 0.720, 0, 5, h);
  ctx.fillRect(w * 0.775, 0, 5, h);

  // Collar & yoke
  ctx.fillStyle = stripe;
  ctx.fillRect(0, 0, w, 46);
  ctx.fillStyle = pal.trim;
  ctx.fillRect(0, 46, w, 10);

  // Front V-neck at u = 0.50
  ctx.fillStyle = stripe;
  ctx.beginPath();
  ctx.moveTo(w * 0.44, 46);
  ctx.lineTo(w * 0.56, 46);
  ctx.lineTo(w * 0.50, 108);
  ctx.closePath();
  ctx.fill();

  const drawNum = (cx, cy, fontSize) => {
    const numStr = String(numberText);
    ctx.font = `900 ${fontSize}px "Segoe UI", "Noto Sans TC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 14;
    ctx.strokeStyle = pal.numStroke;
    ctx.lineJoin = 'round';
    ctx.strokeText(numStr, cx, cy);
    ctx.fillStyle = numFill;
    ctx.fillText(numStr, cx, cy);
  };

  const numStr = String(numberText);
  drawNum(w * 0.50, 265, numStr.length > 1 ? 156 : 176);
  const backSize = numStr.length > 1 ? 186 : 208;
  drawNum(0, 255, backSize);
  drawNum(w, 255, backSize);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createAnimeFaceTexture(
  skinHex = '#eed0bc',
  eyeHex = '#b45309',
  isFemale = false,
  faceStyle = 'confident',
  transparentBg = false
) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (transparentBg) {
    ctx.clearRect(0, 0, size, size);
  } else {
    ctx.fillStyle = skinHex;
    ctx.fillRect(0, 0, size, size);
  }

  const expr = faceStyle === 'cheerful' ? 'confident' : faceStyle || 'confident';

  // Soft anime cheek blush (closer to center cheeks to match natural anime eye spacing!)
  const blushAlpha = isFemale ? 0.34 : expr === 'fierce' ? 0.22 : 0.16;
  const drawBlush = (bx, by) => {
    const g = ctx.createRadialGradient(bx, by, 4, bx, by, 34);
    g.addColorStop(0, `rgba(251, 113, 133, ${blushAlpha})`);
    g.addColorStop(1, 'rgba(251, 113, 133, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(bx, by, 34, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBlush(172, 312);
  drawBlush(340, 312);

  // Authentic Japanese Anime Sharp-Almond Eyes (Closer spacing, bold tapered upper lash, oval gradient iris!)
  const drawEye = (cx, isLeft) => {
    const cy = 248;
    const dir = isLeft ? -1 : 1; // -1 toward outer left, +1 toward outer right
    let wHalf = isFemale ? 45 : 43;
    let hHalf = isFemale ? 44 : 34;
    if (expr === 'fierce') {
      wHalf = 46;
      hHalf = isFemale ? 38 : 30;
    } else if (expr === 'cool') {
      wHalf = 45;
      hHalf = isFemale ? 30 : 24;
    } else if (expr === 'sweat') {
      wHalf = 44;
      hHalf = 46;
    }

    // Almond anime eye clip path (sleek curved top arch + crisp flat-slightly-curved bottom!)
    const traceAlmond = () => {
      const ox = cx + dir * wHalf;
      const ix = cx - dir * wHalf;
      const topLift = expr === 'fierce' ? hHalf * 1.12 : expr === 'cool' ? hHalf * 0.85 : hHalf * 1.18;
      const innerDrop = expr === 'fierce' ? hHalf * 0.12 : -hHalf * 0.12;
      const outerTilt = expr === 'fierce' ? -hHalf * 0.42 : -hHalf * 0.22;
      ctx.beginPath();
      ctx.moveTo(ix, cy + innerDrop);
      ctx.bezierCurveTo(
        cx - dir * wHalf * 0.35, cy - topLift,
        cx + dir * wHalf * 0.55, cy - topLift * 0.96,
        ox, cy + outerTilt
      );
      ctx.bezierCurveTo(
        cx + dir * wHalf * 0.55, cy + hHalf * 0.92,
        cx - dir * wHalf * 0.35, cy + hHalf * 0.88,
        ix, cy + innerDrop
      );
      ctx.closePath();
    };

    // White sclera
    ctx.fillStyle = '#ffffff';
    traceAlmond();
    ctx.fill();

    // Clip iris, upper shadow & highlights strictly inside the sharp almond eye!
    ctx.save();
    traceAlmond();
    ctx.clip();

    // Soft upper lash cast shadow
    ctx.fillStyle = 'rgba(22, 28, 48, 0.16)';
    ctx.fillRect(cx - wHalf - 4, cy - hHalf - 4, wHalf * 2 + 8, hHalf * 0.62);

    // Tall Japanese Anime Oval Iris (taller than wide -> lively, never staring circles!)
    const irisRx = expr === 'sweat' ? wHalf * 0.40 : wHalf * 0.58;
    const irisRy = expr === 'sweat' ? hHalf * 0.56 : hHalf * 0.86;
    const irisCx = cx - dir * 2;
    const irisCy = cy + 2;

    const irisGrad = ctx.createLinearGradient(irisCx, irisCy - irisRy, irisCx, irisCy + irisRy);
    irisGrad.addColorStop(0.0, '#0b1020');
    irisGrad.addColorStop(0.28, eyeHex);
    irisGrad.addColorStop(0.76, eyeHex);
    irisGrad.addColorStop(1.0, '#fef08a');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(irisCx, irisCy, irisRx, irisRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp dark iris outer rim
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Luminous lower-crescent anime glow inside iris
    ctx.fillStyle = 'rgba(255, 251, 214, 0.42)';
    ctx.beginPath();
    ctx.ellipse(irisCx, irisCy + irisRy * 0.46, irisRx * 0.56, irisRy * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Deep pupil
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.ellipse(
      irisCx,
      irisCy + 1,
      irisRx * (expr === 'sweat' ? 0.34 : 0.44),
      irisRy * (expr === 'sweat' ? 0.34 : 0.46),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Twin Anime Catchlights (large tilted oval upper-left + tiny crisp sparkle lower-right!)
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(irisCx - irisRx * 0.36, irisCy - irisRy * 0.34, isFemale ? 9.5 : 8, isFemale ? 11.5 : 9, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(irisCx + irisRx * 0.34, irisCy + irisRy * 0.34, isFemale ? 4.8 : 4.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Thick Tapered Japanese Anime Upper Eyelash + Crisp Wing Flick!
    const ox = cx + dir * (wHalf + 6);
    const ix = cx - dir * (wHalf + 1);
    const topLift = expr === 'fierce' ? hHalf * 1.14 : expr === 'cool' ? hHalf * 0.86 : hHalf * 1.20;
    const innerDrop = expr === 'fierce' ? hHalf * 0.14 : -hHalf * 0.12;
    const outerTilt = expr === 'fierce' ? -hHalf * 0.46 : -hHalf * 0.26;
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.moveTo(ix, cy + innerDrop);
    ctx.bezierCurveTo(
      cx - dir * wHalf * 0.35, cy - topLift - (isFemale ? 14 : 11),
      cx + dir * wHalf * 0.58, cy - topLift * 0.98 - (isFemale ? 13 : 10),
      ox + dir * (isFemale ? 5 : 2), cy + outerTilt - (isFemale ? 4 : 2)
    );
    ctx.lineTo(ox - dir * 4, cy + outerTilt + 7);
    ctx.bezierCurveTo(
      cx + dir * wHalf * 0.50, cy - topLift * 0.88,
      cx - dir * wHalf * 0.35, cy - topLift * 0.92,
      ix, cy + innerDrop + 4
    );
    ctx.closePath();
    ctx.fill();

    // Subtle delicate double-eyelid crease above upper lash
    ctx.strokeStyle = 'rgba(92, 52, 46, 0.55)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - dir * wHalf * 0.55, cy - topLift - 12);
    ctx.quadraticCurveTo(cx + dir * wHalf * 0.1, cy - topLift - 19, cx + dir * wHalf * 0.72, cy - topLift * 0.76 - 10);
    ctx.stroke();

    // Subtle clean lower lash hint
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx - dir * wHalf * 0.45, cy + hHalf * 0.78);
    ctx.quadraticCurveTo(cx, cy + hHalf * 0.90, cx + dir * wHalf * 0.62, cy + hHalf * 0.62);
    ctx.stroke();

    // Expressive Natural Anime Eyebrows
    ctx.strokeStyle = '#181828';
    ctx.lineWidth = expr === 'fierce' ? 10 : isFemale ? 6.5 : 8.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (expr === 'fierce') {
      ctx.moveTo(cx + dir * (wHalf + 8), cy - hHalf - 36);
      ctx.lineTo(cx - dir * (wHalf - 2), cy - hHalf - 6);
    } else if (expr === 'cool') {
      ctx.moveTo(cx - wHalf - 2, cy - hHalf - 22);
      ctx.lineTo(cx + wHalf + 2, cy - hHalf - 22);
    } else if (expr === 'sweat') {
      ctx.moveTo(cx + dir * (wHalf + 4), cy - hHalf - 16);
      ctx.quadraticCurveTo(cx, cy - hHalf - 28, cx - dir * (wHalf - 2), cy - hHalf - 34);
    } else {
      ctx.moveTo(cx - dir * (wHalf - 2), cy - hHalf - 24);
      ctx.quadraticCurveTo(cx + dir * 6, cy - hHalf - 38, cx + dir * (wHalf + 6), cy - hHalf - 22);
    }
    ctx.stroke();
  };

  // Closer, balanced Japanese anime eye spacing!
  drawEye(192, true);
  drawEye(320, false);

  // Dainty small anime nose shadow dot/flick
  ctx.fillStyle = 'rgba(130, 74, 60, 0.62)';
  ctx.beginPath();
  ctx.moveTo(256, 296);
  ctx.lineTo(252, 310);
  ctx.lineTo(259, 309);
  ctx.closePath();
  ctx.fill();

  // Lively Anime Mouth
  ctx.strokeStyle = '#381e24';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (expr === 'fierce') {
    ctx.fillStyle = '#9f1239';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(214, 356);
    ctx.quadraticCurveTo(256, 340, 298, 356);
    ctx.quadraticCurveTo(292, 408, 256, 410);
    ctx.quadraticCurveTo(220, 408, 214, 356);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(222, 356);
    ctx.quadraticCurveTo(256, 346, 290, 356);
    ctx.lineTo(286, 369);
    ctx.quadraticCurveTo(256, 364, 226, 369);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.ellipse(256, 396, 23, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(214, 356);
    ctx.quadraticCurveTo(256, 340, 298, 356);
    ctx.quadraticCurveTo(292, 408, 256, 410);
    ctx.quadraticCurveTo(220, 408, 214, 356);
    ctx.stroke();
  } else if (expr === 'cool') {
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(232, 368);
    ctx.quadraticCurveTo(256, 366, 280, 365);
    ctx.stroke();
  } else if (expr === 'sweat') {
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.roundRect(218, 354, 76, 26, 10);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(222, 367);
    ctx.lineTo(290, 367);
    ctx.stroke();

    // Classic Blue Anime Sweat Drop on temple!
    const sx = 392;
    const sy = 210;
    const swGrad = ctx.createLinearGradient(sx, sy - 38, sx, sy + 38);
    swGrad.addColorStop(0.0, '#e0f2fe');
    swGrad.addColorStop(0.45, '#38bdf8');
    swGrad.addColorStop(1.0, '#0284c7');
    ctx.fillStyle = swGrad;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 38);
    ctx.bezierCurveTo(sx + 24, sy - 4, sx + 22, sy + 32, sx, sy + 34);
    ctx.bezierCurveTo(sx - 22, sy + 32, sx - 24, sy - 4, sx, sy - 38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(sx - 6, sy + 5, 4, 9.5, -0.25, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Charming lively anime smile (gentle open/upturned smile for female, confident smirk for male!)
    if (isFemale) {
      ctx.fillStyle = '#f472b6';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(228, 358);
      ctx.quadraticCurveTo(256, 364, 284, 356);
      ctx.quadraticCurveTo(276, 384, 256, 384);
      ctx.quadraticCurveTo(236, 384, 228, 358);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(222, 368);
      ctx.quadraticCurveTo(260, 379, 294, 354);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

class CharacterModelLibraryImpl {
  constructor() {
    this.templates = { male: null, female: null };
    this.useImportedModels = true; // One-click UseImportedModels toggle!
    this.loaded = false;
    this.loadingPromise = null;
    this.listeners = [];
    this.changeListeners = new Set();
  }

  onReady(cb) {
    if (this.loaded) {
      cb(this.templates);
    } else {
      this.listeners.push(cb);
      this.preload();
    }
  }

  onChange(cb) {
    this.changeListeners.add(cb);
    return () => this.changeListeners.delete(cb);
  }

  _notifyChange() {
    this.changeListeners.forEach((fn) => fn(this.getStatus()));
  }

  setUseImportedModels(enabled) {
    this.useImportedModels = Boolean(enabled);
    this._notifyChange();
  }

  getStatus() {
    return {
      useImportedModels: this.useImportedModels,
      hasMale: Boolean(this.templates.male),
      hasFemale: Boolean(this.templates.female),
    };
  }

  /**
   * One-click load a user-exported .vrm / .glb / .fbx model file right from their computer!
   */
  async loadLocalModelFile(gender, file) {
    if (!file) return false;
    const key = gender === 'female' ? 'female' : 'male';
    const blobUrl = URL.createObjectURL(file);
    try {
      const lower = file.name.toLowerCase();
      let scene = null;
      let gltfRef = null;
      if (lower.endsWith('.fbx')) {
        const loader = new FBXLoader();
        const fbx = await loader.loadAsync(blobUrl);
        fbx.scale.setScalar(0.01);
        scene = fbx;
      } else {
        const loader = new GLTFLoader();
        gltfRef = await loader.loadAsync(blobUrl);
        scene = gltfRef.scene;
      }
      if (scene) {
        // Detect VRM 0.x (faces -Z by spec) vs VRM 1.0 (faces +Z) so loaded characters always face +Z!
        const isVrm0 = Boolean(gltfRef?.parser?.json?.extensions?.VRM);
        const wrapper = new THREE.Group();
        if (isVrm0) scene.rotation.y = Math.PI;
        wrapper.add(scene);

        // Normalize imported model height & ground pivot cleanly with shoes at y = 0!
        wrapper.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(wrapper);
        const size = box.getSize(new THREE.Vector3());
        if (size.y > 0.1) {
          const targetH = key === 'female' ? 1.66 : 1.78;
          const s = targetH / size.y;
          scene.scale.multiplyScalar(s);
          wrapper.updateMatrixWorld(true);
          box.setFromObject(wrapper);
          scene.position.y -= box.min.y;
        }
        this.templates[key] = wrapper;
        this.useImportedModels = true;
        this._notifyChange();
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  }

  async preload() {
    if (this.loadingPromise) return this.loadingPromise;
    this.loadingPromise = (async () => {
      try {
        const res = await fetch('./models/manifest.json', { cache: 'no-store' });
        const manifest = res.ok ? await res.json() : {};
        const maleFile = manifest?.maleModel?.trim() || 'male.vrm';
        const femaleFile = manifest?.femaleModel?.trim() || 'female.vrm';
        const jobs = [
          this._loadFile(`./models/${maleFile}`, 'male').then((s) => {
            if (s) this.templates.male = s;
          }),
          this._loadFile(`./models/${femaleFile}`, 'female').then((s) => {
            if (s) this.templates.female = s;
          }),
        ];
        await Promise.all(jobs);
      } catch {
        // Manifest optional or no exported .vrm/.glb yet -> falls back cleanly to stylized Anime Male/Female rigs
      } finally {
        this.loaded = true;
        this.listeners.forEach((fn) => fn(this.templates));
        this.listeners = [];
      }
    })();
    return this.loadingPromise;
  }

  async _loadFile(url, gender = 'male') {
    try {
      // Quick HEAD/GET check so missing optional default files fail quietly
      const probe = await fetch(url, { method: 'HEAD' });
      if (!probe.ok) return null;

      const lower = url.toLowerCase();
      let scene = null;
      let isVrm0 = false;
      if (lower.endsWith('.fbx')) {
        const loader = new FBXLoader();
        const fbx = await loader.loadAsync(url);
        fbx.scale.setScalar(0.01);
        scene = fbx;
      } else {
        const loader = new GLTFLoader();
        const gltf = await loader.loadAsync(url);
        scene = gltf.scene;
        isVrm0 = Boolean(gltf?.parser?.json?.extensions?.VRM);
      }
      if (!scene) return null;

      const wrapper = new THREE.Group();
      if (isVrm0) scene.rotation.y = Math.PI;
      wrapper.add(scene);
      wrapper.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(wrapper);
      const size = box.getSize(new THREE.Vector3());
      if (size.y > 0.1) {
        const targetH = gender === 'female' ? 1.66 : 1.78;
        scene.scale.multiplyScalar(targetH / size.y);
        wrapper.updateMatrixWorld(true);
        box.setFromObject(wrapper);
        scene.position.y -= box.min.y;
      }
      return wrapper;
    } catch {
      return null;
    }
  }

  hasExternalModel(gender) {
    return this.useImportedModels && Boolean(this.templates[gender]);
  }

  /**
   * Clone a real imported VRoid (.vrm / .glb / .fbx) character for the court:
   * - 100% PRESERVES original Japanese anime face, eyes, eyelashes, skin, hair textures & mesh geometry UNTOUCHED!
   * - ONLY tints clothing material slots (Tops -> Orange/Blue team jersey, Bottoms -> Dark shorts) via material color!
   * - Maps full VRoid Humanoid bones (`J_Bip_*`) for volleyball Ready Stance, spikes, blocks, sets & celebrations!
   */
  cloneForCourt(gender, options = {}) {
    const tpl = this.templates[gender];
    if (!tpl) return null;

    const {
      team = 'player',
      isLibero = false,
      number = 10,
      customPalette = null,
    } = options;

    const pal = customPalette || TEAM_PALETTES[team] || TEAM_PALETTES.player;
    const jerseyTint = new THREE.Color(isLibero && pal.liberoMain ? pal.liberoMain : pal.main);
    const shortsTint = new THREE.Color(pal.shorts);

    const clone = SkeletonUtils.clone(tpl);
    const bones = {
      lArm: null,
      lForearm: null,
      rArm: null,
      rForearm: null,
      lLeg: null,
      lShin: null,
      rLeg: null,
      rShin: null,
      spine: null,
      head: null,
    };

    const tintMaterialSlot = (srcMat, meshName) => {
      if (!srcMat) return srcMat;
      const cloned = srcMat.clone();
      const mName = `${meshName} ${srcMat.name || ''}`.toLowerCase();

      // NEVER overwrite or recolor Face, Eyes, Brows, Lashes, Mouth, Skin, or Hair!
      if (/(face|skin|eye|iris|brow|lash|mouth|teeth|tongue|hair|bang|head)/i.test(mName)) {
        return cloned;
      }

      // ONLY tint Tops / Jersey / Uniform and Bottoms / Shorts / Skirt!
      if (/(top|shirt|jersey|uniform|onepiece|coat|jacket|hoodie|sweater|cloth)/i.test(mName) && !/(bottom|pant|short|skirt|shoe|sock)/i.test(mName)) {
        if (cloned.color) cloned.color.lerp(jerseyTint, 0.78);
      } else if (/(bottom|pant|short|skirt)/i.test(mName)) {
        if (cloned.color) cloned.color.lerp(shortsTint, 0.82);
      }
      return cloned;
    };

    clone.traverse((obj) => {
      if (obj.isBone) {
        const n = obj.name.toLowerCase();
        if (/(left|l_|\.l).*upper.*arm|upperarm_l|j_bip_l_upperarm/i.test(n)) bones.lArm ||= obj;
        if (/(left|l_|\.l).*lower.*arm|forearm_l|j_bip_l_lowerarm/i.test(n)) bones.lForearm ||= obj;
        if (/(right|r_|\.r).*upper.*arm|upperarm_r|j_bip_r_upperarm/i.test(n)) bones.rArm ||= obj;
        if (/(right|r_|\.r).*lower.*arm|forearm_r|j_bip_r_lowerarm/i.test(n)) bones.rForearm ||= obj;
        if (/(left|l_|\.l).*upper.*leg|thigh_l|j_bip_l_upperleg/i.test(n)) bones.lLeg ||= obj;
        if (/(left|l_|\.l).*lower.*leg|shin_l|j_bip_l_lowerleg/i.test(n)) bones.lShin ||= obj;
        if (/(right|r_|\.r).*upper.*leg|thigh_r|j_bip_r_upperleg/i.test(n)) bones.rLeg ||= obj;
        if (/(right|r_|\.r).*lower.*leg|shin_r|j_bip_r_lowerleg/i.test(n)) bones.rShin ||= obj;
        if (/j_bip_c_spine|spine/i.test(n)) bones.spine ||= obj;
        if (/j_bip_c_head|^head$/i.test(n)) bones.head ||= obj;
      }
      if (obj.isMesh) {
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map((m) => tintMaterialSlot(m, obj.name));
        } else {
          obj.material = tintMaterialSlot(obj.material, obj.name);
        }
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    // Attach crisp front chest & back 0–99 dynamic jersey number decals!
    const plateTex = createNumberPlateTexture(team, number, isLibero);
    const plateMat = new THREE.MeshBasicMaterial({ map: plateTex, transparent: true, depthWrite: false });
    const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), plateMat);
    frontPlate.position.set(0, 1.18, 0.15);
    const backPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), plateMat);
    backPlate.position.set(0, 1.18, -0.15);
    backPlate.rotation.y = Math.PI;
    clone.add(frontPlate, backPlate);

    return { root: clone, bones };
  }

  /**
   * Clone the selected Hero VRM/GLB for First-Person Arms Viewmodel:
   * - Hides Head, Hair, Face, Torso & Legs — keeps ONLY Upper Arms, Forearms & Hands!
   * - Locks Hero appearance (no random recolor) with Anime Toon Shader + Bold Black Outline!
   */
  cloneForFpvArms(gender) {
    const tpl = this.templates[gender];
    if (!tpl) return null;

    const clone = SkeletonUtils.clone(tpl);
    const bones = { lUpper: null, lLower: null, lHand: null, rUpper: null, rLower: null, rHand: null };
    const hidePattern = /(head|face|hair|eye|brow|mouth|neck|torso|chest|spine|body|pelvis|hip|leg|thigh|calf|shin|foot|shoe|shorts|skirt)/i;
    const keepArmPattern = /(arm|hand|wrist|finger|thumb|sleeve|shoulder|forearm|elbow)/i;

    clone.traverse((obj) => {
      if (obj.isBone) {
        const n = obj.name.toLowerCase();
        if (n.includes('left') || n.includes('_l') || n.includes('.l')) {
          if (n.includes('upperarm') || (n.includes('upper') && n.includes('arm'))) bones.lUpper ||= obj;
          if (n.includes('lowerarm') || n.includes('forearm')) bones.lLower ||= obj;
          if (n.includes('hand')) bones.lHand ||= obj;
        } else if (n.includes('right') || n.includes('_r') || n.includes('.r')) {
          if (n.includes('upperarm') || (n.includes('upper') && n.includes('arm'))) bones.rUpper ||= obj;
          if (n.includes('lowerarm') || n.includes('forearm')) bones.rLower ||= obj;
          if (n.includes('hand')) bones.rHand ||= obj;
        }
      }
      if (obj.isMesh) {
        const n = `${obj.name} ${obj.material?.name || ''}`;
        if (hidePattern.test(n) && !keepArmPattern.test(n)) {
          obj.visible = false;
          return;
        }
        const srcMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const isSleeve = /cloth|sleeve|shirt|top|uniform/i.test(n);
        obj.material = createCelMaterial({
          color: isSleeve ? 0xf97316 : srcMat?.color ? srcMat.color.getHex() : 0xffffff,
          map: isSleeve ? null : srcMat?.map || null,
          bands: 3,
          rimStrength: 0.42,
        });
        addInvertedHullOutline(obj, { color: 0x090d16, thickness: 0.0085, distanceScale: 0 });
      }
    });

    clone.position.set(0, -1.52, 0.14);
    clone.rotation.y = Math.PI;
    return { root: clone, bones };
  }
}

export const characterModels = new CharacterModelLibraryImpl();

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

  // Soft anime cheek blush
  const blushAlpha = isFemale ? 0.34 : expr === 'fierce' ? 0.24 : 0.18;
  const drawBlush = (bx, by) => {
    const g = ctx.createRadialGradient(bx, by, 4, bx, by, 44);
    g.addColorStop(0, `rgba(251, 113, 133, ${blushAlpha})`);
    g.addColorStop(1, 'rgba(251, 113, 133, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(bx, by, 46, 24, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBlush(148, 316);
  drawBlush(364, 316);

  // Expressive High-Contrast 2D Anime Eyes (Large, vivid, unmistakable on 3D head!)
  const drawEye = (cx, isLeft) => {
    const cy = 244;
    let rx = isFemale ? 56 : 52;
    let ry = isFemale ? 60 : 50;
    if (expr === 'fierce') {
      rx = isFemale ? 58 : 54;
      ry = isFemale ? 50 : 44;
    } else if (expr === 'cool') {
      rx = 54;
      ry = isFemale ? 38 : 32; // Half-lidded intense focused eyes (半睜銳利眼!)
    } else if (expr === 'sweat') {
      rx = 56;
      ry = 62;
    }

    // Special Happy Crescent Smile Eyes option for 'confident' (彎月微笑眼 + 閃亮虹膜!)
    if (expr === 'confident') {
      // Bright smiling eye with gentle upturned lower crescent lid!
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry * 0.88, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry * 0.88, 0, 0, Math.PI * 2);
      ctx.clip();

      const irisRx = rx * 0.68;
      const irisRy = ry * 0.74;
      const irisGrad = ctx.createLinearGradient(cx, cy - irisRy, cx, cy + irisRy);
      irisGrad.addColorStop(0.0, '#0f172a');
      irisGrad.addColorStop(0.30, eyeHex);
      irisGrad.addColorStop(0.82, eyeHex);
      irisGrad.addColorStop(1.0, '#fef08a');
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, irisRx, irisRy, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 4, irisRx * 0.44, irisRy * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();

      // Big twin anime sparkles
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - irisRx * 0.36, cy - irisRy * 0.30, 13, 0, Math.PI * 2);
      ctx.arc(cx + irisRx * 0.34, cy + irisRy * 0.26, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Bold happy arched upper lash (彎月笑眼弧線!)
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = isFemale ? 15 : 13;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy + 12, rx + 4, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();

      // Gentle happy upturned cheek crease under eye
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy + ry * 0.96, rx * 0.65, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();

      // Cheerful confident arched brow
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = isFemale ? 9 : 11;
      ctx.beginPath();
      ctx.moveTo(cx - 48, cy - ry - 10);
      ctx.quadraticCurveTo(cx, cy - ry - 34, cx + 48, cy - ry - 14);
      ctx.stroke();
      return;
    }

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(30, 41, 59, 0.18)';
    ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 0.44);

    const irisRx = expr === 'sweat' ? rx * 0.48 : rx * 0.70;
    const irisRy = expr === 'sweat' ? ry * 0.52 : ry * 0.80;
    const irisY = expr === 'fierce' ? cy + 2 : cy + 4;
    const irisGrad = ctx.createLinearGradient(cx, irisY - irisRy, cx, irisY + irisRy);
    irisGrad.addColorStop(0.0, '#0f172a');
    irisGrad.addColorStop(0.28, eyeHex);
    irisGrad.addColorStop(0.82, eyeHex);
    irisGrad.addColorStop(1.0, '#fef08a');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(cx, irisY, irisRx, irisRy, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.ellipse(
      cx,
      irisY + 2,
      irisRx * (expr === 'sweat' ? 0.36 : 0.46),
      irisRy * (expr === 'sweat' ? 0.36 : 0.46),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - irisRx * 0.38, irisY - irisRy * 0.34, isFemale ? 12 : 10, 0, Math.PI * 2);
    ctx.arc(cx + irisRx * 0.35, irisY + irisRy * 0.32, isFemale ? 6 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Bold Upper Eyelash
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = isFemale ? 15 : 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (expr === 'fierce') {
      const outerX = cx + (isLeft ? -rx - 6 : rx + 6);
      const innerX = cx + (isLeft ? rx - 2 : -rx + 2);
      ctx.moveTo(outerX, cy - ry * 0.58);
      ctx.quadraticCurveTo(cx, cy - ry * 1.05, innerX, cy - ry * 0.12);
    } else if (expr === 'cool') {
      // Sharp horizontal half-lidded focus line!
      ctx.moveTo(cx - rx - 6, cy - ry * 0.56);
      ctx.lineTo(cx + rx + 6, cy - ry * 0.56);
    } else {
      ctx.arc(cx, cy + 4, rx + 2, Math.PI * 1.06, Math.PI * 1.94);
    }
    ctx.stroke();

    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy - 2, rx * 0.84, Math.PI * 0.20, Math.PI * 0.80);
    ctx.stroke();

    // Expressive Anime Eyebrows
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = expr === 'fierce' ? 14 : isFemale ? 9 : 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (expr === 'fierce') {
      const ox = cx + (isLeft ? -54 : 54);
      const ix = cx + (isLeft ? 46 : -46);
      ctx.moveTo(ox, cy - ry - 34);
      ctx.lineTo(ix, cy - ry - 2);
    } else if (expr === 'cool') {
      ctx.moveTo(cx - 50, cy - ry - 18);
      ctx.lineTo(cx + 50, cy - ry - 18);
    } else {
      const ox = cx + (isLeft ? -50 : 50);
      const ix = cx + (isLeft ? 44 : -44);
      ctx.moveTo(ox, cy - ry - 10);
      ctx.quadraticCurveTo(cx, cy - ry - 26, ix, cy - ry - 34);
    }
    ctx.stroke();
  };

  drawEye(172, true);
  drawEye(340, false);

  // Subtle Anime Nose Shadow
  ctx.fillStyle = 'rgba(130, 74, 60, 0.55)';
  ctx.beginPath();
  ctx.moveTo(256, 294);
  ctx.lineTo(249, 314);
  ctx.lineTo(260, 312);
  ctx.closePath();
  ctx.fill();

  // Dynamic Expressive Mouth
  ctx.strokeStyle = '#1e1418';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (expr === 'fierce') {
    // Passionate open shouting mouth (熱血燃燒張嘴大喊!)
    ctx.fillStyle = '#9f1239';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(206, 356);
    ctx.quadraticCurveTo(256, 336, 306, 356);
    ctx.quadraticCurveTo(298, 418, 256, 420);
    ctx.quadraticCurveTo(214, 418, 206, 356);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(216, 356);
    ctx.quadraticCurveTo(256, 344, 296, 356);
    ctx.lineTo(290, 372);
    ctx.quadraticCurveTo(256, 366, 222, 372);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.ellipse(256, 404, 28, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(206, 356);
    ctx.quadraticCurveTo(256, 336, 306, 356);
    ctx.quadraticCurveTo(298, 418, 256, 420);
    ctx.quadraticCurveTo(214, 418, 206, 356);
    ctx.stroke();
  } else if (expr === 'cool') {
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(222, 372);
    ctx.quadraticCurveTo(256, 370, 290, 368);
    ctx.stroke();
  } else if (expr === 'sweat') {
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.roundRect(210, 356, 92, 32, 12);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(214, 372);
    ctx.lineTo(298, 372);
    ctx.stroke();

    // Classic Blue Anime Sweat Drop!
    const sx = 414;
    const sy = 204;
    const swGrad = ctx.createLinearGradient(sx, sy - 42, sx, sy + 42);
    swGrad.addColorStop(0.0, '#e0f2fe');
    swGrad.addColorStop(0.45, '#38bdf8');
    swGrad.addColorStop(1.0, '#0284c7');
    ctx.fillStyle = swGrad;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 44);
    ctx.bezierCurveTo(sx + 28, sy - 4, sx + 26, sy + 36, sx, sy + 38);
    ctx.bezierCurveTo(sx - 26, sy + 36, sx - 28, sy - 4, sx, sy - 44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(sx - 7, sy + 6, 4.5, 11, -0.25, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Confident smirk (勾起嘴角微笑!)
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(212, 372);
    ctx.quadraticCurveTo(260, 386, 306, 354);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

class CharacterModelLibraryImpl {
  constructor() {
    this.templates = { male: null, female: null };
    this.loaded = false;
    this.loadingPromise = null;
    this.listeners = [];
  }

  onReady(cb) {
    if (this.loaded) {
      cb(this.templates);
    } else {
      this.listeners.push(cb);
      this.preload();
    }
  }

  async preload() {
    if (this.loadingPromise) return this.loadingPromise;
    this.loadingPromise = (async () => {
      try {
        const res = await fetch('./models/manifest.json', { cache: 'no-store' });
        if (!res.ok) return;
        const manifest = await res.json();
        const jobs = [];
        if (manifest?.maleModel) {
          jobs.push(this._loadFile(`./models/${manifest.maleModel.trim()}`).then((s) => (this.templates.male = s)));
        }
        if (manifest?.femaleModel) {
          jobs.push(this._loadFile(`./models/${manifest.femaleModel.trim()}`).then((s) => (this.templates.female = s)));
        }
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

  async _loadFile(url) {
    try {
      const lower = url.toLowerCase();
      if (lower.endsWith('.fbx')) {
        const loader = new FBXLoader();
        const fbx = await loader.loadAsync(url);
        fbx.scale.setScalar(0.01);
        return fbx;
      }
      // Handles .vrm (glTF 2.0 binary!), .glb, and .gltf natively
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(url);
      return gltf.scene;
    } catch {
      return null;
    }
  }

  hasExternalModel(gender) {
    return Boolean(this.templates[gender]);
  }

  /**
   * Clone a real VRM/GLB template for an AI court player, convert materials to our Anime Cel-Shaded Toon Shader
   * + Bold Black Outline, apply random Hair/Eye tint + Team Jersey Palette + Chest/Back 0–99 Number Plates!
   */
  cloneForCourt(gender, options = {}) {
    const tpl = this.templates[gender];
    if (!tpl) return null;

    const {
      team = 'player',
      isLibero = false,
      number = 10,
      hairColor = 0x6b3e26,
      eyeColor = '#b45309',
    } = options;

    const pal = TEAM_PALETTES[team] || TEAM_PALETTES.player;
    const jerseyTint = new THREE.Color(isLibero ? pal.liberoMain : pal.main);
    const shortsTint = new THREE.Color(pal.shorts);
    const hairTint = new THREE.Color(hairColor);
    const eyeTint = new THREE.Color(eyeColor);

    const clone = SkeletonUtils.clone(tpl);
    const bones = { lArm: null, rArm: null, lLeg: null, rLeg: null, spine: null };

    clone.traverse((obj) => {
      if (obj.isBone) {
        const n = obj.name.toLowerCase();
        if (/(left|l_|\.l).*upper.*arm|upperarm_l|j_bip_l_upperarm/i.test(n)) bones.lArm ||= obj;
        if (/(right|r_|\.r).*upper.*arm|upperarm_r|j_bip_r_upperarm/i.test(n)) bones.rArm ||= obj;
        if (/(left|l_|\.l).*upper.*leg|thigh_l|j_bip_l_upperleg/i.test(n)) bones.lLeg ||= obj;
        if (/(right|r_|\.r).*upper.*leg|thigh_r|j_bip_r_upperleg/i.test(n)) bones.rLeg ||= obj;
        if (/spine|chest/i.test(n)) bones.spine ||= obj;
      }
      if (obj.isMesh) {
        const nameL = `${obj.name} ${obj.material?.name || ''}`.toLowerCase();
        const srcMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        let colorHex = 0xffffff;
        let useMap = srcMat?.map || null;

        if (/hair|bang|ponytail/i.test(nameL)) {
          colorHex = hairTint.getHex();
          useMap = null;
        } else if (/eye|iris/i.test(nameL)) {
          colorHex = eyeTint.getHex();
        } else if (/top|shirt|jersey|cloth|uniform|kimono|sailor/i.test(nameL)) {
          colorHex = jerseyTint.getHex();
          useMap = null;
        } else if (/bottom|pant|short|skirt/i.test(nameL)) {
          colorHex = shortsTint.getHex();
          useMap = null;
        }

        obj.material = createCelMaterial({
          color: colorHex,
          map: useMap,
          bands: 3,
          rimStrength: 0.45,
          transparent: Boolean(srcMat?.transparent),
          alphaTest: srcMat?.alphaTest || 0,
        });
        obj.castShadow = true;
        addInvertedHullOutline(obj, { color: 0x090d16, thickness: 0.015, distanceScale: 0.002 });
      }
    });

    // Attach crisp front chest & back 0–99 dynamic jersey number decals!
    const plateTex = createNumberPlateTexture(team, number, isLibero);
    const plateMat = new THREE.MeshBasicMaterial({ map: plateTex, transparent: true, depthWrite: false });
    const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), plateMat);
    frontPlate.position.set(0, 1.18, 0.16);
    const backPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.28), plateMat);
    backPlate.position.set(0, 1.18, -0.16);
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

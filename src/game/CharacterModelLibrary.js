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
  { id: 'confident', label: '自信笑' },
  { id: 'fierce', label: '王牌銳眼' },
  { id: 'cool', label: '冷靜酷帥' },
  { id: 'cheerful', label: '元氣大眼' },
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

export function createAnimeFaceTexture(skinHex = '#f7c9a2', eyeHex = '#b45309', isFemale = false, faceStyle = 'confident') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 256, 256);

  // Soft anime cheek blush
  const blushAlpha = faceStyle === 'cheerful' ? 0.34 : isFemale ? 0.26 : 0.15;
  ctx.fillStyle = `rgba(251, 113, 133, ${blushAlpha})`;
  ctx.beginPath();
  ctx.ellipse(82, 162, 18, 9, 0, 0, Math.PI * 2);
  ctx.ellipse(174, 162, 18, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expressive anime eyes (placed on front hemisphere of sphere UV: u ≈ 0.5)
  const drawEye = (cx, isLeft) => {
    const cy = 136;
    const rx = faceStyle === 'cheerful' ? 20 : faceStyle === 'cool' ? 15 : isFemale ? 18 : 16;
    const ry = faceStyle === 'cheerful' ? 22 : faceStyle === 'fierce' ? 14 : faceStyle === 'cool' ? 13 : isFemale ? 20 : 15;

    // Sclera
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Colored Iris
    ctx.fillStyle = eyeHex;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, rx * 0.68, ry * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dark pupil
    ctx.fillStyle = '#0b0f19';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 3, rx * 0.32, ry * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp anime catchlight sparkles
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 5, cy - 5, faceStyle === 'cheerful' ? 5.5 : 4.5, 0, Math.PI * 2);
    ctx.arc(cx + 5, cy + 6, 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Bold upper eyelash arc
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = isFemale || faceStyle === 'cheerful' ? 6 : 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy + 2, rx + 1, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();

    // Expressive Anime Eyebrows
    ctx.strokeStyle = '#1e1b2e';
    ctx.lineWidth = faceStyle === 'fierce' ? 5.2 : 3.8;
    ctx.beginPath();
    if (faceStyle === 'fierce') {
      const innerY = cy - ry - 5;
      const outerY = cy - ry - 15;
      ctx.moveTo(cx - (isLeft ? 16 : -16), outerY);
      ctx.lineTo(cx + (isLeft ? 14 : -14), innerY);
    } else if (faceStyle === 'cool') {
      ctx.moveTo(cx - 16, cy - ry - 9);
      ctx.lineTo(cx + 16, cy - ry - 9);
    } else {
      ctx.arc(cx, cy - ry + 2, 18, Math.PI * 1.2, Math.PI * 1.8);
    }
    ctx.stroke();
  };

  drawEye(94, true);
  drawEye(162, false);

  // Expressive mouth by faceStyle
  ctx.strokeStyle = '#7c4a3a';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  if (faceStyle === 'cheerful') {
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(128, 174, 13, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (faceStyle === 'cool') {
    ctx.beginPath();
    ctx.moveTo(116, 178);
    ctx.lineTo(140, 176);
    ctx.stroke();
  } else if (faceStyle === 'fierce') {
    ctx.beginPath();
    ctx.moveTo(114, 179);
    ctx.quadraticCurveTo(128, 175, 144, 170);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(128, 172, 11, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(128, 174, 11, Math.PI * 0.12, Math.PI * 0.88);
  ctx.stroke();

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

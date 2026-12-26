import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

/**
 * CharacterModelLibrary — Pure `@pixiv/three-vrm` VRM 1.0 / 0.x Character & Proportion Engine
 *
 * - Loads `public/models/male.vrm` and `public/models/female.vrm` via official `VRMLoaderPlugin` + `VRMUtils.rotateVRM0`.
 * - Sculpted VRM Humanoid Bone Proportion Tuning (with exact inverse child-bone compensation so head/hands/feet NEVER distort!):
 *   * Male  (~1.85m): Broad V-taper shoulders (+9%) & upperChest (+9%), trim athletic spine waist, long powerful legs.
 *   * Female (~1.72m): 8-head proportion (-3% head), slim hourglass spine waist (-10%), sculpted hips (+7–8%) &
 *     upperChest (+8% S-curve depth), elongated slender legs (+5%).
 * - Preserves 100% of original VRoid anime face, eyes, eyelashes, hair & body textures untouched;
 *   tints ONLY clothing material slots (`Tops` & `Bottoms`) for Our Team (Orange-Black) vs Enemy Team (Blue-White),
 *   plus optional non-destructive live tinting when player clicks Hair Color / Skin Tone swatches!
 */

export const ANIME_HAIR_COLORS = [
  '#181c2a', // 黑髮 (Jet Black)
  '#ff7b1c', // 亮橘色 (Fiery Orange)
  '#facc15', // 金黃色 (Golden Blonde)
  '#e2e8f0', // 銀白色 (Silver White)
  '#1d4ed8', // 深藍色 (Deep Anime Blue)
  '#be123c', // 酒紅色 (Wine Red)
];

export const ANIME_EYE_COLORS = [
  '#ef4444', // 熾紅眼
  '#38bdf8', // 天藍眼
  '#f59e0b', // 金琥珀眼
  '#10b981', // 翡翠綠眼
  '#a855f7', // 紫羅蘭眼
  '#ec4899', // 櫻粉紅眼
];

export const HERO_SKIN_TONES = [
  { id: 'porcelain', label: '白皙', hex: '#ffe6d4' },
  { id: 'fair', label: '明亮', hex: '#fde0c8' },
  { id: 'natural', label: '自然', hex: '#eed0bc' },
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

export const TEAM_PALETTES = {
  player: {
    // 我方：熱血紅黑隊服 (Fiery Red + Black + White Trim!)
    main: '#dc2626',
    accent: '#111827',
    trim: '#ffffff',
    numFill: '#ffffff',
    numStroke: '#0f172a',
    shorts: '#111827',
    liberoMain: '#facc15',
    liberoAccent: '#111827',
    liberoNumFill: '#111827',
    tagBg: 'rgba(220, 38, 38, 0.92)',
  },
  opp: {
    // 敵方：清爽白底＋天藍色條紋排球服 (Crisp Pure White + Sky-Blue Stripes!)
    main: '#f8fafc',
    accent: '#0ea5e9',
    trim: '#38bdf8',
    numFill: '#0284c7',
    numStroke: '#ffffff',
    shorts: '#0c4a6e',
    liberoMain: '#0ea5e9',
    liberoAccent: '#f8fafc',
    liberoNumFill: '#ffffff',
    tagBg: 'rgba(14, 165, 233, 0.90)',
  },
};

export function createNumberPlateTexture(team, numberText, isLibero = false, customPalette = null) {
  const pal = customPalette || TEAM_PALETTES[team] || TEAM_PALETTES.player;
  const numFill = isLibero && pal.liberoNumFill ? pal.liberoNumFill : pal.numFill;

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

function createVrmGltfLoader() {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  return loader;
}

/**
 * Helper: Scale a VRM Raw Bone by (sx, sy, sz) AND inversely compensate its direct child bones
 * so hands, feet, arms, and head NEVER stretch or distort!
 */
function scaleBoneWithCompensation(humanoid, boneName, sx, sy, sz, childNames = []) {
  const bone = humanoid?.getRawBoneNode(boneName);
  if (!bone) return;
  bone.scale.set(bone.scale.x * sx, bone.scale.y * sy, bone.scale.z * sz);
  for (const childName of childNames) {
    const child = humanoid.getRawBoneNode(childName);
    if (child) {
      child.scale.set(child.scale.x / sx, child.scale.y / sy, child.scale.z / sz);
    }
  }
}

/**
 * Apply Gender-Specific + Role-Specific Volleyball Athlete Bone Proportion Tuning to a VRM instance:
 * - Male (~1.85m): Broad V-taper shoulders (+9%) & upperChest (+9%), trim waist, powerful long legs!
 * - Female (~1.72m): 8-head proportion (-3% head), slim hourglass waist (-10%), sculpted hips (+7–8%) &
 *   upperChest (+8% S-curve depth), elongated slender legs (+5%)!
 * - Role silhouette overrides: Blocker (tall broad reach), Libero (nimble compact), Spiker (athletic power).
 */
function applyAthleticBoneProportions(vrm, gender, role = 'hero') {
  const h = vrm?.humanoid;
  if (!h) return;

  if (gender === 'female') {
    // 1. Sculpted feminine hips (+7% X, +8% Z) -> compensate spine & upper legs X/Z
    scaleBoneWithCompensation(h, 'hips', 1.07, 1.0, 1.08, ['spine', 'leftUpperLeg', 'rightUpperLeg']);

    // 2. Slim hourglass waist (-10% X, -8% Z) -> compensate chest!
    const chestName = h.getRawBoneNode('chest') ? 'chest' : 'upperChest';
    scaleBoneWithCompensation(h, 'spine', 0.90, 1.0, 0.92, [chestName]);

    // 3. Feminine athletic upper chest S-curve (+3% X, +8% Z depth) -> compensate neck & shoulders!
    const topChest = h.getRawBoneNode('upperChest') ? 'upperChest' : 'chest';
    scaleBoneWithCompensation(h, topChest, 1.03, 1.0, 1.08, ['neck', 'leftShoulder', 'rightShoulder']);

    // 4. Refined 8-head anime proportion: head scaled down 3% cleanly!
    const head = h.getRawBoneNode('head');
    if (head) head.scale.multiplyScalar(0.97);

    // 5. Elongated slender legs (+5% total leg length: +2.5% thigh & +2.5% shin) -> compensate feet Y!
    scaleBoneWithCompensation(h, 'leftUpperLeg', 1.0, 1.025, 1.0, []);
    scaleBoneWithCompensation(h, 'rightUpperLeg', 1.0, 1.025, 1.0, []);
    scaleBoneWithCompensation(h, 'leftLowerLeg', 1.0, 1.025, 1.0, ['leftFoot']);
    scaleBoneWithCompensation(h, 'rightLowerLeg', 1.0, 1.025, 1.0, ['rightFoot']);
    const lFoot = h.getRawBoneNode('leftFoot');
    const rFoot = h.getRawBoneNode('rightFoot');
    if (lFoot) lFoot.scale.y /= 1.025;
    if (rFoot) rFoot.scale.y /= 1.025;
  } else {
    // MALE ATHLETIC V-TAPER (健壯寬肩倒三角體態!)
    // 1. Trim athletic core waist (-4% X/Z) -> compensate chest!
    const chestName = h.getRawBoneNode('chest') ? 'chest' : 'upperChest';
    scaleBoneWithCompensation(h, 'spine', 0.96, 1.0, 0.96, [chestName]);

    // 2. Broad powerful upper chest (+9% width, +8% chest depth) -> compensate neck & shoulders!
    const topChest = h.getRawBoneNode('upperChest') ? 'upperChest' : 'chest';
    scaleBoneWithCompensation(h, topChest, 1.09, 1.02, 1.08, ['neck', 'leftShoulder', 'rightShoulder']);

    // 3. Broad athletic V-taper shoulders (+9% width, +6% depth) -> compensate upper arms!
    scaleBoneWithCompensation(h, 'leftShoulder', 1.09, 1.03, 1.06, ['leftUpperArm']);
    scaleBoneWithCompensation(h, 'rightShoulder', 1.09, 1.03, 1.06, ['rightUpperArm']);

    // 4. Athletic long powerful legs (+3% length) -> compensate feet Y!
    scaleBoneWithCompensation(h, 'leftUpperLeg', 1.02, 1.03, 1.02, ['leftLowerLeg']);
    scaleBoneWithCompensation(h, 'rightUpperLeg', 1.02, 1.03, 1.02, ['rightLowerLeg']);
    const lLeg = h.getRawBoneNode('leftLowerLeg');
    const rLeg = h.getRawBoneNode('rightLowerLeg');
    if (lLeg) lLeg.scale.y *= 1.03;
    if (rLeg) rLeg.scale.y *= 1.03;
    const lFoot = h.getRawBoneNode('leftFoot');
    const rFoot = h.getRawBoneNode('rightFoot');
    if (lFoot) lFoot.scale.y /= 1.03;
    if (rFoot) rFoot.scale.y /= 1.03;
  }

  // Per-role distinct athletic build variation (Breaks clone silhouette!)
  if (role === 'blocker') {
    // Middle Blocker: Towering, longer legs & wider blocking shoulders!
    scaleBoneWithCompensation(h, 'leftShoulder', 1.05, 1.0, 1.03, ['leftUpperArm']);
    scaleBoneWithCompensation(h, 'rightShoulder', 1.05, 1.0, 1.03, ['rightUpperArm']);
    scaleBoneWithCompensation(h, 'leftUpperLeg', 0.98, 1.04, 0.98, ['leftLowerLeg']);
    scaleBoneWithCompensation(h, 'rightUpperLeg', 0.98, 1.04, 0.98, ['rightLowerLeg']);
  } else if (role === 'libero') {
    // Libero: Compact, low-center-of-gravity nimble build!
    const topChest = h.getRawBoneNode('upperChest') ? 'upperChest' : 'chest';
    scaleBoneWithCompensation(h, topChest, 0.95, 1.0, 0.96, ['neck', 'leftShoulder', 'rightShoulder']);
  } else if (role === 'spiker') {
    // Ace Spiker: Athletic explosive shoulders!
    scaleBoneWithCompensation(h, 'leftShoulder', 1.04, 1.02, 1.03, ['leftUpperArm']);
    scaleBoneWithCompensation(h, 'rightShoulder', 1.04, 1.02, 1.03, ['rightUpperArm']);
  }
}

// Cache of luminance-preserving recolored 2D canvases (keyed by origTex.uuid + params).
// Returns a fresh THREE.CanvasTexture wrapper per VRM instance so VRMUtils.deepDispose never breaks sibling players!
const _recolorCanvasCache = new Map();

function createRecoloredTexture(origTex, primaryHex, accentHex = null, mode = 'hair') {
  if (!origTex || !origTex.image) return null;
  const key = `${origTex.uuid}|${primaryHex}|${accentHex || ''}|${mode}`;
  let canvas = _recolorCanvasCache.get(key);

  if (!canvas) {
    const img = origTex.image;
    const size = mode === 'iris' ? 128 : 256;
    canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    try {
      ctx.drawImage(img, 0, 0, size, size);
    } catch {
      return null;
    }

    const imgData = ctx.getImageData(0, 0, size, size);
    const data = imgData.data;

    // Measure average visible pixel luminance so dark brown hair or dark VRoid coats normalize cleanly!
    let lumSum = 0;
    let lumCount = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 20) {
        lumSum += (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
        lumCount++;
      }
    }
    const avgLum = Math.max(0.14, lumCount > 0 ? lumSum / lumCount : 0.45);

    const c1 = new THREE.Color(primaryHex);
    const c2 = new THREE.Color(accentHex || primaryHex);
    const r1 = c1.r * 255, g1 = c1.g * 255, b1 = c1.b * 255;
    const r2 = c2.r * 255, g2 = c2.g * 255, b2 = c2.b * 255;

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const a = data[idx + 3];
        if (a < 8) continue;

        const rawLum = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
        const relLum = rawLum / avgLum;

        if (mode === 'hair') {
          const shade = THREE.MathUtils.clamp(0.42 + relLum * 0.62, 0.32, 1.38);
          const hi = Math.max(0, relLum - 1.25) * 85;
          data[idx] = Math.min(255, r1 * shade + hi);
          data[idx + 1] = Math.min(255, g1 * shade + hi);
          data[idx + 2] = Math.min(255, b1 * shade + hi);
        } else if (mode === 'iris') {
          const shade = THREE.MathUtils.clamp(0.28 + relLum * 0.85, 0.16, 1.45);
          const gleam = Math.max(0, relLum - 1.35) * 110;
          data[idx] = Math.min(255, r1 * shade + gleam);
          data[idx + 1] = Math.min(255, g1 * shade + gleam);
          data[idx + 2] = Math.min(255, b1 * shade + gleam);
        } else if (mode === 'jersey') {
          const u = x / size;
          const stripeBand =
            (v > 0.16 && v < 0.25) ||
            (v > 0.72 && v < 0.78) ||
            Math.abs(((u + v * 0.35) % 0.5) - 0.25) < 0.032;
          const foldShade = THREE.MathUtils.clamp(0.84 + (relLum - 1.0) * 0.20, 0.74, 1.08);
          const tr = stripeBand ? r2 : r1;
          const tg = stripeBand ? g2 : g1;
          const tb = stripeBand ? b2 : b1;
          data[idx] = Math.min(255, tr * foldShade);
          data[idx + 1] = Math.min(255, tg * foldShade);
          data[idx + 2] = Math.min(255, tb * foldShade);
        } else if (mode === 'shorts') {
          const u = x / size;
          const sideStripe = Math.abs(u - 0.5) < 0.035 || u < 0.04 || u > 0.96;
          const foldShade = THREE.MathUtils.clamp(0.85 + (relLum - 1.0) * 0.18, 0.72, 1.06);
          const tr = sideStripe ? r2 : r1;
          const tg = sideStripe ? g2 : g1;
          const tb = sideStripe ? b2 : b1;
          data[idx] = Math.min(255, tr * foldShade);
          data[idx + 1] = Math.min(255, tg * foldShade);
          data[idx + 2] = Math.min(255, tb * foldShade);
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    _recolorCanvasCache.set(key, canvas);
  }

  const outTex = new THREE.CanvasTexture(canvas);
  outTex.colorSpace = THREE.SRGBColorSpace;
  outTex.flipY = origTex.flipY;
  outTex.wrapS = origTex.wrapS;
  outTex.wrapT = origTex.wrapT;
  outTex.needsUpdate = true;
  return outTex;
}

/**
 * Apply non-destructive team jersey / shorts styling + anime hair & eye iris differentiation
 * while preserving 100% of original VRoid Face, Eye Whites, Eye Highlights, Eyelashes & Mouth!
 */
export function applyVrmMaterialStyling(vrm, options = {}) {
  if (!vrm?.scene) return;
  const {
    team = 'player',
    isLibero = false,
    customPalette = null,
    customHairTint = null,
    customEyeTint = null,
    customSkinTint = null,
  } = options;

  const pal = customPalette || TEAM_PALETTES[team] || TEAM_PALETTES.player;
  const mainHex = isLibero && pal.liberoMain ? pal.liberoMain : pal.main;
  const accentHex = isLibero && pal.liberoAccent ? pal.liberoAccent : pal.accent;
  const shortsHex = pal.shorts || '#111827';
  const jerseyMain = new THREE.Color(mainHex);
  const jerseyAccent = new THREE.Color(accentHex);
  const shortsColor = new THREE.Color(shortsHex);
  const hairColorObj = customHairTint ? new THREE.Color(customHairTint) : null;
  const skinColorObj = customSkinTint ? new THREE.Color(customSkinTint) : null;

  // Determine whether main jersey is bright (like Enemy crisp white!) so cel-shade stays clean sky-tinted, never gray/black!
  const isLightMain = jerseyMain.r * 0.3 + jerseyMain.g * 0.59 + jerseyMain.b * 0.11 > 0.72;

  const styleMat = (mat, meshName) => {
    if (!mat) return;
    // Cache original VRoid maps & colors on first visit so repeated UI changes never degrade!
    if (!mat.userData._cachedVrmOrig) {
      mat.userData._cachedVrmOrig = true;
      mat.userData._origColor = mat.color ? mat.color.clone() : null;
      mat.userData._origShade = mat.shadeColorFactor ? mat.shadeColorFactor.clone() : null;
      mat.userData._origMap = mat.map || null;
      mat.userData._origShadeMap = mat.shadeMultiplyTexture || null;
    }

    const mName = `${meshName} ${mat.name || ''}`.toLowerCase();

    // 1. Eye Iris: allow vibrant anime eye color differentiation ONLY on `EyeIris` (NEVER touch White/Highlight/Lash/Brow/Mouth!)
    if (/eyeiris|iris/i.test(mName) && !/highlight|white/i.test(mName)) {
      if (customEyeTint && mat.userData._origMap) {
        const recoloredIris = createRecoloredTexture(mat.userData._origMap, customEyeTint, null, 'iris');
        if (recoloredIris) {
          mat.map = recoloredIris;
          if ('shadeMultiplyTexture' in mat) mat.shadeMultiplyTexture = recoloredIris;
          if (mat.color) mat.color.set(0xffffff);
          if (mat.shadeColorFactor) mat.shadeColorFactor.set(0xdbeafe);
          mat.needsUpdate = true;
        }
      } else {
        mat.map = mat.userData._origMap;
        if ('shadeMultiplyTexture' in mat) mat.shadeMultiplyTexture = mat.userData._origShadeMap;
        if (mat.color && mat.userData._origColor) mat.color.copy(mat.userData._origColor);
        if (mat.shadeColorFactor && mat.userData._origShade) mat.shadeColorFactor.copy(mat.userData._origShade);
        mat.needsUpdate = true;
      }
      return;
    }

    // 2. NEVER touch Eye Whites, Highlights, Brows, Eyelashes, Eyelines, Mouth!
    if (/(eye|highlight|brow|lash|eyeline|mouth|teeth|tongue)/i.test(mName)) {
      return;
    }

    // 3. Hair: Pixel-level luminance-preserving anime hair recolor (silver-white, bright orange, gold, deep blue, wine red, black!)
    if (/hair/i.test(mName)) {
      if (hairColorObj && mat.userData._origMap) {
        const recoloredHair = createRecoloredTexture(mat.userData._origMap, customHairTint, null, 'hair');
        if (recoloredHair) {
          mat.map = recoloredHair;
          if ('shadeMultiplyTexture' in mat) mat.shadeMultiplyTexture = recoloredHair;
          if (mat.color) mat.color.set(0xffffff);
          if (mat.shadeColorFactor) {
            // Crisp cel-shaded hair shadow (never pitch-black on light hair!)
            const hairLum = hairColorObj.r * 0.3 + hairColorObj.g * 0.59 + hairColorObj.b * 0.11;
            mat.shadeColorFactor.set(hairLum > 0.65 ? '#cbd5e1' : '#94a3b8');
          }
          mat.needsUpdate = true;
          return;
        }
      }
      // Restore 100% original untouched VRoid hair (for Hero default!)
      mat.map = mat.userData._origMap;
      if ('shadeMultiplyTexture' in mat) mat.shadeMultiplyTexture = mat.userData._origShadeMap;
      if (mat.color && mat.userData._origColor) mat.color.copy(mat.userData._origColor);
      if (mat.shadeColorFactor && mat.userData._origShade) mat.shadeColorFactor.copy(mat.userData._origShade);
      mat.needsUpdate = true;
      return;
    }

    // 4. Skin (Face & Body): keep 100% original VRoid skin unless user explicitly chose a custom skin tone!
    if (/skin/i.test(mName)) {
      if (mat.color && mat.userData._origColor) {
        if (skinColorObj) {
          mat.color.copy(mat.userData._origColor).lerp(skinColorObj, 0.38);
        } else {
          mat.color.copy(mat.userData._origColor);
        }
      }
      return;
    }

    // 5. Tops / Jersey: Replace baked dark VRoid shirt map with crisp striped Volleyball Jersey texture!
    if (/tops|shirt|jersey|uniform/i.test(mName)) {
      const isAccentSlot = /cloth_02|trim|accent|collar/i.test(mName);
      const slotPrimary = isAccentSlot ? accentHex : mainHex;
      const slotAccent = isAccentSlot ? mainHex : accentHex;
      if (mat.userData._origMap) {
        const jerseyTex = createRecoloredTexture(mat.userData._origMap, slotPrimary, slotAccent, 'jersey');
        if (jerseyTex) {
          mat.map = jerseyTex;
          if ('shadeMultiplyTexture' in mat) mat.shadeMultiplyTexture = jerseyTex;
          if (mat.color) mat.color.set(0xffffff);
          if (mat.shadeColorFactor) {
            mat.shadeColorFactor.set(isLightMain && !isAccentSlot ? '#bae6fd' : '#cbd5e1');
          }
          mat.needsUpdate = true;
          return;
        }
      }
      const fallbackCol = isAccentSlot ? jerseyAccent : jerseyMain;
      if (mat.color) mat.color.copy(fallbackCol);
      if (mat.shadeColorFactor) {
        mat.shadeColorFactor.copy(fallbackCol).multiplyScalar(isLightMain ? 0.85 : 0.65);
      }
      return;
    }

    // 6. Bottoms / Shorts / Skirt: Crisp athletic shorts with side accent stripe!
    if (/bottoms|pant|short|skirt/i.test(mName)) {
      if (mat.userData._origMap) {
        const shortsTex = createRecoloredTexture(mat.userData._origMap, shortsHex, accentHex, 'shorts');
        if (shortsTex) {
          mat.map = shortsTex;
          if ('shadeMultiplyTexture' in mat) mat.shadeMultiplyTexture = shortsTex;
          if (mat.color) mat.color.set(0xffffff);
          if (mat.shadeColorFactor) mat.shadeColorFactor.set('#94a3b8');
          mat.needsUpdate = true;
          return;
        }
      }
      if (mat.color) mat.color.copy(shortsColor);
      if (mat.shadeColorFactor) mat.shadeColorFactor.copy(shortsColor).multiplyScalar(0.65);
    }
  };

  vrm.scene.traverse((obj) => {
    if (obj.isMesh) {
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => styleMat(m, obj.name));
      } else {
        styleMat(obj.material, obj.name);
      }
    }
  });
}

class CharacterModelLibraryImpl {
  constructor() {
    this.rawBuffers = { male: null, female: null };
    this.sourceNames = { male: './models/male.vrm', female: './models/female.vrm' };
    this.errors = { male: null, female: null };
    this.useImportedModels = true;
    this.loaded = false;
    this.loadingPromise = null;
    this.listeners = [];
    this.changeListeners = new Set();
  }

  onReady(cb) {
    if (this.loaded) {
      cb(this.getStatus());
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
    const st = this.getStatus();
    this.changeListeners.forEach((fn) => fn(st));
  }

  setUseImportedModels(enabled) {
    this.useImportedModels = Boolean(enabled);
    this._notifyChange();
  }

  getStatus() {
    return {
      loaded: this.loaded,
      useImportedModels: this.useImportedModels,
      hasMale: Boolean(this.rawBuffers.male),
      hasFemale: Boolean(this.rawBuffers.female),
      sourceNames: { ...this.sourceNames },
      errors: { ...this.errors },
    };
  }

  hasExternalModel(gender) {
    return Boolean(this.rawBuffers[gender === 'female' ? 'female' : 'male']);
  }

  async preload() {
    if (this.loadingPromise) return this.loadingPromise;
    this.loadingPromise = (async () => {
      try {
        let manifest = {};
        try {
          const res = await fetch('./models/manifest.json', { cache: 'no-store' });
          if (res.ok) manifest = await res.json();
        } catch {
          // manifest optional
        }

        const maleFile = (manifest?.maleModel || 'male.vrm').trim();
        const femaleFile = (manifest?.femaleModel || 'female.vrm').trim();
        const maleUrl = `./models/${maleFile}`;
        const femaleUrl = `./models/${femaleFile}`;
        this.sourceNames.male = maleUrl;
        this.sourceNames.female = femaleUrl;

        await Promise.all([
          this._fetchVrmBuffer('male', maleUrl),
          this._fetchVrmBuffer('female', femaleUrl),
        ]);
      } finally {
        this.loaded = true;
        const st = this.getStatus();
        this.listeners.forEach((fn) => fn(st));
        this.listeners = [];
        this._notifyChange();
      }
    })();
    return this.loadingPromise;
  }

  async _fetchVrmBuffer(gender, url) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) {
        this.rawBuffers[gender] = null;
        this.errors[gender] = `HTTP ${res.status} (${res.statusText || 'Not Found'}) — 找不到檔案 ${url}`;
        return false;
      }
      const contentType = res.headers.get('content-type') || '';
      const buf = await res.arrayBuffer();
      if (buf.byteLength < 64) {
        this.rawBuffers[gender] = null;
        this.errors[gender] = `檔案過小或無效 (${buf.byteLength} bytes): ${url}`;
        return false;
      }
      const magic = new DataView(buf).getUint32(0, true);
      if (magic !== 0x46546c67) {
        this.rawBuffers[gender] = null;
        this.errors[gender] = contentType.includes('text/html')
          ? `404 Not Found — ${url} 不存在於 public/models/`
          : `非有效 .vrm (glTF 2.0) 格式：${url}`;
        return false;
      }

      const testVrm = await this._parseVrmBuffer(buf);
      if (!testVrm) {
        this.rawBuffers[gender] = null;
        this.errors[gender] = `VRMLoaderPlugin 解析失敗：${url}`;
        return false;
      }
      VRMUtils.deepDispose(testVrm.scene);

      this.rawBuffers[gender] = buf;
      this.errors[gender] = null;
      return true;
    } catch (err) {
      this.rawBuffers[gender] = null;
      this.errors[gender] = `載入失敗 (${url}): ${err?.message || String(err)}`;
      return false;
    }
  }

  async loadLocalModelFile(gender, file) {
    if (!file) return false;
    const key = gender === 'female' ? 'female' : 'male';
    this.sourceNames[key] = file.name;
    try {
      if (file.name.toLowerCase().endsWith('.vroid')) {
        this.rawBuffers[key] = null;
        this.errors[key] = `「${file.name}」是 VRoid Studio 編輯專案檔，請先於 VRoid Studio 匯出成 .vrm 再載入！`;
        this._notifyChange();
        return false;
      }
      const buf = await file.arrayBuffer();
      const magic = buf.byteLength >= 4 ? new DataView(buf).getUint32(0, true) : 0;
      if (magic !== 0x46546c67) {
        this.rawBuffers[key] = null;
        this.errors[key] = `「${file.name}」不是有效的 .vrm 二進位格式`;
        this._notifyChange();
        return false;
      }
      const testVrm = await this._parseVrmBuffer(buf);
      if (!testVrm) {
        this.rawBuffers[key] = null;
        this.errors[key] = `VRMLoaderPlugin 無法解析「${file.name}」`;
        this._notifyChange();
        return false;
      }
      VRMUtils.deepDispose(testVrm.scene);

      this.rawBuffers[key] = buf;
      this.errors[key] = null;
      this.useImportedModels = true;
      this._notifyChange();
      return true;
    } catch (err) {
      this.rawBuffers[key] = null;
      this.errors[key] = `載入「${file.name}」失敗：${err?.message || String(err)}`;
      this._notifyChange();
      return false;
    }
  }

  async _parseVrmBuffer(arrayBuffer) {
    const loader = createVrmGltfLoader();
    const copy = arrayBuffer.slice(0);
    const gltf = await loader.parseAsync(copy, '');
    const vrm = gltf.userData?.vrm;
    if (!vrm) return null;

    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.combineSkeletons(gltf.scene);
    VRMUtils.rotateVRM0(vrm);

    vrm.scene.traverse((obj) => {
      if (obj.isMesh) {
        obj.frustumCulled = false;
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return vrm;
  }

  /**
   * Instantiate an independent Court VRM Player with Athletic Bone Proportions (~1.85m Male / ~1.72m Female),
   * Ground-Pinned Shoes, Non-Destructive Team Jersey Colors, & 0–99 Chest/Back Jersey Numbers!
   */
  async createCourtVrm(gender, options = {}) {
    const key = gender === 'female' ? 'female' : 'male';
    const buf = this.rawBuffers[key];
    if (!buf) return null;

    const vrm = await this._parseVrmBuffer(buf);
    if (!vrm) return null;

    const {
      team = 'player',
      isLibero = false,
      role = 'hero',
      number = 10,
      heightScale = 1.0,
      customPalette = null,
      customHairTint = null,
      customEyeTint = null,
      customSkinTint = null,
    } = options;

    // 1. Apply Gender-Specific + Role-Specific VRM Humanoid Bone Proportion Tuning (with inverse child compensation!)
    applyAthleticBoneProportions(vrm, key, role);

    // 2. Apply Vibrant Team Uniform + Varied Anime Hair/Eye Styling (preserves Face, Eye Whites & Highlights!)
    applyVrmMaterialStyling(vrm, {
      team,
      isLibero,
      customPalette,
      customHairTint,
      customEyeTint,
      customSkinTint,
    });

    // 3. Measure tuned model bounding box & scale to target athletic height (Male 1.85m / Female 1.72m * heightScale)
    //    and pin shoe soles cleanly to local y = 0!
    vrm.update(0);
    vrm.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(vrm.scene);
    const size = box.getSize(new THREE.Vector3());
    if (size.y > 0.1) {
      const baseH = key === 'female' ? 1.72 : 1.85;
      const targetH = baseH * THREE.MathUtils.clamp(heightScale, 0.86, 1.15);
      const scale = targetH / size.y;
      vrm.scene.scale.setScalar(scale);
      vrm.scene.updateMatrixWorld(true);
      box.setFromObject(vrm.scene);
      vrm.scene.position.y -= box.min.y;
    }

    // 4. Attach Crisp Chest & Back 0–99 Jersey Number Decals cleanly to VRM UpperChest/Chest Bone!
    const plateTex = createNumberPlateTexture(team, number, isLibero, customPalette);
    const plateMat = new THREE.MeshBasicMaterial({ map: plateTex, transparent: true, depthWrite: false });
    const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.17), plateMat);
    const backPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.21), plateMat);
    backPlate.rotation.y = Math.PI;
    const chestBone =
      vrm.humanoid?.getRawBoneNode('upperChest') ||
      vrm.humanoid?.getRawBoneNode('chest');
    if (chestBone) {
      frontPlate.position.set(0, 0.02, 0.135);
      backPlate.position.set(0, 0.03, -0.135);
      chestBone.add(frontPlate, backPlate);
    } else {
      frontPlate.position.set(0, 1.32, 0.15);
      backPlate.position.set(0, 1.32, -0.15);
      vrm.scene.add(frontPlate, backPlate);
    }

    return vrm;
  }

  /**
   * Instantiate Hero First-Person Arms directly from the Hero's VRM model:
   * - Hides Face, Hair, Head, Neck, Torso/Chest/Hips & Legs — renders ONLY the Hero's Left & Right Arms & Hands!
   * - Positions VRM shoulder pivot cleanly below/behind camera so arms frame the bottom-left & bottom-right
   *   edges in Low Ready Stance with ZERO center-reticle occlusion!
   */
  async createFpvArmsVrm(gender, jerseyMainHex = '#f97316', jerseyAccentHex = '#0f172a', customSkinTint = null) {
    const key = gender === 'female' ? 'female' : 'male';
    const buf = this.rawBuffers[key];
    if (!buf) return null;

    const vrm = await this._parseVrmBuffer(buf);
    if (!vrm) return null;

    // 1. Apply consistent athletic scaling & team jersey/skin styling (caching original VRoid colors!)
    applyVrmMaterialStyling(vrm, {
      team: 'player',
      customPalette: {
        main: jerseyMainHex,
        accent: jerseyAccentHex,
        shorts: '#0f172a',
      },
      customSkinTint,
    });

    // 2. Hide Face, Hair, Bottoms, Shoes & HairBack; keep ONLY Skin & Sleeves/Tops!
    //    Force frustumCulled = false on EVERY Mesh & SkinnedMesh so hidden torso/head bounds NEVER cull the FPS arms!
    vrm.scene.traverse((obj) => {
      if (obj.isMesh || obj.isSkinnedMesh) {
        obj.frustumCulled = false;
        obj.castShadow = false; // Prevent headless FPV torso from casting shadow at player's feet
        obj.receiveShadow = true;
        const n = (obj.name || '').toLowerCase();
        if (/(face|hair)/i.test(n)) {
          obj.visible = false;
          return;
        }
        const styleFpvArmMat = (m) => {
          if (!m) return;
          const mn = (m.name || '').toLowerCase();
          if (/(face|hair|eye|brow|lash|mouth|bottoms|shoes)/i.test(mn)) {
            m.visible = false;
            return;
          }
          // Strictly matte, soft non-reflective finish for FPV hands, fingers, forearms, sleeves & cotton wristbands!
          if ('roughness' in m) m.roughness = 0.92;
          if ('metalness' in m) m.metalness = 0.0;
          if ('envMapIntensity' in m) m.envMapIntensity = 0.1;
          if ('clearcoat' in m) m.clearcoat = 0.0;
          if ('specularIntensity' in m) m.specularIntensity = 0.0;
          if ('shininess' in m) m.shininess = 0;
          // Disable MToon glossy matcap & bright specular rim highlights on FPV skin/sleeves!
          if (m.matcapFactor && m.matcapFactor.setHex) m.matcapFactor.setHex(0x000000);
          if ('matcapTexture' in m) m.matcapTexture = null;
          if (m.parametricRimColorFactor && m.parametricRimColorFactor.setHex) {
            m.parametricRimColorFactor.setHex(0x000000);
          }
          if ('rimLightingMixFactor' in m) m.rimLightingMixFactor = 0.0;
          if ('parametricRimLiftFactor' in m) m.parametricRimLiftFactor = 0.0;
          if ('giEqualizationFactor' in m) m.giEqualizationFactor = 0.88;
          m.needsUpdate = true;
        };
        if (Array.isArray(obj.material)) obj.material.forEach(styleFpvArmMat);
        else styleFpvArmMat(obj.material);
      }
    });

    // 3. Collapse Head, Neck, and Lower Body raw bones to zero so ONLY shoulders, arms & hands remain!
    const collapseBones = [
      'head',
      'neck',
      'leftUpperLeg',
      'rightUpperLeg',
      'leftLowerLeg',
      'rightLowerLeg',
      'leftFoot',
      'rightFoot',
    ];
    collapseBones.forEach((bName) => {
      const bn = vrm.humanoid?.getRawBoneNode(bName);
      if (bn) bn.scale.setScalar(0.0001);
    });

    // 4. Measure exact VRM shoulder height so shoulders sit right behind/below camera (-0.13m Y, +0.03m Z)
    //    regardless of Male/Female raw export height — placing forearms & hands squarely inside the lower-left
    //    & lower-right screen view frustum while keeping torso behind the camera lens!
    vrm.scene.rotation.y = Math.PI; // Facing forward along camera -Z!
    vrm.scene.scale.setScalar(1.06);
    vrm.update(0);
    vrm.scene.updateMatrixWorld(true);
    const lShoulder = vrm.humanoid?.getRawBoneNode('leftShoulder');
    let shoulderY = key === 'female' ? 1.24 : 1.36;
    if (lShoulder) {
      const sp = new THREE.Vector3();
      lShoulder.getWorldPosition(sp);
      if (sp.y > 0.5 && sp.y < 2.2) shoulderY = sp.y;
    }
    vrm.scene.position.set(0, -(shoulderY + 0.12), 0.02);

    return vrm;
  }
}

export const characterModels = new CharacterModelLibraryImpl();

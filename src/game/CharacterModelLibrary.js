import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

/**
 * CharacterModelLibrary — Pure Official `@pixiv/three-vrm` VRM Loader (ZERO Procedural Geometric Puppets!)
 *
 * - Uses Three.js `GLTFLoader` + official `@pixiv/three-vrm` `VRMLoaderPlugin` + `VRMUtils.rotateVRM0(vrm)`.
 * - Loads `public/models/male.vrm` and `public/models/female.vrm` (or filenames in `public/models/manifest.json`),
 *   and also supports 1-click local `.vrm` file loading directly in the browser!
 * - Caches each VRM's raw ArrayBuffer so every court player & FPV arms viewmodel parses into its own
 *   independent `VRM` instance (own Humanoid bones, ExpressionManager, SpringBone hair physics, and team jersey tint!).
 * - NEVER modifies or overwrites the VRM's original anime face, eyes, hair, skin, or body geometry.
 * - Reports explicit load errors (URL + HTTP status/reason) for on-screen red error banner — NEVER draws wooden puppets!
 */

export const ANIME_HAIR_COLORS = [
  0x181c2a,
  0x6b3e26,
  0xf97316,
  0xfacc15,
  0x1d4ed8,
  0x9f1239,
  0x94a3b8,
  0x0f766e,
];

export const ANIME_EYE_COLORS = [
  '#b45309',
  '#eab308',
  '#0284c7',
  '#059669',
  '#dc2626',
  '#7c3aed',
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
    main: '#f97316',
    accent: '#0f172a',
    trim: '#fef08a',
    numFill: '#ffffff',
    numStroke: '#0f172a',
    shorts: 0x0f172a,
    liberoMain: '#0f172a',
    liberoAccent: '#f97316',
    liberoNumFill: '#f97316',
    tagBg: 'rgba(234, 88, 12, 0.90)',
  },
  opp: {
    main: '#0284c7',
    accent: '#ffffff',
    trim: '#bae6fd',
    numFill: '#ffffff',
    numStroke: '#0c2444',
    shorts: 0x172554,
    liberoMain: '#f8fafc',
    liberoAccent: '#0284c7',
    liberoNumFill: '#0284c7',
    tagBg: 'rgba(2, 132, 199, 0.88)',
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
          // manifest optional; fall through to default male.vrm / female.vrm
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
      // Verify GLB / VRM binary magic bytes "glTF" (0x46546C67) — catch Vite HTML 404 fallback!
      const magic = new DataView(buf).getUint32(0, true);
      if (magic !== 0x46546c67) {
        this.rawBuffers[gender] = null;
        this.errors[gender] = contentType.includes('text/html')
          ? `404 Not Found — ${url} 不存在於 public/models/（伺服器回傳了 HTML 頁面）`
          : `非有效 .vrm (glTF 2.0) 檔案（檔頭不符，請確認是由 VRoid Studio「匯出為 VRM」產生，而非 .vroid 專案檔）: ${url}`;
        return false;
      }

      // Validate parsing via official @pixiv/three-vrm VRMLoaderPlugin
      const testVrm = await this._parseVrmBuffer(buf);
      if (!testVrm) {
        this.rawBuffers[gender] = null;
        this.errors[gender] = `VRMLoaderPlugin 解析失敗：${url} 缺少有效 VRM 結構`;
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
        this.errors[key] = `「${file.name}」是 VRoid Studio 編輯專案檔（不含 3D 網格），請在 VRoid Studio 點「匯出 → 匯出為 VRM」轉成 .vrm 再載入！`;
        this._notifyChange();
        return false;
      }
      const buf = await file.arrayBuffer();
      const magic = buf.byteLength >= 4 ? new DataView(buf).getUint32(0, true) : 0;
      if (magic !== 0x46546c67) {
        this.rawBuffers[key] = null;
        this.errors[key] = `「${file.name}」不是有效的 .vrm / .glb 二進位格式`;
        this._notifyChange();
        return false;
      }
      const testVrm = await this._parseVrmBuffer(buf);
      if (!testVrm) {
        this.rawBuffers[key] = null;
        this.errors[key] = `VRMLoaderPlugin 無法解析「${file.name}」，請確認為標準 VRM 0.x 或 VRM 1.0 檔案`;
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
    // Slice buffer because GLTFLoader transfers/reads it
    const copy = arrayBuffer.slice(0);
    const gltf = await loader.parseAsync(copy, '');
    const vrm = gltf.userData?.vrm;
    if (!vrm) return null;

    // Official @pixiv/three-vrm optimization & VRM 0.x front-facing rotation!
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
   * Instantiate an independent Court VRM Player using `@pixiv/three-vrm`:
   * - Preserves 100% of original VRoid face, eyes, hair, skin & body geometry untouched!
   * - ONLY tints jersey/shorts clothing materials to Team Palette (Orange-Black vs Blue-White).
   * - Normalizes feet cleanly onto y = 0 and attaches crisp 0–99 front & back jersey numbers!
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
      number = 10,
      customPalette = null,
    } = options;

    const pal = customPalette || TEAM_PALETTES[team] || TEAM_PALETTES.player;
    const jerseyTint = new THREE.Color(isLibero && pal.liberoMain ? pal.liberoMain : pal.main);
    const shortsTint = new THREE.Color(pal.shorts);

    const tintClothingOnly = (mat, meshName) => {
      if (!mat) return;
      const mName = `${meshName} ${mat.name || ''}`.toLowerCase();
      // STRICTLY NEVER TOUCH Face, Eyes, Iris, Brow, Eyelash, Mouth, Skin, or Hair!
      if (/(face|skin|eye|iris|brow|lash|mouth|teeth|tongue|hair|bang|head|highlight)/i.test(mName)) {
        return;
      }
      const isTop =
        /(top|shirt|jersey|uniform|onepiece|coat|jacket|hoodie|sweater|cloth)/i.test(mName) &&
        !/(bottom|pant|short|skirt|shoe|sock)/i.test(mName);
      const isBottom = /(bottom|pant|short|skirt)/i.test(mName);

      if (isTop) {
        if (mat.color) mat.color.lerp(jerseyTint, 0.78);
        if (mat.shadeColorFactor) mat.shadeColorFactor.lerp(jerseyTint.clone().multiplyScalar(0.65), 0.72);
      } else if (isBottom) {
        if (mat.color) mat.color.lerp(shortsTint, 0.84);
        if (mat.shadeColorFactor) mat.shadeColorFactor.lerp(shortsTint.clone().multiplyScalar(0.6), 0.75);
      }
    };

    vrm.scene.traverse((obj) => {
      if (obj.isMesh) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => tintClothingOnly(m, obj.name));
        } else {
          tintClothingOnly(obj.material, obj.name);
        }
      }
    });

    // Normalize ground pivot so shoe soles touch y = 0 cleanly!
    vrm.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(vrm.scene);
    const size = box.getSize(new THREE.Vector3());
    if (size.y > 0.1) {
      const targetH = key === 'female' ? 1.66 : 1.78;
      const scale = targetH / size.y;
      vrm.scene.scale.setScalar(scale);
      vrm.scene.updateMatrixWorld(true);
      box.setFromObject(vrm.scene);
      vrm.scene.position.y -= box.min.y;
    }

    // Dynamic Chest & Back 0–99 Jersey Number Plates attached to VRM Chest Bone!
    const plateTex = createNumberPlateTexture(team, number, isLibero, customPalette);
    const plateMat = new THREE.MeshBasicMaterial({ map: plateTex, transparent: true, depthWrite: false });
    const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.18), plateMat);
    const backPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), plateMat);
    backPlate.rotation.y = Math.PI;
    const chestBone = vrm.humanoid?.getNormalizedBoneNode('upperChest') || vrm.humanoid?.getNormalizedBoneNode('chest');
    if (chestBone) {
      frontPlate.position.set(0, 0.04, 0.13);
      backPlate.position.set(0, 0.04, -0.13);
      chestBone.add(frontPlate, backPlate);
    } else {
      frontPlate.position.set(0, 1.22, 0.15);
      backPlate.position.set(0, 1.22, -0.15);
      vrm.scene.add(frontPlate, backPlate);
    }

    return vrm;
  }

  /**
   * Instantiate Hero First-Person Arms directly from the selected Hero's VRM model:
   * - Hides Face, Hair, Eyes, Head, Neck & Lower Body (keeping ONLY the real VRoid Left/Right Arms & Hands!)
   * - Applies only Team Jersey sleeve tint while keeping original VRoid skin & hand anatomy intact!
   */
  async createFpvArmsVrm(gender, jerseyMainHex = '#f97316') {
    const key = gender === 'female' ? 'female' : 'male';
    const buf = this.rawBuffers[key];
    if (!buf) return null;

    const vrm = await this._parseVrmBuffer(buf);
    if (!vrm) return null;

    const jerseyTint = new THREE.Color(jerseyMainHex);

    // Hide Face / Hair meshes completely and tint sleeve/top material cleanly
    vrm.scene.traverse((obj) => {
      if (obj.isMesh) {
        const n = `${obj.name}`.toLowerCase();
        if (/(face|hair|head|eye|brow|lash|mouth|teeth)/i.test(n)) {
          obj.visible = false;
          return;
        }
        const tintMat = (m) => {
          if (!m) return;
          const mn = (m.name || '').toLowerCase();
          if (/(face|hair|eye|brow|lash|mouth|bottom|pant|short|skirt|shoe|sock)/i.test(mn)) {
            m.visible = false;
            return;
          }
          if (/(top|shirt|jersey|uniform|cloth|sleeve)/i.test(mn)) {
            if (m.color) m.color.lerp(jerseyTint, 0.78);
          }
        };
        if (Array.isArray(obj.material)) obj.material.forEach(tintMat);
        else tintMat(obj.material);
      }
    });

    // Use VRM Humanoid Bone scaling to collapse Head, Neck, and Legs cleanly so ONLY Arms & Hands appear in FPV!
    const hideBones = ['head', 'neck', 'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg'];
    hideBones.forEach((bName) => {
      const bn = vrm.humanoid?.getNormalizedBoneNode(bName);
      if (bn) bn.scale.setScalar(0.0001);
    });

    // Position VRM torso behind the first-person camera eye level so left/right arms extend naturally forward!
    vrm.scene.position.set(0, -1.42, 0.14);
    vrm.scene.rotation.y = Math.PI; // Facing away from camera along -Z forward!

    return vrm;
  }
}

export const characterModels = new CharacterModelLibraryImpl();

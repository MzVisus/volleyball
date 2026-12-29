/**
 * GraphicsQuality — render-cost presets plus an "auto" mode that steps down when the frame rate is low.
 *
 * 'high' matches the original look and cost. Lower tiers mainly cut the pixel count, which is the
 * bottleneck on integrated GPUs driving HiDPI / Retina displays.
 */
const STORAGE_KEY = 'ace_point_3d_graphics_v1';

export const GRAPHICS_TIERS = ['high', 'medium', 'low'];

const PRESETS = {
  high: { maxPixelRatio: 2, bloomScale: 1, shadowInterval: 1, shadowMapMax: 2048 },
  medium: { maxPixelRatio: 1.25, bloomScale: 0.5, shadowInterval: 2, shadowMapMax: 1024 },
  low: { maxPixelRatio: 0.85, bloomScale: 0, shadowInterval: 3, shadowMapMax: 1024 },
};

// Auto mode: step down when the median frame of a sample window is slower than ~48 fps.
const SLOW_FRAME_MS = 21;
const SAMPLE_FRAMES = 30;
const SLOW_WINDOWS_TO_DROP = 2;
const WARMUP_FRAMES = 30; // Ignore shader-compile / loading hitches after start or a tier change

export class GraphicsQuality {
  constructor({ renderer, composer, bloomPass, scene, onChange = null }) {
    this.renderer = renderer;
    this.composer = composer;
    this.bloomPass = bloomPass;
    this.scene = scene;
    this.onChange = onChange;

    const saved = this._load();
    this.mode = saved.mode; // 'auto' | 'high' | 'medium' | 'low'
    this.autoTier = saved.autoTier;
    this._frame = 0;
    this._resetSampling();
    this.apply();
  }

  get tier() {
    return this.mode === 'auto' ? this.autoTier : this.mode;
  }

  get preset() {
    return PRESETS[this.tier];
  }

  get pixelRatio() {
    return Math.min(window.devicePixelRatio || 1, this.preset.maxPixelRatio);
  }

  setMode(mode) {
    if (mode !== 'auto' && !PRESETS[mode]) return;
    this.mode = mode;
    if (mode === 'auto') this.autoTier = 'high'; // Re-selecting auto re-evaluates from the top
    this._save();
    this.apply();
  }

  /** Re-applies the preset; also call on window resize. */
  apply() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pr = this.pixelRatio;
    const { bloomScale } = this.preset;

    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.bloomPass.enabled = bloomScale > 0;
    if (bloomScale > 0) this.bloomPass.setSize(w * pr * bloomScale, h * pr * bloomScale);

    this.applyToScene();
    document.documentElement.dataset.gfx = this.tier;
    this._resetSampling();
    this.onChange?.(this);
  }

  /** Venues create their own lights, so call this again after every venue change. */
  applyToScene() {
    const { shadowInterval, shadowMapMax } = this.preset;
    this.renderer.shadowMap.autoUpdate = shadowInterval === 1;
    this.renderer.shadowMap.needsUpdate = true;
    this.scene.traverse((obj) => {
      const pixelRatioUniform = obj.material?.uniforms?.uPixelRatio; // Star point sizes
      if (pixelRatioUniform) pixelRatioUniform.value = this.pixelRatio;
      if (!obj.isLight || !obj.castShadow || !obj.shadow) return;
      const { shadow } = obj;
      obj.userData.fullShadowMapSize ??= shadow.mapSize.x;
      const size = Math.min(obj.userData.fullShadowMapSize, shadowMapMax);
      if (shadow.mapSize.x === size) return;
      shadow.mapSize.set(size, size);
      shadow.map?.dispose();
      shadow.map = null; // Recreated by the renderer at the new size
    });
  }

  /** Call once per rendered frame with the unclamped frame time. */
  beginFrame(frameMs, canSample) {
    this._frame++;
    if (this._frame % this.preset.shadowInterval === 0) this.renderer.shadowMap.needsUpdate = true;

    if (this.mode !== 'auto' || this.autoTier === 'low' || !canSample) return;
    if (this._warmup > 0) {
      this._warmup--;
      return;
    }
    this._samples.push(frameMs);
    if (this._samples.length < SAMPLE_FRAMES) return;

    const median = this._samples.sort((a, b) => a - b)[SAMPLE_FRAMES >> 1];
    this._samples.length = 0;
    this._slowWindows = median > SLOW_FRAME_MS ? this._slowWindows + 1 : 0;
    if (this._slowWindows >= SLOW_WINDOWS_TO_DROP) {
      this.autoTier = GRAPHICS_TIERS[GRAPHICS_TIERS.indexOf(this.autoTier) + 1];
      this._save();
      this.apply();
    }
  }

  _resetSampling() {
    this._samples = [];
    this._slowWindows = 0;
    this._warmup = WARMUP_FRAMES;
  }

  _load() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
      return {
        mode: PRESETS[data.mode] ? data.mode : 'auto',
        autoTier: PRESETS[data.autoTier] ? data.autoTier : 'high',
      };
    } catch {
      return { mode: 'auto', autoTier: 'high' };
    }
  }

  _save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ mode: this.mode, autoTier: this.autoTier }));
    } catch {
      // Storage unavailable (e.g. private mode): the setting just won't persist
    }
  }
}

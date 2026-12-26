/**
 * ACE POINT 3D — Indoor Gymnasium Audio Engine
 * Features:
 * - Procedural Indoor Gym Hall Convolution Reverb (1.35s stereo hall reflections)
 * - 3 Independent Volume Buses: SFX / Arena Ambience / Match BGM + Master Compressor
 * - Shot-Specific Multi-Layered Acoustics: Sweet-Spot Spike, Float, Tip, Block, Shank, Receive, Set
 * - Court Details: Dynamic Sneaker Cut Squeaks, Jump Landings, Dive Slides, Net Tape Rattle, Whistle
 * - Dynamic Crowd: Live Arena Murmur Bed, Heroic Save Gasps, Point Cheer & Clapping Bursts
 * - Energetic 128 BPM Sports Synth BGM Loop (intensifies at Match Point!)
 * - Optional Custom Audio Overrides via `public/sounds/manifest.json` (zero 404s when empty)
 */
export class AudioEngine {
  static _instance = null;

  static getInstance() {
    if (!AudioEngine._instance) {
      AudioEngine._instance = new AudioEngine();
    }
    return AudioEngine._instance;
  }

  constructor() {
    this.ctx = null;
    this.enabled = true;

    this.volumes = {
      sfx: 0.85,
      ambience: 0.55,
      bgm: 0.35,
    };

    this.masterGain = null;
    this.compressor = null;
    this.sfxGain = null;
    this.ambienceGain = null;
    this.bgmGain = null;
    this.bgmDuckGain = null;
    this.reverbNode = null;
    this.reverbSend = null;

    this.noiseBuffer = null;
    this.pinkBuffer = null;

    // Optional external AudioBuffers loaded from public/sounds/manifest.json
    this.customBuffers = new Map();
    this.manifestLoaded = false;

    // Continuous Arena Ambience Bed
    this.ambienceSrc = null;
    this.ambienceRunning = false;

    // 3-Phase Dynamic Anime BGM State: 'intro' (pre-serve) | 'rally' (active) | 'climax' (rally >= 3 or match point!)
    this.bgmPhase = 'intro';
    this.rallyCount = 0;
    this.matchPointMode = false;
    this.bgmRunning = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.bgmCustomSrc = null;
    this.bgmClimaxSrc = null;
    this.bgmBaseTrackGain = null;
    this.bgmClimaxTrackGain = null;

    this._lastSqueakAt = 0;
  }

  // Randomize pitch smoothly within ±0.08 (0.92x ~ 1.08x) to prevent repetitive hits sounding robotic!
  _randPitch(range = 0.08) {
    return 1.0 + (Math.random() * 2 - 1) * range;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();

    // Master Chain: Buses -> Soft Punch Saturator -> High-Headroom Limiter -> MasterGain -> Destination
    // Warm soft-clip shaper lets ultra-loud "啪！！" spikes & hardwood floor slams ROAR without harsh digital clipping!
    this.punchShaper = this.ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i * 2) / 1024 - 1;
      curve[i] = Math.tanh(x * 1.55);
    }
    this.punchShaper.curve = curve;
    this.punchShaper.oversample = '2x';

    // 14ms attack lets razor-sharp palm-wrap & hardwood-slam transients punch through at full loudness!
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -2.5;
    this.compressor.knee.value = 8;
    this.compressor.ratio.value = 3.5;
    this.compressor.attack.value = 0.014;
    this.compressor.release.value = 0.12;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.enabled ? 1.0 : 0.0;

    this.punchShaper.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // 3 Independent Buses
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.volumes.sfx;
    this.sfxGain.connect(this.punchShaper);

    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.gain.value = this.volumes.ambience;
    this.ambienceGain.connect(this.compressor);

    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = this.volumes.bgm;
    // Dedicated Ducking node so Hitstop Audio Ducking never conflicts with user's BGM volume slider!
    this.bgmDuckGain = this.ctx.createGain();
    this.bgmDuckGain.gain.value = 1.0;
    this.bgmGain.connect(this.bgmDuckGain);
    this.bgmDuckGain.connect(this.compressor);

    // Stereo Indoor Gymnasium Hall Convolution Reverb
    this.reverbNode = this.ctx.createConvolver();
    this.reverbNode.buffer = this._createGymImpulseResponse(1.35, 3.1);
    this.reverbSend = this.ctx.createGain();
    this.reverbSend.gain.value = 0.34;
    this.reverbSend.connect(this.reverbNode);
    this.reverbNode.connect(this.sfxGain);

    // Reusable White & Pink Noise Buffers
    this._createNoiseBuffers();

    // Asynchronously load optional custom sounds from public/sounds/manifest.json
    this._loadCustomManifest();
  }

  _createNoiseBuffers() {
    const sr = this.ctx.sampleRate;
    const len = sr * 2.0;

    this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
    const white = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      white[i] = Math.random() * 2 - 1;
    }

    // Smooth Pink Noise for warm crowd murmur & applause
    const pinkLen = sr * 4.0;
    this.pinkBuffer = this.ctx.createBuffer(2, pinkLen, sr);
    for (let ch = 0; ch < 2; ch++) {
      const out = this.pinkBuffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < pinkLen; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.055;
        b6 = w * 0.115926;
      }
    }
  }

  // Synthesize stereo gymnasium acoustics: early hardwood reflections + warm high-ceiling tail
  _createGymImpulseResponse(durationSec, decayPower) {
    const sr = this.ctx.sampleRate;
    const length = Math.floor(sr * durationSec);
    const impulse = this.ctx.createBuffer(2, length, sr);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decayPower);
        const sample = (Math.random() * 2 - 1) * env;
        // Progressive high-frequency absorption like gym ceiling panels
        const alpha = 0.18 + (1 - t) * 0.45;
        lp = lp + alpha * (sample - lp);
        data[i] = lp * 0.85;
      }
      // Subtle early slapback reflections from floor & side walls
      const earlyOffsets = [0.014, 0.029, 0.047, 0.071];
      earlyOffsets.forEach((sec, idx) => {
        const pos = Math.floor((sec + ch * 0.003) * sr);
        if (pos < length) {
          data[pos] += (0.35 - idx * 0.07) * (idx % 2 === 0 ? 1 : -1);
        }
      });
    }
    return impulse;
  }

  async _loadCustomManifest() {
    if (this.manifestLoaded) return;
    this.manifestLoaded = true;
    try {
      const res = await fetch('./sounds/manifest.json', { cache: 'no-store' });
      if (!res.ok) return;
      const manifest = await res.json();
      if (!manifest || typeof manifest !== 'object') return;

      const entries = Object.entries(manifest).filter(
        ([k, v]) => !k.startsWith('_') && typeof v === 'string' && v.trim().length > 0
      );
      await Promise.all(
        entries.map(async ([slot, filename]) => {
          try {
            const audioRes = await fetch(`./sounds/${filename}`);
            if (!audioRes.ok) return;
            const arr = await audioRes.arrayBuffer();
            const decoded = await this.ctx.decodeAudioData(arr);
            this.customBuffers.set(slot, decoded);
          } catch {
            // Gracefully fall back to procedural gym synth
          }
        })
      );
    } catch {
      // No custom manifest or offline: silently use procedural gym synth
    }
  }

  _playCustomSlot(slot, volume = 1.0, reverbAmt = 0.28, pitchJitter = 0.08) {
    const buf = this.customBuffers.get(slot);
    if (!buf || !this._ready()) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 1 + (Math.random() - 0.5) * 2 * pitchJitter;

    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    g.connect(this.sfxGain);

    if (reverbAmt > 0 && this.reverbSend) {
      const rg = this.ctx.createGain();
      rg.gain.value = reverbAmt;
      g.connect(rg);
      rg.connect(this.reverbSend);
    }

    src.start(this.ctx.currentTime);
    return true;
  }

  setEnabled(val) {
    this.enabled = val;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(val ? 1.0 : 0.0, this.ctx.currentTime, 0.03);
    }
  }

  setVolume(channel, value) {
    const v = Math.max(0, Math.min(1, value));
    this.volumes[channel] = v;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (channel === 'sfx' && this.sfxGain) this.sfxGain.gain.setTargetAtTime(v, now, 0.03);
    if (channel === 'ambience' && this.ambienceGain) this.ambienceGain.gain.setTargetAtTime(v, now, 0.04);
    if (channel === 'bgm' && this.bgmGain) this.bgmGain.gain.setTargetAtTime(v, now, 0.04);
  }

  setMatchPoint(isMatchPoint) {
    this.matchPointMode = isMatchPoint;
    this._syncCustomBgmMix();
  }

  setBgmPhase(phase = 'intro') {
    this.bgmPhase = phase; // 'intro' | 'rally' | 'climax'
    this._syncCustomBgmMix();
  }

  setRallyCount(count = 0) {
    this.rallyCount = count;
    if (count >= 3 && this.bgmPhase !== 'climax') {
      this.bgmPhase = 'climax';
    }
    this._syncCustomBgmMix();
  }

  _isClimaxActive() {
    return this.bgmPhase === 'climax' || this.rallyCount >= 3 || this.matchPointMode;
  }

  _syncCustomBgmMix() {
    if (!this.ctx || !this.bgmBaseTrackGain || !this.bgmClimaxTrackGain) return;
    const now = this.ctx.currentTime;
    const climax = this._isClimaxActive();
    this.bgmBaseTrackGain.gain.setTargetAtTime(climax ? 0.15 : 1.0, now, 0.35);
    this.bgmClimaxTrackGain.gain.setTargetAtTime(climax ? 1.0 : 0.0, now, 0.35);
  }

  /**
   * Momentarily ducks BGM during Hitstop / Perfect Spike so the explosive spike crack cuts through cleanly!
   */
  duckBGM(recoverSec = 0.28, duckLevel = 0.22) {
    if (!this.ctx || !this.bgmDuckGain) return;
    const now = this.ctx.currentTime;
    this.bgmDuckGain.gain.cancelScheduledValues(now);
    this.bgmDuckGain.gain.setValueAtTime(this.bgmDuckGain.gain.value, now);
    this.bgmDuckGain.gain.linearRampToValueAtTime(duckLevel, now + 0.012);
    this.bgmDuckGain.gain.setValueAtTime(duckLevel, now + 0.055);
    this.bgmDuckGain.gain.linearRampToValueAtTime(1.0, now + 0.055 + recoverSec);
  }

  /**
   * High-frequency crisp anime metallic flash chime ("叮！") on Perfect Timing Ring hits!
   */
  playPerfectFlash() {
    if (!this._ready()) return;
    if (this._playCustomSlot('perfect_flash', 0.9, 0.42, 0.04)) return;

    const now = this.ctx.currentTime;
    const p = this._randPitch(0.04);
    const partials = [
      { freq: 1760 * p, gain: 0.24, dur: 0.28 }, // A6 bell fundamental
      { freq: 2637 * p, gain: 0.19, dur: 0.24 }, // E7 bright fifth
      { freq: 3520 * p, gain: 0.15, dur: 0.20 }, // A7 octave shimmer
      { freq: 5274 * p, gain: 0.09, dur: 0.14 }, // E8 crisp metallic sparkle
    ];

    partials.forEach((pt, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(pt.freq, now);
      osc.frequency.exponentialRampToValueAtTime(pt.freq * 1.015, now + 0.03);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(pt.gain, now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0008, now + pt.dur);
      osc.connect(g);
      this._connectSfx(g, 0.45);
      osc.start(now);
      osc.stop(now + pt.dur + 0.02);
    });
  }

  _ready() {
    if (!this.enabled) return false;
    if (!this.ctx) this.init();
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  _connectSfx(node, wetLevel = 0.3) {
    node.connect(this.sfxGain);
    if (wetLevel > 0 && this.reverbSend) {
      const send = this.ctx.createGain();
      send.gain.value = wetLevel;
      node.connect(send);
      send.connect(this.reverbSend);
    }
  }

  // ==================== SHOT-SPECIFIC VOLLEYBALL ACOUSTICS ====================
  // type = 'spike_sweet' | 'spike' | 'float' | 'tip' | 'receive' | 'set' | 'serve' | 'block' | 'shank' | 'dive'
  // quality = 'perfect' | 'good' | 'weak'
  playHit(type = 'receive', quality = 'good', spinMag = 0) {
    if (!this._ready()) return;

    // Check custom external file override first!
    if (this._playCustomSlot(type, quality === 'perfect' ? 1.0 : 0.85, 0.3)) return;

    const now = this.ctx.currentTime;
    const p = this._randPitch(0.08); // ±0.08 Pitch Randomization on every procedural strike!
    const gainScale = quality === 'perfect' ? 1.05 : quality === 'good' ? 0.82 : 0.58;

    // --- 1. SHANK (接噴 — scattered, hollow off-axis slap) ---
    if (type === 'shank') {
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(165, now);
      osc1.frequency.exponentialRampToValueAtTime(62, now + 0.16);
      osc2.frequency.setValueAtTime(228, now);
      osc2.frequency.exponentialRampToValueAtTime(95, now + 0.14);

      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(520, now);
      f.Q.value = 1.4;

      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc1.connect(f);
      osc2.connect(f);
      f.connect(g);
      this._connectSfx(g, 0.35);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.2);
      osc2.stop(now + 0.2);

      // Brush scatter noise
      this._playFilteredNoise(now, 0.13, 1800, 0.8, 0.28, 0.25);
      return;
    }

    // --- 2. FLOAT BALL (飄球 — dull flat knuckle thud + airy flutter shimmer) ---
    if (type === 'float') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(215, now);
      osc.frequency.exponentialRampToValueAtTime(78, now + 0.11);
      g.gain.setValueAtTime(0.42 * gainScale, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g);
      this._connectSfx(g, 0.28);
      osc.start(now);
      osc.stop(now + 0.14);

      // Flat palm thump (lower frequency, less crack)
      this._playFilteredNoise(now, 0.065, 820, 1.8, 0.32 * gainScale, 0.22);

      // Knuckleball flutter shimmer
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1150, now);
        bp.Q.value = 4.5;

        const lfo = this.ctx.createOscillator();
        const lfoG = this.ctx.createGain();
        lfo.frequency.value = 18;
        lfoG.gain.value = 260;
        lfo.connect(lfoG);
        lfoG.connect(bp.frequency);

        const fg = this.ctx.createGain();
        fg.gain.setValueAtTime(0.001, now);
        fg.gain.linearRampToValueAtTime(0.14, now + 0.04);
        fg.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

        src.connect(bp);
        bp.connect(fg);
        this._connectSfx(fg, 0.2);
        src.start(now);
        lfo.start(now);
        src.stop(now + 0.36);
        lfo.stop(now + 0.36);
      }
      return;
    }

    // --- 3. TIP / DINK (吊球 — light crisp fingertip tap) ---
    if (type === 'tip') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.08);
      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(g);
      this._connectSfx(g, 0.25);
      osc.start(now);
      osc.stop(now + 0.11);

      this._playFilteredNoise(now, 0.045, 2400, 2.5, 0.14, 0.2);
      return;
    }

    // --- 4. MONSTER BLOCK (攔網 — heavy dual-palm wall thud + subtle net cable buzz) ---
    if (type === 'block') {
      const sub = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(155, now);
      sub.frequency.exponentialRampToValueAtTime(42, now + 0.2);
      sg.gain.setValueAtTime(0.65 * gainScale, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      sub.connect(sg);
      this._connectSfx(sg, 0.45);
      sub.start(now);
      sub.stop(now + 0.24);

      this._playFilteredNoise(now, 0.11, 950, 1.1, 0.48 * gainScale, 0.38);
      this._playFilteredNoise(now + 0.02, 0.16, 480, 2.0, 0.22, 0.35);
      return;
    }

    // --- 5. SWEET-SPOT SPIKE / POWER SPIKE ("啪！！！" extra-loud full-palm wrap!) / SERVE / RECEIVE / SET ---
    const isSweetSpike = type === 'spike_sweet' || (type === 'spike' && quality === 'perfect');
    const isPower = isSweetSpike || type === 'spike' || type === 'serve';

    // Sub-bass air cannon thump + hall boom for heavy wrapped spikes
    if (isPower) {
      const sub = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime((isSweetSpike ? 225 : 175) * p, now);
      sub.frequency.exponentialRampToValueAtTime(42 * p, now + (isSweetSpike ? 0.26 : 0.18));
      sg.gain.setValueAtTime((isSweetSpike ? 1.85 : 1.18) * gainScale, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + (isSweetSpike ? 0.29 : 0.2));
      sub.connect(sg);
      this._connectSfx(sg, isSweetSpike ? 0.85 : 0.56);
      sub.start(now);
      sub.stop(now + 0.31);
    }

    // Hollow pressurized-leather volleyball "PAAK / 啪！" resonance
    const body = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    body.type = isPower ? 'triangle' : 'sine';
    const fStart = (isSweetSpike ? 510 : isPower ? 360 : type === 'set' ? 350 : 215) * p;
    const fEnd = (isPower ? 90 : type === 'set' ? 140 : 82) * p;
    const dur = isPower ? 0.175 : type === 'set' ? 0.085 : 0.115;

    body.frequency.setValueAtTime(fStart, now);
    body.frequency.exponentialRampToValueAtTime(fEnd, now + dur);
    bg.gain.setValueAtTime((isSweetSpike ? 1.55 : isPower ? 1.05 : type === 'set' ? 0.28 : 0.52) * gainScale, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + dur);
    body.connect(bg);
    this._connectSfx(bg, isPower ? 0.78 : 0.28);
    body.start(now);
    body.stop(now + dur + 0.02);

    // ICONIC VOLLEYBALL "啪！！！" FULL-PALM WRAP CRACK TRANSIENT (thunderous arena crack!)
    if (isSweetSpike) {
      // Layer 1: Explosive broadband palm-on-leather smack (1950Hz wide Q)
      this._playFilteredNoise(now, 0.052, 1950 * p, 0.62, 2.35, 0.85);
      // Layer 2: Razor-sharp high-frequency skin-snap crack (4450Hz)
      this._playFilteredNoise(now, 0.036, 4450 * p, 1.1, 1.85, 0.72);
      // Layer 3: Upper-mid hollow slap body punch (1020Hz)
      this._playFilteredNoise(now, 0.06, 1020 * p, 0.85, 1.65, 0.78);
      // Layer 4: 11ms fingertip wrap follow-through snap echoing through the entire gym!
      this._playFilteredNoise(now + 0.011, 0.078, 2350 * p, 0.9, 1.55, 0.82);
    } else if (isPower) {
      this._playFilteredNoise(now, 0.058, 2100 * p, 0.82, 1.65 * gainScale, 0.68);
      this._playFilteredNoise(now, 0.038, 4050 * p, 1.25, 1.15 * gainScale, 0.54);
      this._playFilteredNoise(now + 0.013, 0.064, 1600 * p, 0.95, 0.95 * gainScale, 0.6);
    } else if (type === 'set') {
      this._playFilteredNoise(now, 0.045, 1100 * p, 2.2, 0.16 * gainScale, 0.2);
    } else {
      // Forearm receive thump ("砰" leather bump!)
      this._playFilteredNoise(now, 0.065, 980 * p, 1.7, 0.34 * gainScale, 0.25);
    }

    // Crisp subtle sweet-spot harmonic ring
    if (quality === 'perfect' && (type === 'receive' || isSweetSpike)) {
      const chime = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(isSweetSpike ? 920 : 680, now);
      chime.frequency.exponentialRampToValueAtTime(isSweetSpike ? 1380 : 980, now + 0.1);
      cg.gain.setValueAtTime(isSweetSpike ? 0.16 : 0.11, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      chime.connect(cg);
      this._connectSfx(cg, 0.3);
      chime.start(now);
      chime.stop(now + 0.18);
    }

    // Heavy spin / wrist-flick air whip whoosh!
    if (spinMag > 10 && this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const wf = this.ctx.createBiquadFilter();
      wf.type = 'bandpass';
      wf.frequency.setValueAtTime(620, now);
      wf.frequency.exponentialRampToValueAtTime(2600, now + 0.24);
      wf.Q.value = 3.0;
      const wg = this.ctx.createGain();
      wg.gain.setValueAtTime(Math.min(0.24, 0.12 + spinMag * 0.004), now);
      wg.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      src.connect(wf);
      wf.connect(wg);
      this._connectSfx(wg, 0.25);
      src.start(now);
      src.stop(now + 0.28);
    }
  }

  _playFilteredNoise(startTime, dur, freq, q, peakGain, wet = 0.25) {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, startTime);
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(peakGain, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
    src.connect(filter);
    filter.connect(g);
    this._connectSfx(g, wet);
    src.start(startTime);
    src.stop(startTime + dur + 0.02);
  }

  // Crisp Anime Attribute Upgrade Chime (ascending crystal-energy arpeggio; triumphant chord on Lv.10 MAX!)
  playUpgradeChime(newLevel = 3) {
    this.init();
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const isMax = newLevel >= 10;
    const basePitch = 520 + Math.min(10, Math.max(1, newLevel)) * 46;
    const notes = isMax
      ? [basePitch, basePitch * 1.25, basePitch * 1.5, basePitch * 2.0]
      : [basePitch, basePitch * 1.26, basePitch * 1.5];

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.055;
      const dur = isMax ? 0.34 : 0.22;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === notes.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.025, start + dur);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(isMax ? 0.28 : 0.22, start + 0.014);
      g.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(g);
      this._connectSfx(g, 0.35);
      osc.start(start);
      osc.stop(start + dur + 0.03);
    });
  }

  // Subtle descending chime when resetting allocated attribute points
  playResetChime() {
    this.init();
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [660, 480].forEach((freq, idx) => {
      const start = now + idx * 0.06;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.16, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
      osc.connect(g);
      this._connectSfx(g, 0.25);
      osc.start(start);
      osc.stop(start + 0.18);
    });
  }

  // ==================== COURT & FOOTWORK SOUNDS ====================
  // Speed-scaled Hardwood Floor Bounce / Thunderous Spike Floor-Slam ("咚啪！！！")
  playBounce(impactSpeed = 8.0, isHeavySlam = false) {
    if (!this._ready()) return;
    const power = Math.max(0.2, Math.min(1.9, (impactSpeed - 1.5) / 11.5)) * (isHeavySlam ? 1.25 : 1.0);
    if (this._playCustomSlot('bounce', Math.min(1.6, 0.45 + power * 0.75), 0.55)) return;

    const now = this.ctx.currentTime;
    const p = this._randPitch(0.08);
    const dur = 0.14 + Math.min(0.18, power * 0.09);

    // 1. Deep resonant gym floor sub-boom ("咚！！")
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime((165 + power * 38) * p, now);
    sub.frequency.exponentialRampToValueAtTime(34 * p, now + dur);
    sg.gain.setValueAtTime(Math.min(2.1, 0.48 + power * 0.98), now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.03);
    sub.connect(sg);
    this._connectSfx(sg, Math.min(0.85, 0.42 + power * 0.28));
    sub.start(now);
    sub.stop(now + dur + 0.05);

    // 2. Hollow maple-hardwood board knock body
    const wood = this.ctx.createOscillator();
    const wg = this.ctx.createGain();
    wood.type = 'triangle';
    wood.frequency.setValueAtTime(320 + power * 65, now);
    wood.frequency.exponentialRampToValueAtTime(92, now + 0.11);
    wg.gain.setValueAtTime(Math.min(1.45, 0.26 + power * 0.68), now);
    wg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    wood.connect(wg);
    this._connectSfx(wg, Math.min(0.75, 0.35 + power * 0.25));
    wood.start(now);
    wood.stop(now + 0.14);

    // 3. Sharp leather-on-hardwood "啪！" surface slam crack (gets huge on heavy spikes!)
    if (power > 0.32) {
      this._playFilteredNoise(now, 0.048, 1550, 0.75, Math.min(1.95, power * 1.15), 0.72);
      this._playFilteredNoise(now, 0.03, 3300, 1.2, Math.min(1.35, power * 0.78), 0.58);
      if (isHeavySlam || power > 0.95) {
        // Secondary reverberant floor rattle for nailed spikes!
        this._playFilteredNoise(now + 0.015, 0.085, 720, 0.9, Math.min(1.25, power * 0.72), 0.78);
      }
    }
  }

  playNetHit() {
    if (!this._ready()) return;
    if (this._playCustomSlot('net', 0.9, 0.3)) return;
    const now = this.ctx.currentTime;
    // Net mesh rustle + metal cable twang
    this._playFilteredNoise(now, 0.22, 620, 0.9, 0.3, 0.35);
    const cable = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    cable.type = 'triangle';
    cable.frequency.setValueAtTime(140, now);
    cable.frequency.exponentialRampToValueAtTime(88, now + 0.18);
    cg.gain.setValueAtTime(0.14, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    cable.connect(cg);
    this._connectSfx(cg, 0.4);
    cable.start(now);
    cable.stop(now + 0.22);
  }

  // Authentic hardwood gym sneaker squeak (rate-limited so cuts & jumps sound crisp!)
  playSqueak(strength = 1.0) {
    if (!this._ready()) return;
    const nowMs = performance.now();
    if (nowMs - this._lastSqueakAt < 180) return;
    this._lastSqueakAt = nowMs;

    if (this._playCustomSlot('squeak', 0.55 * strength, 0.32, 0.1)) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = 2350 + Math.random() * 750;
    const dur = 0.055 + Math.random() * 0.055;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * (0.68 + Math.random() * 0.15), now + dur * 0.65);
    osc.frequency.exponentialRampToValueAtTime(base * 0.88, now + dur);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.075 * strength, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(g);
    this._connectSfx(g, 0.42);
    osc.start(now);
    osc.stop(now + dur + 0.015);
  }

  playLanding() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.08);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    this._connectSfx(g, 0.25);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playDiveSlide() {
    if (!this._ready()) return;
    if (this._playCustomSlot('dive', 0.9, 0.3)) return;
    const now = this.ctx.currentTime;
    // Pad hit + long hardwood floor slide
    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(130, now);
    thud.frequency.exponentialRampToValueAtTime(46, now + 0.12);
    tg.gain.setValueAtTime(0.28, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    thud.connect(tg);
    this._connectSfx(tg, 0.35);
    thud.start(now);
    thud.stop(now + 0.15);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(1150, now);
      f.frequency.exponentialRampToValueAtTime(360, now + 0.36);
      f.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      src.connect(f);
      f.connect(g);
      this._connectSfx(g, 0.35);
      src.start(now);
      src.stop(now + 0.4);
    }
  }

  playWhistle(long = false) {
    if (!this._ready()) return;
    if (this._playCustomSlot(long ? 'whistle_long' : 'whistle_short', 0.85, 0.48, 0.01)) return;
    const now = this.ctx.currentTime;
    const dur = long ? 0.52 : 0.24;

    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const g = this.ctx.createGain();

    osc.type = 'sine';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(2840, now);
    osc2.frequency.setValueAtTime(3010, now);

    // Pea-whistle trill
    lfo.frequency.setValueAtTime(36, now);
    lfoGain.gain.setValueAtTime(115, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    lfoGain.connect(osc2.frequency);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.018);
    g.gain.setValueAtTime(0.15, now + dur - 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(g);
    osc2.connect(g);
    this._connectSfx(g, 0.52);

    osc.start(now);
    osc2.start(now);
    lfo.start(now);
    osc.stop(now + dur + 0.02);
    osc2.stop(now + dur + 0.02);
    lfo.stop(now + dur + 0.02);
  }

  /**
   * Iconic End-of-Match Volleyball Long Whistle (短-短-超長終場哨音!)
   */
  playEndMatchWhistle() {
    if (!this._ready()) return;
    if (this._playCustomSlot('whistle_long', 1.0, 0.55, 0.01)) return;
    const now = this.ctx.currentTime;
    const blasts = [
      { start: 0.0, dur: 0.16, gain: 0.16 },
      { start: 0.24, dur: 0.16, gain: 0.16 },
      { start: 0.50, dur: 1.08, gain: 0.21 }, // Dramatic long final whistle!
    ];
    blasts.forEach((b) => {
      const t0 = now + b.start;
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(2860, t0);
      osc2.frequency.setValueAtTime(3040, t0);
      lfo.frequency.setValueAtTime(38, t0);
      lfoGain.gain.setValueAtTime(125, t0);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      lfoGain.connect(osc2.frequency);

      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(b.gain, t0 + 0.02);
      g.gain.setValueAtTime(b.gain * 0.94, t0 + b.dur - 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + b.dur);

      osc.connect(g);
      osc2.connect(g);
      this._connectSfx(g, 0.58);
      osc.start(t0);
      osc2.start(t0);
      lfo.start(t0);
      osc.stop(t0 + b.dur + 0.03);
      osc2.stop(t0 + b.dur + 0.03);
      lfo.stop(t0 + b.dur + 0.03);
    });
  }

  playTacticBeep(keyNum = 1) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const freqs = {
      1: [523, 659],
      2: [587, 740],
      3: [659, 880],
      4: [622, 830],
      5: [784, 1046],
    };
    const pair = freqs[keyNum] || [520, 680];
    pair.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.09);
    });
  }

  playTossRelease(chargeRatio = 0.5) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = 260 + chargeRatio * 220;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.55, now + 0.13);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    this._connectSfx(g, 0.25);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  // ==================== STORY MODE SFX: TYPEWRITER, EVENT BANNER, KNEE SNAP & BREATHING ====================
  playTypewriterTick(pitchScale = 1.0) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const f = (540 + (Math.random() - 0.5) * 90) * pitchScale;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.028);
    g.gain.setValueAtTime(0.055, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  playEventBanner() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51]; // C5-E5-G5-C6-E6 bright anime power-up arpeggio
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.065;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === notes.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(idx === notes.length - 1 ? 0.24 : 0.16, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + (idx === notes.length - 1 ? 0.55 : 0.26));
      osc.connect(g);
      this._connectSfx(g, 0.48);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }

  /**
   * Dramatic crisp joint-snap + heartbeat sub-impact + faint ear-ringing for Story 1.4 Knee Injury Climax!
   */
  playKneeSnap() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    // 1. Razor-sharp crisp snap ("喀！")
    this._playFilteredNoise(now, 0.038, 2850, 2.2, 2.1, 0.45);
    this._playFilteredNoise(now + 0.018, 0.042, 1650, 1.8, 1.65, 0.4);

    // 2. Dry brittle transient click
    const click = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    click.type = 'sawtooth';
    click.frequency.setValueAtTime(920, now);
    click.frequency.exponentialRampToValueAtTime(110, now + 0.055);
    cg.gain.setValueAtTime(0.95, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    click.connect(cg);
    this._connectSfx(cg, 0.35);
    click.start(now);
    click.stop(now + 0.08);

    // 3. Dramatic slow-motion sub-bass shockwave thud
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, now + 0.02);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.65);
    sg.gain.setValueAtTime(1.4, now + 0.02);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    sub.connect(sg);
    this._connectSfx(sg, 0.6);
    sub.start(now + 0.02);
    sub.stop(now + 0.75);

    // 4. Subtle anime dramatic high-pitched ear ring fade
    const ring = this.ctx.createOscillator();
    const rg = this.ctx.createGain();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(3450, now + 0.06);
    rg.gain.setValueAtTime(0.001, now + 0.06);
    rg.gain.linearRampToValueAtTime(0.045, now + 0.18);
    rg.gain.exponentialRampToValueAtTime(0.0008, now + 1.55);
    ring.connect(rg);
    rg.connect(this.sfxGain);
    ring.start(now + 0.06);
    ring.stop(now + 1.6);
  }

  /**
   * Subtle heavy panting / exhale breath SFX as knee pain rises in Story 1.4!
   */
  playBreathingGasp(intensity = 0.6) {
    if (!this._ready() || !this.pinkBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuffer;

    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(720, now);
    f.frequency.exponentialRampToValueAtTime(420, now + 0.42);
    f.Q.value = 2.6;

    const g = this.ctx.createGain();
    const peak = 0.24 * Math.max(0.35, Math.min(1.2, intensity));
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.09);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.5);
  }

  /**
   * Story 1.11 Hospital Transition SFX: Fading Ambulance Siren -> Gentle Hospital ECG Monitor Beeps!
   */
  playAmbulanceAndHospitalBeep() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    // 1. Distant fading two-tone ambulance siren ("歐咿—歐咿—")
    const siren = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    siren.type = 'triangle';
    const tones = [
      { t: 0.0, f: 680 },
      { t: 0.36, f: 880 },
      { t: 0.72, f: 680 },
      { t: 1.08, f: 880 },
      { t: 1.44, f: 680 },
    ];
    tones.forEach((tn) => siren.frequency.setValueAtTime(tn.f, now + tn.t));
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.11, now + 0.18);
    sGain.gain.setValueAtTime(0.09, now + 1.15);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 1.85);
    siren.connect(sGain);
    this._connectSfx(sGain, 0.52);
    siren.start(now);
    siren.stop(now + 1.9);

    // 2. Soft hospital ECG vital-sign monitor beeps ("滴…滴…滴…")
    [1.65, 2.5, 3.35].forEach((offset) => {
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1046.5, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.075, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
      osc.connect(g);
      this._connectSfx(g, 0.35);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  // ==================== DYNAMIC ARENA CROWD AMBIENCE & REACTIONS ====================
  startAmbience() {
    if (!this._ready() || this.ambienceRunning || !this.pinkBuffer) return;
    this.ambienceRunning = true;

    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuffer;
    src.loop = true;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.value = 540;
    lp.Q.value = 0.55;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, this.ctx.currentTime);
    g.gain.linearRampToValueAtTime(0.28, this.ctx.currentTime + 1.2);

    src.connect(lp);
    lp.connect(g);
    g.connect(this.ambienceGain);
    src.start();
    this.ambienceSrc = src;
  }

  stopAmbience() {
    if (!this.ambienceRunning) return;
    this.ambienceRunning = false;
    try {
      if (this.ambienceSrc) this.ambienceSrc.stop();
    } catch {
      // ignore
    }
    this.ambienceSrc = null;
  }

  // Crowd "Oohh!!" gasp on heroic dives, net cords, or setter dumps!
  playCrowdGasp() {
    if (!this._ready() || !this.pinkBuffer) return;
    if (this._playCustomSlot('crowd_gasp', 0.8, 0.3)) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuffer;

    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(520, now);
    f.frequency.exponentialRampToValueAtTime(980, now + 0.22);
    f.frequency.exponentialRampToValueAtTime(480, now + 0.72);
    f.Q.value = 2.4;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.45, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.78);

    src.connect(f);
    f.connect(g);
    g.connect(this.ambienceGain);
    src.start(now);
    src.stop(now + 0.82);
  }

  // Dynamic Crowd Roar + Rhythmic Clapping Bursts on points / monster blocks / match win!
  playCheer(won = true, bigMoment = false) {
    if (!this._ready() || !this.pinkBuffer) return;
    if (won && this._playCustomSlot('crowd_cheer', bigMoment ? 1.0 : 0.8, 0.25)) return;

    const now = this.ctx.currentTime;
    const dur = bigMoment ? 1.65 : won ? 1.15 : 0.85;

    // 1. Stadium vocal roar swell
    const roar = this.ctx.createBufferSource();
    roar.buffer = this.pinkBuffer;
    const rf = this.ctx.createBiquadFilter();
    rf.type = 'bandpass';
    rf.frequency.setValueAtTime(won ? 920 : 420, now);
    rf.frequency.exponentialRampToValueAtTime(won ? 1450 : 320, now + 0.35);
    rf.Q.value = 0.9;

    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.001, now);
    rg.gain.linearRampToValueAtTime(won ? (bigMoment ? 0.65 : 0.44) : 0.22, now + 0.16);
    rg.gain.exponentialRampToValueAtTime(0.001, now + dur);

    roar.connect(rf);
    rf.connect(rg);
    rg.connect(this.ambienceGain);
    roar.start(now);
    roar.stop(now + dur + 0.05);

    // 2. Crisp scattered applause claps when Blue team scores!
    if (won && this.noiseBuffer) {
      const clapCount = bigMoment ? 10 : 6;
      for (let i = 0; i < clapCount; i++) {
        const t = now + 0.08 + i * 0.095 + Math.random() * 0.04;
        const cSrc = this.ctx.createBufferSource();
        cSrc.buffer = this.noiseBuffer;
        const cf = this.ctx.createBiquadFilter();
        cf.type = 'bandpass';
        cf.frequency.value = 1400 + Math.random() * 750;
        cf.Q.value = 1.8;
        const cg = this.ctx.createGain();
        cg.gain.setValueAtTime(0.001, t);
        cg.gain.linearRampToValueAtTime(0.14 * (1 - i / (clapCount + 2)), t + 0.008);
        cg.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
        cSrc.connect(cf);
        cf.connect(cg);
        cg.connect(this.ambienceGain);
        cSrc.start(t);
        cSrc.stop(t + 0.08);
      }
    }
  }

  // ==================== DYNAMIC 3-PHASE ANIME BGM CONTROLLER ====================
  // Phase 1 ('intro'): Steady rhythmic pre-serve bass & groove
  // Phase 2 ('rally'): Energetic 128 BPM sports-anime drive
  // Phase 3 ('climax'): Rally >= 3 OR Match Point -> soaring anime chorus lead + double-time hats + snare punch!
  startBGM() {
    if (!this._ready() || this.bgmRunning) return;
    this.bgmRunning = true;

    // If user dropped custom `bgm` (and optional `bgm_climax`) in public/sounds/, crossfade between them!
    const customBgm = this.customBuffers.get('bgm');
    if (customBgm) {
      const baseGain = this.ctx.createGain();
      baseGain.gain.value = 1.0;
      baseGain.connect(this.bgmGain);
      const src = this.ctx.createBufferSource();
      src.buffer = customBgm;
      src.loop = true;
      src.connect(baseGain);
      src.start();
      this.bgmCustomSrc = src;
      this.bgmBaseTrackGain = baseGain;

      const customClimax = this.customBuffers.get('bgm_climax');
      if (customClimax) {
        const climaxGain = this.ctx.createGain();
        climaxGain.gain.value = 0.0;
        climaxGain.connect(this.bgmGain);
        const cSrc = this.ctx.createBufferSource();
        cSrc.buffer = customClimax;
        cSrc.loop = true;
        cSrc.connect(climaxGain);
        cSrc.start();
        this.bgmClimaxSrc = cSrc;
        this.bgmClimaxTrackGain = climaxGain;
        this._syncCustomBgmMix();
      }
      return;
    }

    this.bgmStep = 0;
    const stepMs = 117; // ~128 BPM 16th notes
    this.bgmTimer = setInterval(() => this._tickBGM(), stepMs);
  }

  stopBGM() {
    if (!this.bgmRunning) return;
    this.bgmRunning = false;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    try {
      if (this.bgmCustomSrc) this.bgmCustomSrc.stop();
      if (this.bgmClimaxSrc) this.bgmClimaxSrc.stop();
    } catch {
      // ignore
    }
    this.bgmCustomSrc = null;
    this.bgmClimaxSrc = null;
    this.bgmBaseTrackGain = null;
    this.bgmClimaxTrackGain = null;
  }

  _tickBGM() {
    if (!this.ctx || !this.enabled || this.volumes.bgm <= 0.01) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const step = this.bgmStep % 32;
    this.bgmStep++;

    const isClimax = this._isClimaxActive();
    const isIntro = this.bgmPhase === 'intro' && !isClimax;

    // Energetic anime-sports chord progression: Bm -> G -> D -> A
    const bassNotes = [
      123.47, 0, 123.47, 0, 146.83, 0, 123.47, 0,
      98.0, 0, 98.0, 0, 110.0, 0, 98.0, 0,
      146.83, 0, 146.83, 0, 164.81, 0, 146.83, 0,
      110.0, 0, 110.0, 0, 123.47, 138.59, 146.83, 0,
    ];
    const leadNotes = [
      493.88, 0, 587.33, 0, 659.25, 0, 587.33, 554.37,
      493.88, 0, 392.0, 0, 440.0, 0, 493.88, 0,
      587.33, 0, 739.99, 0, 659.25, 0, 587.33, 0,
      440.0, 0, 554.37, 0, 659.25, 0, 587.33, 0,
    ];
    // High-energy Climax Chorus soaring octave melody!
    const climaxNotes = [
      987.77, 0, 880.0, 987.77, 1174.66, 0, 1108.73, 0,
      987.77, 0, 783.99, 880.0, 987.77, 0, 880.0, 739.99,
      1174.66, 0, 1318.51, 0, 1479.98, 0, 1318.51, 1174.66,
      1108.73, 0, 987.77, 1108.73, 1318.51, 1174.66, 987.77, 0,
    ];

    // 1. Kick drum (half-time pulse in Intro, 4-on-the-floor in Rally/Climax)
    if (isIntro ? step % 8 === 0 : step % 4 === 0) {
      const k = this.ctx.createOscillator();
      const kg = this.ctx.createGain();
      k.type = 'sine';
      k.frequency.setValueAtTime(isClimax ? 132 : 118, now);
      k.frequency.exponentialRampToValueAtTime(42, now + 0.09);
      kg.gain.setValueAtTime(isIntro ? 0.22 : isClimax ? 0.40 : 0.32, now);
      kg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      k.connect(kg);
      kg.connect(this.bgmGain);
      k.start(now);
      k.stop(now + 0.12);
    }

    // 2. Punchy anime backbeat snare on beats 2 & 4 (Rally & Climax!)
    if (!isIntro && step % 8 === 4 && this.noiseBuffer) {
      const sn = this.ctx.createBufferSource();
      sn.buffer = this.noiseBuffer;
      const sf = this.ctx.createBiquadFilter();
      sf.type = 'bandpass';
      sf.frequency.value = isClimax ? 2200 : 1800;
      sf.Q.value = 0.9;
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(isClimax ? 0.18 : 0.11, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      sn.connect(sf);
      sf.connect(sg);
      sg.connect(this.bgmGain);
      sn.start(now);
      sn.stop(now + 0.11);
    }

    // 3. Hi-hat groove (light in Intro, crisp offbeat in Rally, driving 16ths in Climax!)
    if (this.noiseBuffer && (isClimax || step % 2 === 1)) {
      const h = this.ctx.createBufferSource();
      h.buffer = this.noiseBuffer;
      const hf = this.ctx.createBiquadFilter();
      hf.type = 'highpass';
      hf.frequency.value = isClimax ? 7600 : 6800;
      const hg = this.ctx.createGain();
      const hatGain = isIntro ? 0.028 : isClimax ? (step % 2 === 1 ? 0.095 : 0.048) : step % 4 === 2 ? 0.08 : 0.045;
      hg.gain.setValueAtTime(hatGain, now);
      hg.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
      h.connect(hf);
      hf.connect(hg);
      hg.connect(this.bgmGain);
      h.start(now);
      h.stop(now + 0.05);
    }

    // 4. Driving synth bass (mellow low-pass in Intro -> bright high-energy sawtooth in Climax!)
    const bf = bassNotes[step];
    if (bf > 0 && (!isIntro || step % 4 === 0)) {
      const b = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const bg = this.ctx.createGain();
      b.type = 'sawtooth';
      b.frequency.setValueAtTime(bf, now);
      flt.type = 'lowpass';
      flt.frequency.value = isIntro ? 320 : isClimax ? 960 : 520;
      bg.gain.setValueAtTime(isIntro ? 0.12 : isClimax ? 0.21 : 0.16, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      b.connect(flt);
      flt.connect(bg);
      bg.connect(this.bgmGain);
      b.start(now);
      b.stop(now + 0.2);
    }

    // 5. Uplifting bright arpeggio melody (active in Rally & Climax)
    const lf = leadNotes[step];
    if (lf > 0 && !isIntro) {
      const l = this.ctx.createOscillator();
      const lg = this.ctx.createGain();
      l.type = 'triangle';
      l.frequency.setValueAtTime(lf, now);
      lg.gain.setValueAtTime(isClimax ? 0.11 : 0.078, now);
      lg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      l.connect(lg);
      lg.connect(this.bgmGain);
      l.start(now);
      l.stop(now + 0.22);
    }

    // 6. Soaring High-Energy Anime Climax Lead Chorus (triggers at Rally >= 3 or Match Point!)
    const cf = climaxNotes[step];
    if (cf > 0 && isClimax) {
      const c = this.ctx.createOscillator();
      const cFlt = this.ctx.createBiquadFilter();
      const cg = this.ctx.createGain();
      c.type = 'sawtooth';
      c.frequency.setValueAtTime(cf, now);
      cFlt.type = 'lowpass';
      cFlt.frequency.value = 3200;
      cg.gain.setValueAtTime(0.001, now);
      cg.gain.linearRampToValueAtTime(0.088, now + 0.014);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      c.connect(cFlt);
      cFlt.connect(cg);
      cg.connect(this.bgmGain);
      c.start(now);
      c.stop(now + 0.23);
    }
  }
}

// Global Singleton AudioManager instance
export const audioManager = AudioEngine.getInstance();

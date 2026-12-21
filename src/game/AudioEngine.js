export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.noiseBuffer = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    // Create reusable white noise buffer
    const length = this.ctx.sampleRate * 1.2;
    this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  setEnabled(val) {
    this.enabled = val;
  }

  _ready() {
    if (!this.enabled) return false;
    if (!this.ctx) this.init();
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  // Volleyball hit: type = 'spike' | 'receive' | 'set' | 'serve' | 'block' | 'dive'
  // quality = 'perfect' | 'good' | 'weak'
  playHit(type = 'receive', quality = 'good', spinMag = 0) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const gainScale = quality === 'perfect' ? 1.0 : quality === 'good' ? 0.78 : 0.52;

    // 1. Hollow leather drum thump (sine pitch drop)
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = type === 'spike' || type === 'serve' ? 'triangle' : 'sine';

    const startFreq = type === 'spike' ? 240 : type === 'block' ? 180 : type === 'set' ? 310 : 210;
    const endFreq = type === 'spike' ? 58 : type === 'block' ? 52 : 78;
    const dur = type === 'spike' ? 0.16 : 0.12;

    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);

    oscGain.gain.setValueAtTime(0.45 * gainScale, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(oscGain);
    oscGain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);

    // 2. Palm slap transient (bandpass noise burst)
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(
        type === 'spike' ? 1650 : type === 'set' ? 950 : 1200,
        now
      );
      filter.Q.setValueAtTime(type === 'spike' ? 1.2 : 2.0, now);

      const nGain = this.ctx.createGain();
      const slapAmp = (type === 'spike' || type === 'serve' ? 0.58 : 0.34) * gainScale;
      nGain.gain.setValueAtTime(slapAmp, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + (type === 'spike' ? 0.095 : 0.07));

      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.12);
    }

    // 3. Perfect crisp harmonic chime + spin whoosh
    if (quality === 'perfect') {
      const chime = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(type === 'spike' ? 880 : 660, now);
      chime.frequency.exponentialRampToValueAtTime(type === 'spike' ? 1320 : 990, now + 0.11);
      cGain.gain.setValueAtTime(0.18, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      chime.connect(cGain);
      cGain.connect(this.ctx.destination);
      chime.start(now);
      chime.stop(now + 0.2);
    }

    if (spinMag > 8 && this.noiseBuffer) {
      const whoosh = this.ctx.createBufferSource();
      whoosh.buffer = this.noiseBuffer;
      const wf = this.ctx.createBiquadFilter();
      wf.type = 'bandpass';
      wf.frequency.setValueAtTime(700, now);
      wf.frequency.exponentialRampToValueAtTime(2200, now + 0.22);
      wf.Q.setValueAtTime(3.2, now);
      const wg = this.ctx.createGain();
      wg.gain.setValueAtTime(0.14, now);
      wg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      whoosh.connect(wf);
      wf.connect(wg);
      wg.connect(this.ctx.destination);
      whoosh.start(now);
      whoosh.stop(now + 0.26);
    }
  }

  playBounce() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playNetHit() {
    if (!this._ready() || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(650, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.2);
  }

  playSqueak() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = 2400 + Math.random() * 500;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.62, now + 0.08);
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playDiveSlide() {
    if (!this._ready() || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(900, now);
    f.frequency.linearRampToValueAtTime(360, now + 0.32);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    src.connect(f);
    f.connect(g);
    g.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.36);
  }

  playWhistle(long = false) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const dur = long ? 0.45 : 0.22;

    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const g = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(2860, now);

    // Classic pea-whistle warble
    lfo.frequency.setValueAtTime(34, now);
    lfoGain.gain.setValueAtTime(110, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.02);
    g.gain.setValueAtTime(0.15, now + dur - 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + dur + 0.02);
    lfo.stop(now + dur + 0.02);
  }

  playTacticBeep(keyNum = 1) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const freqs = { 1: [523, 659], 2: [659, 880], 3: [587, 784] };
    const pair = freqs[keyNum] || [520, 680];
    pair.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.1);
    });
  }

  playTossRelease(chargeRatio = 0.5) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = 280 + chargeRatio * 240;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.65, now + 0.14);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playCheer(won = true) {
    if (!this._ready() || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(won ? 1100 : 520, now);
    f.Q.setValueAtTime(1.1, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(won ? 0.16 : 0.09, now + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    src.connect(f);
    f.connect(g);
    g.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.9);
  }
}

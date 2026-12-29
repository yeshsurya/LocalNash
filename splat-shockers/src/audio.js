// Procedural Web Audio SFX for Splat Shockers (juicy tomato arena FPS!)

export class SplatAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.ready = false;
  }

  init() {
    if (this.ready) {
      if (this.ctx?.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.65;
    this.master.connect(this.ctx.destination);

    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    this.ready = true;
  }

  playGun(id) {
    if (!this.ready) return;
    const now = this.ctx.currentTime;

    if (id === 'tom47' || id === 'pistol') {
      const pitch = id === 'pistol' ? 230 : 170;
      this._osc('triangle', pitch, 55, 0.085, 0.34, now);
      this._burst(1400, 0.075, 0.3, now, 'bandpass');
    } else if (id === 'pulppump') {
      this._osc('sawtooth', 120, 32, 0.19, 0.55, now);
      this._burst(820, 0.2, 0.55, now, 'lowpass');
    } else if (id === 'seedshot') {
      this._osc('sawtooth', 190, 36, 0.22, 0.58, now);
      this._burst(2600, 0.24, 0.6, now, 'lowpass');
    } else if (id === 'saucezooka') {
      // Thump + whoosh
      this._osc('sine', 110, 38, 0.24, 0.5, now);
      this._burst(650, 0.32, 0.36, now, 'bandpass');
    }
  }

  playHit(isKill = false) {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    // Wet squishy pop
    this._osc('sine', isKill ? 560 : 380, isKill ? 140 : 180, 0.07, 0.22, now);
    this._burst(1900, 0.055, 0.18, now, 'bandpass');
    if (isKill) {
      // Juicy splat burst + reward ping
      this._osc('triangle', 880, 1280, 0.11, 0.22, now + 0.04);
      this._burst(740, 0.18, 0.32, now + 0.02, 'lowpass');
    }
  }

  playExplosion() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this._osc('sine', 95, 24, 0.52, 0.65, now);
    this._burst(540, 0.65, 0.6, now, 'lowpass');
  }

  playJumpPad() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this._osc('sine', 240, 740, 0.24, 0.28, now);
  }

  playJump() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this._osc('sine', 170, 310, 0.09, 0.12, now);
  }

  playReload() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this._burst(1600, 0.05, 0.15, now + 0.06, 'bandpass');
    this._burst(1200, 0.06, 0.18, now + 0.55, 'bandpass');
  }

  playHurt() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this._osc('sawtooth', 160, 52, 0.14, 0.26, now);
    this._burst(900, 0.1, 0.2, now, 'lowpass');
  }

  playGrenadeThrow() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this._osc('sine', 420, 220, 0.12, 0.16, now);
  }

  _osc(type, f0, f1, dur, vol, t) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _burst(freq, dur, vol, t, filterType = 'bandpass') {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(freq, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }
}

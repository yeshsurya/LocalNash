// Procedural Web Audio Engine for RAILBREAK (pentatonic coin chimes + adaptive synthwave groove)

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

export class RunnerAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.ready = false;
    this.musicEnabled = true;

    this.coinStep = 0;
    this.coinResetTimer = 0;
    this.beatTimer = 0;
    this.beatStep = 0;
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
    this.master.gain.value = 0.6;
    this.master.connect(this.ctx.destination);

    const len = this.ctx.sampleRate * 1.5;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    this.ready = true;
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    return this.musicEnabled;
  }

  update(dt, playing, speedRatio, hasBoost) {
    if (!this.ready) return;

    if (this.coinResetTimer > 0) {
      this.coinResetTimer -= dt;
      if (this.coinResetTimer <= 0) this.coinStep = 0;
    }

    if (!playing || !this.musicEnabled) return;

    // 128-146 BPM adaptive synthwave pulse (adds arp stem at high speed/boost!)
    const stepDur = 60 / (128 + speedRatio * 18) / 2; // 8th-note steps
    this.beatTimer -= dt;
    if (this.beatTimer <= 0) {
      this.beatTimer += stepDur;
      this._playGrooveStep(this.beatStep++, speedRatio, hasBoost);
    }
  }

  _playGrooveStep(step, speedRatio, hasBoost) {
    const now = this.ctx.currentTime;
    const s = step % 16;

    // Punchy synth kick on beats 0, 4, 8, 12
    if (s % 4 === 0) {
      this._osc('sine', 115, 36, 0.13, 0.22, now);
    }
    // Crisp hi-hat on offbeats
    if (s % 2 === 1 && speedRatio > 0.15) {
      this._noise(6500, 0.035, 0.045, now, 'highpass');
    }
    // Rolling cyber bassline
    const bassNotes = [65.41, 65.41, 77.78, 65.41, 87.31, 87.31, 98.0, 77.78];
    const bf = bassNotes[Math.floor(s / 2) % bassNotes.length];
    this._osc('sawtooth', bf, bf, 0.11, 0.055, now);

    // High-energy neon arp layer when speeding or on hoverboard/jetpack
    if (speedRatio > 0.45 || hasBoost) {
      const arp = [261.63, 311.13, 392.0, 523.25];
      const af = arp[s % arp.length] * (hasBoost ? 2 : 1);
      this._osc('triangle', af, af, 0.08, 0.04, now);
    }
  }

  playCoin() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    const freq = PENTATONIC[Math.min(PENTATONIC.length - 1, this.coinStep)];
    this.coinStep = Math.min(PENTATONIC.length - 1, this.coinStep + 1);
    this.coinResetTimer = 0.72;
    this._osc('sine', freq, freq * 1.02, 0.095, 0.18, now);
    this._osc('triangle', freq * 2, freq * 2, 0.06, 0.06, now + 0.015);
  }

  playLane() {
    if (!this.ready) return;
    this._noise(900, 0.07, 0.1, this.ctx.currentTime, 'bandpass');
  }

  playJump(superJump = false) {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this._osc('sine', superJump ? 240 : 200, superJump ? 680 : 480, 0.14, 0.2, now);
  }

  playRoll() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this._osc('triangle', 260, 110, 0.11, 0.16, now);
    this._noise(520, 0.1, 0.12, now, 'lowpass');
  }

  playWallRun() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this._osc('triangle', 440, 880, 0.16, 0.2, now);
    this._noise(2400, 0.18, 0.16, now, 'bandpass');
  }

  playNearMiss() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this._osc('sine', 660, 990, 0.1, 0.14, now);
  }

  playPowerup() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this._osc('triangle', f, f, 0.13, 0.18, now + idx * 0.055);
    });
  }

  playHoverboard() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this._osc('sawtooth', 180, 520, 0.26, 0.22, now);
    this._osc('sine', 360, 740, 0.26, 0.16, now + 0.04);
  }

  playShieldBreak() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this._osc('sawtooth', 320, 55, 0.32, 0.42, now);
    this._noise(1200, 0.35, 0.38, now, 'lowpass');
  }

  playStumble() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this._osc('sawtooth', 190, 68, 0.18, 0.34, now);
    this._noise(800, 0.16, 0.25, now, 'lowpass');
  }

  playCrash() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this._osc('sawtooth', 140, 28, 0.45, 0.55, now);
    this._noise(640, 0.5, 0.52, now, 'lowpass');
  }

  playBiomeShift() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    [392.0, 493.88, 587.33, 783.99].forEach((f, i) => {
      this._osc('sine', f, f * 1.03, 0.45, 0.1, now + i * 0.06);
    });
  }

  _osc(type, f0, f1, dur, vol, t) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  _noise(freq, dur, vol, t, type = 'bandpass') {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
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

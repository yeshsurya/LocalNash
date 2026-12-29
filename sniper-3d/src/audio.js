// Procedural Web Audio API synthesizer for authentic tactical sniper soundscape

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.windGain = null;
    this.windFilter = null;
    this.heartbeatTimer = 0;
    this.initialized = false;
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.72;
    this.master.connect(this.ctx.destination);

    // Pre-generate 3 seconds of white noise
    const length = this.ctx.sampleRate * 3;
    this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this._setupWindAmbience();
    this.initialized = true;
  }

  _setupWindAmbience() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 260;
    this.windFilter.Q.value = 1.8;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.04;

    src.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    src.start();
  }

  updateAmbience(dt, windSpeed, holdingBreath, bpm) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Modulate wind howl based on current wind speed
    const normWind = Math.min(1, windSpeed / 12);
    const targetGain = holdingBreath ? 0.015 : 0.025 + normWind * 0.085;
    const targetFreq = 190 + normWind * 360 + Math.sin(now * 0.9) * 45;
    this.windGain.gain.setTargetAtTime(targetGain, now, 0.15);
    this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.2);

    // Subtle heartbeat pulse while holding breath
    if (holdingBreath) {
      const interval = 60 / Math.max(45, bpm);
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this._playHeartbeat();
        this.heartbeatTimer = interval;
      }
    } else {
      this.heartbeatTimer = 0.15;
    }
  }

  _playHeartbeat() {
    const now = this.ctx.currentTime;
    [0, 0.16].forEach((offset, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 58 : 48, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.14);

      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.18 : 0.11, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now + offset);
      osc.stop(now + offset + 0.18);
    });
  }

  playShot(suppressed = true) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (suppressed) {
      // Damped tactical suppressor thump + crisp air release
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
      oscGain.gain.setValueAtTime(0.38, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(oscGain);
      oscGain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.12);

      // Filtered gas hiss
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1850, now);
      filter.frequency.exponentialRampToValueAtTime(620, now + 0.14);
      filter.Q.value = 1.1;

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.42, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.master);
      noise.start(now);
      noise.stop(now + 0.18);
    } else {
      // Full-power .308 rifle crack + valley canyon reverb tails
      const punch = this.ctx.createOscillator();
      const pGain = this.ctx.createGain();
      punch.type = 'sawtooth';
      punch.frequency.setValueAtTime(140, now);
      punch.frequency.exponentialRampToValueAtTime(30, now + 0.18);
      pGain.gain.setValueAtTime(0.65, now);
      pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      punch.connect(pGain);
      pGain.connect(this.master);
      punch.start(now);
      punch.stop(now + 0.24);

      // Primary muzzle blast
      const blast = this.ctx.createBufferSource();
      blast.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'lowpass';
      bp.frequency.setValueAtTime(4200, now);
      bp.frequency.exponentialRampToValueAtTime(380, now + 0.45);
      const bGain = this.ctx.createGain();
      bGain.gain.setValueAtTime(0.85, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

      blast.connect(bp);
      bp.connect(bGain);
      bGain.connect(this.master);
      blast.start(now);
      blast.stop(now + 0.5);

      // Valley echo reflections
      [
        { delay: 0.24, vol: 0.28, freq: 720, dur: 0.55 },
        { delay: 0.58, vol: 0.17, freq: 480, dur: 0.72 },
        { delay: 1.02, vol: 0.09, freq: 340, dur: 0.85 },
      ].forEach((echo) => {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = echo.freq;
        f.Q.value = 0.8;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now + echo.delay);
        g.gain.linearRampToValueAtTime(echo.vol, now + echo.delay + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, now + echo.delay + echo.dur);
        src.connect(f);
        f.connect(g);
        g.connect(this.master);
        src.start(now + echo.delay);
        src.stop(now + echo.delay + echo.dur + 0.05);
      });
    }
  }

  playBoltCycle() {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const stages = [
      { t: 0.05, freq: 2100, dur: 0.045, vol: 0.14 },
      { t: 0.22, freq: 1450, dur: 0.065, vol: 0.16 },
      { t: 0.44, freq: 1750, dur: 0.055, vol: 0.15 },
      { t: 0.58, freq: 2400, dur: 0.04, vol: 0.18 },
    ];
    stages.forEach((s) => {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = s.freq;
      f.Q.value = 6.0;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(s.vol, now + s.t);
      g.gain.exponentialRampToValueAtTime(0.001, now + s.t + s.dur);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(now + s.t);
      src.stop(now + s.t + s.dur + 0.02);
    });
  }

  playReload() {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Mag release, mag slap, bolt rack
    [
      { t: 0.12, freq: 950, dur: 0.07, vol: 0.18 },
      { t: 0.78, freq: 520, dur: 0.09, vol: 0.26 },
      { t: 1.25, freq: 1700, dur: 0.07, vol: 0.2 },
      { t: 1.48, freq: 2200, dur: 0.05, vol: 0.22 },
    ].forEach((s) => {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = s.freq;
      f.Q.value = 4.5;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(s.vol, now + s.t);
      g.gain.exponentialRampToValueAtTime(0.001, now + s.t + s.dur);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(now + s.t);
      src.stop(now + s.t + s.dur + 0.02);
    });
  }

  playZeroClick() {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1600, now);
    osc.frequency.exponentialRampToValueAtTime(600, now + 0.018);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.025);
  }

  playTag() {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    [0, 0.075].forEach((offset, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = i === 0 ? 1180 : 1580;
      g.gain.setValueAtTime(0.08, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now + offset);
      osc.stop(now + offset + 0.065);
    });
  }

  playHit(zone = 'body') {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (zone === 'head') {
      // Crisp headshot crunch + subtle tactical chime
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1320, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.09);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.12);

      const crunch = this.ctx.createBufferSource();
      crunch.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 1800;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.26, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      crunch.connect(f);
      f.connect(cg);
      cg.connect(this.master);
      crunch.start(now);
      crunch.stop(now + 0.08);
    } else if (zone === 'body') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.07);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.09);
    } else {
      // Metal / rock ricochet ping
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2400 + Math.random() * 800, now);
      osc.frequency.exponentialRampToValueAtTime(900, now + 0.12);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.14);
    }
  }

  playExplosion(distance = 220) {
    if (!this.initialized || !this.ctx) return;
    // Speed of sound delay (343 m/s), capped slightly for crisp feel
    const soundDelay = Math.min(0.65, distance / 480);
    const now = this.ctx.currentTime + soundDelay;

    const sub = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(88, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 0.75);
    sGain.gain.setValueAtTime(0.65, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    sub.connect(sGain);
    sGain.connect(this.master);
    sub.start(now);
    sub.stop(now + 0.9);

    const roar = this.ctx.createBufferSource();
    roar.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(950, now);
    f.frequency.exponentialRampToValueAtTime(160, now + 1.2);
    const rGain = this.ctx.createGain();
    rGain.gain.setValueAtTime(0.6, now);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
    roar.connect(f);
    f.connect(rGain);
    rGain.connect(this.master);
    roar.start(now);
    roar.stop(now + 1.35);
  }

  playEnemyShot(distance = 250, nearMiss = false) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (nearMiss) {
      // Supersonic bullet snap passing player
      const snap = this.ctx.createBufferSource();
      snap.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 1400;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      snap.connect(f);
      f.connect(g);
      g.connect(this.master);
      snap.start(now);
      snap.stop(now + 0.1);
    }

    // Distant muffled report
    const delay = Math.min(0.45, distance / 600);
    const pop = this.ctx.createBufferSource();
    pop.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 520;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now + delay);
    g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.18);
    pop.connect(f);
    f.connect(g);
    g.connect(this.master);
    pop.start(now + delay);
    pop.stop(now + delay + 0.2);
  }

  playPlayerHurt() {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.18);
    g.gain.setValueAtTime(0.35, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.22);
  }
}

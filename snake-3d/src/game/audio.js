function getAudioContextConstructor() {
  if (typeof globalThis === 'undefined') {
    return null;
  }
  return globalThis.AudioContext || globalThis.webkitAudioContext || null;
}

export class SoundEngine {
  constructor() {
    this._ctx = null;
    this._masterGain = null;
    this._muted = false;
    this._noiseBuffer = null;
    this._pinkNoiseBuffer = null;

    // Continuous subtle slither nodes
    this._slitherSource = null;
    this._slitherFilter = null;
    this._slitherGain = null;
    this._initialized = false;
  }

  init() {
    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) {
      return false;
    }

    if (!this._ctx) {
      try {
        this._ctx = new AudioCtx();
      } catch {
        return false;
      }

      this._masterGain = this._ctx.createGain();
      this._masterGain.gain.value = this._muted ? 0 : 0.72;
      this._masterGain.connect(this._ctx.destination);

      this._noiseBuffer = this._createNoiseBuffer(1.5, false);
      this._pinkNoiseBuffer = this._createNoiseBuffer(2.0, true);
      this._setupSlitherLoop();
      this._initialized = true;
    }

    if (this._ctx.state === 'suspended') {
      this._ctx.resume().catch(() => {});
    }

    return true;
  }

  setMuted(muted) {
    this._muted = Boolean(muted);
    if (this._ctx && this._masterGain) {
      const now = this._ctx.currentTime;
      this._masterGain.gain.cancelScheduledValues(now);
      this._masterGain.gain.setTargetAtTime(this._muted ? 0 : 0.72, now, 0.025);
      if (this._muted && this._slitherGain) {
        this._slitherGain.gain.setTargetAtTime(0, now, 0.03);
      }
    }
  }

  isMuted() {
    return this._muted;
  }

  /**
   * Crisp organic apple bite crunch + warm woody harmonic chime.
   * Bonus fruit adds a luminous golden harmonic sparkle.
   * @param {boolean} [isBonus=false]
   */
  playEat(isBonus = false) {
    if (!this._canPlay()) {
      return;
    }
    const ctx = this._ctx;
    const now = ctx.currentTime;

    // 1. Crisp initial skin snap (short high-mid filtered noise burst)
    this._triggerNoiseBurst({
      startTime: now,
      duration: 0.055,
      filterType: 'bandpass',
      frequency: 2650,
      q: 1.8,
      peakGain: 0.34,
      attack: 0.004,
      usePink: false,
    });

    // 2. Juicy secondary apple flesh crunch (~38ms later)
    this._triggerNoiseBurst({
      startTime: now + 0.038,
      duration: 0.085,
      filterType: 'bandpass',
      frequency: 1450,
      q: 1.35,
      peakGain: 0.28,
      attack: 0.006,
      usePink: true,
    });

    // 3. Subtle woody marimba-like harmonic pop
    this._triggerTone({
      startTime: now + 0.015,
      duration: 0.22,
      type: 'triangle',
      freqStart: isBonus ? 587.33 : 440,
      freqEnd: isBonus ? 659.25 : 493.88,
      peakGain: 0.14,
      attack: 0.008,
    });

    this._triggerTone({
      startTime: now + 0.055,
      duration: 0.28,
      type: 'sine',
      freqStart: isBonus ? 880 : 659.25,
      freqEnd: isBonus ? 880 : 659.25,
      peakGain: 0.11,
      attack: 0.01,
    });

    // 4. Bonus golden shimmer chord
    if (isBonus) {
      const notes = [1108.73, 1318.51, 1760.0]; // C#6, E6, A6
      for (let i = 0; i < notes.length; i++) {
        this._triggerTone({
          startTime: now + 0.07 + i * 0.045,
          duration: 0.42,
          type: 'sine',
          freqStart: notes[i],
          freqEnd: notes[i] * 1.003,
          peakGain: 0.075 - i * 0.012,
          attack: 0.012,
        });
      }
    }
  }

  /**
   * Ultra-subtle soft scale brush on directional turns.
   */
  playTurn() {
    if (!this._canPlay()) {
      return;
    }
    const now = this._ctx.currentTime;
    this._triggerNoiseBurst({
      startTime: now,
      duration: 0.048,
      filterType: 'bandpass',
      frequency: 980,
      q: 2.2,
      peakGain: 0.055,
      attack: 0.008,
      usePink: true,
    });
  }

  /**
   * Delicate botanical shimmering chord when golden bonus fruit spawns.
   */
  playBonusSpawn() {
    if (!this._canPlay()) {
      return;
    }
    const now = this._ctx.currentTime;
    const notes = [587.33, 739.99, 880.0, 1174.66]; // D5, F#5, A5, D6
    for (let i = 0; i < notes.length; i++) {
      this._triggerTone({
        startTime: now + i * 0.055,
        duration: 0.55,
        type: 'sine',
        freqStart: notes[i],
        freqEnd: notes[i] * 1.002,
        peakGain: 0.065,
        attack: 0.02,
      });
    }
  }

  /**
   * Low muted organic stone/body impact thud on game over.
   */
  playDie() {
    if (!this._canPlay()) {
      return;
    }
    const ctx = this._ctx;
    const now = ctx.currentTime;

    // Deep muted sub-thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.36, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    osc.connect(gain);
    gain.connect(this._masterGain);
    osc.start(now);
    osc.stop(now + 0.36);

    // Muffled stone impact rustle
    this._triggerNoiseBurst({
      startTime: now,
      duration: 0.16,
      filterType: 'lowpass',
      frequency: 420,
      q: 0.9,
      peakGain: 0.22,
      attack: 0.005,
      usePink: true,
    });
  }

  /**
   * Very gentle grass/stone slither whisper modulated by movement speed.
   * @param {number} speedNorm Normalized speed in 0..1
   * @param {boolean} isPlaying
   */
  updateSlither(speedNorm, isPlaying) {
    if (!this._ctx || !this._slitherGain || !this._slitherFilter) {
      return;
    }
    const now = this._ctx.currentTime;
    if (!isPlaying || this._muted || this._ctx.state !== 'running') {
      this._slitherGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const clamped = Math.max(0, Math.min(1, Number.isFinite(speedNorm) ? speedNorm : 0));
    const targetGain = 0.009 + clamped * 0.014;
    const targetFreq = 340 + clamped * 380;

    this._slitherGain.gain.setTargetAtTime(targetGain, now, 0.12);
    this._slitherFilter.frequency.setTargetAtTime(targetFreq, now, 0.12);
  }

  dispose() {
    if (this._slitherSource) {
      try {
        this._slitherSource.stop();
        this._slitherSource.disconnect();
      } catch {
        // Ignore already-stopped source.
      }
      this._slitherSource = null;
    }
    if (this._ctx) {
      this._ctx.close().catch(() => {});
      this._ctx = null;
    }
    this._masterGain = null;
    this._slitherFilter = null;
    this._slitherGain = null;
    this._initialized = false;
  }

  _canPlay() {
    if (this._muted) {
      return false;
    }
    if (!this._ctx) {
      this.init();
    }
    if (!this._ctx || !this._masterGain) {
      return false;
    }
    if (this._ctx.state === 'suspended') {
      this._ctx.resume().catch(() => {});
    }
    return true;
  }

  _createNoiseBuffer(durationSec, pink) {
    const sampleRate = this._ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = this._ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    if (!pink) {
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    // Paul Kellet pink-noise approximation for warm organic rustle/crunch
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.14;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  _setupSlitherLoop() {
    if (!this._ctx || !this._pinkNoiseBuffer || !this._masterGain) {
      return;
    }
    const source = this._ctx.createBufferSource();
    source.buffer = this._pinkNoiseBuffer;
    source.loop = true;

    const filter = this._ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 1.6;

    const gain = this._ctx.createGain();
    gain.gain.value = 0;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this._masterGain);
    source.start();

    this._slitherSource = source;
    this._slitherFilter = filter;
    this._slitherGain = gain;
  }

  _triggerNoiseBurst({
    startTime,
    duration,
    filterType,
    frequency,
    q,
    peakGain,
    attack,
    usePink,
  }) {
    const ctx = this._ctx;
    const buffer = usePink ? this._pinkNoiseBuffer : this._noiseBuffer;
    if (!buffer) {
      return;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(frequency, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this._masterGain);

    const offset = Math.random() * Math.max(0.01, buffer.duration - duration - 0.05);
    src.start(startTime, offset, duration + 0.02);
  }

  _triggerTone({ startTime, duration, type, freqStart, freqEnd, peakGain, attack }) {
    const ctx = this._ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, startTime + duration);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this._masterGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}

const CAMERA_LABELS = {
  cinematic: 'Cinematic',
  overhead: 'Overhead',
  follow: 'Follow',
};

const DEATH_REASON_TEXT = {
  wall: 'Struck the Stone Wall',
  self: 'Tangled With Own Body',
};

export class UIController {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;

    this.el = {
      hud: document.getElementById('hud'),
      pillScore: document.getElementById('pill-score'),
      hudScore: document.getElementById('hud-score'),
      hudBest: document.getElementById('hud-best'),
      hudLength: document.getElementById('hud-length'),
      hudSpeed: document.getElementById('hud-speed'),
      hudBonus: document.getElementById('hud-bonus'),
      hudBonusFill: document.getElementById('hud-bonus-fill'),
      hudCameraLabel: document.getElementById('hud-camera-label'),

      btnCamera: document.getElementById('btn-camera'),
      btnSound: document.getElementById('btn-sound'),
      btnPause: document.getElementById('btn-pause'),
      iconSoundOn: document.querySelector('.icon-sound-on'),
      iconSoundOff: document.querySelector('.icon-sound-off'),
      iconPause: document.querySelector('.icon-pause'),
      iconPlay: document.querySelector('.icon-play'),

      toast: document.getElementById('toast'),

      overlayMenu: document.getElementById('overlay-menu'),
      menuBest: document.getElementById('menu-best'),
      difficultyPills: document.querySelectorAll('#difficulty-pills .pill-btn'),
      btnPlay: document.getElementById('btn-play'),

      overlayPause: document.getElementById('overlay-pause'),
      btnResume: document.getElementById('btn-resume'),
      btnPauseRestart: document.getElementById('btn-pause-restart'),
      btnPauseMenu: document.getElementById('btn-pause-menu'),

      overlayGameover: document.getElementById('overlay-gameover'),
      gameoverReason: document.getElementById('gameover-reason'),
      gameoverNewBest: document.getElementById('gameover-newbest'),
      gameoverScore: document.getElementById('gameover-score'),
      gameoverBest: document.getElementById('gameover-best'),
      gameoverLength: document.getElementById('gameover-length'),
      gameoverApples: document.getElementById('gameover-apples'),
      btnRestart: document.getElementById('btn-restart'),
      btnGameoverMenu: document.getElementById('btn-gameover-menu'),

      touchControls: document.getElementById('touch-controls'),
      dpadButtons: document.querySelectorAll('#touch-controls .dpad-btn'),
      canvasContainer: document.getElementById('canvas-container'),
    };

    this._cache = {
      status: null,
      score: null,
      bestScore: null,
      length: null,
      speedStr: null,
      bonusActive: false,
      difficulty: null,
    };

    this._toastTimer = null;
    this._popTimer = null;
    this._touchStart = null;
    this._cleanups = [];

    this._bindEvents();
  }

  _on(target, event, handler, options) {
    if (!target) return;
    target.addEventListener(event, handler, options);
    this._cleanups.push(() => target.removeEventListener(event, handler, options));
  }

  _bindEvents() {
    this._on(this.el.btnPlay, 'click', () => {
      this.callbacks.onPlay?.();
    });

    this._on(this.el.btnResume, 'click', () => {
      this.callbacks.onTogglePause?.();
    });

    this._on(this.el.btnPauseRestart, 'click', () => {
      this.callbacks.onRestart?.();
    });

    this._on(this.el.btnPauseMenu, 'click', () => {
      this.callbacks.onMenu?.();
    });

    this._on(this.el.btnRestart, 'click', () => {
      this.callbacks.onRestart?.();
    });

    this._on(this.el.btnGameoverMenu, 'click', () => {
      this.callbacks.onMenu?.();
    });

    this._on(this.el.btnCamera, 'click', () => {
      this.el.btnCamera.blur();
      this.callbacks.onCycleCamera?.();
    });

    this._on(this.el.btnSound, 'click', () => {
      this.el.btnSound.blur();
      this.callbacks.onToggleMute?.();
    });

    this._on(this.el.btnPause, 'click', () => {
      this.el.btnPause.blur();
      this.callbacks.onTogglePause?.();
    });

    this.el.difficultyPills.forEach((btn) => {
      this._on(btn, 'click', () => {
        btn.blur();
        const diff = btn.dataset.difficulty;
        if (diff) {
          this.callbacks.onDifficultyChange?.(diff);
        }
      });
    });

    // Touch D-pad buttons
    this.el.dpadButtons.forEach((btn) => {
      const handleDir = (ev) => {
        ev.preventDefault();
        const dir = btn.dataset.dir;
        if (dir) this.callbacks.onDirection?.(dir);
      };
      this._on(btn, 'pointerdown', handleDir);
    });

    // Swipe gestures on canvas for mobile/tablet play
    this._on(
      this.el.canvasContainer,
      'touchstart',
      (ev) => {
        if (ev.touches.length !== 1) return;
        const t = ev.touches[0];
        this._touchStart = { x: t.clientX, y: t.clientY };
      },
      { passive: true }
    );

    this._on(
      this.el.canvasContainer,
      'touchend',
      (ev) => {
        if (!this._touchStart || ev.changedTouches.length === 0) return;
        const t = ev.changedTouches[0];
        const dx = t.clientX - this._touchStart.x;
        const dy = t.clientY - this._touchStart.y;
        this._touchStart = null;

        const minSwipe = 24;
        if (Math.abs(dx) < minSwipe && Math.abs(dy) < minSwipe) return;

        if (Math.abs(dx) > Math.abs(dy)) {
          this.callbacks.onDirection?.(dx > 0 ? 'RIGHT' : 'LEFT');
        } else {
          this.callbacks.onDirection?.(dy > 0 ? 'DOWN' : 'UP');
        }
      },
      { passive: true }
    );
  }

  update(snapshot) {
    if (!snapshot) return;

    const { status, score, bestScore, length, speedMultiplier, bonusFood, difficulty } = snapshot;

    if (this._cache.status !== status) {
      this._cache.status = status;
      this._applyStatusVisibility(status);
    }

    if (this._cache.difficulty !== difficulty && difficulty) {
      this._cache.difficulty = difficulty;
      this.setDifficulty(difficulty, bestScore);
    }

    if (this._cache.score !== score) {
      this._cache.score = score;
      if (this.el.hudScore) this.el.hudScore.textContent = String(score);
    }

    if (this._cache.bestScore !== bestScore) {
      this._cache.bestScore = bestScore;
      if (this.el.hudBest) this.el.hudBest.textContent = String(bestScore);
      if (this.el.menuBest) this.el.menuBest.textContent = String(bestScore);
    }

    if (this._cache.length !== length) {
      this._cache.length = length;
      if (this.el.hudLength) this.el.hudLength.textContent = String(length);
    }

    const speedStr = `${(speedMultiplier ?? 1).toFixed(1)}×`;
    if (this._cache.speedStr !== speedStr) {
      this._cache.speedStr = speedStr;
      if (this.el.hudSpeed) this.el.hudSpeed.textContent = speedStr;
    }

    const bonusActive = Boolean(bonusFood) && (status === 'playing' || status === 'paused');
    if (bonusActive !== this._cache.bonusActive) {
      this._cache.bonusActive = bonusActive;
      this.el.hudBonus?.classList.toggle('is-hidden', !bonusActive);
    }
    if (bonusActive && this.el.hudBonusFill) {
      const ratio = Math.max(0, Math.min(1, bonusFood.remainingRatio ?? 0));
      this.el.hudBonusFill.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }
  }

  _applyStatusVisibility(status) {
    const showHud = status === 'playing' || status === 'paused' || status === 'gameover';
    this.el.hud?.classList.toggle('is-hidden', !showHud);
    this.el.overlayMenu?.classList.toggle('is-hidden', status !== 'menu');
    this.el.overlayPause?.classList.toggle('is-hidden', status !== 'paused');
    this.el.overlayGameover?.classList.toggle('is-hidden', status !== 'gameover');
    this.el.touchControls?.classList.toggle('is-hidden', status !== 'playing');

    const isPaused = status === 'paused';
    this.el.iconPause?.classList.toggle('is-hidden', isPaused);
    this.el.iconPlay?.classList.toggle('is-hidden', !isPaused);
  }

  setDifficulty(difficulty, bestScore) {
    this.el.difficultyPills.forEach((btn) => {
      const active = btn.dataset.difficulty === difficulty;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
    if (typeof bestScore === 'number' && this.el.menuBest) {
      this.el.menuBest.textContent = String(bestScore);
    }
  }

  setCameraMode(mode) {
    const label = CAMERA_LABELS[mode] || mode;
    if (this.el.hudCameraLabel) {
      this.el.hudCameraLabel.textContent = label;
    }
  }

  setMuted(muted) {
    this.el.btnSound?.setAttribute('aria-pressed', muted ? 'true' : 'false');
    this.el.iconSoundOn?.classList.toggle('is-hidden', muted);
    this.el.iconSoundOff?.classList.toggle('is-hidden', !muted);
  }

  triggerScorePop(isBonus = false) {
    const pill = this.el.pillScore;
    if (!pill) return;

    pill.classList.remove('is-popping', 'is-popping-bonus');
    // Force reflow so rapid consecutive eats replay the animation crisply
    void pill.offsetWidth;
    pill.classList.add(isBonus ? 'is-popping-bonus' : 'is-popping');

    if (this._popTimer) clearTimeout(this._popTimer);
    this._popTimer = setTimeout(() => {
      pill.classList.remove('is-popping', 'is-popping-bonus');
    }, 460);
  }

  showGameOver({ reason, score, bestScore, length, applesEaten, isNewBest }) {
    if (this.el.gameoverReason) {
      this.el.gameoverReason.textContent = DEATH_REASON_TEXT[reason] || 'Run Ended';
    }
    if (this.el.gameoverNewBest) {
      this.el.gameoverNewBest.classList.toggle('is-hidden', !isNewBest);
    }
    if (this.el.gameoverScore) this.el.gameoverScore.textContent = String(score ?? 0);
    if (this.el.gameoverBest) this.el.gameoverBest.textContent = String(bestScore ?? 0);
    if (this.el.gameoverLength) this.el.gameoverLength.textContent = String(length ?? 0);
    if (this.el.gameoverApples) this.el.gameoverApples.textContent = String(applesEaten ?? 0);
  }

  showToast(message, variant = 'default') {
    const el = this.el.toast;
    if (!el) return;

    el.textContent = message;
    el.classList.toggle('toast--gold', variant === 'gold');
    el.classList.add('is-visible');

    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      el.classList.remove('is-visible');
    }, 1650);
  }

  dispose() {
    if (this._toastTimer) clearTimeout(this._toastTimer);
    if (this._popTimer) clearTimeout(this._popTimer);
    this._cleanups.forEach((fn) => fn());
    this._cleanups = [];
  }
}

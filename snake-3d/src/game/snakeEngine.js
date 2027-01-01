import {
  GRID_SIZE,
  DIRS,
  DIFFICULTIES,
  POINTS,
  BONUS_DURATION_MS,
  BONUS_EVERY_APPLES,
  gridToWorld,
} from './constants.js';

const BEST_SCORE_STORAGE_KEY = 'serpentis_snake3d_best_score';
const MAX_QUEUED_TURNS = 2;

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
  };
}

function resolveStorage(customStorage) {
  if (
    customStorage &&
    typeof customStorage.getItem === 'function' &&
    typeof customStorage.setItem === 'function'
  ) {
    return customStorage;
  }

  try {
    if (typeof localStorage !== 'undefined' && localStorage !== null) {
      const probeKey = '__snake3d_probe__';
      localStorage.setItem(probeKey, '1');
      localStorage.removeItem(probeKey);
      return localStorage;
    }
  } catch {
    // Fall back to in-memory storage if localStorage is restricted or unavailable.
  }

  return createMemoryStorage();
}

function cloneSegments(segments) {
  return segments.map((seg) => ({ x: seg.x, z: seg.z }));
}

function createInitialSegments() {
  // Length 4 centered on the 20x20 grid (x: 8..11 spans -1.5..+1.5 in world space), facing RIGHT.
  const centerZ = Math.floor(GRID_SIZE / 2);
  const headX = Math.floor(GRID_SIZE / 2) + 1;
  return [
    { x: headX, z: centerZ },
    { x: headX - 1, z: centerZ },
    { x: headX - 2, z: centerZ },
    { x: headX - 3, z: centerZ },
  ];
}

function isOppositeDirection(a, b) {
  return a.x + b.x === 0 && a.z + b.z === 0;
}

export class SnakeEngine {
  /**
   * @param {object} [options]
   * @param {'classic'|'zen'|'viper'} [options.difficulty='classic']
   * @param {object} [options.callbacks={}]
   * @param {Storage|null} [options.storage=null]
   * @param {() => number} [options.rng=Math.random]
   */
  constructor({ difficulty = 'classic', callbacks = {}, storage = null, rng = Math.random } = {}) {
    this._callbacks = callbacks || {};
    this._storage = resolveStorage(storage);
    this._rng = typeof rng === 'function' ? rng : Math.random;

    this.difficulty = DIFFICULTIES[difficulty] ? difficulty : 'classic';
    this.status = 'menu';

    this.bestScore = this._loadBestScore();
    this._isNewBest = false;

    this.segments = [];
    this.prevSegments = [];
    this.direction = DIRS.RIGHT;
    this._dirQueue = [];

    this.food = null;
    this._bonus = null;

    this.score = 0;
    this.applesEaten = 0;
    this._growthCount = 0;
    this._accumulator = 0;
    this.deathReason = null;

    this._resetBoardState();
  }

  get length() {
    return this.segments.length;
  }

  get tickMs() {
    const cfg = DIFFICULTIES[this.difficulty] || DIFFICULTIES.classic;
    return Math.max(cfg.minTickMs, cfg.baseTickMs - this._growthCount * cfg.speedStepMs);
  }

  get speedMultiplier() {
    const cfg = DIFFICULTIES[this.difficulty] || DIFFICULTIES.classic;
    return cfg.baseTickMs / this.tickMs;
  }

  get tickAlpha() {
    if (this.status === 'menu') {
      return 0;
    }
    const duration = this.tickMs;
    if (duration <= 0) {
      return 0;
    }
    return Math.max(0, Math.min(1, this._accumulator / duration));
  }

  get bonusFood() {
    if (!this._bonus) {
      return null;
    }
    const ratio = Math.max(0, Math.min(1, this._bonus.remainingMs / BONUS_DURATION_MS));
    return {
      x: this._bonus.x,
      z: this._bonus.z,
      type: 'bonus',
      remainingRatio: ratio,
    };
  }

  /**
   * Start (or restart) a new run.
   * @param {'classic'|'zen'|'viper'} [difficulty]
   */
  start(difficulty) {
    if (difficulty && DIFFICULTIES[difficulty]) {
      this.difficulty = difficulty;
    }
    this._resetBoardState();
    this._setStatus('playing');
  }

  resetToMenu() {
    this._resetBoardState();
    this._setStatus('menu');
  }

  togglePause() {
    if (this.status === 'playing') {
      this.setPaused(true);
    } else if (this.status === 'paused') {
      this.setPaused(false);
    }
  }

  setPaused(paused) {
    if (paused && this.status === 'playing') {
      this._setStatus('paused');
    } else if (!paused && this.status === 'paused') {
      this._setStatus('playing');
    }
  }

  setDifficulty(diff) {
    if (!DIFFICULTIES[diff]) {
      return false;
    }
    this.difficulty = diff;
    return true;
  }

  /**
   * Queue a cardinal direction turn (max 2 buffered turns).
   * Rejects 180-degree reversals and duplicates relative to the last queued or active direction.
   * @param {string|{ name: string }} dirName
   * @returns {boolean} True if queued.
   */
  queueDirection(dirName) {
    if (this.status !== 'playing') {
      return false;
    }
    if (this._dirQueue.length >= MAX_QUEUED_TURNS) {
      return false;
    }

    const rawKey = typeof dirName === 'string' ? dirName : dirName?.name;
    if (!rawKey) {
      return false;
    }
    const nextDir = DIRS[String(rawKey).toUpperCase()];
    if (!nextDir) {
      return false;
    }

    const refDir =
      this._dirQueue.length > 0 ? this._dirQueue[this._dirQueue.length - 1] : this.direction;

    if (nextDir.name === refDir.name || isOppositeDirection(nextDir, refDir)) {
      return false;
    }

    this._dirQueue.push(nextDir);
    return true;
  }

  /**
   * Advance the simulation by dtMs milliseconds.
   * @param {number} dtMs
   */
  update(dtMs) {
    if (this.status !== 'playing' || !Number.isFinite(dtMs) || dtMs <= 0) {
      return;
    }

    let remaining = dtMs;
    while (remaining > 0 && this.status === 'playing') {
      const currentTickMs = this.tickMs;
      const toNextTick = currentTickMs - this._accumulator;

      if (remaining < toNextTick) {
        this._accumulator += remaining;
        this._advanceBonusTimer(remaining);
        remaining = 0;
      } else {
        remaining -= toNextTick;
        this._advanceBonusTimer(toNextTick);
        this._accumulator = 0;
        this._stepTick();
      }
    }
  }

  /**
   * Returns world-space { x, z } points smoothly interpolating prevSegments -> segments
   * using tickAlpha, always matching segments.length with smooth growth on eat ticks.
   * @returns {Array<{ x: number, z: number }>}
   */
  getInterpolatedPoints() {
    const curr = this.segments;
    const prev = this.prevSegments;
    const alpha = this.tickAlpha;
    const count = curr.length;
    const points = new Array(count);

    for (let i = 0; i < count; i++) {
      const target = curr[i];
      const source =
        prev.length > 0 ? prev[Math.min(i, prev.length - 1)] : target;

      const gx = source.x + (target.x - source.x) * alpha;
      const gz = source.z + (target.z - source.z) * alpha;
      points[i] = gridToWorld(gx, gz);
    }

    return points;
  }

  getSnapshot() {
    const cfg = DIFFICULTIES[this.difficulty] || DIFFICULTIES.classic;
    return {
      status: this.status,
      difficulty: this.difficulty,
      difficultyLabel: cfg.label,
      score: this.score,
      bestScore: this.bestScore,
      isNewBest: this._isNewBest,
      applesEaten: this.applesEaten,
      length: this.length,
      tickMs: this.tickMs,
      speedMultiplier: this.speedMultiplier,
      tickAlpha: this.tickAlpha,
      direction: this.direction.name,
      deathReason: this.deathReason,
      food: this.food ? { ...this.food } : null,
      bonusFood: this.bonusFood,
      segments: cloneSegments(this.segments),
    };
  }

  _resetBoardState() {
    this.segments = createInitialSegments();
    this.prevSegments = cloneSegments(this.segments);
    this.direction = DIRS.RIGHT;
    this._dirQueue = [];

    this.score = 0;
    this.applesEaten = 0;
    this._growthCount = 0;
    this._accumulator = 0;
    this.deathReason = null;
    this._isNewBest = false;
    this._bonus = null;
    this.food = null;

    this._spawnFood();
  }

  _setStatus(nextStatus) {
    if (this.status === nextStatus) {
      return;
    }
    this.status = nextStatus;
    this._callbacks.onStateChange?.({ status: this.status });
  }

  _advanceBonusTimer(elapsedMs) {
    if (!this._bonus || elapsedMs <= 0) {
      return;
    }
    this._bonus.remainingMs -= elapsedMs;
    if (this._bonus.remainingMs <= 0) {
      this._bonus = null;
      this._callbacks.onBonusExpire?.();
    }
  }

  _stepTick() {
    if (this._dirQueue.length > 0) {
      const nextDir = this._dirQueue.shift();
      if (nextDir && nextDir.name !== this.direction.name) {
        this.direction = nextDir;
        this._callbacks.onTurn?.({ dir: this.direction });
      }
    }

    const head = this.segments[0];
    const nextHead = {
      x: head.x + this.direction.x,
      z: head.z + this.direction.z,
    };

    // Wall collision check
    if (
      nextHead.x < 0 ||
      nextHead.x >= GRID_SIZE ||
      nextHead.z < 0 ||
      nextHead.z >= GRID_SIZE
    ) {
      this._die('wall');
      return;
    }

    const eatingApple =
      this.food !== null &&
      nextHead.x === this.food.x &&
      nextHead.z === this.food.z;

    const eatingBonus =
      this._bonus !== null &&
      nextHead.x === this._bonus.x &&
      nextHead.z === this._bonus.z;

    const willGrow = eatingApple || eatingBonus;

    // Self-collision check with tail-vacancy rule:
    // On a non-growing tick, the tail vacates its cell simultaneously, so entering it is valid.
    const bodyCheckLimit = willGrow ? this.segments.length : this.segments.length - 1;
    for (let i = 0; i < bodyCheckLimit; i++) {
      if (this.segments[i].x === nextHead.x && this.segments[i].z === nextHead.z) {
        this._die('self');
        return;
      }
    }

    // Advance snake body
    this.prevSegments = cloneSegments(this.segments);
    const nextSegments = [nextHead, ...cloneSegments(this.segments)];
    if (!willGrow) {
      nextSegments.pop();
    }
    this.segments = nextSegments;

    if (eatingApple) {
      const eatenFood = { ...this.food };
      this.score += POINTS.apple;
      this.applesEaten += 1;
      this._growthCount += 1;
      this._updateBestScore();

      this._spawnFood();

      this._callbacks.onEat?.({
        food: eatenFood,
        score: this.score,
        length: this.segments.length,
        grew: true,
        isBonus: false,
      });

      if (this.applesEaten % BONUS_EVERY_APPLES === 0 && this._bonus === null) {
        const spawned = this._spawnBonusFood();
        if (spawned) {
          this._callbacks.onBonusSpawn?.({ bonus: this.bonusFood });
        }
      }
    } else if (eatingBonus) {
      const eatenFood = {
        x: this._bonus.x,
        z: this._bonus.z,
        type: 'bonus',
      };
      this._bonus = null;
      this.score += POINTS.bonus;
      this._growthCount += 1;
      this._updateBestScore();

      this._callbacks.onEat?.({
        food: eatenFood,
        score: this.score,
        length: this.segments.length,
        grew: true,
        isBonus: true,
      });
    }
  }

  _die(reason) {
    this.prevSegments = cloneSegments(this.segments);
    this._accumulator = 0;
    this.deathReason = reason;
    this._dirQueue = [];
    this._updateBestScore();
    this._setStatus('gameover');
    this._callbacks.onDie?.({
      reason,
      score: this.score,
      bestScore: this.bestScore,
      length: this.segments.length,
      applesEaten: this.applesEaten,
      isNewBest: this._isNewBest,
    });
  }

  _collectFreeCells(excludeCells = []) {
    const occupied = new Set();
    for (let i = 0; i < this.segments.length; i++) {
      const seg = this.segments[i];
      occupied.add(seg.z * GRID_SIZE + seg.x);
    }
    for (let i = 0; i < excludeCells.length; i++) {
      const cell = excludeCells[i];
      if (cell) {
        occupied.add(cell.z * GRID_SIZE + cell.x);
      }
    }

    const free = [];
    for (let z = 0; z < GRID_SIZE; z++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        if (!occupied.has(z * GRID_SIZE + x)) {
          free.push({ x, z });
        }
      }
    }
    return free;
  }

  _pickRandomFreeCell(excludeCells = []) {
    const free = this._collectFreeCells(excludeCells);
    if (free.length === 0) {
      return null;
    }
    const r = Math.max(0, Math.min(0.999999999, this._rng()));
    const idx = Math.floor(r * free.length);
    return free[idx];
  }

  _spawnFood() {
    const cell = this._pickRandomFreeCell([this._bonus]);
    this.food = cell ? { x: cell.x, z: cell.z, type: 'apple' } : null;
    return this.food;
  }

  _spawnBonusFood() {
    const cell = this._pickRandomFreeCell([this.food]);
    if (!cell) {
      this._bonus = null;
      return null;
    }
    this._bonus = {
      x: cell.x,
      z: cell.z,
      type: 'bonus',
      remainingMs: BONUS_DURATION_MS,
    };
    return this._bonus;
  }

  _loadBestScore() {
    try {
      const raw = this._storage.getItem(BEST_SCORE_STORAGE_KEY);
      const parsed = raw !== null ? Number.parseInt(raw, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  _updateBestScore() {
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this._isNewBest = true;
      try {
        this._storage.setItem(BEST_SCORE_STORAGE_KEY, String(this.bestScore));
      } catch {
        // Ignore storage write errors (e.g. quota exceeded).
      }
    }
  }
}

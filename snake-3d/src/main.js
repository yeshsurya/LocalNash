import * as THREE from 'three';
import { CAMERA_MODES, DIFFICULTIES, gridToWorld } from './game/constants.js';
import { SnakeEngine } from './game/snakeEngine.js';
import { SoundEngine } from './game/audio.js';
import { createTextureLibrary } from './render/textures.js';
import { createEnvironment } from './render/environment.js';
import { createArena } from './render/arena.js';
import { PhotorealisticSnake } from './render/snakeMesh.js';
import { FoodVisuals } from './render/foodMesh.js';
import { CameraAndPostFX } from './render/postfx.js';
import { UIController } from './ui.js';

const CLOCKWISE_DIRS = ['UP', 'RIGHT', 'DOWN', 'LEFT'];

const CAMERA_TOAST_NAMES = {
  cinematic: 'Cinematic Courtyard',
  overhead: 'Classic Overhead',
  follow: 'Viper Chase',
};

function mapFollowRelativeDirection(inputDir, currentHeadingName) {
  const idx = CLOCKWISE_DIRS.indexOf(currentHeadingName);
  if (idx === -1) return inputDir;

  if (inputDir === 'LEFT') {
    return CLOCKWISE_DIRS[(idx + 3) % 4];
  }
  if (inputDir === 'RIGHT') {
    return CLOCKWISE_DIRS[(idx + 1) % 4];
  }
  // In chase-cam, UP means keep going forward and DOWN is ignored (180° reversal).
  return null;
}

function initGame() {
  const container = document.getElementById('canvas-container');
  if (!container) {
    throw new Error('Missing #canvas-container element');
  }

  // Three.js core setup
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    42,
    window.innerWidth / window.innerHeight,
    0.1,
    140
  );

  // Procedural textures, sunlit courtyard lighting, arena, snake, food, camera & post-FX
  const textures = createTextureLibrary(renderer);
  const environment = createEnvironment(scene, renderer);
  const arena = createArena(scene, textures);
  const snakeMesh = new PhotorealisticSnake(scene, textures);
  const foodVisuals = new FoodVisuals(scene, textures);
  const postfx = new CameraAndPostFX(renderer, scene, camera);
  const sound = new SoundEngine();

  let bestAtRunStart = 0;

  const ui = new UIController({
    onPlay: () => startGame(),
    onRestart: () => startGame(),
    onTogglePause: () => {
      sound.init();
      engine.togglePause();
      ui.update(engine.getSnapshot());
    },
    onMenu: () => {
      sound.init();
      engine.resetToMenu();
      ui.update(engine.getSnapshot());
    },
    onDifficultyChange: (diff) => {
      if (!DIFFICULTIES[diff]) return;
      sound.init();
      engine.setDifficulty(diff);
      const snap = engine.getSnapshot();
      ui.setDifficulty(diff, snap.bestScore);
      ui.update(snap);
    },
    onCycleCamera: () => cycleCameraMode(),
    onToggleMute: () => toggleMute(),
    onDirection: (dirName) => handleDirectionalInput(dirName),
  });

  const engine = new SnakeEngine({
    difficulty: 'classic',
    callbacks: {
      onEat({ food, isBonus }) {
        sound.playEat(isBonus);
        snakeMesh.triggerEatPulse();
        const worldPos = gridToWorld(food.x, food.z);
        foodVisuals.spawnEatBurst(worldPos.x, worldPos.z, isBonus);
        arena.highlightCell(food.x, food.z, 1.0);
        ui.triggerScorePop(isBonus);
        if (isBonus) {
          ui.showToast('+35 Golden Fig!', 'gold');
        }
      },
      onBonusSpawn({ bonus }) {
        sound.playBonusSpawn();
        arena.highlightCell(bonus.x, bonus.z, 0.85);
        ui.showToast('Golden Fig appeared!', 'gold');
      },
      onBonusExpire() {
        // HUD pill disappears automatically on next snapshot update
      },
      onTurn() {
        sound.playTurn();
      },
      onDie({ reason, score, bestScore, length }) {
        sound.playDie();
        snakeMesh.triggerDeathEffect();
        postfx.triggerShake(0.65);
        const isNewBest = score > 0 && score > bestAtRunStart;
        ui.showGameOver({
          reason,
          score,
          bestScore,
          length,
          applesEaten: engine.applesEaten,
          isNewBest,
        });
      },
      onStateChange() {
        ui.update(engine.getSnapshot());
      },
    },
  });

  function startGame(difficultyOverride) {
    sound.init();
    if (difficultyOverride && DIFFICULTIES[difficultyOverride]) {
      engine.setDifficulty(difficultyOverride);
    }
    bestAtRunStart = engine.bestScore;
    engine.start(difficultyOverride);
    ui.update(engine.getSnapshot());
  }

  function setCameraMode(mode, silent = false) {
    if (!CAMERA_MODES.includes(mode)) return;
    postfx.setMode(mode);
    const active = postfx.getMode();
    ui.setCameraMode(active);
    if (!silent) {
      ui.showToast(`Camera: ${CAMERA_TOAST_NAMES[active] || active}`);
    }
  }

  function cycleCameraMode() {
    sound.init();
    postfx.cycleMode();
    const active = postfx.getMode();
    ui.setCameraMode(active);
    ui.showToast(`Camera: ${CAMERA_TOAST_NAMES[active] || active}`);
  }

  function toggleMute() {
    sound.init();
    const nextMuted = !sound.isMuted();
    sound.setMuted(nextMuted);
    ui.setMuted(nextMuted);
    ui.showToast(nextMuted ? 'Audio Muted' : 'Audio Enabled');
  }

  function handleDirectionalInput(dirName) {
    sound.init();
    if (engine.status !== 'playing') return;

    if (postfx.getMode() === 'follow') {
      const currentHeading = engine.direction?.name || 'RIGHT';
      const mapped = mapFollowRelativeDirection(dirName, currentHeading);
      if (mapped) {
        engine.queueDirection(mapped);
      }
      return;
    }

    engine.queueDirection(dirName);
  }

  // Keyboard controls
  function onKeyDown(ev) {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;

    const code = ev.code;

    // Prevent browser scroll on navigation keys
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      ev.preventDefault();
    }

    if (ev.repeat) return;

    switch (code) {
      case 'ArrowUp':
      case 'KeyW':
        handleDirectionalInput('UP');
        break;
      case 'ArrowDown':
      case 'KeyS':
        handleDirectionalInput('DOWN');
        break;
      case 'ArrowLeft':
      case 'KeyA':
        handleDirectionalInput('LEFT');
        break;
      case 'ArrowRight':
      case 'KeyD':
        handleDirectionalInput('RIGHT');
        break;
      case 'Space':
        if (engine.status === 'menu') {
          startGame();
        } else if (engine.status === 'gameover') {
          startGame();
        } else {
          sound.init();
          engine.togglePause();
          ui.update(engine.getSnapshot());
        }
        break;
      case 'Enter':
        if (engine.status === 'menu' || engine.status === 'gameover') {
          startGame();
        } else if (engine.status === 'paused') {
          sound.init();
          engine.togglePause();
          ui.update(engine.getSnapshot());
        }
        break;
      case 'KeyP':
      case 'Escape':
        if (engine.status === 'playing' || engine.status === 'paused') {
          sound.init();
          engine.togglePause();
          ui.update(engine.getSnapshot());
        }
        break;
      case 'KeyR':
        if (engine.status !== 'menu') {
          startGame();
        }
        break;
      case 'KeyC':
        cycleCameraMode();
        break;
      case 'KeyM':
        toggleMute();
        break;
      default:
        break;
    }
  }

  function onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    postfx.resize(w, h);
  }

  function onVisibilityChange() {
    if (document.hidden && engine.status === 'playing') {
      engine.togglePause();
      ui.update(engine.getSnapshot());
    }
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisibilityChange);

  // Sync initial UI state
  ui.setCameraMode(postfx.getMode());
  ui.setMuted(sound.isMuted());
  ui.update(engine.getSnapshot());

  // Expose debug / verification handle
  window.__SNAKE_GAME__ = {
    engine,
    postfx,
    scene,
    camera,
    renderer,
    arena,
    snakeMesh,
    foodVisuals,
    sound,
    startGame: (diff) => startGame(diff),
    setCameraMode: (mode) => setCameraMode(mode, true),
    getSnapshot: () => engine.getSnapshot(),
  };

  // Main render & simulation loop
  let lastTime = performance.now();
  let elapsedSec = 0;

  function animate(now) {
    requestAnimationFrame(animate);

    const dtSec = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    elapsedSec += dtSec;

    engine.update(dtSec * 1000);

    environment.update(elapsedSec, dtSec);
    arena.update(elapsedSec);
    snakeMesh.update(engine, elapsedSec, dtSec);
    foodVisuals.update(engine, elapsedSec, dtSec);
    postfx.update(engine, snakeMesh, elapsedSec, dtSec);

    const isPlaying = engine.status === 'playing';
    const speedNorm = Math.max(0, Math.min(1, ((engine.speedMultiplier ?? 1) - 1) / 1.5 + 0.35));
    sound.updateSlither(speedNorm, isPlaying);

    ui.update(engine.getSnapshot());
    postfx.render();
  }

  requestAnimationFrame(animate);

  // Clean up GPU resources if page unloads
  window.addEventListener('beforeunload', () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    ui.dispose();
    sound.dispose();
    postfx.dispose();
    foodVisuals.dispose();
    snakeMesh.dispose();
    arena.dispose();
    environment.dispose();
    textures.dispose();
    renderer.dispose();
  });
}

initGame();

import * as THREE from 'three';
import { BIOMES, getBiomeIndex } from './biomes.js';
import { updateWorldCurve } from './curve.js';
import { TrackManager, hashString } from './track.js';
import { RunnerController } from './runner.js';
import { RunnerAudio } from './audio.js';

// Persistence
const STORAGE_KEY = 'railbreak_stats_v1';
function loadStats() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { bestScore: 0, bestDist: 0, totalCoins: 0 };
  } catch {
    return { bestScore: 0, bestDist: 0, totalCoins: 0 };
  }
}
function saveStats(stats) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage quota
  }
}

const todayStr = new Date().toISOString().slice(0, 10);
document.getElementById('daily-seed-label').textContent = `Seed: ${todayStr} · Same track for all`;

// Three.js Renderer, Scene & Lighting
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.background = BIOMES[0].sky.clone();
scene.fog = new THREE.FogExp2(BIOMES[0].fog.getHex(), 0.0085);

const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 260);
camera.position.set(0, 4.8, 7.8);
camera.lookAt(0, 1.8, -14);

const hemiLight = new THREE.HemisphereLight(BIOMES[0].hemiSky.getHex(), BIOMES[0].hemiGround.getHex(), 1.1);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(BIOMES[0].sun.getHex(), 1.85);
sunLight.position.set(16, 28, 12);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 1024;
sunLight.shadow.mapSize.height = 1024;
sunLight.shadow.camera.left = -18;
sunLight.shadow.camera.right = 18;
sunLight.shadow.camera.top = 18;
sunLight.shadow.camera.bottom = -18;
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 75;
scene.add(sunLight);

const audio = new RunnerAudio();
const track = new TrackManager(scene);
const runner = new RunnerController(scene, audio);

// DOM Elements
const overlayMenu = document.getElementById('overlay-menu');
const overlayPause = document.getElementById('overlay-pause');
const overlayGameOver = document.getElementById('overlay-gameover');
const hudEl = document.getElementById('hud');
const speedVignette = document.getElementById('speed-vignette');
const alertVignette = document.getElementById('alert-vignette');
const biomeBanner = document.getElementById('biome-banner');
const styleToast = document.getElementById('style-toast');
const boardPill = document.getElementById('board-pill');
const boardPct = document.getElementById('board-pct');
const boardFill = document.getElementById('board-fill');
const powerupStack = document.getElementById('powerup-stack');
const multBadge = document.getElementById('mult-badge');
const scoreVal = document.getElementById('score-val');
const coinsVal = document.getElementById('coins-val');
const distVal = document.getElementById('dist-val');
const speedVal = document.getElementById('speed-val');

const savedStats = loadStats();
function syncMenuStats() {
  document.getElementById('menu-best-score').textContent = Math.floor(savedStats.bestScore).toLocaleString();
  document.getElementById('menu-best-dist').textContent = `${Math.floor(savedStats.bestDist)}m`;
  document.getElementById('menu-total-coins').textContent = savedStats.totalCoins.toLocaleString();
}
syncMenuStats();

// Game State
const state = {
  screen: 'menu', // 'menu' | 'playing' | 'paused' | 'gameover'
  mode: 'endless', // 'endless' | 'daily'
  elapsed: 0,
  distance: 0,
  score: 0,
  coins: 0,
  styleCount: 0,
  baseMult: 1,
  speed: 23,
  biomeIndex: 0,
  toastTimer: 0,
  alertFlash: 0,
  camShake: 0,
  hitstopTimer: 0,
  jetpackCoinTimer: 0,
};

// Initial showcase track behind title screen
track.reset(null);

function showToast(text) {
  styleToast.textContent = text;
  styleToast.classList.add('show');
  state.toastTimer = 1.65;
}

function startRun() {
  audio.init();
  const seed = state.mode === 'daily' ? hashString(`RAILBREAK-${todayStr}`) : null;

  state.distance = 0;
  state.score = 0;
  state.coins = 0;
  state.styleCount = 0;
  state.baseMult = 1;
  state.speed = 23;
  state.biomeIndex = 0;
  state.alertFlash = 0;
  state.camShake = 0;
  state.hitstopTimer = 0;
  state.jetpackCoinTimer = 0;

  track.reset(seed);
  runner.reset();

  // Snap lighting immediately to Biome 0
  const b0 = BIOMES[0];
  scene.background.copy(b0.sky);
  scene.fog.color.copy(b0.fog);
  sunLight.color.copy(b0.sun);
  hemiLight.color.copy(b0.hemiSky);
  hemiLight.groundColor.copy(b0.hemiGround);
  track.applyBiomeColors(b0, 1);
  biomeBanner.textContent = b0.name;

  state.screen = 'playing';
  overlayMenu.classList.add('hidden');
  overlayPause.classList.add('hidden');
  overlayGameOver.classList.add('hidden');
  hudEl.classList.remove('hidden');

  if (state.mode === 'daily') {
    showToast(`DAILY SEED · ${todayStr}`);
  }
}

function pauseRun() {
  if (state.screen !== 'playing') return;
  state.screen = 'paused';
  overlayPause.classList.remove('hidden');
}

function resumeRun() {
  if (state.screen !== 'paused') return;
  state.screen = 'playing';
  overlayPause.classList.add('hidden');
}

function returnToMenu() {
  state.screen = 'menu';
  hudEl.classList.add('hidden');
  overlayPause.classList.add('hidden');
  overlayGameOver.classList.add('hidden');
  overlayMenu.classList.remove('hidden');
  syncMenuStats();
}

function triggerGameOver(reason) {
  state.screen = 'gameover';
  state.camShake = 0.45;
  state.alertFlash = 1.0;

  const finalScore = Math.floor(state.score);
  const finalDist = Math.floor(state.distance);
  const isNewBest = finalScore > savedStats.bestScore;

  if (isNewBest) savedStats.bestScore = finalScore;
  if (finalDist > savedStats.bestDist) savedStats.bestDist = finalDist;
  savedStats.totalCoins += state.coins;
  saveStats(savedStats);

  document.getElementById('go-kicker').textContent =
    state.mode === 'daily' ? `DAILY SEED · ${todayStr}` : 'RUN TERMINATED';
  document.getElementById('go-title').textContent = reason;
  document.getElementById('go-new-best').classList.toggle('hidden', !isNewBest);
  document.getElementById('go-score').textContent = finalScore.toLocaleString();
  document.getElementById('go-dist').textContent = `${finalDist}m`;
  document.getElementById('go-coins').textContent = state.coins.toLocaleString();
  document.getElementById('go-style').textContent = String(state.styleCount);

  hudEl.classList.add('hidden');
  overlayGameOver.classList.remove('hidden');
}

// Menu & Button Bindings
document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.mode = btn.dataset.mode;
  });
});

document.getElementById('btn-start').addEventListener('click', startRun);
document.getElementById('btn-resume').addEventListener('click', resumeRun);
document.getElementById('btn-restart-pause').addEventListener('click', startRun);
document.getElementById('btn-menu-pause').addEventListener('click', returnToMenu);
document.getElementById('btn-retry').addEventListener('click', startRun);
document.getElementById('btn-go-menu').addEventListener('click', returnToMenu);

// Keyboard Controls (zero-latency direct dispatch)
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;

  if (state.screen === 'gameover' && (e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault();
    startRun();
    return;
  }

  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (state.screen === 'playing') pauseRun();
    else if (state.screen === 'paused') resumeRun();
    return;
  }

  if (e.code === 'KeyM') {
    const on = audio.toggleMusic();
    if (state.screen === 'playing') showToast(on ? 'SYNTHWAVE ON' : 'MUSIC MUTED');
    return;
  }

  if (state.screen !== 'playing') return;

  switch (e.code) {
    case 'ArrowLeft':
    case 'KeyA':
      runner.moveLane(-1);
      break;
    case 'ArrowRight':
    case 'KeyD':
      runner.moveLane(1);
      break;
    case 'ArrowUp':
    case 'KeyW':
    case 'Space':
      e.preventDefault();
      runner.requestJump();
      break;
    case 'ArrowDown':
    case 'KeyS':
      runner.requestRollOrSlam();
      break;
    case 'KeyE':
    case 'ShiftLeft':
    case 'ShiftRight':
      if (runner.activateHoverboard()) {
        showToast('PULSE HOVERBOARD ENGAGED!');
      }
      break;
    default:
      break;
  }
});

// Touch Swipe & Double-Tap Controls for Mobile/Trackpad
let touchStartX = 0;
let touchStartY = 0;
let lastTapTime = 0;

window.addEventListener('touchstart', (e) => {
  if (state.screen !== 'playing' || e.touches.length === 0) return;
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;

  const now = performance.now();
  if (now - lastTapTime < 280) {
    if (runner.activateHoverboard()) showToast('PULSE HOVERBOARD ENGAGED!');
  }
  lastTapTime = now;
}, { passive: true });

window.addEventListener('touchend', (e) => {
  if (state.screen !== 'playing' || e.changedTouches.length === 0) return;
  const dx = e.changedTouches[0].clientX - touchStartX;
  const dy = e.changedTouches[0].clientY - touchStartY;
  if (Math.hypot(dx, dy) < 28) return;

  if (Math.abs(dx) > Math.abs(dy)) {
    runner.moveLane(dx > 0 ? 1 : -1);
  } else if (dy < 0) {
    runner.requestJump();
  } else {
    runner.requestRollOrSlam();
  }
}, { passive: true });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const POWERUP_META = {
  jetpack: { label: 'SKY-GLIDER', max: 7.0 },
  magnet: { label: 'COIN MAGNET', max: 10.0 },
  boots: { label: 'KINETIC BOOTS', max: 10.0 },
  double: { label: '2× OVERDRIVE', max: 12.0 },
};

function updateHUD(dt, activeMult) {
  scoreVal.textContent = String(Math.floor(state.score)).padStart(6, '0');
  multBadge.textContent = `×${activeMult}`;
  coinsVal.textContent = String(state.coins);
  distVal.textContent = `${Math.floor(state.distance)}m`;
  speedVal.textContent = `${Math.round(state.speed * 3.6)} km/h`;

  // Pulse Hoverboard Bar
  if (runner.boardActiveTimer > 0) {
    const pct = Math.round((runner.boardActiveTimer / 12.0) * 100);
    boardPct.textContent = `${runner.boardActiveTimer.toFixed(1)}s`;
    boardFill.style.width = `${pct}%`;
    boardPill.className = 'hud-pill board-pill active-board';
  } else {
    const pct = Math.floor(runner.boardCharge);
    boardPct.textContent = pct >= 100 ? 'READY!' : `${pct}%`;
    boardFill.style.width = `${pct}%`;
    boardPill.className = pct >= 100 ? 'hud-pill board-pill ready' : 'hud-pill board-pill';
  }

  // Active Power-Up Timers
  const chips = [];
  for (const [k, meta] of Object.entries(POWERUP_META)) {
    const rem = runner.powerups[k];
    if (rem > 0) {
      const pct = Math.min(100, (rem / meta.max) * 100);
      chips.push(`
        <div class="pu-chip">
          <div class="pu-head"><span>${meta.label}</span><b>${rem.toFixed(1)}s</b></div>
          <div class="pu-bar"><div class="pu-bar-fill" style="width:${pct}%"></div></div>
        </div>
      `);
    }
  }
  powerupStack.innerHTML = chips.join('');

  if (state.toastTimer > 0) {
    state.toastTimer -= dt;
    if (state.toastTimer <= 0) styleToast.classList.remove('show');
  }

  // Speed & Stumble Vignettes
  const speedNorm = THREE.MathUtils.clamp((state.speed - 25) / 28, 0, 1);
  const boostGlow = runner.boardActiveTimer > 0 || runner.powerups.jetpack > 0 ? 0.45 : 0;
  speedVignette.style.opacity = Math.min(0.95, speedNorm * 0.55 + boostGlow).toFixed(2);

  if (state.alertFlash > 0) {
    state.alertFlash = Math.max(0, state.alertFlash - dt * 2.2);
  }
  const droneWarning = runner.stumbleHeat > 0.5 ? (runner.stumbleHeat - 0.5) * 0.65 : 0;
  alertVignette.style.opacity = Math.min(1, state.alertFlash * 0.85 + droneWarning).toFixed(2);
}

// Main 60 FPS Loop
let lastT = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  state.elapsed += rawDt;

  // Title screen live curved-world flythrough preview
  if (state.screen === 'menu') {
    updateWorldCurve(state.elapsed, state.elapsed * 22);
    track.update(rawDt, 16, state.elapsed, new THREE.Vector3(0, -10, 0), false, () => {}, () => {});
    camera.position.set(Math.sin(state.elapsed * 0.4) * 1.4, 4.9, 8.2);
    camera.lookAt(0, 1.9, -16);
    renderer.render(scene, camera);
    return;
  }

  if (state.screen === 'paused' || state.screen === 'gameover') {
    renderer.render(scene, camera);
    return;
  }

  // Brief kinetic hitstop on hoverboard shield shockwave!
  if (state.hitstopTimer > 0) {
    state.hitstopTimer -= rawDt;
    renderer.render(scene, camera);
    return;
  }

  // 1. Progressive Speed Curve + Boost Modifiers
  const baseSpeed = Math.min(54, 23 + state.distance * 0.0115);
  const boostSpeed =
    runner.powerups.jetpack > 0
      ? 14
      : runner.boardActiveTimer > 0
        ? 5.5
        : 0;
  state.speed = THREE.MathUtils.lerp(state.speed, baseSpeed + boostSpeed, Math.min(1, rawDt * 4));
  state.distance += state.speed * rawDt;

  // Multiplier scales up every 250m (up to 10x base, 20x with Overdrive!)
  state.baseMult = Math.min(10, 1 + Math.floor(state.distance / 250));
  const activeMult = state.baseMult * (runner.powerups.double > 0 ? 2 : 1);
  state.score += state.speed * rawDt * activeMult;

  // 2. Seamless Dynamic Biome Morphing every 450m
  const nextBiome = getBiomeIndex(state.distance);
  if (nextBiome !== state.biomeIndex) {
    state.biomeIndex = nextBiome;
    const bName = BIOMES[nextBiome].name;
    biomeBanner.textContent = bName;
    showToast(`ENTERING ${bName}`);
    audio.playBiomeShift();
  }
  const targetBiome = BIOMES[state.biomeIndex];
  const morphLerp = Math.min(1, rawDt * 1.4);
  scene.background.lerp(targetBiome.sky, morphLerp);
  scene.fog.color.lerp(targetBiome.fog, morphLerp);
  sunLight.color.lerp(targetBiome.sun, morphLerp);
  hemiLight.color.lerp(targetBiome.hemiSky, morphLerp);
  hemiLight.groundColor.lerp(targetBiome.hemiGround, morphLerp);
  track.applyBiomeColors(targetBiome, morphLerp);

  // 3. Curved-World Horizon Bending & Track Treadmill
  updateWorldCurve(state.elapsed, state.distance);

  if (runner.powerups.jetpack > 0) {
    state.jetpackCoinTimer -= rawDt;
    if (state.jetpackCoinTimer <= 0) {
      state.jetpackCoinTimer = 0.9;
      track.spawnJetpackCoins(runner.lane);
    }
  }

  track.update(
    rawDt,
    state.speed,
    state.elapsed,
    runner.pos,
    runner.powerups.magnet > 0,
    (coinPos) => {
      state.coins++;
      state.score += 15 * activeMult;
      runner.addBoardCharge(2.5);
      audio.playCoin();
      runner.spawnSparks(coinPos, 0xffd447, 4);
    },
    (puType) => {
      runner.grantPowerup(puType);
      showToast(`${POWERUP_META[puType].label} ACTIVATED!`);
    }
  );

  // 4. Runner FSM, Parkour Physics & Collisions
  runner.update(rawDt, state.elapsed, state.speed, track, {
    onStyle: (label, pts, isSave = false) => {
      state.score += pts * activeMult;
      if (isSave) state.styleCount++;
      showToast(label);
    },
    onStumble: () => {
      state.alertFlash = 0.85;
      state.camShake = 0.28;
      showToast('DRONE CLOSING IN!');
    },
    onShieldSave: () => {
      state.hitstopTimer = 0.045;
      state.camShake = 0.38;
      state.styleCount++;
      showToast('SHOCKWAVE SHIELD SAVE!');
    },
    onCrash: (reason) => {
      triggerGameOver(reason);
    },
  });

  if (state.screen !== 'playing') {
    renderer.render(scene, camera);
    return;
  }

  // 5. Dynamic Adaptive Camera (follows lane, lifts on rooftops/jetpack, warps FOV with speed!)
  const speedRatio = THREE.MathUtils.clamp((state.speed - 23) / 31, 0, 1);
  const targetFov = 65 + speedRatio * 15 + (runner.powerups.jetpack > 0 ? 7 : 0);
  camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, rawDt * 6));
  camera.updateProjectionMatrix();

  let shakeX = 0;
  let shakeY = 0;
  if (state.camShake > 0) {
    state.camShake = Math.max(0, state.camShake - rawDt * 1.5);
    shakeX = (Math.random() - 0.5) * state.camShake * 0.8;
    shakeY = (Math.random() - 0.5) * state.camShake * 0.6;
  }

  const desiredCamX = runner.pos.x * 0.72 + shakeX;
  const desiredCamY = runner.pos.y + (runner.powerups.jetpack > 0 ? 3.2 : 4.5) + shakeY;
  const desiredCamZ = runner.powerups.jetpack > 0 ? 9.2 : 7.6;

  camera.position.x = THREE.MathUtils.lerp(camera.position.x, desiredCamX, Math.min(1, rawDt * 9));
  camera.position.y = THREE.MathUtils.lerp(camera.position.y, desiredCamY, Math.min(1, rawDt * 7));
  camera.position.z = THREE.MathUtils.lerp(camera.position.z, desiredCamZ, Math.min(1, rawDt * 6));
  camera.lookAt(runner.pos.x * 0.35, runner.pos.y + 1.65, -16);

  // 6. Adaptive Synthwave Audio & HUD
  audio.update(
    rawDt,
    true,
    speedRatio,
    runner.boardActiveTimer > 0 || runner.powerups.jetpack > 0
  );
  updateHUD(rawDt, activeMult);

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);

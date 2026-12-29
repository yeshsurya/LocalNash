import * as THREE from 'three';
import { AudioEngine } from './audio.js';
import { buildWorld, getTerrainHeight } from './world.js';
import { SniperWeapon } from './weapon.js';
import { BallisticsSystem } from './ballistics.js';
import { EnemyManager } from './enemies.js';
import { TacticalHUD } from './hud.js';

// Core Three.js Setup
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.08, 1250);
scene.add(camera);

const audio = new AudioEngine();
const world = buildWorld(scene);
const weapon = new SniperWeapon(camera, audio);
const ballistics = new BallisticsSystem(scene, audio);
const enemyMgr = new EnemyManager(scene, audio);
const hud = new TacticalHUD();

// DOM Overlay Elements
const overlayMenu = document.getElementById('overlay-menu');
const overlayPause = document.getElementById('overlay-pause');
const overlayDebrief = document.getElementById('overlay-debrief');
const diffButtons = document.querySelectorAll('.diff-btn');

// Game State
const state = {
  mode: 'menu', // 'menu' | 'playing' | 'paused' | 'debrief'
  difficulty: 'tactical',
  playerPos: new THREE.Vector3(0, 0, 154),
  stance: 'crouch', // 'stand' | 'crouch' | 'prone'
  eyeHeight: 1.25,
  yaw: 0, // Facing -Z (North, straight into the valley!)
  pitch: -0.17,
  health: 100,
  keys: {},
  windBase: new THREE.Vector3(3.2, 0, 0.6),
  windCurrent: new THREE.Vector3(3.2, 0, 0.6),
  elapsed: 0,
  missionTime: 0,
  shotsFired: 0,
  shotsHit: 0,
  kills: 0,
  headshots: 0,
  longestShot: 0,
  score: 0,
  autoTagTimer: 0,
  lastHoverEnemy: null,
  camShake: 0,
  savedCamPos: new THREE.Vector3(),
  savedCamQuat: new THREE.Quaternion(),
};

const rangeRaycaster = new THREE.Raycaster();
rangeRaycaster.far = 700;

function rollWind(difficulty) {
  const ranges = {
    marksman: [1.0, 2.8],
    tactical: [2.6, 5.6],
    ghost: [4.8, 8.8],
  };
  const [min, max] = ranges[difficulty] || ranges.tactical;
  const speed = min + Math.random() * (max - min);
  // Bias slightly toward crosswind (East/West) so wind reading feels meaningful
  const sideSign = Math.random() < 0.5 ? 1 : -1;
  const angle = (sideSign > 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.15;
  state.windBase.set(Math.cos(angle) * speed, 0, Math.sin(angle) * speed);
  state.windCurrent.copy(state.windBase);
}

function resetMission() {
  state.playerPos.set(0, getTerrainHeight(0, 154), 154);
  state.stance = 'crouch';
  state.eyeHeight = 1.25;
  state.yaw = 0;
  state.pitch = -0.17;
  state.health = 100;
  state.missionTime = 0;
  state.shotsFired = 0;
  state.shotsHit = 0;
  state.kills = 0;
  state.headshots = 0;
  state.longestShot = 0;
  state.score = 0;
  state.camShake = 0;

  // Restore fuel barrels
  world.barrels.forEach((b) => {
    b.exploded = false;
    b.group.visible = true;
  });

  rollWind(state.difficulty);
  weapon.reset();
  ballistics.clearAll();
  enemyMgr.spawnGarrison(world.towerPositions, state.difficulty);
  hud.clearFeed();
  hud.pushFeed(`DEPLOYED · WIND ${state.windBase.length().toFixed(1)} m/s`, '');
  hud.pushFeed('PRIMARY: ELIMINATE 2 HVT OFFICERS & CLEAR OUTPOST', 'hvt');
}

function requestLockSafe() {
  if (!canvas.requestPointerLock) return;
  try {
    const res = canvas.requestPointerLock();
    if (res && typeof res.catch === 'function') {
      res.catch(() => {});
    }
  } catch {
    // Pointer lock unavailable in embedded view; fallback aim still works
  }
}

function startPlaying() {
  audio.init();
  if (state.mode === 'menu' || state.mode === 'debrief') {
    resetMission();
  }
  state.mode = 'playing';
  overlayMenu.classList.add('hidden');
  overlayPause.classList.add('hidden');
  overlayDebrief.classList.add('hidden');
  hud.setVisible(true);

  requestLockSafe();
}

function pauseGame() {
  if (state.mode !== 'playing') return;
  state.mode = 'paused';
  weapon.setScoped(false);
  overlayPause.classList.remove('hidden');
}

function showDebrief(victory) {
  state.mode = 'debrief';
  weapon.setScoped(false);
  ballistics.skipBulletCam();
  if (document.pointerLockElement) {
    document.exitPointerLock();
  }

  const total = enemyMgr.enemies.length;
  const accuracy = state.shotsFired > 0 ? Math.round((state.shotsHit / state.shotsFired) * 100) : 0;
  const mins = String(Math.floor(state.missionTime / 60)).padStart(2, '0');
  const secs = String(Math.floor(state.missionTime % 60)).padStart(2, '0');

  document.getElementById('debrief-kicker').textContent = victory
    ? 'OPERATION COMPLETE'
    : 'AGENT DOWN · KIA';
  document.getElementById('debrief-title').textContent = victory
    ? 'OUTPOST NEUTRALIZED'
    : 'OVERWATCH COMPROMISED';
  document.getElementById('stat-kills').textContent = `${state.kills} / ${total}`;
  document.getElementById('stat-headshots').textContent = String(state.headshots);
  document.getElementById('stat-accuracy').textContent = `${accuracy}%`;
  document.getElementById('stat-longest').textContent = `${Math.round(state.longestShot)}m`;
  document.getElementById('stat-time').textContent = `${mins}:${secs}`;
  document.getElementById('stat-score').textContent = state.score.toLocaleString();

  hud.setVisible(false);
  overlayDebrief.classList.remove('hidden');
}

// Difficulty & Button Wiring
diffButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    diffButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.difficulty = btn.dataset.diff;
  });
});

document.getElementById('btn-deploy').addEventListener('click', startPlaying);
document.getElementById('btn-resume').addEventListener('click', startPlaying);
document.getElementById('btn-restart-pause').addEventListener('click', () => {
  resetMission();
  startPlaying();
});
document.getElementById('btn-replay').addEventListener('click', () => {
  resetMission();
  startPlaying();
});
document.getElementById('btn-menu').addEventListener('click', () => {
  overlayDebrief.classList.add('hidden');
  overlayMenu.classList.remove('hidden');
  state.mode = 'menu';
});

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas && state.mode === 'playing') {
    pauseGame();
  }
});

// Input Handling
window.addEventListener('keydown', (e) => {
  state.keys[e.code] = true;
  if (state.mode !== 'playing') return;

  if (e.code === 'Space' && ballistics.bulletCam.active) {
    ballistics.skipBulletCam();
    return;
  }

  switch (e.code) {
    case 'KeyF':
      weapon.setScoped(!weapon.isScoped);
      break;
    case 'KeyR':
      weapon.startReload();
      break;
    case 'KeyQ':
      weapon.adjustZero(-1);
      break;
    case 'KeyE':
      weapon.adjustZero(1);
      break;
    case 'KeyV':
      weapon.toggleSuppressor();
      hud.pushFeed(
        weapon.suppressed ? 'SUPPRESSOR ATTACHED (STEALTH)' : 'SUPPRESSOR REMOVED (HIGH VELOCITY)',
        ''
      );
      break;
    case 'KeyC':
      state.stance = state.stance === 'crouch' ? 'stand' : 'crouch';
      break;
    case 'KeyZ':
      state.stance = state.stance === 'prone' ? 'crouch' : 'prone';
      break;
    case 'KeyT':
      tryTagEnemyInSight();
      break;
    default:
      break;
  }
});

window.addEventListener('keyup', (e) => {
  state.keys[e.code] = false;
});

window.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('mousedown', (e) => {
  if (state.mode !== 'playing') return;

  if (ballistics.bulletCam.active) {
    ballistics.skipBulletCam();
    return;
  }

  if (e.button === 2) {
    weapon.setScoped(!weapon.isScoped);
    return;
  }

  // Acquire pointer lock if not yet locked; still allow firing if lock is unsupported
  if (document.pointerLockElement !== canvas) {
    requestLockSafe();
  }

  if (e.button === 0) {
    firePlayerRifle();
  }
});

window.addEventListener(
  'wheel',
  (e) => {
    if (state.mode !== 'playing') return;
    if (weapon.isScoped) {
      weapon.cycleZoom(e.deltaY < 0 ? 1 : -1);
    }
  },
  { passive: true }
);

window.addEventListener('mousemove', (e) => {
  if (state.mode !== 'playing' || document.pointerLockElement !== canvas) return;
  if (ballistics.bulletCam.active) return;

  // Scale mouse sensitivity naturally with current scope magnification!
  const fovScale = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) / Math.tan(THREE.MathUtils.degToRad(68 * 0.5));
  const sens = 0.0021 * fovScale;

  state.yaw -= e.movementX * sens;
  state.pitch = THREE.MathUtils.clamp(state.pitch - e.movementY * sens, -1.15, 0.95);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  hud.resize();
});

function getAllBulletTargets() {
  const activeBarrels = world.barrels.filter((b) => !b.exploded).map((b) => b.mesh);
  return [...enemyMgr.getActiveHitMeshes(), ...activeBarrels, ...world.colliders];
}

function tryTagEnemyInSight() {
  rangeRaycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const hits = rangeRaycaster.intersectObjects(enemyMgr.getActiveHitMeshes(), false);
  if (hits.length > 0 && hits[0].object.userData.enemy) {
    const enemy = hits[0].object.userData.enemy;
    if (!enemy.tagged) {
      enemy.tagged = true;
      audio.playTag();
      hud.pushFeed(`TAGGED: ${enemy.name} (${Math.round(hits[0].distance)}m)`, enemy.role === 'hvt' ? 'hvt' : '');
    }
  }
}

function firePlayerRifle() {
  if (!weapon.fire()) return;

  state.shotsFired++;
  const origin = camera.position.clone();
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const spawnOrigin = origin.clone().addScaledVector(forward, 0.8);

  const hitTargets = getAllBulletTargets();
  const isLastTarget = enemyMgr.getAliveCount() === 1;

  ballistics.spawnBullet({
    origin: spawnOrigin,
    forwardDir: forward,
    muzzleVelocity: weapon.muzzleVelocity,
    zeroDistance: weapon.zeroDistance,
    windVec: state.windCurrent,
    hitTargets,
    allowBulletCam: true,
    isLastTarget,
  });

  // Sound propagation: Unsuppressed shots alert the whole valley; suppressed shots stay quiet!
  if (!weapon.suppressed) {
    enemyMgr.notifyNoise(state.playerPos, 450, true);
  }
}

function handleBulletImpact(hit, distance) {
  const ud = hit.object.userData || {};

  if (ud.type === 'enemy' && ud.enemy && ud.enemy.alive) {
    state.shotsHit++;
    const enemy = ud.enemy;
    const zone = ud.zone;
    const res = enemyMgr.applyDamage(enemy, zone, weapon.suppressed);

    audio.playHit(zone === 'head' ? 'head' : 'body');
    ballistics.spawnImpactSpark(hit.point, 0x991f1f, 7, 0.85);

    if (res.killed) {
      state.kills++;
      if (distance > state.longestShot) state.longestShot = distance;

      const isHead = zone === 'head';
      if (isHead) state.headshots++;

      const basePts = enemy.role === 'hvt' ? 1200 : enemy.role === 'sniper' ? 750 : 500;
      const distBonus = Math.round(distance * 1.5);
      const headBonus = isHead ? 400 : 0;
      state.score += basePts + distBonus + headBonus;

      hud.showHitmarker(isHead ? 'headshot' : 'kill');
      const tag = isHead ? 'HEADSHOT' : 'ELIMINATED';
      hud.pushFeed(
        `${tag} · ${enemy.name} (${Math.round(distance)}m) +${basePts + distBonus + headBonus}`,
        enemy.role === 'hvt' ? 'hvt' : isHead ? 'headshot' : ''
      );

      checkMissionComplete();
    } else {
      hud.showHitmarker('hit');
      hud.pushFeed(`WOUNDED · ${enemy.name} (${Math.round(distance)}m)`, '');
    }
  } else if (ud.type === 'barrel' && ud.barrel && !ud.barrel.exploded) {
    state.shotsHit++;
    const barrel = ud.barrel;
    barrel.exploded = true;
    barrel.group.visible = false;

    state.camShake = 0.25;
    ballistics.spawnExplosion(barrel.position, distance);
    hud.showHitmarker('kill');

    const blastKills = enemyMgr.killInBlast(barrel.position, barrel.blastRadius);
    if (blastKills.length > 0) {
      blastKills.forEach((e) => {
        state.kills++;
        if (distance > state.longestShot) state.longestShot = distance;
        state.score += e.role === 'hvt' ? 1400 : 650;
      });
      hud.pushFeed(
        `FUEL BARREL DETONATED · ${blastKills.length} HOSTILE${blastKills.length > 1 ? 'S' : ''} ELIMINATED`,
        'headshot'
      );
      checkMissionComplete();
    } else {
      hud.pushFeed(`FUEL BARREL DETONATED (${Math.round(distance)}m) · GARRISON ALERTED`, 'alert');
    }
  } else {
    // Ground / concrete / metal miss impact
    const isMetal = ud.surface === 'metal';
    audio.playHit('miss');
    ballistics.spawnImpactSpark(hit.point, isMetal ? 0xffcc66 : 0xbcae98, 9, 1.0);
    // Near-miss bullets spook nearby guards
    enemyMgr.notifyNoise(hit.point, 26, false);
  }
}

function checkMissionComplete() {
  if (enemyMgr.getAliveCount() === 0 && state.mode === 'playing') {
    setTimeout(() => {
      if (state.mode === 'playing') {
        showDebrief(true);
      }
    }, 1450);
  }
}

function updatePlayerMovement(dt) {
  const forward = new THREE.Vector3(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
  const right = new THREE.Vector3(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
  const move = new THREE.Vector3();

  if (state.keys['KeyW']) move.add(forward);
  if (state.keys['KeyS']) move.sub(forward);
  if (state.keys['KeyD']) move.add(right);
  if (state.keys['KeyA']) move.sub(right);

  const isMoving = move.lengthSq() > 0.001;
  if (isMoving) {
    move.normalize();
    const speed =
      state.stance === 'prone' ? 1.8 : state.stance === 'crouch' ? 3.5 : 5.6;
    const scopeSlow = weapon.isScoped ? 0.45 : 1.0;
    state.playerPos.addScaledVector(move, speed * scopeSlow * dt);

    // Constrain player to the elevated Sniper Ridge tactical shelf
    state.playerPos.x = THREE.MathUtils.clamp(state.playerPos.x, -38, 38);
    state.playerPos.z = THREE.MathUtils.clamp(state.playerPos.z, 152, 186);
  }

  state.playerPos.y = getTerrainHeight(state.playerPos.x, state.playerPos.z);

  const targetEye =
    state.stance === 'prone' ? 0.56 : state.stance === 'crouch' ? 1.25 : 1.72;
  state.eyeHeight = THREE.MathUtils.lerp(state.eyeHeight, targetEye, Math.min(1, dt * 10));

  return isMoving;
}

// Main Render Loop
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  state.elapsed += rawDt;

  // Dynamic subtle wind gusts
  const gustScale = state.difficulty === 'ghost' ? 1.8 : 0.75;
  const gustX = Math.sin(state.elapsed * 0.42) * gustScale;
  const gustZ = Math.cos(state.elapsed * 0.31) * (gustScale * 0.5);
  state.windCurrent.set(state.windBase.x + gustX, 0, state.windBase.z + gustZ);

  if (state.mode === 'menu') {
    // Cinematic slow pan over the valley on the title screen
    const panX = Math.sin(state.elapsed * 0.14) * 28;
    const gy = getTerrainHeight(panX, 154);
    camera.position.set(panX, gy + 5.5, 154);
    camera.lookAt(0, 6, -110);
    weapon.rifleGroup.visible = false;
    world.updateWorld(rawDt, state.elapsed, state.windCurrent);
    renderer.render(scene, camera);
    return;
  }

  if (state.mode !== 'playing') {
    renderer.render(scene, camera);
    return;
  }

  state.missionTime += rawDt;

  // Step ballistics first to check timeScale (slow-mo during Bullet Cam)
  const hitTargets = getAllBulletTargets();
  const timeScale = ballistics.update(rawDt, hitTargets, handleBulletImpact);
  const simDt = rawDt * timeScale;

  // Update world & enemies
  world.updateWorld(simDt, state.elapsed, state.windCurrent);
  enemyMgr.update(simDt, camera.position, state.stance, state.difficulty, (dmg, shooterName) => {
    state.health = Math.max(0, state.health - dmg);
    state.camShake = 0.22;
    hud.flashDamage();
    audio.playPlayerHurt();
    if (state.health <= 0) {
      hud.pushFeed(`KILLED BY ${shooterName}`, 'alert');
      showDebrief(false);
    }
  });

  // Update player & weapon
  if (!ballistics.bulletCam.active) {
    const fovScale =
      Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) /
      Math.tan(THREE.MathUtils.degToRad(68 * 0.5));
    const keyTurn = 1.35 * fovScale * rawDt;
    if (state.keys['ArrowLeft']) state.yaw += keyTurn;
    if (state.keys['ArrowRight']) state.yaw -= keyTurn;
    if (state.keys['ArrowUp']) state.pitch = THREE.MathUtils.clamp(state.pitch + keyTurn, -1.15, 0.95);
    if (state.keys['ArrowDown']) state.pitch = THREE.MathUtils.clamp(state.pitch - keyTurn, -1.15, 0.95);
  }
  const isMoving = ballistics.bulletCam.active ? false : updatePlayerMovement(rawDt);
  const wantBreath = Boolean(state.keys['ShiftLeft'] || state.keys['ShiftRight']);
  weapon.update(rawDt, { isMoving, stance: state.stance, wantBreath });
  audio.updateAmbience(rawDt, state.windCurrent.length(), weapon.holdingBreath, weapon.heartRate);

  // Camera placement: Cinematic Bullet Cam OR First-Person Sniper Eye
  if (ballistics.bulletCam.active) {
    weapon.rifleGroup.visible = false;
    camera.fov = 48;
    camera.updateProjectionMatrix();
    camera.position.copy(ballistics.bulletCam.camPos);
    camera.lookAt(ballistics.bulletCam.lookTarget);
  } else {
    // Camera shake decay
    let shakeX = 0;
    let shakeY = 0;
    if (state.camShake > 0) {
      state.camShake = Math.max(0, state.camShake - rawDt * 1.4);
      shakeX = (Math.random() - 0.5) * state.camShake * 0.12;
      shakeY = (Math.random() - 0.5) * state.camShake * 0.12;
    }

    camera.position.set(
      state.playerPos.x + shakeX,
      state.playerPos.y + state.eyeHeight + shakeY,
      state.playerPos.z
    );

    const euler = new THREE.Euler(
      THREE.MathUtils.clamp(
        state.pitch + weapon.recoilPitch + weapon.swayOffset.y,
        -1.2,
        1.0
      ),
      state.yaw + weapon.recoilYaw + weapon.swayOffset.x,
      0,
      'YXZ'
    );
    camera.quaternion.setFromEuler(euler);
  }

  // Live Laser Rangefinder + Marksman Ballistic Impact Predictor + Auto-Tag while scoped
  let rangedDist = null;
  let predictedScreenDot = null;

  if (!ballistics.bulletCam.active) {
    rangeRaycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    const hits = rangeRaycaster.intersectObjects(hitTargets, false);
    if (hits.length > 0) {
      rangedDist = hits[0].distance;

      // Auto-tag enemies after holding scope steadily on them for 0.75s
      if (weapon.isScoped && hits[0].object.userData.type === 'enemy') {
        const hovered = hits[0].object.userData.enemy;
        if (hovered === state.lastHoverEnemy) {
          state.autoTagTimer += rawDt;
          if (state.autoTagTimer >= 0.75 && !hovered.tagged) {
            hovered.tagged = true;
            audio.playTag();
            hud.pushFeed(
              `TAGGED: ${hovered.name} (${Math.round(rangedDist)}m)`,
              hovered.role === 'hvt' ? 'hvt' : ''
            );
          }
        } else {
          state.lastHoverEnemy = hovered;
          state.autoTagTimer = 0;
        }
      } else {
        state.lastHoverEnemy = null;
        state.autoTagTimer = 0;
      }

      // Compute Marksman ballistic impact indicator in screen space
      if (state.difficulty === 'marksman' && weapon.isScoped) {
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
        const predictedWorld = ballistics.predictImpactPoint(
          camera.position,
          fwd,
          weapon.muzzleVelocity,
          weapon.zeroDistance,
          state.windCurrent,
          rangedDist
        );
        const proj = predictedWorld.clone().project(camera);
        if (proj.z < 1) {
          predictedScreenDot = {
            x: (proj.x * 0.5 + 0.5) * window.innerWidth,
            y: (-proj.y * 0.5 + 0.5) * window.innerHeight,
          };
        }
      }
    }
  }

  const hvtStats = enemyMgr.getHvtStats();
  hud.update(rawDt, {
    camera,
    yaw: state.yaw,
    weapon,
    windVec: state.windCurrent,
    rangedDist,
    predictedScreenDot,
    difficulty: state.difficulty,
    playerHealth: state.health,
    stance: state.stance,
    alertLevel: enemyMgr.getHighestAlertState(),
    enemies: enemyMgr.enemies,
    hvtKilled: hvtStats.killed,
    hvtTotal: hvtStats.total,
    kills: state.kills,
    totalEnemies: enemyMgr.enemies.length,
    bulletCam: ballistics.bulletCam,
  });

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);

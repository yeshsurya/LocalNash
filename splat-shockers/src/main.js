import * as THREE from 'three';
import { SplatAudio } from './audio.js';
import { buildGreenhouseArena } from './arena.js';
import {
  WEAPON_CLASSES,
  PRIMARY_CLASS_IDS,
  WeaponView,
  EffectsAndProjectiles,
} from './weapons.js';
import { BotManager } from './bots.js';

// Renderer & Scene
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.08, 220);
scene.add(camera);

const audio = new SplatAudio();
const arena = buildGreenhouseArena(scene);
const weaponView = new WeaponView(camera);
const fx = new EffectsAndProjectiles(scene, audio, arena);
const botMgr = new BotManager(scene, arena, fx, audio);

// DOM References
const overlayMenu = document.getElementById('overlay-menu');
const overlayPause = document.getElementById('overlay-pause');
const overlayRespawn = document.getElementById('overlay-respawn');
const overlayEnd = document.getElementById('overlay-end');
const hudEl = document.getElementById('hud');
const sniperScopeEl = document.getElementById('sniper-scope');
const splatVignette = document.getElementById('splat-vignette');
const crosshairEl = document.getElementById('crosshair');
const hitmarkerEl = document.getElementById('hitmarker');
const killFeedEl = document.getElementById('kill-feed');
const streakBannerEl = document.getElementById('streak-banner');
const scoreboardEl = document.getElementById('scoreboard');
const sbBodyEl = document.getElementById('sb-body');

// Game State
const state = {
  screen: 'menu', // 'menu' | 'playing' | 'respawn' | 'paused' | 'end'
  mode: 'ffa',    // 'ffa' | 'teams'
  selectedClass: 'tom47',
  skin: 'red',
  hat: 'stem',
  matchTimer: 180,
  redScore: 0,
  greenScore: 0,
  goldenSeeds: 0,
  keys: {},
  mouseDown: false,
  ads: false,
  hitmarkerTimer: 0,
  damageFlash: 0,
  streakTimer: 0,
  respawnCountdown: 0,
  elapsed: 0,
  player: {
    id: 'player',
    name: 'YOU',
    team: 'red',
    pos: new THREE.Vector3(0, 0.1, 20),
    vel: new THREE.Vector3(),
    yaw: 0,
    pitch: 0,
    grounded: false,
    hp: 100,
    maxHp: 100,
    alive: true,
    kills: 0,
    deaths: 0,
    score: 0,
    streak: 0,
    slot: 'primary', // 'primary' | 'pistol'
    ammo: {},
    reserve: {},
    fireTimer: 0,
    reloadTimer: 0,
    grenades: 2,
    recoilPitch: 0,
  },
};

const shootRaycaster = new THREE.Raycaster();
shootRaycaster.far = 140;

// Populate Class Selector Cards (Lobby & Respawn)
function renderClassSelectors() {
  const containers = [
    document.getElementById('lobby-classes'),
    document.getElementById('respawn-classes'),
  ];
  containers.forEach((el) => {
    el.innerHTML = '';
    PRIMARY_CLASS_IDS.forEach((id) => {
      const w = WEAPON_CLASSES[id];
      const btn = document.createElement('button');
      btn.className = `class-card ${state.selectedClass === id ? 'active' : ''}`;
      btn.dataset.classId = id;
      btn.innerHTML = `
        <div class="cc-name">${w.name}</div>
        <div class="cc-type">${w.category}</div>
        <div class="cc-desc">${w.desc}</div>
      `;
      btn.addEventListener('click', () => {
        state.selectedClass = id;
        renderClassSelectors();
      });
      el.appendChild(btn);
    });
  });
}
renderClassSelectors();

// Lobby Customization Listeners
document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.mode = btn.dataset.mode;
  });
});

document.querySelectorAll('#skin-chips .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#skin-chips .chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.skin = btn.dataset.skin;
  });
});

document.querySelectorAll('#hat-chips .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#hat-chips .chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.hat = btn.dataset.hat;
  });
});

function requestLockSafe() {
  if (!canvas.requestPointerLock) return;
  try {
    const res = canvas.requestPointerLock();
    if (res && typeof res.catch === 'function') res.catch(() => {});
  } catch {
    // Graceful fallback if embedded frame blocks pointer lock
  }
}

function activeWeaponSpec() {
  return state.player.slot === 'primary'
    ? WEAPON_CLASSES[state.selectedClass]
    : WEAPON_CLASSES.pistol;
}

function spawnPlayer() {
  const p = state.player;
  p.team = state.mode === 'teams' ? 'red' : 'player';

  const pool =
    state.mode === 'teams'
      ? arena.spawnPoints.filter((s) => s.team === 'red')
      : arena.spawnPoints;
  const sp = pool[Math.floor(Math.random() * pool.length)];

  p.pos.set(sp.x, sp.y + 0.1, sp.z);
  p.vel.set(0, 0, 0);
  // Face toward arena center (0, 0)
  p.yaw = Math.atan2(-sp.x, -sp.z) + Math.PI;
  p.pitch = 0;
  p.hp = p.maxHp;
  p.alive = true;
  p.streak = 0;
  p.slot = 'primary';
  p.grenades = 2;
  p.fireTimer = 0;
  p.reloadTimer = 0;
  p.recoilPitch = 0;
  state.ads = false;

  const prim = WEAPON_CLASSES[state.selectedClass];
  const pist = WEAPON_CLASSES.pistol;
  p.ammo = { primary: prim.magSize, pistol: pist.magSize };
  p.reserve = { primary: prim.reserveMax, pistol: pist.reserveMax };
  weaponView.showWeapon(state.selectedClass);
}

function startMatch() {
  audio.init();
  state.matchTimer = 180;
  state.redScore = 0;
  state.greenScore = 0;
  state.player.kills = 0;
  state.player.deaths = 0;
  state.player.score = 0;
  killFeedEl.innerHTML = '';

  fx.clear();
  botMgr.spawnBots(state.mode);
  spawnPlayer();

  state.screen = 'playing';
  overlayMenu.classList.add('hidden');
  overlayPause.classList.add('hidden');
  overlayRespawn.classList.add('hidden');
  overlayEnd.classList.add('hidden');
  hudEl.classList.remove('hidden');
  requestLockSafe();
}

function resumeMatch() {
  if (state.screen !== 'paused') return;
  state.screen = 'playing';
  overlayPause.classList.add('hidden');
  requestLockSafe();
}

function returnToLobby() {
  state.screen = 'menu';
  state.ads = false;
  sniperScopeEl.classList.add('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
  hudEl.classList.add('hidden');
  overlayPause.classList.add('hidden');
  overlayRespawn.classList.add('hidden');
  overlayEnd.classList.add('hidden');
  overlayMenu.classList.remove('hidden');
}

function finishMatch(victoryText, kickerText) {
  state.screen = 'end';
  state.ads = false;
  sniperScopeEl.classList.add('hidden');
  if (document.pointerLockElement) document.exitPointerLock();

  document.getElementById('end-kicker').textContent = kickerText;
  document.getElementById('end-title').textContent = victoryText;
  document.getElementById('end-kills').textContent = String(state.player.kills);
  document.getElementById('end-deaths').textContent = String(state.player.deaths);
  document.getElementById('end-seeds').textContent = String(state.goldenSeeds);

  hudEl.classList.add('hidden');
  overlayRespawn.classList.add('hidden');
  overlayEnd.classList.remove('hidden');
}

// Button Bindings
document.getElementById('btn-play').addEventListener('click', startMatch);
document.getElementById('btn-resume').addEventListener('click', resumeMatch);
document.getElementById('btn-lobby-pause').addEventListener('click', returnToLobby);
document.getElementById('btn-rematch').addEventListener('click', startMatch);
document.getElementById('btn-end-lobby').addEventListener('click', returnToLobby);
document.getElementById('btn-respawn').addEventListener('click', () => {
  if (state.screen === 'respawn' && state.respawnCountdown <= 0) {
    spawnPlayer();
    state.screen = 'playing';
    overlayRespawn.classList.add('hidden');
    requestLockSafe();
  }
});

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas && state.screen === 'playing') {
    state.screen = 'paused';
    state.mouseDown = false;
    state.ads = false;
    sniperScopeEl.classList.add('hidden');
    overlayPause.classList.remove('hidden');
  }
});

// Controls
window.addEventListener('keydown', (e) => {
  state.keys[e.code] = true;
  if (e.code === 'Tab' && state.screen === 'playing') {
    e.preventDefault();
    scoreboardEl.classList.remove('hidden');
    updateScoreboard();
    return;
  }
  if (state.screen !== 'playing') return;

  if (e.code === 'KeyR') startReload();
  else if (e.code === 'KeyE' || e.code === 'Digit2') switchSlot(state.player.slot === 'primary' ? 'pistol' : 'primary');
  else if (e.code === 'Digit1') switchSlot('primary');
  else if (e.code === 'KeyQ') throwSalsaBomb();
  else if (e.code === 'KeyF') state.ads = !state.ads;
});

window.addEventListener('keyup', (e) => {
  state.keys[e.code] = false;
  if (e.code === 'Tab') {
    scoreboardEl.classList.add('hidden');
  }
});

window.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('mousedown', (e) => {
  if (state.screen !== 'playing') return;
  if (document.pointerLockElement !== canvas) requestLockSafe();

  if (e.button === 0) {
    state.mouseDown = true;
    tryFireWeapon();
  } else if (e.button === 2) {
    state.ads = !state.ads;
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) state.mouseDown = false;
});

window.addEventListener('mousemove', (e) => {
  if (state.screen !== 'playing' || document.pointerLockElement !== canvas) return;
  const fovScale = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) / Math.tan(THREE.MathUtils.degToRad(74 * 0.5));
  const sens = 0.0023 * fovScale;
  state.player.yaw -= e.movementX * sens;
  state.player.pitch = THREE.MathUtils.clamp(state.player.pitch - e.movementY * sens, -1.35, 1.35);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function switchSlot(slot) {
  if (state.player.slot === slot) return;
  state.player.slot = slot;
  state.player.reloadTimer = 0;
  state.ads = false;
  weaponView.showWeapon(slot === 'primary' ? state.selectedClass : 'pistol');
}

function startReload() {
  const p = state.player;
  const w = activeWeaponSpec();
  if (p.reloadTimer > 0) return;
  if (p.ammo[p.slot] >= w.magSize || p.reserve[p.slot] <= 0) return;
  p.reloadTimer = w.reloadTime;
  state.ads = false;
  audio.playReload();
}

function throwSalsaBomb() {
  const p = state.player;
  if (!p.alive || p.grenades <= 0) return;
  p.grenades--;
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const origin = camera.position.clone().addScaledVector(fwd, 0.9);
  fx.spawnSalsaBomb(origin, fwd, p);
  audio.playGrenadeThrow();
}

function pushKillFeed(text, isSelf = false) {
  const item = document.createElement('div');
  item.className = `kf-item ${isSelf ? 'self' : ''}`;
  item.textContent = text;
  killFeedEl.prepend(item);
  setTimeout(() => item.remove(), 4200);
}

function showStreak(text) {
  streakBannerEl.textContent = text;
  streakBannerEl.classList.add('show');
  state.streakTimer = 2.1;
}

function showHitmarker(isKill) {
  state.hitmarkerTimer = 0.2;
  hitmarkerEl.className = isKill ? 'show kill' : 'show';
}

function handleElimination(attacker, victim, weaponLabel) {
  const attackerName = attacker ? attacker.name : 'ARENA';
  const victimName = victim.name;
  const isPlayerKill = attacker === state.player;

  if (attacker && attacker !== victim) {
    attacker.kills++;
    attacker.score += 100;
    if (state.mode === 'teams') {
      if (attacker.team === 'red') state.redScore++;
      else state.greenScore++;
    }
  }

  pushKillFeed(`${attackerName} [${weaponLabel}] 🍅 ${victimName}`, isPlayerKill);

  if (isPlayerKill) {
    state.player.streak++;
    state.goldenSeeds += 15 + (state.player.streak > 1 ? 10 : 0);
    if (state.player.streak === 2) showStreak('DOUBLE SPLAT! 🍅🍅');
    else if (state.player.streak === 3) showStreak('TRIPLE SPLAT!');
    else if (state.player.streak >= 4) showStreak(`KETCHUP SPREE ×${state.player.streak}!`);
  }

  checkWinConditions();
}

function checkWinConditions() {
  if (state.screen !== 'playing' && state.screen !== 'respawn') return;
  if (state.mode === 'teams') {
    if (state.redScore >= 25) finishMatch('RIPE RED WINS!', 'SQUAD VICTORY');
    else if (state.greenScore >= 25) finishMatch('TOMATILLO GREEN WINS', 'MATCH COMPLETE');
  } else {
    if (state.player.kills >= 15) {
      finishMatch('GARDEN CHAMPION!', 'FREE FOR ALL VICTORY');
    } else {
      const winner = botMgr.bots.find((b) => b.kills >= 15);
      if (winner) finishMatch(`${winner.name} WINS!`, 'MATCH COMPLETE');
    }
  }
}

function applyPlayerDamage(amount, attacker, weaponLabel) {
  const p = state.player;
  if (!p.alive || state.screen !== 'playing') return;
  p.hp = Math.max(0, p.hp - amount);
  state.damageFlash = 1.0;
  audio.playHurt();

  if (p.hp <= 0) {
    p.alive = false;
    p.deaths++;
    p.streak = 0;
    state.ads = false;
    state.mouseDown = false;
    sniperScopeEl.classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();

    handleElimination(attacker, p, weaponLabel);
    if (state.screen === 'end') return;

    state.screen = 'respawn';
    state.respawnCountdown = 2.6;
    document.getElementById('respawn-killer').textContent = `SPLATTED BY ${attacker ? attacker.name : 'SALSA'} [${weaponLabel}]`;
    renderClassSelectors();
    overlayRespawn.classList.remove('hidden');
  }
}

function handleExplosion(center, radius, maxDamage, owner, weaponLabel) {
  // Damage bots in blast radius
  botMgr.bots.forEach((b) => {
    if (!b.alive) return;
    if (state.mode === 'teams' && owner && owner !== b && owner.team === b.team) return;
    const d = b.pos.distanceTo(center);
    if (d < radius) {
      const dmg = Math.round(maxDamage * (1 - d / radius));
      const killed = botMgr.damageBot(b, dmg, owner, weaponLabel, handleElimination);
      if (owner === state.player) {
        audio.playHit(killed);
        showHitmarker(killed);
      }
    }
  });

  // Damage player if caught in blast (self-damage reduced by 50%)
  if (state.player.alive) {
    const dp = state.player.pos.distanceTo(center);
    if (dp < radius) {
      const isFriendly = state.mode === 'teams' && owner && owner !== state.player && owner.team === state.player.team;
      if (!isFriendly) {
        const mult = owner === state.player ? 0.45 : 1.0;
        const dmg = Math.round(maxDamage * (1 - dp / radius) * mult);
        if (dmg > 4) applyPlayerDamage(dmg, owner, weaponLabel);
      }
    }
  }
}

function tryFireWeapon() {
  const p = state.player;
  if (!p.alive || p.fireTimer > 0 || p.reloadTimer > 0) return;
  const w = activeWeaponSpec();

  if (p.ammo[p.slot] <= 0) {
    startReload();
    return;
  }

  p.ammo[p.slot]--;
  p.fireTimer = w.fireRate;
  p.recoilPitch += w.recoil;
  weaponView.kick(w.recoil);
  audio.playGun(w.id);

  const origin = camera.position.clone();
  const baseFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const muzzleOrigin = origin.clone().addScaledVector(baseFwd, 0.7).add(new THREE.Vector3(0, -0.08, 0));

  if (w.type === 'rocket') {
    fx.spawnRocket(muzzleOrigin, baseFwd, p);
  } else {
    const spread = state.ads ? w.adsSpread : w.spread;
    const targets = [...botMgr.getActiveHitMeshes(), ...arena.rayMeshes];
    let anyHit = false;
    let anyKill = false;

    for (let i = 0; i < w.pellets; i++) {
      const dir = baseFwd.clone();
      dir.x += (Math.random() - 0.5) * spread * 2;
      dir.y += (Math.random() - 0.5) * spread * 2;
      dir.z += (Math.random() - 0.5) * spread * 2;
      dir.normalize();

      shootRaycaster.set(origin, dir);
      const hits = shootRaycaster.intersectObjects(targets, false);
      const endPt = hits.length > 0 ? hits[0].point : origin.clone().addScaledVector(dir, 90);
      fx.spawnTracer(muzzleOrigin, endPt, w.id === 'seedshot' ? 0x9bffa8 : 0xffe478);

      if (hits.length > 0 && hits[0].object.userData?.type === 'bot') {
        const { bot, crit } = hits[0].object.userData;
        if (state.mode === 'teams' && bot.team === p.team) continue;
        const dmg = Math.round(w.damage * (crit ? w.critMult : 1));
        const killed = botMgr.damageBot(bot, dmg, p, w.name, handleElimination);
        anyHit = true;
        if (killed) anyKill = true;
      } else if (hits.length > 0) {
        fx.spawnKetchupBurst(hits[0].point, 0xffe07d, false);
      }
    }

    if (anyHit) {
      audio.playHit(anyKill);
      showHitmarker(anyKill);
    }
  }

  if (p.ammo[p.slot] === 0 && p.reserve[p.slot] > 0) {
    startReload();
  }
}

function updateScoreboard() {
  document.getElementById('sb-mode').textContent =
    state.mode === 'teams' ? 'RED VS GREEN TEAMS' : 'GARDEN BRAWL · FFA';

  const rows = [
    {
      name: 'YOU',
      cls: WEAPON_CLASSES[state.selectedClass].name,
      kills: state.player.kills,
      deaths: state.player.deaths,
      score: state.player.score,
      team: state.player.team,
      isYou: true,
    },
    ...botMgr.bots.map((b) => ({
      name: b.name,
      cls: b.weapon.name,
      kills: b.kills,
      deaths: b.deaths,
      score: b.score,
      team: b.team,
      isYou: false,
    })),
  ].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);

  sbBodyEl.innerHTML = rows
    .map((r) => {
      const cls = r.isYou ? 'sb-you' : state.mode === 'teams' ? `sb-${r.team}` : '';
      return `<tr class="${cls}"><td>${r.name}</td><td>${r.cls}</td><td>${r.kills}</td><td>${r.deaths}</td><td>${r.score}</td></tr>`;
    })
    .join('');
}

function updateHUD(dt) {
  const p = state.player;
  const w = activeWeaponSpec();

  // Timer & Scoreboard pills
  const mins = String(Math.floor(state.matchTimer / 60)).padStart(2, '0');
  const secs = String(Math.floor(state.matchTimer % 60)).padStart(2, '0');
  document.getElementById('match-timer').textContent = `${mins}:${secs}`;
  document.getElementById('mode-tag').textContent =
    state.mode === 'teams' ? 'RED vs GREEN · 25' : 'GARDEN BRAWL · 15';

  if (state.mode === 'teams') {
    document.getElementById('score-left-label').textContent = 'RED';
    document.getElementById('score-left-val').textContent = String(state.redScore);
    document.getElementById('score-right-label').textContent = 'GREEN';
    document.getElementById('score-right-val').textContent = String(state.greenScore);
  } else {
    const leaderKills = Math.max(p.kills, ...botMgr.bots.map((b) => b.kills));
    document.getElementById('score-left-label').textContent = 'YOU';
    document.getElementById('score-left-val').textContent = String(p.kills);
    document.getElementById('score-right-label').textContent = 'LEADER';
    document.getElementById('score-right-val').textContent = String(leaderKills);
  }

  // Health & Seeds
  document.getElementById('hp-num').textContent = String(Math.ceil(p.hp));
  document.getElementById('hp-fill').style.width = `${p.hp}%`;
  document.getElementById('seeds-count').textContent = String(state.goldenSeeds);

  // Weapon & Ammo
  document.getElementById('weapon-title').textContent = w.name;
  document.getElementById('weapon-slot-badge').textContent =
    p.slot === 'primary' ? 'PRIMARY [1]' : 'SIDEARM [E]';
  document.getElementById('ammo-cur').textContent = String(p.ammo[p.slot] ?? 0);
  document.getElementById('ammo-max').textContent = String(p.reserve[p.slot] ?? 0);
  document.getElementById('reload-tag').textContent = p.reloadTimer > 0 ? 'RELOADING...' : '';
  document.getElementById('grenade-count').textContent = String(p.grenades);

  // Scope vs Crosshair
  const showScope = state.ads && w.scoped && camera.fov < 35;
  sniperScopeEl.classList.toggle('hidden', !showScope);
  crosshairEl.style.opacity = showScope ? '0' : '1';

  // Hitmarker & Vignette decay
  if (state.hitmarkerTimer > 0) {
    state.hitmarkerTimer -= dt;
    if (state.hitmarkerTimer <= 0) hitmarkerEl.className = '';
  }
  if (state.damageFlash > 0) {
    state.damageFlash = Math.max(0, state.damageFlash - dt * 2.8);
  }
  const lowHp = p.hp < 35 ? ((35 - p.hp) / 35) * 0.55 : 0;
  splatVignette.style.opacity = Math.min(1, state.damageFlash * 0.8 + lowHp).toFixed(2);

  if (state.streakTimer > 0) {
    state.streakTimer -= dt;
    if (state.streakTimer <= 0) streakBannerEl.classList.remove('show');
  }
}

// Main Loop
let lastT = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  state.elapsed += dt;
  arena.updateArena(state.elapsed);

  if (state.screen === 'menu') {
    const a = state.elapsed * 0.24;
    camera.position.set(Math.cos(a) * 23, 10.5, Math.sin(a) * 23);
    camera.lookAt(0, 2.2, 0);
    weaponView.root.visible = false;
    renderer.render(scene, camera);
    return;
  }

  if (state.screen === 'paused' || state.screen === 'end') {
    renderer.render(scene, camera);
    return;
  }

  // Match timer
  state.matchTimer = Math.max(0, state.matchTimer - dt);
  if (state.matchTimer <= 0) {
    if (state.mode === 'teams') {
      finishMatch(
        state.redScore >= state.greenScore ? 'RIPE RED WINS!' : 'TOMATILLO GREEN WINS',
        'TIME EXPIRED'
      );
    } else {
      const topBot = [...botMgr.bots].sort((a, b) => b.kills - a.kills)[0];
      finishMatch(
        state.player.kills >= (topBot?.kills ?? 0) ? 'GARDEN CHAMPION!' : `${topBot.name} WINS!`,
        'TIME EXPIRED'
      );
    }
    return;
  }

  // Respawn screen countdown
  if (state.screen === 'respawn') {
    state.respawnCountdown = Math.max(0, state.respawnCountdown - dt);
    const btn = document.getElementById('btn-respawn');
    btn.textContent =
      state.respawnCountdown > 0
        ? `RESPAWN IN ${Math.ceil(state.respawnCountdown)}...`
        : 'RESPAWN NOW';
    btn.disabled = state.respawnCountdown > 0;

    botMgr.update(dt, state.mode, state.player, applyPlayerDamage, handleElimination);
    fx.update(dt, arena.rayMeshes, botMgr.getActiveHitMeshes(), handleExplosion);
    renderer.render(scene, camera);
    return;
  }

  // Active Playing Frame
  const p = state.player;
  const w = activeWeaponSpec();

  // Arrow-key aim fallback
  const fovScale = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) / Math.tan(THREE.MathUtils.degToRad(74 * 0.5));
  const turn = 2.0 * fovScale * dt;
  if (state.keys['ArrowLeft']) p.yaw += turn;
  if (state.keys['ArrowRight']) p.yaw -= turn;
  if (state.keys['ArrowUp']) p.pitch = THREE.MathUtils.clamp(p.pitch + turn, -1.35, 1.35);
  if (state.keys['ArrowDown']) p.pitch = THREE.MathUtils.clamp(p.pitch - turn, -1.35, 1.35);

  // Horizontal movement
  const fwd = new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
  const right = new THREE.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
  const move = new THREE.Vector3();
  if (state.keys['KeyW']) move.add(fwd);
  if (state.keys['KeyS']) move.sub(fwd);
  if (state.keys['KeyD']) move.add(right);
  if (state.keys['KeyA']) move.sub(right);

  const isMoving = move.lengthSq() > 0.001;
  const moveSpeed = state.ads ? 6.2 : 9.8;
  if (isMoving) {
    move.normalize();
    p.vel.x = move.x * moveSpeed;
    p.vel.z = move.z * moveSpeed;
  } else {
    p.vel.x *= Math.max(0, 1 - dt * 14);
    p.vel.z *= Math.max(0, 1 - dt * 14);
  }

  if (state.keys['Space'] && p.grounded) {
    p.vel.y = 10.6;
    p.grounded = false;
    audio.playJump();
  }

  const phys = arena.resolveMovement(p.pos, p.vel, 0.65, 1.45, dt);
  p.grounded = phys.grounded;
  if (phys.hitJumpPad) audio.playJumpPad();

  // Weapon timers & autofire
  if (p.fireTimer > 0) p.fireTimer -= dt;
  if (p.reloadTimer > 0) {
    p.reloadTimer -= dt;
    if (p.reloadTimer <= 0) {
      const need = w.magSize - p.ammo[p.slot];
      const take = Math.min(need, p.reserve[p.slot]);
      p.ammo[p.slot] += take;
      p.reserve[p.slot] -= take;
      p.reloadTimer = 0;
    }
  }
  if (state.mouseDown && w.auto) {
    tryFireWeapon();
  }

  p.recoilPitch = THREE.MathUtils.lerp(p.recoilPitch, 0, Math.min(1, dt * 11));

  // Smooth FOV & Camera pose
  const targetFov = state.ads ? w.adsFov : 74;
  camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 16));
  camera.updateProjectionMatrix();

  camera.position.set(p.pos.x, p.pos.y + 1.18, p.pos.z);
  camera.quaternion.setFromEuler(
    new THREE.Euler(THREE.MathUtils.clamp(p.pitch + p.recoilPitch, -1.4, 1.4), p.yaw, 0, 'YXZ')
  );

  weaponView.update(dt, {
    isMoving: isMoving && p.grounded,
    isAds: state.ads,
    isReloading: p.reloadTimer > 0,
    hideForScope: state.ads && w.scoped && camera.fov < 35,
  });

  // Update bots, rockets/grenades, particles, HUD
  botMgr.update(dt, state.mode, p, applyPlayerDamage, handleElimination);
  fx.update(dt, arena.rayMeshes, botMgr.getActiveHitMeshes(), handleExplosion);
  updateHUD(dt);

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);

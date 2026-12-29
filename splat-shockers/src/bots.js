import * as THREE from 'three';
import { PRIMARY_CLASS_IDS, WEAPON_CLASSES } from './weapons.js';

const SKIN_COLORS = {
  red: 0xe6362b,
  gold: 0xf4b626,
  purple: 0x86327a,
  green: 0x52b847,
};

const BOT_NAMES = [
  'ROMA-BOT',
  'CHERRY-POP',
  'HEIRLOOM-X',
  'SAUCE-BOSS',
  'VINE-SNIPER',
  'SALSA-KING',
  'KETCHUP-KID',
];

const HATS = ['stem', 'chef', 'shades', 'crown'];

function makeNameSprite(text, colorHex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(12, 16, 18, 0.72)';
  ctx.beginPath();
  ctx.roundRect(14, 12, 228, 40, 10);
  ctx.fill();
  ctx.font = 'bold 24px "Inter", "Segoe UI", sans-serif';
  ctx.fillStyle = colorHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 33);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.3, 0.56, 1);
  return sprite;
}

// Build a glossy 3D Armed Tomato mesh with calyx stem, cartoon eyes, hat, bruise spots & gun!
function createTomatoMesh(colorHex, hat, name, labelColor) {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.24,
    metalness: 0.06,
  });

  // Plump tomato body (oblate sphere)
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.68, 18, 14), bodyMat);
  body.scale.set(1.06, 0.9, 1.06);
  body.position.y = 0.65;
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  // Top Leafy Green Calyx Star + Stem (also acts as the CRIT hitbox!)
  const matLeaf = new THREE.MeshStandardMaterial({ color: 0x2c9e3d, roughness: 0.6 });
  const stemGroup = new THREE.Group();
  stemGroup.position.set(0, 1.24, 0);

  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 0.28, 7), matLeaf);
  stalk.position.y = 0.1;
  stalk.rotation.z = 0.18;
  stemGroup.add(stalk);

  for (let i = 0; i < 5; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 4), matLeaf);
    const ang = (i / 5) * Math.PI * 2;
    leaf.position.set(Math.cos(ang) * 0.2, 0.02, Math.sin(ang) * 0.2);
    leaf.rotation.z = -Math.PI / 2.2;
    leaf.rotation.y = -ang;
    stemGroup.add(leaf);
  }
  root.add(stemGroup);

  // Expressive Cartoon Eyes (facing +Z in local space)
  const matWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const matPupil = new THREE.MeshBasicMaterial({ color: 0x111111 });
  [-0.22, 0.22].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), matWhite);
    eye.position.set(ex, 0.78, 0.64);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), matPupil);
    pupil.position.set(ex, 0.78, 0.74);
    root.add(eye, pupil);
  });

  // Cosmetic Hats
  if (hat === 'chef') {
    const chefMat = new THREE.MeshStandardMaterial({ color: 0xf7f7f7, roughness: 0.8 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.26, 12), chefMat);
    band.position.y = 1.4;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), chefMat);
    puff.scale.set(1.1, 0.75, 1.1);
    puff.position.y = 1.62;
    root.add(band, puff);
  } else if (hat === 'shades') {
    const shadeMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.15, metalness: 0.8 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.19, 0.1), shadeMat);
    bar.position.set(0, 0.79, 0.72);
    root.add(bar);
  } else if (hat === 'crown') {
    const crownMat = new THREE.MeshStandardMaterial({ color: 0xffcc33, roughness: 0.25, metalness: 0.8 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.28, 7), crownMat);
    crown.position.y = 1.42;
    root.add(crown);
  }

  // Bruise spots (hidden at full HP, revealed as HP drops!)
  const bruiseMat = new THREE.MeshStandardMaterial({ color: 0x5c1814, roughness: 0.9 });
  const bruise1 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), bruiseMat);
  bruise1.scale.set(1, 0.6, 0.25);
  bruise1.position.set(0.44, 0.56, 0.45);
  bruise1.visible = false;
  const bruise2 = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), bruiseMat);
  bruise2.scale.set(0.8, 0.8, 0.25);
  bruise2.position.set(-0.42, 0.48, 0.46);
  bruise2.visible = false;
  root.add(bruise1, bruise2);

  // Held 3D Side Gun
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x262c30, roughness: 0.5, metalness: 0.6 });
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.85), gunMat);
  gun.position.set(0.72, 0.62, 0.36);
  gun.castShadow = true;
  root.add(gun);

  // Floating Name Tag
  const tag = makeNameSprite(name, labelColor);
  tag.position.set(0, 2.15, 0);
  root.add(tag);

  return { root, body, bodyMat, stemGroup, bruise1, bruise2, gun };
}

export class BotManager {
  constructor(scene, arena, fx, audio) {
    this.scene = scene;
    this.arena = arena;
    this.fx = fx;
    this.audio = audio;
    this.bots = [];
    this.hitMeshes = [];
    this.raycaster = new THREE.Raycaster();
  }

  spawnBots(mode) {
    this.clear();

    const skinKeys = Object.keys(SKIN_COLORS);
    for (let i = 0; i < 7; i++) {
      const team = mode === 'teams' ? (i < 3 ? 'red' : 'green') : `bot-${i}`;
      const skinKey =
        mode === 'teams'
          ? team === 'red'
            ? 'red'
            : 'green'
          : skinKeys[i % skinKeys.length];
      const colorHex = SKIN_COLORS[skinKey];
      const labelColor =
        mode === 'teams'
          ? team === 'red'
            ? '#ff7a70'
            : '#6ee88f'
          : '#ffe680';
      const hat = HATS[i % HATS.length];
      const weaponId = PRIMARY_CLASS_IDS[i % PRIMARY_CLASS_IDS.length];
      const name = BOT_NAMES[i];

      const visuals = createTomatoMesh(colorHex, hat, name, labelColor);
      this.scene.add(visuals.root);

      const bot = {
        id: `bot-${i}`,
        name,
        team,
        colorHex,
        weaponId,
        weapon: WEAPON_CLASSES[weaponId],
        ...visuals,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        yaw: 0,
        hp: 100,
        maxHp: 100,
        alive: true,
        respawnTimer: 0,
        fireCooldown: 0.8 + Math.random(),
        strafeDir: Math.random() < 0.5 ? 1 : -1,
        strafeTimer: 1.5,
        goal: new THREE.Vector3(),
        goalTimer: 0,
        hopPhase: Math.random() * 6,
        kills: 0,
        deaths: 0,
        score: 0,
      };

      bot.body.userData = { type: 'bot', bot, crit: false };
      bot.stemGroup.children.forEach((c) => {
        c.userData = { type: 'bot', bot, crit: true };
      });

      this._placeAtSpawn(bot, mode);
      this.bots.push(bot);
    }

    this._rebuildHitMeshes();
  }

  _placeAtSpawn(bot, mode) {
    const pool =
      mode === 'teams'
        ? this.arena.spawnPoints.filter((s) => s.team === bot.team)
        : this.arena.spawnPoints;
    const sp = pool[Math.floor(Math.random() * pool.length)];
    bot.pos.set(sp.x + (Math.random() - 0.5) * 3, sp.y + 0.1, sp.z + (Math.random() - 0.5) * 3);
    bot.vel.set(0, 0, 0);
    bot.hp = bot.maxHp;
    bot.alive = true;
    bot.root.visible = true;
    bot.root.position.copy(bot.pos);
    bot.bruise1.visible = false;
    bot.bruise2.visible = false;
    this._pickNewGoal(bot);
  }

  _pickNewGoal(bot) {
    // Roam around center terrace, ramps, jump pads, or flanks
    const spots = [
      [0, 0],
      [13.5, -11.5],
      [-13.5, 11.5],
      [0, -18],
      [0, 18],
      [-14, -10],
      [14, 10],
      [-14, 10],
      [14, -10],
      [-21, 0],
      [21, 0],
    ];
    const pick = spots[Math.floor(Math.random() * spots.length)];
    bot.goal.set(pick[0] + (Math.random() - 0.5) * 5, 0, pick[1] + (Math.random() - 0.5) * 5);
    bot.goalTimer = 3.5 + Math.random() * 3.5;
  }

  _rebuildHitMeshes() {
    this.hitMeshes = [];
    this.bots.forEach((b) => {
      if (b.alive) {
        this.hitMeshes.push(b.body, ...b.stemGroup.children);
      }
    });
  }

  getActiveHitMeshes() {
    return this.hitMeshes;
  }

  damageBot(bot, amount, attacker, weaponLabel, onEliminate) {
    if (!bot.alive) return false;
    bot.hp -= amount;

    // Update progressive tomato bruising visuals
    if (bot.hp <= 65) bot.bruise1.visible = true;
    if (bot.hp <= 35) bot.bruise2.visible = true;

    const hitPos = bot.pos.clone().add(new THREE.Vector3(0, 0.75, 0));
    if (bot.hp <= 0) {
      bot.alive = false;
      bot.deaths++;
      bot.root.visible = false;
      bot.respawnTimer = 3.2;
      this._rebuildHitMeshes();
      this.fx.spawnKetchupBurst(hitPos, bot.colorHex, true);
      onEliminate(attacker, bot, weaponLabel);
      return true;
    } else {
      this.fx.spawnKetchupBurst(hitPos, bot.colorHex, false);
      return false;
    }
  }

  update(dt, mode, player, onPlayerDamage, onEliminate) {
    const dir = new THREE.Vector3();

    this.bots.forEach((bot) => {
      if (!bot.alive) {
        bot.respawnTimer -= dt;
        if (bot.respawnTimer <= 0) {
          this._placeAtSpawn(bot, mode);
          this._rebuildHitMeshes();
        }
        return;
      }

      // 1. Find closest visible hostile (either player or enemy bot)
      let target = null;
      let bestDist = 42;

      const candidates = [];
      if (player.alive && (mode === 'ffa' || player.team !== bot.team)) {
        candidates.push({
          isPlayer: true,
          ref: player,
          pos: player.pos,
        });
      }
      this.bots.forEach((other) => {
        if (other === bot || !other.alive) return;
        if (mode === 'teams' && other.team === bot.team) return;
        candidates.push({
          isPlayer: false,
          ref: other,
          pos: other.pos,
        });
      });

      const eyePos = bot.pos.clone().add(new THREE.Vector3(0, 0.9, 0));
      for (const c of candidates) {
        const tPos = c.pos.clone().add(new THREE.Vector3(0, 0.85, 0));
        const d = eyePos.distanceTo(tPos);
        if (d < bestDist) {
          dir.subVectors(tPos, eyePos).normalize();
          this.raycaster.set(eyePos, dir);
          this.raycaster.far = d - 0.5;
          const blocked = this.raycaster.intersectObjects(this.arena.rayMeshes, false);
          if (blocked.length === 0) {
            bestDist = d;
            target = c;
          }
        }
      }

      // 2. Movement & Combat Strafe
      const moveSpeed = 6.8;
      if (target) {
        const dx = target.pos.x - bot.pos.x;
        const dz = target.pos.z - bot.pos.z;
        bot.yaw = Math.atan2(dx, dz);

        bot.strafeTimer -= dt;
        if (bot.strafeTimer <= 0) {
          bot.strafeDir *= -1;
          bot.strafeTimer = 1.1 + Math.random() * 1.4;
        }

        const fwdX = Math.sin(bot.yaw);
        const fwdZ = Math.cos(bot.yaw);
        const rightX = Math.cos(bot.yaw);
        const rightZ = -Math.sin(bot.yaw);

        const desiredRange = bot.weaponId === 'pulppump' ? 7 : bot.weaponId === 'seedshot' ? 22 : 14;
        const push = bestDist > desiredRange + 3 ? 0.75 : bestDist < desiredRange - 3 ? -0.6 : 0;

        bot.vel.x = (fwdX * push + rightX * bot.strafeDir * 0.75) * moveSpeed;
        bot.vel.z = (fwdZ * push + rightZ * bot.strafeDir * 0.75) * moveSpeed;

        // Fire at target!
        bot.fireCooldown -= dt;
        if (bot.fireCooldown <= 0) {
          const w = bot.weapon;
          bot.fireCooldown = Math.max(0.28, w.fireRate * 2.2) + Math.random() * 0.35;
          const aimStart = bot.pos.clone().add(new THREE.Vector3(0, 0.9, 0));
          const aimEnd = target.pos.clone().add(new THREE.Vector3(0, 0.85, 0));
          const aimDir = aimEnd.clone().sub(aimStart).normalize();

          // Slight inaccuracy so bots feel fair and arcade-fun
          aimDir.x += (Math.random() - 0.5) * 0.11;
          aimDir.y += (Math.random() - 0.5) * 0.08;
          aimDir.z += (Math.random() - 0.5) * 0.11;
          aimDir.normalize();

          if (w.type === 'rocket') {
            this.fx.spawnRocket(aimStart.clone().addScaledVector(aimDir, 0.9), aimDir, bot);
          } else {
            const hitRoll = Math.random() < (target.isPlayer ? 0.34 : 0.42);
            const traceEnd = hitRoll
              ? aimEnd
              : aimEnd.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.8, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 2.8));
            this.fx.spawnTracer(aimStart, traceEnd, bot.team === 'green' ? 0x8dff9b : 0xffaa70);

            if (hitRoll) {
              const dmg = Math.round(w.damage * (w.id === 'pulppump' ? 1.8 : 0.65));
              if (target.isPlayer) {
                onPlayerDamage(dmg, bot, w.name);
              } else {
                this.damageBot(target.ref, dmg, bot, w.name, onEliminate);
              }
            }
          }
        }
      } else {
        // Patrol / roam toward waypoint
        bot.goalTimer -= dt;
        const dx = bot.goal.x - bot.pos.x;
        const dz = bot.goal.z - bot.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 2.2 || bot.goalTimer <= 0) {
          this._pickNewGoal(bot);
        } else {
          bot.yaw = Math.atan2(dx, dz);
          bot.vel.x = (dx / dist) * moveSpeed;
          bot.vel.z = (dz / dist) * moveSpeed;
        }
      }

      // 3. Step arena physics + cute bouncy tomato hop
      const prevX = bot.pos.x;
      const prevZ = bot.pos.z;
      const { grounded } = this.arena.resolveMovement(bot.pos, bot.vel, 0.72, 1.45, dt);

      // Jump occasionally during fights or if stuck against a crate
      const moved = Math.hypot(bot.pos.x - prevX, bot.pos.z - prevZ);
      if (grounded && (moved < 0.02 || (target && Math.random() < dt * 0.9))) {
        bot.vel.y = 9.8;
        if (moved < 0.02) this._pickNewGoal(bot);
      }

      // Squash & stretch bounce animation
      bot.hopPhase += dt * 11;
      const bounce = grounded ? Math.abs(Math.sin(bot.hopPhase)) * 0.08 : 0;
      bot.root.position.set(bot.pos.x, bot.pos.y + bounce, bot.pos.z);
      bot.root.rotation.y = bot.yaw;
    });
  }

  clear() {
    this.bots.forEach((b) => this.scene.remove(b.root));
    this.bots = [];
    this.hitMeshes = [];
  }
}

import * as THREE from 'three';
import { getTerrainHeight } from './world.js';

export class EnemyManager {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;
    this.enemies = [];
    this.hitMeshes = [];
    this.tracers = [];
  }

  spawnGarrison(towerPositions, difficulty = 'tactical') {
    this.clear();

    const configs = [
      // 2 Watchtower Counter-Snipers
      {
        role: 'sniper',
        name: 'TOWER SNIPER ALPHA',
        pos: [towerPositions[0].x, towerPositions[0].y, towerPositions[0].z],
        fixedY: towerPositions[0].y,
        waypoints: null,
      },
      {
        role: 'sniper',
        name: 'TOWER SNIPER BRAVO',
        pos: [towerPositions[1].x, towerPositions[1].y, towerPositions[1].z],
        fixedY: towerPositions[1].y,
        waypoints: null,
      },
      // 2 High-Value Officer Targets (HVT)
      {
        role: 'hvt',
        name: 'CMDR. VOLKOV (HVT)',
        pos: [-8, 0, -132],
        waypoints: [
          [-14, -132],
          [10, -132],
          [10, -124],
          [-14, -128],
        ],
      },
      {
        role: 'hvt',
        name: 'COL. SOKOLOV (HVT)',
        pos: [-8, 0, -184],
        waypoints: [
          [-18, -184],
          [14, -180],
          [12, -166],
          [-12, -172],
        ],
      },
      // 6 Outpost Infantry Patrols (some near explosive barrels!)
      {
        role: 'guard',
        name: 'GATE SENTRY',
        pos: [-16, 0, -48],
        waypoints: [
          [-24, -48],
          [-14, -56],
          [8, -42],
          [-16, -40],
        ],
      },
      {
        role: 'guard',
        name: 'CONVOY GUARD',
        pos: [-12, 0, -64],
        waypoints: [
          [-22, -62],
          [-8, -74],
          [-18, -56],
        ],
      },
      {
        role: 'guard',
        name: 'EAST DEPOT GUARD',
        pos: [28, 0, -78],
        waypoints: [
          [22, -74],
          [34, -88],
          [24, -92],
        ],
      },
      {
        role: 'guard',
        name: 'BARRACKS PATROL',
        pos: [-32, 0, -104],
        waypoints: [
          [-34, -96],
          [-22, -114],
          [-36, -120],
        ],
      },
      {
        role: 'guard',
        name: 'HQ PERIMETER GUARD',
        pos: [20, 0, -122],
        waypoints: [
          [16, -118],
          [30, -138],
          [14, -148],
        ],
      },
      {
        role: 'guard',
        name: 'NORTH MOTOR GUARD',
        pos: [18, 0, -168],
        waypoints: [
          [10, -166],
          [36, -162],
          [22, -178],
        ],
      },
    ];

    configs.forEach((cfg, index) => {
      const enemy = this._createSoldier(cfg, index, difficulty);
      this.enemies.push(enemy);
      this.scene.add(enemy.root);
    });

    this._rebuildHitMeshes();
  }

  _createSoldier(cfg, index, difficulty) {
    const root = new THREE.Group();
    const gy = cfg.fixedY !== undefined ? cfg.fixedY : getTerrainHeight(cfg.pos[0], cfg.pos[2]);
    root.position.set(cfg.pos[0], gy, cfg.pos[2]);

    const isHvt = cfg.role === 'hvt';
    const isSniper = cfg.role === 'sniper';

    // Distinct high-readability tactical uniforms
    const matUniform = new THREE.MeshStandardMaterial({
      color: isHvt ? 0x262933 : isSniper ? 0x3b4836 : 0x454f3d,
      roughness: 0.82,
    });
    const matVest = new THREE.MeshStandardMaterial({
      color: isHvt ? 0x5c2020 : 0x2c302c,
      roughness: 0.72,
    });
    const matSkin = new THREE.MeshStandardMaterial({
      color: 0xd9b394,
      roughness: 0.75,
    });
    const matHelmet = new THREE.MeshStandardMaterial({
      color: isHvt ? 0xb52424 : 0x2f362e,
      roughness: 0.6,
    });
    const matGun = new THREE.MeshStandardMaterial({
      color: 0x1b1e20,
      roughness: 0.45,
      metalness: 0.65,
    });

    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    // Legs (animated during patrol)
    const legGeo = new THREE.BoxGeometry(0.22, 0.84, 0.24);
    legGeo.translate(0, -0.42, 0);
    const leftLeg = new THREE.Mesh(legGeo, matUniform);
    leftLeg.position.set(-0.15, 0.86, 0);
    leftLeg.castShadow = true;
    const rightLeg = new THREE.Mesh(legGeo, matUniform);
    rightLeg.position.set(0.15, 0.86, 0);
    rightLeg.castShadow = true;
    bodyPivot.add(leftLeg, rightLeg);

    // Torso & tactical chest rig
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.34), matVest);
    torso.position.set(0, 1.24, 0);
    torso.castShadow = true;
    bodyPivot.add(torso);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.17, 0.62, 0.18);
    armGeo.translate(0, -0.26, 0);
    const leftArm = new THREE.Mesh(armGeo, matUniform);
    leftArm.position.set(-0.37, 1.52, 0.05);
    leftArm.rotation.x = -0.35;
    const rightArm = new THREE.Mesh(armGeo, matUniform);
    rightArm.position.set(0.37, 1.52, 0.05);
    rightArm.rotation.x = -0.45;
    bodyPivot.add(leftArm, rightArm);

    // Head + Helmet / Officer Beret (generous crisp hitbox for 300m sniping)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 10), matSkin);
    head.position.set(0, 1.78, 0);
    head.castShadow = true;
    bodyPivot.add(head);

    const helmet = new THREE.Mesh(
      isHvt
        ? new THREE.CylinderGeometry(0.21, 0.19, 0.12, 10)
        : new THREE.SphereGeometry(0.215, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
      matHelmet
    );
    helmet.position.set(0, isHvt ? 1.94 : 1.81, 0);
    helmet.castShadow = true;
    bodyPivot.add(helmet);

    // Held Rifle
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, isSniper ? 1.15 : 0.82), matGun);
    rifle.position.set(0.22, 1.32, 0.42);
    bodyPivot.add(rifle);

    // Scope glint flare (visible when watchtower sniper is aiming at the player!)
    const glint = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 })
    );
    glint.position.set(0.22, 1.44, 0.72);
    glint.visible = false;
    bodyPivot.add(glint);

    // Muzzle flash mesh for return fire
    const muzzleFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffc857 })
    );
    muzzleFlash.position.set(0.22, 1.34, 0.95);
    muzzleFlash.visible = false;
    bodyPivot.add(muzzleFlash);

    const enemy = {
      id: `enemy-${index}`,
      name: cfg.name,
      role: cfg.role,
      root,
      bodyPivot,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      glint,
      muzzleFlash,
      position: root.position,
      fixedY: cfg.fixedY,
      waypoints: cfg.waypoints,
      wpIndex: 0,
      waitTimer: Math.random() * 2,
      walkPhase: Math.random() * Math.PI * 2,
      speed: isHvt ? 2.1 : 2.5,
      health: isHvt ? 120 : 100,
      maxHealth: isHvt ? 120 : 100,
      alive: true,
      tagged: isHvt && difficulty === 'marksman', // Auto-mark HVTs only on Marksman
      state: 'patrol', // 'patrol' | 'suspicious' | 'combat'
      alertTimer: 0,
      fireCooldown: 2.2 + Math.random() * 2.5,
      aimCharge: 0,
      flashTimer: 0,
      deathAngle: 0,
      hitParts: [head, helmet, torso, leftLeg, rightLeg, leftArm, rightArm],
    };

    head.userData = { type: 'enemy', enemy, zone: 'head' };
    helmet.userData = { type: 'enemy', enemy, zone: 'head' };
    torso.userData = { type: 'enemy', enemy, zone: 'torso' };
    leftLeg.userData = { type: 'enemy', enemy, zone: 'limb' };
    rightLeg.userData = { type: 'enemy', enemy, zone: 'limb' };
    leftArm.userData = { type: 'enemy', enemy, zone: 'limb' };
    rightArm.userData = { type: 'enemy', enemy, zone: 'limb' };

    return enemy;
  }

  _rebuildHitMeshes() {
    this.hitMeshes = [];
    this.enemies.forEach((e) => {
      if (e.alive) {
        this.hitMeshes.push(...e.hitParts);
      }
    });
  }

  getActiveHitMeshes() {
    return this.hitMeshes;
  }

  getAliveCount() {
    return this.enemies.filter((e) => e.alive).length;
  }

  getHvtStats() {
    const hvts = this.enemies.filter((e) => e.role === 'hvt');
    return {
      total: hvts.length,
      killed: hvts.filter((e) => !e.alive).length,
    };
  }

  getHighestAlertState() {
    let level = 'patrol';
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.state === 'combat') return 'combat';
      if (e.state === 'suspicious') level = 'suspicious';
    }
    return level;
  }

  // Alert enemies near a sound source, bullet impact, or loud gunshot
  notifyNoise(worldPos, radius, escalateToCombat = false) {
    this.enemies.forEach((e) => {
      if (!e.alive) return;
      const d = e.position.distanceTo(worldPos);
      if (d <= radius) {
        if (escalateToCombat || e.state === 'suspicious') {
          e.state = 'combat';
          e.alertTimer = 26;
        } else if (e.state === 'patrol') {
          e.state = 'suspicious';
          e.alertTimer = 14;
        }
      }
    });
  }

  applyDamage(enemy, zone, suppressed = true) {
    if (!enemy.alive) return { killed: false, damage: 0 };

    let damage = 0;
    if (zone === 'head') {
      damage = 200;
    } else if (zone === 'torso') {
      damage = suppressed ? 85 : 115;
    } else {
      damage = 45;
    }

    enemy.health -= damage;
    if (enemy.health <= 0) {
      enemy.alive = false;
      enemy.glint.visible = false;
      enemy.muzzleFlash.visible = false;
      this._rebuildHitMeshes();

      // Nearby allies witnessing a kill become suspicious
      this.notifyNoise(enemy.position, 28, false);
      return { killed: true, damage };
    } else {
      // Wounded enemy immediately enters combat & alerts close squadmates
      enemy.state = 'combat';
      enemy.alertTimer = 30;
      this.notifyNoise(enemy.position, 42, true);
      return { killed: false, damage };
    }
  }

  killInBlast(origin, radius) {
    const killedList = [];
    this.enemies.forEach((e) => {
      if (!e.alive) return;
      if (e.position.distanceTo(origin) <= radius) {
        e.health = 0;
        e.alive = false;
        e.glint.visible = false;
        e.muzzleFlash.visible = false;
        killedList.push(e);
      }
    });
    if (killedList.length > 0) {
      this._rebuildHitMeshes();
    }
    // Explosion alerts the entire garrison!
    this.notifyNoise(origin, 260, true);
    return killedList;
  }

  update(dt, playerPos, playerStance, difficulty, onPlayerHit) {
    const toPlayer = new THREE.Vector3();

    const accuracyBase =
      difficulty === 'ghost' ? 0.36 : difficulty === 'tactical' ? 0.22 : 0.12;
    const stanceEvasion =
      playerStance === 'prone' ? 0.45 : playerStance === 'crouch' ? 0.72 : 1.0;

    this.enemies.forEach((e) => {
      if (!e.alive) {
        // Smooth fall onto ground
        if (e.deathAngle < Math.PI / 2) {
          e.deathAngle = Math.min(Math.PI / 2, e.deathAngle + dt * 5.2);
          e.bodyPivot.rotation.x = -e.deathAngle;
          e.bodyPivot.position.y = -Math.sin(e.deathAngle) * 0.15;
        }
        return;
      }

      // Flash decay
      if (e.flashTimer > 0) {
        e.flashTimer -= dt;
        if (e.flashTimer <= 0) e.muzzleFlash.visible = false;
      }

      toPlayer.subVectors(playerPos, e.position);
      const distToPlayer = toPlayer.length();
      const angleToPlayer = Math.atan2(toPlayer.x, toPlayer.z);

      // Alert timer decay (if player relocates / stays quiet, heat cools slightly)
      if (e.alertTimer > 0) {
        e.alertTimer -= dt;
        if (e.alertTimer <= 0) {
          e.state = e.state === 'combat' ? 'suspicious' : 'patrol';
          e.alertTimer = e.state === 'suspicious' ? 10 : 0;
          e.glint.visible = false;
        }
      }

      if (e.state === 'patrol') {
        e.glint.visible = false;
        if (e.waypoints && e.waypoints.length > 0) {
          this._stepPatrol(e, dt, 1.0);
        } else {
          // Watchtower lookout scans slowly left/right facing the ridge (+Z)
          e.walkPhase += dt * 0.7;
          e.root.rotation.y = Math.sin(e.walkPhase) * 0.65;
          this._resetLimbs(e, dt);
        }
      } else if (e.state === 'suspicious') {
        // Pause and face the ridge scanning for the sniper
        e.root.rotation.y = lerpAngle(e.root.rotation.y, angleToPlayer, dt * 3.5);
        this._resetLimbs(e, dt);
        e.glint.visible = false;
      } else if (e.state === 'combat') {
        // Face player ridge; mobile guards strafe/jog between waypoints faster
        e.root.rotation.y = lerpAngle(e.root.rotation.y, angleToPlayer, dt * 6);
        if (e.waypoints && e.waypoints.length > 0) {
          this._stepPatrol(e, dt, 1.55, false);
        } else {
          this._resetLimbs(e, dt);
        }

        // Return fire logic
        e.fireCooldown -= dt;
        if (e.role === 'sniper' && e.fireCooldown < 1.15 && e.fireCooldown > 0) {
          // Bright scope glint warning before watchtower sniper shoots!
          e.glint.visible = true;
          e.glint.rotation.y += dt * 8;
        } else {
          e.glint.visible = false;
        }

        if (e.fireCooldown <= 0) {
          const isSniper = e.role === 'sniper';
          e.fireCooldown = isSniper
            ? 3.8 + Math.random() * 2.2
            : 2.8 + Math.random() * 3.0;
          e.muzzleFlash.visible = true;
          e.flashTimer = 0.09;

          const hitChance =
            accuracyBase * stanceEvasion * (isSniper ? 1.55 : 0.7) * Math.min(1, 260 / Math.max(120, distToPlayer));
          const didHit = Math.random() < hitChance;

          // Spawn visible red enemy tracer arcing up toward the ridge!
          const start = e.position.clone().add(new THREE.Vector3(0, 1.45, 0));
          const end = playerPos.clone().add(
            didHit
              ? new THREE.Vector3(0, -0.15, 0)
              : new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.3) * 3, (Math.random() - 0.5) * 4)
          );
          this._spawnEnemyTracer(start, end);
          this.audio.playEnemyShot(distToPlayer, !didHit && Math.random() < 0.65);

          if (didHit) {
            const dmg = isSniper
              ? difficulty === 'ghost'
                ? 34
                : 22
              : difficulty === 'ghost'
                ? 16
                : 10;
            onPlayerHit(dmg, e.name);
          }
        }
      }
    });

    // Update enemy tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.age += dt;
      if (tr.age >= tr.maxAge) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        tr.line.material.dispose();
        this.tracers.splice(i, 1);
      } else {
        tr.line.material.opacity = (1 - tr.age / tr.maxAge) * 0.8;
      }
    }
  }

  _stepPatrol(e, dt, speedMult = 1.0, faceMovement = true) {
    if (e.waitTimer > 0 && speedMult === 1.0) {
      e.waitTimer -= dt;
      this._resetLimbs(e, dt);
      return;
    }

    const [tx, tz] = e.waypoints[e.wpIndex];
    const dx = tx - e.position.x;
    const dz = tz - e.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.8) {
      e.wpIndex = (e.wpIndex + 1) % e.waypoints.length;
      e.waitTimer = 1.6 + Math.random() * 2.4;
      return;
    }

    const step = Math.min(dist, e.speed * speedMult * dt);
    e.position.x += (dx / dist) * step;
    e.position.z += (dz / dist) * step;
    e.position.y = getTerrainHeight(e.position.x, e.position.z);

    if (faceMovement) {
      const moveAngle = Math.atan2(dx, dz);
      e.root.rotation.y = lerpAngle(e.root.rotation.y, moveAngle, dt * 5);
    }

    // Walking limb stride animation
    e.walkPhase += dt * 7.2 * speedMult;
    const swing = Math.sin(e.walkPhase) * 0.55;
    e.leftLeg.rotation.x = swing;
    e.rightLeg.rotation.x = -swing;
  }

  _resetLimbs(e, dt) {
    e.leftLeg.rotation.x = THREE.MathUtils.lerp(e.leftLeg.rotation.x, 0, dt * 8);
    e.rightLeg.rotation.x = THREE.MathUtils.lerp(e.rightLeg.rotation.x, 0, dt * 8);
  }

  _spawnEnemyTracer(start, end) {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({
      color: 0xff5a42,
      transparent: true,
      opacity: 0.8,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, age: 0, maxAge: 0.22 });
  }

  clear() {
    this.enemies.forEach((e) => this.scene.remove(e.root));
    this.enemies = [];
    this.hitMeshes = [];
    this.tracers.forEach((t) => this.scene.remove(t.line));
    this.tracers = [];
  }
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * Math.min(1, t);
}

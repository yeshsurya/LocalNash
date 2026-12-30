import * as THREE from 'three';
import { LANES, TRAIN_HEIGHT } from './track.js';

const GRAVITY = 38;
const BASE_JUMP_VEL = 13.4;
const BOOTS_JUMP_VEL = 17.6;

export class RunnerController {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;

    // Articulated 3D Cyber-Runner + Pulse Hoverboard + Sky-Glider Jetpack + Pursuer Drone
    this.root = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);
    this._buildRunnerModel();
    this.scene.add(this.root);

    this._buildPursuerDrone();
    this.particles = [];

    this.reset();
  }

  _buildRunnerModel() {
    const matJacket = new THREE.MeshStandardMaterial({ color: 0x1b2438, roughness: 0.55 });
    const matNeon = new THREE.MeshStandardMaterial({
      color: 0x2cf4ff,
      emissive: 0x2cf4ff,
      emissiveIntensity: 1.3,
    });
    const matMagenta = new THREE.MeshStandardMaterial({
      color: 0xff3e9d,
      emissive: 0xff3e9d,
      emissiveIntensity: 1.0,
    });
    const matPants = new THREE.MeshStandardMaterial({ color: 0x141824, roughness: 0.75 });
    const matShoe = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
    const matHelmet = new THREE.MeshStandardMaterial({ color: 0xeaf4ff, roughness: 0.25, metalness: 0.35 });

    // Legs
    const legGeo = new THREE.BoxGeometry(0.24, 0.78, 0.26);
    legGeo.translate(0, -0.39, 0);
    this.leftLeg = new THREE.Mesh(legGeo, matPants);
    this.leftLeg.position.set(-0.18, 0.82, 0);
    this.rightLeg = new THREE.Mesh(legGeo, matPants);
    this.rightLeg.position.set(0.18, 0.82, 0);

    // Glowing Sneakers
    const shoeGeo = new THREE.BoxGeometry(0.26, 0.16, 0.42);
    const lShoe = new THREE.Mesh(shoeGeo, matShoe);
    lShoe.position.set(0, -0.74, -0.06);
    const rShoe = new THREE.Mesh(shoeGeo, matShoe);
    rShoe.position.set(0, -0.74, -0.06);
    this.leftLeg.add(lShoe);
    this.rightLeg.add(rShoe);

    // Torso / Cyber Hoodie
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.36), matJacket);
    torso.position.set(0, 1.18, 0);
    torso.castShadow = true;

    const spineStripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.06), matNeon);
    spineStripe.position.set(0, 1.18, 0.19);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.18, 0.62, 0.2);
    armGeo.translate(0, -0.26, 0);
    this.leftArm = new THREE.Mesh(armGeo, matJacket);
    this.leftArm.position.set(-0.42, 1.46, 0);
    this.rightArm = new THREE.Mesh(armGeo, matJacket);
    this.rightArm.position.set(0.42, 1.46, 0);

    // Sleek Visor Helmet
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), matHelmet);
    head.position.set(0, 1.76, 0);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.13, 0.2), matMagenta);
    visor.position.set(0, 1.76, -0.16);

    // Sky-Glider Jetpack (visible during Jetpack powerup)
    this.jetpackGroup = new THREE.Group();
    this.jetpackGroup.position.set(0, 1.22, 0.28);
    [-0.18, 0.18].forEach((tx) => {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.52, 8), matHelmet);
      tank.position.x = tx;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.55, 8), matNeon);
      flame.rotation.x = Math.PI;
      flame.position.set(tx, -0.48, 0);
      this.jetpackGroup.add(tank, flame);
    });
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.08, 0.42), matNeon);
    wing.position.set(0, 0.14, 0.05);
    this.jetpackGroup.add(wing);
    this.jetpackGroup.visible = false;

    // Pulse Hoverboard (hovering under runner's feet when activated!)
    this.boardGroup = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 1.85), matJacket);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.06, 1.92), matNeon);
    const thruster = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.25), matMagenta);
    thruster.position.set(0, -0.02, 0.92);
    this.boardGroup.add(deck, rim, thruster);
    this.boardGroup.position.set(0, 0.14, 0);
    this.boardGroup.visible = false;

    this.bodyGroup.add(
      this.leftLeg,
      this.rightLeg,
      torso,
      spineStripe,
      this.leftArm,
      this.rightArm,
      head,
      visor,
      this.jetpackGroup
    );
    this.root.add(this.boardGroup);
  }

  _buildPursuerDrone() {
    this.drone = new THREE.Group();
    const shell = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.52, 1),
      new THREE.MeshStandardMaterial({ color: 0x202736, metalness: 0.7, roughness: 0.3 })
    );
    shell.scale.set(1.3, 0.72, 1.1);
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xff2a55 })
    );
    eye.position.set(0, 0, -0.52);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.05, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0xff3e6c })
    );
    halo.rotation.x = Math.PI / 2;
    this.drone.add(shell, eye, halo);
    this.drone.position.set(0, 2.4, 5.5);
    this.scene.add(this.drone);
  }

  reset() {
    this.lane = 1;
    this.prevLane = 1;
    this.pos = new THREE.Vector3(LANES[1], 0, 0);
    this.velY = 0;
    this.grounded = true;
    this.groundHeight = 0;

    // FSM & Parkour timers
    this.rollTimer = 0;
    this.wallRunTimer = 0;
    this.wallRunSide = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.rollBufferTimer = 0;
    this.usedDoubleJump = false;

    // Active Pulse Hoverboard & Power-Ups
    this.boardCharge = 100; // Start with 1 full board ready to showcase immediately!
    this.boardActiveTimer = 0;
    this.invulnTimer = 0;
    this.powerups = {
      jetpack: 0,
      magnet: 0,
      boots: 0,
      double: 0,
    };

    // Reactive Pursuer Drone heat (0 = far behind, 1 = right on tail!)
    this.stumbleHeat = 0.65; // Appears close at run start for classic chase opening!
    this.runCycle = 0;
    this.bankAngle = 0;

    this.boardGroup.visible = false;
    this.jetpackGroup.visible = false;
    this.bodyGroup.scale.set(1, 1, 1);
    this.bodyGroup.rotation.set(0, 0, 0);
    this.root.position.copy(this.pos);
    this.drone.position.set(0, 2.4, 4.2);

    this.particles.forEach((p) => this.scene.remove(p.mesh));
    this.particles = [];
  }

  // Input handlers with 120ms pre-landing buffer
  moveLane(dir) {
    const next = THREE.MathUtils.clamp(this.lane + dir, 0, 2);
    if (next !== this.lane) {
      this.prevLane = this.lane;
      this.lane = next;
      this.bankAngle = -dir * 0.28;
      this.audio.playLane();
    }
  }

  requestJump() {
    this.jumpBufferTimer = 0.13;
  }

  requestRollOrSlam() {
    if (this.powerups.jetpack > 0) return;
    if (!this.grounded) {
      // Mid-air fast-fall slam!
      this.velY = -30;
      this.rollBufferTimer = 0.22;
      this.audio.playRoll();
    } else {
      this._startRoll();
    }
  }

  activateHoverboard() {
    if (this.boardActiveTimer > 0 || this.boardCharge < 100) return false;
    this.boardCharge = 0;
    this.boardActiveTimer = 12.0;
    this.usedDoubleJump = false;
    this.audio.playHoverboard();
    this.spawnSparks(this.pos, 0x2cf4ff, 16);
    return true;
  }

  grantPowerup(type) {
    const durations = { jetpack: 7.0, magnet: 10.0, boots: 10.0, double: 12.0 };
    this.powerups[type] = durations[type] || 8.0;
    if (type === 'jetpack') {
      this.rollTimer = 0;
      this.velY = 0;
      this.grounded = false;
    }
    this.audio.playPowerup();
    this.spawnSparks(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0xffd447, 14);
  }

  addBoardCharge(amount) {
    if (this.boardActiveTimer <= 0) {
      this.boardCharge = Math.min(100, this.boardCharge + amount);
    }
  }

  _startRoll() {
    this.rollTimer = 0.62;
    this.rollBufferTimer = 0;
    this.audio.playRoll();
  }

  _executeJump() {
    const superJump = this.powerups.boots > 0;
    this.velY = superJump ? BOOTS_JUMP_VEL : BASE_JUMP_VEL;
    this.grounded = false;
    this.coyoteTimer = 0;
    this.rollTimer = 0;
    this.jumpBufferTimer = 0;
    this.audio.playJump(superJump);
    this.spawnSparks(this.pos, superJump ? 0x54ff8a : 0x2cf4ff, 8);
  }

  spawnSparks(origin, colorHex = 0x2cf4ff, count = 10) {
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 8,
        Math.random() * 6 + 1.5,
        (Math.random() - 0.5) * 6 + 4
      );
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, age: 0, maxAge: 0.38 + Math.random() * 0.2 });
    }
  }

  update(dt, elapsed, speed, track, callbacks) {
    // 1. Decay timers & power-ups
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer -= dt;
    if (this.rollBufferTimer > 0) this.rollBufferTimer -= dt;
    if (this.rollTimer > 0) this.rollTimer -= dt;
    if (this.wallRunTimer > 0) this.wallRunTimer -= dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.boardActiveTimer > 0) {
      this.boardActiveTimer = Math.max(0, this.boardActiveTimer - dt);
    } else {
      // Passive trickling charge while sprinting
      this.boardCharge = Math.min(100, this.boardCharge + dt * 3.2);
    }

    Object.keys(this.powerups).forEach((k) => {
      if (this.powerups[k] > 0) {
        this.powerups[k] = Math.max(0, this.powerups[k] - dt);
      }
    });

    // Pursuer Drone heat cools down smoothly if you run clean!
    this.stumbleHeat = Math.max(0, this.stumbleHeat - dt * 0.11);

    // 2. Smooth Horizontal Lane Snapping
    const targetX = LANES[this.lane];
    this.pos.x = THREE.MathUtils.lerp(this.pos.x, targetX, Math.min(1, dt * 18));
    this.bankAngle = THREE.MathUtils.lerp(this.bankAngle, 0, Math.min(1, dt * 10));

    // 3. Evaluate Support Surface Height under Runner (Ground, Ramp, or Train Roof)
    const isJetpack = this.powerups.jetpack > 0;
    let supportY = 0;

    if (!isJetpack) {
      for (const ch of track.chunks) {
        for (const obs of ch.obstacles) {
          if (obs.cleared) continue;
          const ox = LANES[obs.lane];
          if (Math.abs(this.pos.x - ox) > 1.28) continue;

          if (obs.kind === 'ramp') {
            const zStart = ch.zFront + obs.localZStart;
            const zEnd = ch.zFront + obs.localZEnd;
            if (0 <= zStart + 0.5 && 0 >= zEnd - 0.5) {
              const t = THREE.MathUtils.clamp((zStart - 0) / (zStart - zEnd), 0, 1);
              const rampY = t * obs.height;
              if (this.pos.y + 1.1 >= rampY) {
                supportY = Math.max(supportY, rampY);
              }
            }
          } else if (obs.kind === 'train') {
            const wz = ch.zFront + obs.localZ;
            const halfL = obs.length / 2;
            if (0 >= wz - halfL - 0.4 && 0 <= wz + halfL + 0.4) {
              if (this.pos.y + 0.65 >= obs.height) {
                supportY = Math.max(supportY, obs.height);
              }
            }
          }
        }
      }
    }

    // 4. Vertical Physics, Coyote Time, Buffered Jumps & Double-Jump
    if (isJetpack) {
      this.pos.y = THREE.MathUtils.lerp(this.pos.y, 9.2, Math.min(1, dt * 6));
      this.velY = 0;
      this.grounded = false;
    } else {
      if (this.grounded) {
        this.coyoteTimer = 0.095;
        this.usedDoubleJump = false;
      } else if (this.coyoteTimer > 0) {
        this.coyoteTimer -= dt;
      }

      // Execute buffered jump (ground/coyote jump OR Pulse Board double jump!)
      if (this.jumpBufferTimer > 0) {
        if (this.grounded || this.coyoteTimer > 0) {
          this._executeJump();
        } else if (this.boardActiveTimer > 0 && !this.usedDoubleJump) {
          this.usedDoubleJump = true;
          this._executeJump();
          callbacks.onStyle('PULSE DOUBLE-JUMP +50', 50);
        }
      }

      this.velY -= GRAVITY * dt;
      this.pos.y += this.velY * dt;

      if (this.pos.y <= supportY) {
        this.pos.y = supportY;
        this.velY = 0;
        if (!this.grounded && this.rollBufferTimer > 0) {
          this._startRoll();
        }
        this.grounded = true;
      } else {
        this.grounded = false;
      }
    }

    // 5. Obstacle Collision, Wall-Run Saves & Near-Miss Detection
    if (!isJetpack && this.invulnTimer <= 0) {
      const playerMinY = this.pos.y + 0.1;
      const playerMaxY = this.pos.y + (this.rollTimer > 0 ? 0.85 : 1.72);

      for (const ch of track.chunks) {
        for (const obs of ch.obstacles) {
          if (obs.cleared || obs.kind === 'ramp') continue;
          const wz = ch.zFront + obs.localZ;
          const halfL = obs.length / 2;

          // Only test obstacles near z = 0
          if (wz + halfL < -0.9 || wz - halfL > 0.9) continue;

          const ox = LANES[obs.lane];
          const dx = Math.abs(this.pos.x - ox);
          const halfW = obs.width / 2;

          // Near-Miss check (grazing in adjacent lane!)
          if (!obs.nearMissed && dx > halfW + 0.15 && dx < halfW + 1.8 && Math.abs(wz) < halfL + 0.5) {
            obs.nearMissed = true;
            this.addBoardCharge(10);
            this.audio.playNearMiss();
            this.spawnSparks(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0xffd447, 7);
            callbacks.onStyle('CLOSE CALL +100', 100);
          }

          if (dx >= halfW + 0.25) continue;

          if (obs.kind === 'train') {
            // Safe if surfing on top of roof!
            if (this.pos.y >= obs.height - 0.5) continue;

            // Check if this is a SIDE graze (switched into train flank mid-collision) vs HEAD-ON hit!
            const frontFaceZ = wz + halfL;
            const isSideImpact = frontFaceZ > 0.75 && this.lane !== this.prevLane;

            if (isSideImpact) {
              // Expressive Reimagined Mechanic: WALL-RUN SAVE if mid-air, or Stumble bounce if grounded!
              const bounceBackDir = Math.sign(LANES[this.prevLane] - ox) || 1;
              this.lane = this.prevLane;
              this.invulnTimer = 0.36;

              if (!this.grounded && this.pos.y > 0.35) {
                this.wallRunTimer = 0.42;
                this.wallRunSide = -bounceBackDir;
                this.velY = Math.max(this.velY, 8.2);
                this.addBoardCharge(18);
                this.audio.playWallRun();
                this.spawnSparks(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0x2cf4ff, 14);
                callbacks.onStyle('WALL-RUN SAVE! +150', 150, true);
              } else {
                this._handleStumble(callbacks);
              }
              break;
            } else {
              // Head-on train collision!
              this._handleCrash(track, callbacks, 'COLLIDED WITH MAGLEV');
              return;
            }
          } else {
            // Low or High Barrier vertical overlap check
            if (playerMaxY > obs.minY + 0.08 && playerMinY < obs.maxY - 0.08) {
              if (obs.kind === 'barrier_low' && playerMinY > obs.maxY - 0.42) {
                // Clipped top edge of barrier -> stumble instead of unfair death!
                obs.cleared = true;
                this._handleStumble(callbacks);
              } else {
                this._handleCrash(track, callbacks, 'HIT RAIL BARRIER');
                return;
              }
            }
          }
        }
      }
    }

    // 6. Animate Runner, Hoverboard, Jetpack, Pursuer Drone & Particles
    this.runCycle += dt * (speed * 0.44);
    const onBoard = this.boardActiveTimer > 0;
    this.boardGroup.visible = onBoard && !isJetpack;
    this.jetpackGroup.visible = isJetpack;

    if (this.rollTimer > 0) {
      this.bodyGroup.scale.set(1.08, 0.52, 1.08);
      this.bodyGroup.position.y = 0;
      this.bodyGroup.rotation.x = -0.35;
    } else if (isJetpack) {
      this.bodyGroup.scale.set(1, 1, 1);
      this.bodyGroup.rotation.x = -0.55;
      this.leftLeg.rotation.x = 0.25;
      this.rightLeg.rotation.x = 0.12;
      this.leftArm.rotation.x = -0.4;
      this.rightArm.rotation.x = -0.4;
    } else if (onBoard) {
      this.bodyGroup.scale.set(1, 1, 1);
      this.bodyGroup.position.y = 0.22 + Math.sin(elapsed * 10) * 0.05;
      this.bodyGroup.rotation.x = -0.1;
      this.bodyGroup.rotation.y = 0.52;
      this.leftLeg.rotation.x = 0.15;
      this.rightLeg.rotation.x = -0.15;
      this.leftArm.rotation.z = 0.45;
      this.rightArm.rotation.z = -0.45;
    } else {
      this.bodyGroup.scale.set(1, 1, 1);
      this.bodyGroup.position.y = 0;
      this.bodyGroup.rotation.y = 0;
      this.bodyGroup.rotation.x = -0.14;
      this.leftArm.rotation.z = 0;
      this.rightArm.rotation.z = 0;

      if (this.grounded) {
        const swing = Math.sin(this.runCycle) * 0.92;
        this.leftLeg.rotation.x = swing;
        this.rightLeg.rotation.x = -swing;
        this.leftArm.rotation.x = -swing * 0.85;
        this.rightArm.rotation.x = swing * 0.85;
      } else {
        this.leftLeg.rotation.x = 0.45;
        this.rightLeg.rotation.x = -0.35;
        this.leftArm.rotation.x = -0.65;
        this.rightArm.rotation.x = -0.45;
      }
    }

    const wallTilt = this.wallRunTimer > 0 ? this.wallRunSide * 0.46 : 0;
    this.bodyGroup.rotation.z = this.bankAngle + wallTilt;
    this.root.position.copy(this.pos);

    // Pursuer Hover-Drone tracks player smoothly (closes in on stumbles!)
    const desiredDroneZ = isJetpack ? 11.5 : 8.5 - this.stumbleHeat * 5.8;
    const desiredDroneY = this.pos.y + 2.3 + Math.sin(elapsed * 5.2) * 0.25;
    this.drone.position.x = THREE.MathUtils.lerp(this.drone.position.x, this.pos.x, Math.min(1, dt * 6));
    this.drone.position.y = THREE.MathUtils.lerp(this.drone.position.y, desiredDroneY, Math.min(1, dt * 6));
    this.drone.position.z = THREE.MathUtils.lerp(this.drone.position.z, desiredDroneZ, Math.min(1, dt * 4));
    this.drone.rotation.y = Math.sin(elapsed * 2) * 0.2;

    // Update spark particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 18 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.material.opacity = 1 - p.age / p.maxAge;
    }
  }

  _handleStumble(callbacks) {
    this.invulnTimer = 0.55;
    if (this.stumbleHeat > 0.58) {
      this._handleCrash(null, callbacks, 'INTERCEPTED BY PURSUER DRONE');
      return;
    }
    this.stumbleHeat = 1.0;
    this.audio.playStumble();
    this.spawnSparks(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0xff3e6c, 12);
    callbacks.onStumble();
  }

  _handleCrash(track, callbacks, reason) {
    // Active Pulse Hoverboard absorbs a fatal crash & unleashes a clearing shockwave!
    if (this.boardActiveTimer > 0) {
      this.boardActiveTimer = 0;
      this.invulnTimer = 1.1;
      this.stumbleHeat = 0.2;
      if (track) track.clearNearbyObstacles(32);
      this.audio.playShieldBreak();
      this.spawnSparks(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0x2cf4ff, 26);
      callbacks.onShieldSave();
      return;
    }

    this.audio.playCrash();
    this.spawnSparks(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0xff3e9d, 28);
    callbacks.onCrash(reason);
  }
}

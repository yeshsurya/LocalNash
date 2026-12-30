import * as THREE from 'three';
import { LANES } from './track.js';
import { buildCourier, buildDrone, buildHoverboard, buildJetpack, HIP_Y } from './runnerModel.js';
import { softBlob } from './textures.js';

const GRAVITY = 38;
const BASE_JUMP_VEL = 13.4;
const BOOTS_JUMP_VEL = 17.6;

export class RunnerController {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;

    // Jointed courier + Pulse Hoverboard + Sky-Glider Jetpack + Pursuer Drone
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
    this.rig = buildCourier();
    this.bodyGroup.add(this.rig.body);

    this.jetpackGroup = buildJetpack();
    this.jetpackGroup.position.set(0, 0.26, 0.36);
    this.jetpackGroup.visible = false;
    this.rig.spine.add(this.jetpackGroup);

    this.boardGroup = buildHoverboard();
    this.boardGroup.position.set(0, 0.2, 0);
    this.boardGroup.visible = false;
    this.root.add(this.boardGroup);

    // Contact shadow: grounds the runner where the sun shadow is weak
    this.contact = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.35).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: softBlob(), transparent: true, depthWrite: false })
    );
    this.contact.renderOrder = 2;
    this.scene.add(this.contact);

    this.sparkGeo = new THREE.BoxGeometry(0.014, 0.014, 0.1);
  }

  // Ease joints toward a target pose, so states blend instead of snapping
  _setPose(target, rate) {
    for (const [name, [x, y = 0, z = 0]] of Object.entries(target)) {
      const r = this.rig[name].rotation;
      r.x += (x - r.x) * rate;
      r.y += (y - r.y) * rate;
      r.z += (z - r.z) * rate;
    }
  }

  _animateRunner(dt, elapsed, speed, onBoard, isJetpack) {
    const rolling = this.rollTimer > 0;
    const k = Math.min(1, dt * 16);
    let lean = 0;
    let yaw = 0;
    let height = 0;

    if (rolling) {
      // Tucked shoulder roll: one full turn about the body's centre
      const t = 1 - this.rollTimer / 0.62;
      const spin = -Math.PI * 2 * (t * t * (3 - 2 * t));
      this._setPose({
        hips: [0], spine: [-0.95], neck: [-0.6],
        leftLeg: [2.05], rightLeg: [2.1], leftKnee: [-2.2], rightKnee: [-2.15],
        leftArm: [1.2, 0, 0.2], rightArm: [1.2, 0, -0.2], leftElbow: [1.4], rightElbow: [1.4],
        leftFoot: [-0.3], rightFoot: [-0.3],
      }, Math.min(1, dt * 26));
      const c = HIP_Y;
      this.bodyGroup.rotation.set(spin, 0, 0);
      this.bodyGroup.position.set(0, 0.42 - Math.cos(spin) * c, -Math.sin(spin) * c);
      return;
    }

    if (isJetpack) {
      const sway = Math.sin(elapsed * 2.6) * 0.05;
      this._setPose({
        hips: [0], spine: [0.1 + sway], neck: [0.6],
        leftLeg: [-0.12 + sway, 0, -0.06], rightLeg: [-0.02 - sway, 0, 0.06], leftKnee: [-0.35], rightKnee: [-0.55],
        leftArm: [-0.35, 0, -0.55], rightArm: [-0.35, 0, 0.55], leftElbow: [0.35], rightElbow: [0.35],
        leftFoot: [-0.6], rightFoot: [-0.6],
      }, k);
      lean = -0.95;
      height = 0.1;
    } else if (onBoard) {
      const bob = Math.sin(elapsed * 5) * 0.05;
      this._setPose({
        hips: [0], spine: [-0.28 + bob], neck: [0.15, 0.95],
        leftLeg: [0.55 + bob, 0, -0.42], rightLeg: [0.55 + bob, 0, 0.42], leftKnee: [-0.95 - bob], rightKnee: [-0.95 - bob],
        leftArm: [0.2, 0, -0.95 + bob], rightArm: [0.1, 0, 0.9 - bob], leftElbow: [0.5], rightElbow: [0.6],
        leftFoot: [0.4], rightFoot: [0.4],
      }, k);
      yaw = -1.15; // stand sideways, look ahead
      height = 0.15 + Math.sin(elapsed * 5) * 0.025;
    } else if (this.grounded || this.wallRunTimer > 0) {
      // Sprint cycle. Phase 0 = thigh passing under the body on its way forward.
      const leg = (ph) => {
        const s = Math.sin(ph);
        const c = Math.cos(ph);
        const swing = Math.max(0, c); // recovery half of the stride
        return {
          thigh: 0.28 + s * 0.82,
          knee: -(0.32 + swing * 1.45 + Math.max(0, -s) * 0.28 - Math.max(0, s) * 0.12),
          foot: -0.12 + Math.max(0, s) * 0.32 - Math.max(0, -s) * 0.62,
        };
      };
      const ph = this.runCycle;
      const l = leg(ph);
      const r = leg(ph + Math.PI);
      const s = Math.sin(ph);
      const rate = Math.min(1, dt * 34);
      this._setPose({
        hips: [0, s * 0.14, Math.cos(ph) * 0.05], spine: [-0.2, -s * 0.3, -Math.cos(ph) * 0.05], neck: [0.2, s * 0.15],
        leftLeg: [l.thigh], rightLeg: [r.thigh], leftKnee: [l.knee], rightKnee: [r.knee], leftFoot: [l.foot], rightFoot: [r.foot],
        leftArm: [-0.1 - s * 0.85, 0, -0.14], rightArm: [-0.1 + s * 0.85, 0, 0.14],
        leftElbow: [1.55 - s * 0.3], rightElbow: [1.55 + s * 0.3],
      }, rate);
      lean = -0.1;
      height = -0.05 + Math.abs(Math.cos(ph)) * 0.07;
    } else {
      const rising = THREE.MathUtils.clamp(this.velY / 13, -1, 1);
      this._setPose({
        hips: [0], spine: [-0.22 - rising * 0.1], neck: [0.2],
        leftLeg: [1.15 + rising * 0.2], rightLeg: [-0.25 - rising * 0.3], leftKnee: [-1.35], rightKnee: [-0.75],
        leftArm: [-0.7, 0, -0.5], rightArm: [0.9, 0, 0.45], leftElbow: [0.9], rightElbow: [1.1],
        leftFoot: [-0.2], rightFoot: [-0.55],
      }, k);
      lean = -0.12;
    }

    const wallTilt = this.wallRunTimer > 0 ? this.wallRunSide * 0.46 : 0;
    const rot = this.bodyGroup.rotation;
    // Coming out of a roll the spin is a whole turn, so drop it instead of unwinding
    if (rot.x < -Math.PI) rot.x += Math.PI * 2;
    rot.x += (lean - rot.x) * k;
    rot.y += (yaw - rot.y) * k;
    rot.z = this.bankAngle + wallTilt;
    this.bodyGroup.position.set(0, height, 0);
    this.boardGroup.rotation.z = this.bankAngle * 1.3;
    this.boardGroup.position.y = 0.2 + Math.sin(elapsed * 5) * 0.025;

    if (isJetpack) {
      this.jetpackGroup.userData.flames.forEach((f, i) => {
        f.scale.y = 0.85 + Math.sin(elapsed * 71 + i * 2.1) * 0.13 + Math.random() * 0.14;
      });
    }
  }

  _buildPursuerDrone() {
    this.drone = buildDrone();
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
    this.bodyGroup.position.set(0, 0, 0);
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
    // Hot streaks, bright enough to bloom
    const hot = new THREE.Color(colorHex).multiplyScalar(5);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: hot, transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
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
    this.runCycle += dt * (6 + speed * 0.36);
    const onBoard = this.boardActiveTimer > 0;
    this.boardGroup.visible = onBoard && !isJetpack;
    this.jetpackGroup.visible = isJetpack;

    this._animateRunner(dt, elapsed, speed, onBoard && !isJetpack, isJetpack);
    this.root.position.copy(this.pos);
    const lift = Math.max(0, this.pos.y - supportY);
    this.contact.position.set(this.pos.x, supportY + 0.06, 0);
    this.contact.material.opacity = 0.62 * Math.max(0, 1 - lift / 3);
    this.contact.scale.setScalar(1 + lift * 0.25);

    // Pursuer Hover-Drone tracks player smoothly (closes in on stumbles!)
    const desiredDroneZ = isJetpack ? 11.5 : 8.5 - this.stumbleHeat * 5.8;
    const desiredDroneY = this.pos.y + 2.3 + Math.sin(elapsed * 5.2) * 0.25;
    this.drone.position.x = THREE.MathUtils.lerp(this.drone.position.x, this.pos.x, Math.min(1, dt * 6));
    this.drone.position.y = THREE.MathUtils.lerp(this.drone.position.y, desiredDroneY, Math.min(1, dt * 6));
    this.drone.position.z = THREE.MathUtils.lerp(this.drone.position.z, desiredDroneZ, Math.min(1, dt * 4));
    this.drone.rotation.y = Math.sin(elapsed * 2) * 0.2;
    this.drone.rotation.x = -0.2;
    this.drone.rotation.z = (this.drone.position.x - this.pos.x) * 0.16;
    const { rotors, strobes } = this.drone.userData;
    rotors.forEach((r, i) => (r.rotation.y = elapsed * (i % 2 ? 47 : -47)));
    strobes[0].visible = elapsed % 0.5 < 0.25;
    strobes[1].visible = !strobes[0].visible;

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
      p.mesh.lookAt(p.mesh.position.x + p.vel.x, p.mesh.position.y + p.vel.y, p.mesh.position.z + p.vel.z);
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

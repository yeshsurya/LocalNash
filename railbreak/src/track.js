import * as THREE from 'three';
import { makeCurvedMaterial } from './curve.js';

export const LANES = [-2.75, 0, 2.75];
export const CHUNK_LEN = 32;
export const TRAIN_HEIGHT = 3.15;
export const TRAIN_WIDTH = 2.25;

// Deterministic PRNG for Daily Seeded Runs
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class TrackManager {
  constructor(scene) {
    this.scene = scene;
    this.rng = Math.random;
    this.chunks = [];
    this.chunkCount = 0;
    this.jetpackRibbonZ = 0;

    // Shared curved materials so biome morphing updates the whole world cleanly!
    this.matTrack = makeCurvedMaterial(
      new THREE.MeshStandardMaterial({ color: 0x1c2338, roughness: 0.85, metalness: 0.15 })
    );
    this.matRail = makeCurvedMaterial(
      new THREE.MeshStandardMaterial({ color: 0x99b3cc, roughness: 0.35, metalness: 0.85 })
    );
    this.matAccent = makeCurvedMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x2cf4ff,
        emissive: 0x2cf4ff,
        emissiveIntensity: 1.25,
        roughness: 0.3,
      })
    );
    this.matAccent2 = makeCurvedMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xff3e9d,
        emissive: 0xff3e9d,
        emissiveIntensity: 1.15,
        roughness: 0.3,
      })
    );
    this.matBuilding = makeCurvedMaterial(
      new THREE.MeshStandardMaterial({ color: 0x1c2547, roughness: 0.78, metalness: 0.2 })
    );
    this.matTrainBody = makeCurvedMaterial(
      new THREE.MeshStandardMaterial({ color: 0x23304d, roughness: 0.35, metalness: 0.6 })
    );
    this.matTrainExpress = makeCurvedMaterial(
      new THREE.MeshStandardMaterial({ color: 0x452042, roughness: 0.3, metalness: 0.65 })
    );
    this.matTrainRoof = makeCurvedMaterial(
      new THREE.MeshStandardMaterial({ color: 0x3b4d70, roughness: 0.5, metalness: 0.4 })
    );
    this.matHeadlight = makeCurvedMaterial(
      new THREE.MeshBasicMaterial({ color: 0xfff3c4 })
    );
    this.matBarrier = makeCurvedMaterial(
      new THREE.MeshStandardMaterial({ color: 0xff5a36, roughness: 0.45, metalness: 0.2 })
    );
    this.matBarrierStripe = makeCurvedMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffd447,
        emissive: 0xffa600,
        emissiveIntensity: 0.45,
      })
    );
    this.matCoin = makeCurvedMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffd447,
        emissive: 0xc98a00,
        emissiveIntensity: 0.55,
        metalness: 0.85,
        roughness: 0.2,
      })
    );

    this.powerupMats = {
      jetpack: makeCurvedMaterial(new THREE.MeshStandardMaterial({ color: 0x2cf4ff, emissive: 0x00a8ff, emissiveIntensity: 1.0 })),
      magnet: makeCurvedMaterial(new THREE.MeshStandardMaterial({ color: 0xff3e9d, emissive: 0xff1e78, emissiveIntensity: 1.0 })),
      boots: makeCurvedMaterial(new THREE.MeshStandardMaterial({ color: 0x54ff8a, emissive: 0x16c758, emissiveIntensity: 1.0 })),
      double: makeCurvedMaterial(new THREE.MeshStandardMaterial({ color: 0xffd447, emissive: 0xff9d00, emissiveIntensity: 1.0 })),
    };

    // Reusable geometries
    this.geoCoin = new THREE.CylinderGeometry(0.42, 0.42, 0.14, 14);
    this.geoCoin.rotateX(Math.PI / 2);
    this.geoPowerup = new THREE.OctahedronGeometry(0.62, 0);
  }

  reset(seed = null) {
    this.chunks.forEach((ch) => this.scene.remove(ch.group));
    this.chunks = [];
    this.chunkCount = 0;
    this.rng = seed !== null ? mulberry32(seed) : Math.random;

    // Pre-populate 7 chunks from z = 12 down to z = -212
    for (let i = 0; i < 7; i++) {
      const zStart = 12 - i * CHUNK_LEN;
      // First 2 chunks are clean runway intro with welcoming coin lines!
      this._spawnChunk(zStart, i < 2);
    }
  }

  applyBiomeColors(biome, lerpAmt) {
    this.matTrack.color.lerp(biome.track, lerpAmt);
    this.matBuilding.color.lerp(biome.building, lerpAmt);
    this.matAccent.color.lerp(biome.accent, lerpAmt);
    this.matAccent.emissive.lerp(biome.accent, lerpAmt);
    this.matAccent2.color.lerp(biome.accent2, lerpAmt);
    this.matAccent2.emissive.lerp(biome.accent2, lerpAmt);
  }

  _rand() {
    return this.rng();
  }

  _randInt(n) {
    return Math.floor(this._rand() * n);
  }

  _spawnChunk(zFront, isSafeIntro = false) {
    const group = new THREE.Group();
    group.position.set(0, 0, zFront);

    const obstacles = [];
    const coins = [];
    const powerups = [];

    // 1. Track Bed (subdivided along Z so Curved-World shader bends smoothly!)
    const bedGeo = new THREE.BoxGeometry(10.6, 0.5, CHUNK_LEN, 2, 1, 12);
    const bed = new THREE.Mesh(bedGeo, this.matTrack);
    bed.position.set(0, -0.25, -CHUNK_LEN / 2);
    bed.receiveShadow = true;
    bed.frustumCulled = false;
    group.add(bed);

    // Glowing Side Curbs
    [-5.1, 5.1].forEach((cx) => {
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.32, CHUNK_LEN, 1, 1, 10),
        this.matAccent
      );
      curb.position.set(cx, 0.16, -CHUNK_LEN / 2);
      curb.frustumCulled = false;
      group.add(curb);
    });

    // 3 Pairs of Maglev Rails
    LANES.forEach((lx) => {
      [-0.72, 0.72].forEach((ox) => {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.08, CHUNK_LEN, 1, 1, 8),
          this.matRail
        );
        rail.position.set(lx + ox, 0.04, -CHUNK_LEN / 2);
        rail.frustumCulled = false;
        group.add(rail);
      });
    });

    // Overhead Viaduct Neon Arch every chunk
    const archGroup = new THREE.Group();
    archGroup.position.set(0, 0, -CHUNK_LEN / 2);
    [-6.0, 6.0].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 8.8, 0.65), this.matBuilding);
      pillar.position.set(px, 4.4, 0);
      pillar.frustumCulled = false;
      archGroup.add(pillar);
    });
    const span = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.5, 0.65), this.matBuilding);
    span.position.set(0, 8.8, 0);
    span.frustumCulled = false;
    const neonStrip = new THREE.Mesh(
      new THREE.BoxGeometry(11.4, 0.16, 0.2),
      this.chunkCount % 2 === 0 ? this.matAccent : this.matAccent2
    );
    neonStrip.position.set(0, 8.48, 0.25);
    neonStrip.frustumCulled = false;
    archGroup.add(span, neonStrip);
    group.add(archGroup);

    // Skyline Buildings flanking the viaduct
    [-1, 1].forEach((side) => {
      for (let b = 0; b < 2; b++) {
        const w = 4.5 + this._rand() * 4.5;
        const h = 11 + this._rand() * 20;
        const d = 9 + this._rand() * 5;
        const bz = -7 - b * 15;
        const bx = side * (9.5 + w / 2 + this._rand() * 3.5);
        const bMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d, 1, 1, 3), this.matBuilding);
        bMesh.position.set(bx, h / 2 - 2, bz);
        bMesh.frustumCulled = false;
        group.add(bMesh);

        // Glowing neon skyscraper window strip facing track
        const win = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, h * 0.55, d * 0.45),
          this._rand() < 0.5 ? this.matAccent : this.matAccent2
        );
        win.position.set(bx - side * (w / 2 + 0.05), h * 0.45, bz);
        win.frustumCulled = false;
        group.add(win);
      }
    });

    // 2. Grammar-Validated Obstacles, Trains, Ramps, Coins & Power-Ups
    if (isSafeIntro) {
      this._addCoinLine(group, coins, 1, -6, -26, 0.9, 6);
    } else {
      this._populateChunkPattern(group, obstacles, coins, powerups);
    }

    this.scene.add(group);
    this.chunks.push({
      group,
      zFront,
      obstacles,
      coins,
      powerups,
    });
    this.chunkCount++;
  }

  _populateChunkPattern(group, obstacles, coins, powerups) {
    const pattern = this._randInt(6);

    if (pattern === 0) {
      // Ramp onto Parked Train in 1 lane + Barrier in another + Open 3rd lane
      const trainLane = this._randInt(3);
      const barLane = (trainLane + 1) % 3;
      this._addRamp(group, obstacles, trainLane, -4.5);
      this._addTrain(group, obstacles, trainLane, -19.5, 16, false);
      this._addCoinLine(group, coins, trainLane, -12, -27, TRAIN_HEIGHT + 0.9, 6);
      this._addBarrier(group, obstacles, barLane, -16, 'low');
      this._addCoinLine(group, coins, (trainLane + 2) % 3, -6, -24, 0.9, 5);
    } else if (pattern === 1) {
      // Twin Parked Trains (side-by-side canyon) with 1 ramp + 1 open express corridor!
      const openLane = this._randInt(3);
      const rampLane = (openLane + 1) % 3;
      const wallLane = (openLane + 2) % 3;
      this._addRamp(group, obstacles, rampLane, -4.5);
      this._addTrain(group, obstacles, rampLane, -19.5, 16, false);
      this._addTrain(group, obstacles, wallLane, -18, 17, false);
      this._addCoinLine(group, coins, rampLane, -12, -26, TRAIN_HEIGHT + 0.9, 5);
      this._addCoinLine(group, coins, openLane, -8, -24, 0.9, 5);
    } else if (pattern === 2) {
      // Oncoming Express Maglev Train (moving!) + Low/High barrier mix on other lanes
      const expressLane = this._randInt(3);
      const otherLane = (expressLane + 1) % 3;
      this._addTrain(group, obstacles, expressLane, -22, 14, true);
      this._addBarrier(group, obstacles, otherLane, -13, this._rand() < 0.5 ? 'low' : 'high');
      this._addCoinLine(group, coins, (expressLane + 2) % 3, -6, -26, 0.9, 6);
    } else if (pattern === 3) {
      // Slalom Gauntlet: alternating low jump barriers & high roll gates across 3 lanes
      this._addBarrier(group, obstacles, 0, -9, 'low');
      this._addBarrier(group, obstacles, 2, -9, 'high');
      this._addBarrier(group, obstacles, 1, -21, 'high');
      this._addBarrier(group, obstacles, 0, -21, 'low');
      this._addCoinArc(group, coins, 0, -9, 2.5);
      this._addCoinLine(group, coins, 1, -11, -23, 0.65, 5);
    } else if (pattern === 4) {
      // Express Train + Ramp Train combo (classic Subway Surfers rooftop-hop setup!)
      const rampLane = this._randInt(3);
      const expressLane = (rampLane + 1) % 3;
      this._addRamp(group, obstacles, rampLane, -4.5);
      this._addTrain(group, obstacles, rampLane, -19.5, 16, false);
      this._addTrain(group, obstacles, expressLane, -26, 13, true);
      this._addCoinLine(group, coins, rampLane, -13, -27, TRAIN_HEIGHT + 0.9, 6);
    } else {
      // High-Speed Roll Gate Trio (all 3 lanes rollable or 2 rollable + 1 jumpable!)
      const jumpLane = this._randInt(3);
      for (let l = 0; l < 3; l++) {
        this._addBarrier(group, obstacles, l, -14, l === jumpLane ? 'low' : 'high');
      }
      this._addCoinArc(group, coins, jumpLane, -14, 2.6);
      this._addCoinLine(group, coins, (jumpLane + 1) % 3, -18, -28, 0.85, 4);
    }

    // Occasional Power-Up Spawn (~26% of chunks after chunk 3)
    if (this.chunkCount >= 3 && this._rand() < 0.26) {
      const types = ['jetpack', 'magnet', 'boots', 'double'];
      const type = types[this._randInt(types.length)];
      const lane = this._randInt(3);
      // Place slightly elevated or clear in chunk entrance
      this._addPowerup(group, powerups, type, lane, -3.5, 1.35);
    }
  }

  _addTrain(group, obstacles, lane, zCenter, length, isExpress) {
    const trainGroup = new THREE.Group();
    trainGroup.position.set(LANES[lane], 0, zCenter);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(TRAIN_WIDTH, TRAIN_HEIGHT - 0.2, length, 1, 1, 8),
      isExpress ? this.matTrainExpress : this.matTrainBody
    );
    body.position.y = (TRAIN_HEIGHT - 0.2) / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    body.frustumCulled = false;
    trainGroup.add(body);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(TRAIN_WIDTH - 0.14, 0.22, length - 0.3, 1, 1, 6),
      this.matTrainRoof
    );
    roof.position.y = TRAIN_HEIGHT - 0.1;
    roof.receiveShadow = true;
    roof.frustumCulled = false;
    trainGroup.add(roof);

    // Side glowing neon racing stripes
    [-TRAIN_WIDTH / 2 - 0.02, TRAIN_WIDTH / 2 + 0.02].forEach((sx) => {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.22, length - 0.6, 1, 1, 6),
        isExpress ? this.matAccent2 : this.matAccent
      );
      stripe.position.set(sx, 1.75, 0);
      stripe.frustumCulled = false;
      trainGroup.add(stripe);
    });

    // Front Windshield + Bright Headlights facing the player (+Z)
    const wind = new THREE.Mesh(
      new THREE.BoxGeometry(TRAIN_WIDTH * 0.78, 0.85, 0.1),
      this.matAccent
    );
    wind.position.set(0, 2.25, length / 2 + 0.02);
    wind.frustumCulled = false;
    trainGroup.add(wind);

    [-0.65, 0.65].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.12), this.matHeadlight);
      hl.position.set(hx, 0.95, length / 2 + 0.03);
      hl.frustumCulled = false;
      trainGroup.add(hl);
    });

    group.add(trainGroup);

    obstacles.push({
      kind: 'train',
      lane,
      mesh: trainGroup,
      localZ: zCenter,
      length,
      width: TRAIN_WIDTH,
      height: TRAIN_HEIGHT,
      speed: isExpress ? 13.5 : 0, // Oncoming express trains glide toward player!
      nearMissed: false,
      cleared: false,
    });
  }

  _addRamp(group, obstacles, lane, zCenter) {
    const length = 7.2;
    const rampGeo = new THREE.BoxGeometry(TRAIN_WIDTH - 0.15, 0.28, length, 1, 1, 5);
    const rampMesh = new THREE.Mesh(rampGeo, this.matAccent);
    const slopeAngle = Math.atan2(TRAIN_HEIGHT, length);
    rampMesh.position.set(LANES[lane], TRAIN_HEIGHT / 2 - 0.1, zCenter - length / 2);
    rampMesh.rotation.x = slopeAngle;
    rampMesh.frustumCulled = false;
    group.add(rampMesh);

    obstacles.push({
      kind: 'ramp',
      lane,
      mesh: rampMesh,
      localZStart: zCenter,          // Front edge (y = 0)
      localZEnd: zCenter - length,   // Top edge (y = TRAIN_HEIGHT)
      width: TRAIN_WIDTH,
      height: TRAIN_HEIGHT,
    });
  }

  _addBarrier(group, obstacles, lane, zCenter, variant) {
    const g = new THREE.Group();
    g.position.set(LANES[lane], 0, zCenter);

    if (variant === 'low') {
      // Jumpable hazard barrier (height 1.15m)
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.55, 0.35), this.matBarrier);
      board.position.y = 0.85;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.16, 0.37), this.matBarrierStripe);
      stripe.position.y = 0.85;
      [-0.95, 0.95].forEach((px) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.1, 0.2), this.matRail);
        leg.position.set(px, 0.55, 0);
        g.add(leg);
      });
      g.add(board, stripe);
    } else {
      // High Overhead Gate (roll underneath! Clearance y = 0..1.15m, solid y = 1.18..2.95m)
      [-1.08, 1.08].forEach((px) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.95, 0.25), this.matRail);
        post.position.set(px, 1.47, 0);
        g.add(post);
      });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.35, 0.36), this.matBarrier);
      sign.position.y = 2.05;
      const glow = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 0.4), this.matAccent2);
      glow.position.y = 1.52;
      g.add(sign, glow);
    }

    g.traverse((o) => {
      o.frustumCulled = false;
    });
    group.add(g);

    obstacles.push({
      kind: variant === 'low' ? 'barrier_low' : 'barrier_high',
      lane,
      mesh: g,
      localZ: zCenter,
      length: 0.7,
      width: 2.2,
      minY: variant === 'low' ? 0 : 1.18,
      maxY: variant === 'low' ? 1.12 : 2.95,
      nearMissed: false,
      cleared: false,
    });
  }

  _addCoinLine(group, coins, lane, zStart, zEnd, y, count) {
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) : 0;
      const z = zStart + (zEnd - zStart) * t;
      this._spawnCoin(group, coins, LANES[lane], y, z);
    }
  }

  _addCoinArc(group, coins, lane, zCenter, peakY) {
    const count = 5;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const z = zCenter + 4.4 - t * 8.8;
      const y = 0.9 + Math.sin(t * Math.PI) * (peakY - 0.9);
      this._spawnCoin(group, coins, LANES[lane], y, z);
    }
  }

  _spawnCoin(group, coins, x, y, z) {
    const mesh = new THREE.Mesh(this.geoCoin, this.matCoin);
    mesh.position.set(x, y, z);
    mesh.frustumCulled = false;
    group.add(mesh);
    coins.push({ mesh, x, y, localZ: z, collected: false });
  }

  _addPowerup(group, powerups, type, lane, z, y) {
    const mesh = new THREE.Mesh(this.geoPowerup, this.powerupMats[type]);
    mesh.position.set(LANES[lane], y, z);
    mesh.frustumCulled = false;
    group.add(mesh);
    powerups.push({ type, mesh, x: LANES[lane], y, localZ: z, collected: false });
  }

  // Spawn high-altitude rainbow coin ribbon during Sky-Glider Jetpack flight!
  spawnJetpackCoins(lane) {
    const targetChunk = this.chunks[this.chunks.length - 2];
    if (!targetChunk) return;
    this._addCoinLine(targetChunk.group, targetChunk.coins, lane, -3, -29, 9.4, 8);
  }

  // Clear obstacles close ahead (triggered by Pulse Hoverboard crash shockwave!)
  clearNearbyObstacles(zRadius = 30) {
    this.chunks.forEach((ch) => {
      ch.obstacles.forEach((obs) => {
        if (obs.kind === 'ramp') return;
        const wz = ch.zFront + obs.localZ;
        if (wz > -zRadius && wz < 12) {
          obs.cleared = true;
          obs.mesh.visible = false;
        }
      });
    });
  }

  update(dt, speed, elapsed, runnerPos, magnetActive, onCoin, onPowerup) {
    const dz = speed * dt;

    for (let i = 0; i < this.chunks.length; i++) {
      const ch = this.chunks[i];
      ch.zFront += dz;
      ch.group.position.z = ch.zFront;

      // Move oncoming express trains
      for (const obs of ch.obstacles) {
        if (obs.kind === 'train' && obs.speed > 0 && !obs.cleared) {
          obs.localZ += obs.speed * dt;
          obs.mesh.position.z = obs.localZ;
        }
      }

      // Spin & collect coins (with Coin Magnet attraction!)
      for (const c of ch.coins) {
        if (c.collected) continue;
        c.mesh.rotation.y = elapsed * 3.8 + c.localZ * 0.2;
        const wx = c.mesh.position.x;
        const wy = c.mesh.position.y;
        const wz = ch.zFront + c.mesh.position.z;

        if (magnetActive && wz > -18 && wz < 3) {
          c.mesh.position.x = THREE.MathUtils.lerp(c.mesh.position.x, runnerPos.x, Math.min(1, dt * 14));
          c.mesh.position.y = THREE.MathUtils.lerp(c.mesh.position.y, runnerPos.y + 0.9, Math.min(1, dt * 14));
          c.mesh.position.z = THREE.MathUtils.lerp(c.mesh.position.z, -ch.zFront, Math.min(1, dt * 14));
        }

        const dx = wx - runnerPos.x;
        const dy = wy - (runnerPos.y + 0.9);
        const ddz = wz - 0;
        if (dx * dx + dy * dy + ddz * ddz < 1.55) {
          c.collected = true;
          c.mesh.visible = false;
          onCoin(new THREE.Vector3(wx, wy, wz));
        }
      }

      // Spin & collect powerups
      for (const pu of ch.powerups) {
        if (pu.collected) continue;
        pu.mesh.rotation.y = elapsed * 2.8;
        pu.mesh.rotation.x = elapsed * 1.6;
        pu.mesh.position.y = pu.y + Math.sin(elapsed * 4.2) * 0.22;

        const wx = pu.mesh.position.x;
        const wy = pu.mesh.position.y;
        const wz = ch.zFront + pu.localZ;
        const dx = wx - runnerPos.x;
        const dy = wy - (runnerPos.y + 0.9);
        if (dx * dx + dy * dy + wz * wz < 2.2) {
          pu.collected = true;
          pu.mesh.visible = false;
          onPowerup(pu.type, new THREE.Vector3(wx, wy, wz));
        }
      }
    }

    // Recycle chunks that have passed behind the camera
    while (this.chunks.length > 0 && this.chunks[0].zFront - CHUNK_LEN > 22) {
      const old = this.chunks.shift();
      this.scene.remove(old.group);
      const last = this.chunks[this.chunks.length - 1];
      this._spawnChunk(last.zFront - CHUNK_LEN, false);
    }
  }
}

import * as THREE from 'three';
import {
  buildBuildings, buildCoin, buildHighGate, buildLowBarrier, buildMaterials, buildPowerups,
  buildRamp, buildSkyline, buildTrackModule, buildTrain, buildTrees,
} from './models.js';

export const LANES = [-2.75, 0, 2.75];
export const CHUNK_LEN = 32;
export const TRAIN_HEIGHT = 3.15;
export const TRAIN_WIDTH = 2.25;
const RAMP_LEN = 7.2;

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

    // Geometry and materials are built once and shared by every chunk
    this.mat = buildMaterials();
    this.trackParts = buildTrackModule(CHUNK_LEN);
    this.buildings = buildBuildings();
    this.skyline = buildSkyline(CHUNK_LEN);
    this.trees = buildTrees();
    this.trains = new Map();
    this.rampParts = buildRamp(TRAIN_WIDTH - 0.15, TRAIN_HEIGHT, RAMP_LEN);
    this.lowBarrier = buildLowBarrier();
    this.highGate = buildHighGate();
    this.geoCoin = buildCoin();
    this.powerupModels = buildPowerups(this.mat);

    // A small pool of real lights rides on the nearest gantries
    this.lampLights = Array.from({ length: 3 }, () => {
      const l = new THREE.PointLight(0xffe6c4, 0, 42, 2);
      scene.add(l);
      return l;
    });
    this.night = 0;
  }

  _mesh(parent, geo, mat, { cast = false, receive = true } = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = false;
    if (cast) m.userData.caster = true;
    m.receiveShadow = receive;
    m.frustumCulled = false; // the vertex shader bends geometry outside its CPU-side bounds
    parent.add(m);
    return m;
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

  // Follows the blended environment: LEDs take the biome accent, lamps and windows come on at dusk
  applyEnvironment(env) {
    const m = this.mat;
    const n = env.night;
    this.night = n;
    m.accent.emissive.copy(env.accent);
    m.accent2.emissive.copy(env.accent2);
    m.accent.emissiveIntensity = 0.7 + n * 2.2;
    m.accent2.emissiveIntensity = 0.7 + n * 2.2;
    m.lamp.emissiveIntensity = n * 9;
    m.facades.forEach((f) => (f.emissiveIntensity = 0.03 + n * 1.35));
    m.trainLocal.emissiveIntensity = 0.12 + n * 1.0;
    m.trainExpress.emissiveIntensity = 0.12 + n * 1.0;
    m.halo.opacity = 0.16 + n * 0.45;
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

    // 1. Permanent way, parapets and catenary gantry
    for (const [key, geo] of Object.entries(this.trackParts)) {
      const mat = key === 'accent' && this.chunkCount % 2 ? this.mat.accent2 : this.mat[key];
      this._mesh(group, geo, mat, { cast: key === 'steel' || key === 'concrete' });
    }

    // Skyline, plus towers flanking the viaduct. The seeded generator is drawn exactly five
    // times per tower: changing that would change everyone's daily track.
    const variant = this.chunkCount % this.skyline.length;
    this.skyline[variant].forEach((geo, i) => {
      if (geo) this._mesh(group, geo, this.mat.facades[i], { receive: false });
    });
    [-1, 1].forEach((side) => {
      for (let b = 0; b < 2; b++) {
        const pick = this._rand();
        this._rand();
        const flip = this._rand() < 0.5;
        const setback = this._rand() * 3.5;
        const tree = this._rand();
        const proto = this.buildings[Math.floor(pick * this.buildings.length)];
        const bz = -7 - b * 15;
        const tower = new THREE.Group();
        tower.position.set(side * (10.6 + proto.w / 2 + setback), -2, bz);
        if (flip) tower.rotation.y = Math.PI;
        this._mesh(tower, proto.walls, this.mat.facades[proto.style]);
        this._mesh(tower, proto.trim, this.mat.sleeper);
        this._mesh(tower, proto.metal, this.mat.galv);
        group.add(tower);

        if (tree < 0.6) {
          const t = this.trees[Math.floor((tree / 0.6) * this.trees.length)];
          const g = new THREE.Group();
          g.position.set(side * 8.4, -2, bz + 7.2);
          g.rotation.y = pick * 6;
          this._mesh(g, t.leaves, this.mat.leaves);
          this._mesh(g, t.bark, this.mat.bark);
          group.add(g);
        }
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
      casting: false,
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

  _trainParts(length) {
    if (!this.trains.has(length)) this.trains.set(length, buildTrain(length));
    return this.trains.get(length);
  }

  _addTrain(group, obstacles, lane, zCenter, length, isExpress) {
    const trainGroup = new THREE.Group();
    trainGroup.position.set(LANES[lane], 0, zCenter);
    const t = this._trainParts(length);
    const m = this.mat;
    const cast = { cast: true };
    this._mesh(trainGroup, t.side, isExpress ? m.trainExpress : m.trainLocal, cast);
    this._mesh(trainGroup, t.front, isExpress ? m.frontExpress : m.frontLocal, cast);
    this._mesh(trainGroup, t.roof, m.trainRoof, cast);
    this._mesh(trainGroup, t.tread, m.tread);
    this._mesh(trainGroup, t.dark, m.dark);
    this._mesh(trainGroup, t.steel, m.galv);
    this._mesh(trainGroup, t.contact, m.contact, { receive: false });
    // Headlights mark a moving train; a parked one shows red marker lamps
    this._mesh(trainGroup, t.lights, isExpress ? m.headlight : m.red, { receive: false });
    if (isExpress) {
      trainGroup.scale.set(0.985, 0.992, 1); // no coplanar flicker where it overlaps a parked train
      this._mesh(trainGroup, t.halo, m.halo, { receive: false }).renderOrder = 5;
      this._mesh(trainGroup, t.beam, m.halo, { receive: false }).renderOrder = 4;
    }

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
    const length = RAMP_LEN;
    const rampMesh = new THREE.Group();
    rampMesh.position.set(LANES[lane], 0, zCenter);
    for (const [key, geo] of Object.entries(this.rampParts)) {
      this._mesh(rampMesh, geo, this.mat[key], { cast: key === 'tread' || key === 'steel', receive: key !== 'contact' });
    }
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

    // Low: jump it (1.12 m). High: roll under it (clear below 1.18 m).
    const parts = variant === 'low' ? this.lowBarrier : this.highGate;
    for (const [key, geo] of Object.entries(parts)) {
      this._mesh(g, geo, this.mat[key], { cast: key !== 'contact', receive: key !== 'contact' });
    }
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
    const mesh = this._mesh(group, this.geoCoin, this.mat.gold, { cast: true });
    mesh.position.set(x, y, z);
    coins.push({ mesh, x, y, localZ: z, collected: false });
  }

  _addPowerup(group, powerups, type, lane, z, y) {
    const mesh = this.powerupModels[type].clone();
    mesh.position.set(LANES[lane], y, z);
    mesh.traverse((o) => {
      o.frustumCulled = false;
    });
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

      // Only chunks inside the sun's shadow box are drawn into the shadow map
      if (!ch.casting && ch.zFront > -68) {
        ch.casting = true;
        ch.group.traverse((o) => {
          if (o.userData.caster) o.castShadow = true;
        });
      }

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

    // Park the pooled lights on the gantries nearest the camera
    let next = 0;
    for (const ch of this.chunks) {
      const z = ch.zFront - CHUNK_LEN / 2;
      if (z > 14 || next >= this.lampLights.length) continue;
      const l = this.lampLights[next++];
      l.position.set(0, 7.8, z + 0.5);
      l.intensity = this.night * 130;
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

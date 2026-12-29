import * as THREE from 'three';

export const WEAPON_CLASSES = {
  tom47: {
    id: 'tom47',
    name: 'TOM-47',
    category: 'ASSAULT RIFLE',
    desc: 'Balanced full-auto rifle for every lane.',
    auto: true,
    fireRate: 0.115,
    damage: 24,
    critMult: 1.5,
    pellets: 1,
    spread: 0.015,
    adsSpread: 0.005,
    magSize: 30,
    reserveMax: 90,
    reloadTime: 1.45,
    adsFov: 52,
    scoped: false,
    type: 'hitscan',
    recoil: 0.014,
  },
  pulppump: {
    id: 'pulppump',
    name: 'PULP-PUMP',
    category: 'SHOTGUN',
    desc: '7-seed spread. Devastating close-range splats.',
    auto: false,
    fireRate: 0.72,
    damage: 17,
    critMult: 1.35,
    pellets: 7,
    spread: 0.072,
    adsSpread: 0.052,
    magSize: 6,
    reserveMax: 24,
    reloadTime: 1.65,
    adsFov: 60,
    scoped: false,
    type: 'hitscan',
    recoil: 0.048,
  },
  seedshot: {
    id: 'seedshot',
    name: 'SEEDSHOT',
    category: 'SNIPER RIFLE',
    desc: 'Scoped bolt-action. High-impact 1-shot crits.',
    auto: false,
    fireRate: 1.0,
    damage: 88,
    critMult: 1.7,
    pellets: 1,
    spread: 0.032,
    adsSpread: 0.001,
    magSize: 5,
    reserveMax: 20,
    reloadTime: 1.85,
    adsFov: 20,
    scoped: true,
    type: 'hitscan',
    recoil: 0.055,
  },
  saucezooka: {
    id: 'saucezooka',
    name: 'SAUCE-ZOOKA',
    category: 'ROCKET LAUNCHER',
    desc: 'Fires explosive Marinara Pods with big splash.',
    auto: false,
    fireRate: 1.12,
    damage: 112,
    critMult: 1.0,
    pellets: 1,
    spread: 0.008,
    adsSpread: 0.004,
    magSize: 3,
    reserveMax: 12,
    reloadTime: 2.0,
    adsFov: 58,
    scoped: false,
    type: 'rocket',
    splashRadius: 6.0,
    recoil: 0.062,
  },
  pistol: {
    id: 'pistol',
    name: 'PIP 9MM',
    category: 'SIDEARM',
    desc: 'Snappy backup tomato-seed pistol.',
    auto: false,
    fireRate: 0.21,
    damage: 22,
    critMult: 1.5,
    pellets: 1,
    spread: 0.018,
    adsSpread: 0.008,
    magSize: 12,
    reserveMax: 48,
    reloadTime: 1.15,
    adsFov: 58,
    scoped: false,
    type: 'hitscan',
    recoil: 0.018,
  },
};

export const PRIMARY_CLASS_IDS = ['tom47', 'pulppump', 'seedshot', 'saucezooka'];

export class WeaponView {
  constructor(camera) {
    this.camera = camera;
    this.root = new THREE.Group();
    this.camera.add(this.root);

    this.models = {};
    this._buildAllModels();

    this.restPos = new THREE.Vector3(0.24, -0.22, -0.42);
    this.adsPos = new THREE.Vector3(0.0, -0.14, -0.32);
    this.root.position.copy(this.restPos);

    this.kickZ = 0;
    this.kickPitch = 0;
    this.bobT = 0;
    this.activeId = 'tom47';
    this.showWeapon('tom47');
  }

  _buildAllModels() {
    const matDark = new THREE.MeshStandardMaterial({ color: 0x262b30, roughness: 0.45, metalness: 0.65 });
    const matWood = new THREE.MeshStandardMaterial({ color: 0x9b5d2e, roughness: 0.78 });
    const matRed = new THREE.MeshStandardMaterial({ color: 0xe6392e, roughness: 0.35 });
    const matGreen = new THREE.MeshStandardMaterial({ color: 0x3b8f48, roughness: 0.55 });
    const matGold = new THREE.MeshStandardMaterial({ color: 0xffc83d, roughness: 0.3, metalness: 0.7 });

    // 1. Tom-47 Assault Rifle
    const tom = new THREE.Group();
    tom.add(this._box(0.06, 0.08, 0.36, 0, 0, 0, matDark));
    tom.add(this._box(0.05, 0.07, 0.24, 0, -0.02, 0.26, matWood));
    tom.add(this._box(0.05, 0.05, 0.22, 0, 0.0, -0.26, matWood));
    tom.add(this._cyl(0.015, 0.015, 0.36, 0, 0.015, -0.44, matDark));
    const mag = this._box(0.036, 0.14, 0.065, 0, -0.1, -0.06, matRed);
    mag.rotation.x = 0.25;
    tom.add(mag);
    this.models.tom47 = tom;

    // 2. Pulp-Pump Shotgun
    const pump = new THREE.Group();
    pump.add(this._box(0.07, 0.08, 0.3, 0, 0, 0.04, matDark));
    pump.add(this._box(0.055, 0.07, 0.24, 0, -0.025, 0.26, matWood));
    pump.add(this._cyl(0.019, 0.019, 0.52, -0.018, 0.02, -0.34, matDark));
    pump.add(this._cyl(0.019, 0.019, 0.52, 0.018, 0.02, -0.34, matDark));
    pump.add(this._box(0.075, 0.05, 0.16, 0, -0.02, -0.32, matRed));
    this.models.pulppump = pump;

    // 3. Seedshot Sniper
    const snip = new THREE.Group();
    snip.add(this._box(0.055, 0.075, 0.42, 0, -0.01, 0.08, matGreen));
    snip.add(this._cyl(0.014, 0.018, 0.64, 0, 0.02, -0.42, matDark));
    snip.add(this._cyl(0.024, 0.024, 0.3, 0, 0.085, -0.05, matDark));
    snip.add(this._cyl(0.03, 0.024, 0.08, 0, 0.085, -0.22, matGold));
    this.models.seedshot = snip;

    // 4. Sauce-Zooka Rocket Launcher
    const zooka = new THREE.Group();
    zooka.add(this._cyl(0.068, 0.068, 0.85, 0, 0.03, -0.18, matGreen));
    zooka.add(this._cyl(0.082, 0.072, 0.14, 0, 0.03, -0.62, matDark));
    // Glowing marinara rocket nose peeking out
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 10), matRed);
    tip.position.set(0, 0.03, -0.64);
    zooka.add(tip);
    zooka.add(this._box(0.04, 0.12, 0.05, 0, -0.07, -0.04, matDark));
    this.models.saucezooka = zooka;

    // 5. Pip 9mm Pistol
    const pist = new THREE.Group();
    pist.add(this._box(0.044, 0.055, 0.24, 0, 0.02, -0.06, matDark));
    pist.add(this._box(0.038, 0.11, 0.055, 0, -0.055, 0.03, matGold));
    this.models.pistol = pist;

    Object.values(this.models).forEach((m) => {
      m.visible = false;
      this.root.add(m);
    });
  }

  _box(w, h, d, x, y, z, mat) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    return m;
  }

  _cyl(rt, rb, h, x, y, z, mat) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 10), mat);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z);
    return m;
  }

  showWeapon(id) {
    this.activeId = id;
    Object.entries(this.models).forEach(([k, m]) => {
      m.visible = k === id;
    });
  }

  kick(amount) {
    this.kickZ = Math.min(0.14, this.kickZ + amount * 1.4);
    this.kickPitch = Math.min(0.28, this.kickPitch + amount * 2.2);
  }

  update(dt, { isMoving, isAds, isReloading, hideForScope }) {
    this.root.visible = !hideForScope;
    this.bobT += dt * (isMoving ? 10 : 2.2);
    this.kickZ = THREE.MathUtils.lerp(this.kickZ, 0, Math.min(1, dt * 14));
    this.kickPitch = THREE.MathUtils.lerp(this.kickPitch, 0, Math.min(1, dt * 12));

    const target = isAds ? this.adsPos : this.restPos;
    this.root.position.lerp(target, Math.min(1, dt * 16));
    this.root.position.z += this.kickZ;

    const bobAmp = isMoving ? (isAds ? 0.004 : 0.014) : 0.003;
    this.root.position.x += Math.sin(this.bobT) * bobAmp;
    this.root.position.y += Math.abs(Math.cos(this.bobT)) * bobAmp;

    const reloadRot = isReloading ? -0.55 : 0;
    this.root.rotation.x = THREE.MathUtils.lerp(
      this.root.rotation.x,
      this.kickPitch + reloadRot,
      Math.min(1, dt * 12)
    );
  }
}

// Manages flying Marinara Rockets, Salsa Bombs, bullet tracers, and juicy ketchup/seed explosions
export class EffectsAndProjectiles {
  constructor(scene, audio, arena) {
    this.scene = scene;
    this.audio = audio;
    this.arena = arena;
    this.tracers = [];
    this.projectiles = [];
    this.particles = [];
    this.raycaster = new THREE.Raycaster();
  }

  spawnTracer(start, end, color = 0xffe478) {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, age: 0, maxAge: 0.11 });
  }

  spawnKetchupBurst(point, colorHex = 0xe02820, bigSplat = false) {
    const count = bigSplat ? 24 : 8;
    const dropGeo = new THREE.SphereGeometry(bigSplat ? 0.16 : 0.09, 6, 6);
    const seedGeo = new THREE.BoxGeometry(0.08, 0.03, 0.12);

    for (let i = 0; i < count; i++) {
      const isSeed = bigSplat && i % 3 === 0;
      const mat = new THREE.MeshBasicMaterial({
        color: isSeed ? 0xffdf73 : colorHex,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(isSeed ? seedGeo : dropGeo, mat);
      mesh.position.copy(point);
      const speed = bigSplat ? 5 + Math.random() * 7 : 2.5 + Math.random() * 4;
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * speed * 1.6,
        Math.random() * speed + 1.8,
        (Math.random() - 0.5) * speed * 1.6
      );
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        age: 0,
        maxAge: bigSplat ? 0.65 + Math.random() * 0.35 : 0.32,
        grav: 18,
      });
    }

    if (bigSplat) {
      this.arena.spawnSplatDecal(point, colorHex);
    }
  }

  spawnRocket(origin, dir, owner) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshStandardMaterial({
        color: 0xff3b2f,
        emissive: 0xff621f,
        emissiveIntensity: 0.9,
      })
    );
    group.add(body);
    group.position.copy(origin);
    this.scene.add(group);

    this.projectiles.push({
      kind: 'rocket',
      mesh: group,
      pos: origin.clone(),
      vel: dir.clone().normalize().multiplyScalar(32),
      owner,
      radius: 6.0,
      damage: 112,
      age: 0,
      maxAge: 4.0,
    });
  }

  spawnSalsaBomb(origin, dir, owner) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshStandardMaterial({
        color: 0x35b84b,
        emissive: 0xe83b2e,
        emissiveIntensity: 0.55,
      })
    );
    mesh.position.copy(origin);
    this.scene.add(mesh);

    const vel = dir.clone().normalize().multiplyScalar(18);
    vel.y += 5.5;

    this.projectiles.push({
      kind: 'grenade',
      mesh,
      pos: origin.clone(),
      vel,
      owner,
      radius: 6.8,
      damage: 118,
      age: 0,
      maxAge: 1.65,
    });
  }

  update(dt, staticMeshes, targetMeshes, onExplode) {
    // Update bullet tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.age += dt;
      if (tr.age >= tr.maxAge) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        tr.line.material.dispose();
        this.tracers.splice(i, 1);
      } else {
        tr.line.material.opacity = (1 - tr.age / tr.maxAge) * 0.85;
      }
    }

    // Update rockets & salsa bombs
    const allHit = [...targetMeshes, ...staticMeshes];
    const seg = new THREE.Vector3();

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      let detonate = p.age >= p.maxAge;

      if (p.kind === 'rocket') {
        const prev = p.pos.clone();
        p.pos.addScaledVector(p.vel, dt);
        seg.subVectors(p.pos, prev);
        const len = seg.length();
        if (len > 0.001) {
          this.raycaster.set(prev, seg.normalize());
          this.raycaster.far = len + 0.25;
          const hits = this.raycaster.intersectObjects(allHit, false);
          if (hits.length > 0) {
            p.pos.copy(hits[0].point);
            detonate = true;
          }
        }
        p.mesh.position.copy(p.pos);
      } else if (p.kind === 'grenade') {
        p.vel.y -= 24 * dt;
        p.pos.addScaledVector(p.vel, dt);
        // Simple bouncy floor & arena wall collisions
        if (p.pos.y < 0.22) {
          p.pos.y = 0.22;
          p.vel.y = Math.abs(p.vel.y) * 0.52;
          p.vel.x *= 0.78;
          p.vel.z *= 0.78;
        }
        const H = this.arena.HALF - 0.4;
        if (Math.abs(p.pos.x) > H) {
          p.pos.x = Math.sign(p.pos.x) * H;
          p.vel.x *= -0.6;
        }
        if (Math.abs(p.pos.z) > H) {
          p.pos.z = Math.sign(p.pos.z) * H;
          p.vel.z *= -0.6;
        }
        p.mesh.position.copy(p.pos);
        p.mesh.rotation.x += dt * 8;
        p.mesh.rotation.z += dt * 6;
      }

      if (detonate) {
        this.audio.playExplosion();
        this._spawnExplosionSphere(p.pos, p.kind === 'grenade' ? 0x45d65c : 0xff4929);
        this.spawnKetchupBurst(p.pos, 0xe83b2e, true);
        onExplode(p.pos, p.radius, p.damage, p.owner, p.kind === 'grenade' ? 'SALSA BOMB' : 'SAUCE-ZOOKA');

        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Update juicy particles & explosion spheres
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.age += dt;
      if (pt.age >= pt.maxAge) {
        this.scene.remove(pt.mesh);
        pt.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      if (pt.expand) {
        const t = pt.age / pt.maxAge;
        pt.mesh.scale.setScalar(1 + t * pt.expand);
        pt.mesh.material.opacity = (1 - t) * 0.85;
      } else {
        pt.vel.y -= pt.grav * dt;
        pt.mesh.position.addScaledVector(pt.vel, dt);
        if (pt.mesh.position.y < 0.05) {
          pt.mesh.position.y = 0.05;
          pt.vel.multiplyScalar(0.3);
        }
        pt.mesh.material.opacity = 1 - pt.age / pt.maxAge;
      }
    }
  }

  _spawnExplosionSphere(pos, color) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 12, 10),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88 })
    );
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.particles.push({ mesh, age: 0, maxAge: 0.38, expand: 6.5 });
  }

  clear() {
    this.tracers.forEach((t) => this.scene.remove(t.line));
    this.projectiles.forEach((p) => this.scene.remove(p.mesh));
    this.particles.forEach((p) => this.scene.remove(p.mesh));
    this.tracers = [];
    this.projectiles = [];
    this.particles = [];
  }
}

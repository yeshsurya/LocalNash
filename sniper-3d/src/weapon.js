import * as THREE from 'three';

export class SniperWeapon {
  constructor(camera, audio) {
    this.camera = camera;
    this.audio = audio;

    // Ammunition & chamber state
    this.magSize = 5;
    this.magAmmo = 5;
    this.reserveAmmo = 25;
    this.isCycling = false;
    this.cycleTimer = 0;
    this.cycleDuration = 0.85;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.reloadDuration = 1.9;

    // Optics, zeroing & suppressor
    this.isScoped = false;
    this.zoomLevels = [4, 8, 16];
    this.zoomFovs = [18, 9.5, 4.8];
    this.zoomIndex = 1; // default 8x
    this.hipFov = 68;
    this.currentFov = this.hipFov;

    this.zeroDistances = [100, 150, 200, 250, 300, 350, 400];
    this.zeroIndex = 2; // default 200m
    this.suppressed = true;

    // Breath & Sway
    this.breath = 100;
    this.holdingBreath = false;
    this.breathExhausted = false;
    this.heartRate = 64;
    this.swayTime = 0;
    this.swayOffset = { x: 0, y: 0 };

    // Recoil kick
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.viewmodelKick = 0;

    // Build 3D First-Person Rifle Viewmodel attached to camera
    this.root = new THREE.Group();
    this.rifleGroup = new THREE.Group();
    this.root.add(this.rifleGroup);
    this._buildRifleModel();
    this.camera.add(this.root);

    this.restPos = new THREE.Vector3(0.24, -0.22, -0.45);
    this.adsPos = new THREE.Vector3(0.0, -0.115, -0.3);
    this.rifleGroup.position.copy(this.restPos);
  }

  _buildRifleModel() {
    const matBody = new THREE.MeshStandardMaterial({
      color: 0x262c29,
      roughness: 0.65,
      metalness: 0.35,
    });
    const matStock = new THREE.MeshStandardMaterial({
      color: 0x3f4739,
      roughness: 0.82,
      metalness: 0.1,
    });
    const matSteel = new THREE.MeshStandardMaterial({
      color: 0x1b1e21,
      roughness: 0.38,
      metalness: 0.82,
    });
    const matLens = new THREE.MeshStandardMaterial({
      color: 0x1b4f5c,
      roughness: 0.1,
      metalness: 0.9,
      emissive: 0x0a222b,
    });

    // Chassis / Stock
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.085, 0.56), matStock);
    stock.position.set(0, -0.02, 0.12);
    this.rifleGroup.add(stock);

    // Receiver
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.065, 0.32), matBody);
    receiver.position.set(0, 0.015, -0.04);
    this.rifleGroup.add(receiver);

    // Free-floating fluted barrel
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.68, 12), matSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.025, -0.5);
    this.rifleGroup.add(barrel);

    // Detachable Suppressor
    this.suppressorMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.24, 14),
      matBody
    );
    this.suppressorMesh.rotation.x = Math.PI / 2;
    this.suppressorMesh.position.set(0, 0.025, -0.92);
    this.rifleGroup.add(this.suppressorMesh);

    // Muzzle brake (visible when suppressor detached)
    this.brakeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.028, 0.07),
      matSteel
    );
    this.brakeMesh.position.set(0, 0.025, -0.85);
    this.brakeMesh.visible = false;
    this.rifleGroup.add(this.brakeMesh);

    // Tactical Scope tube + rings + objective bell
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 14), matSteel);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.088, -0.08);
    this.rifleGroup.add(scopeTube);

    const scopeBell = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.023, 0.09, 14), matSteel);
    scopeBell.rotation.x = Math.PI / 2;
    scopeBell.position.set(0, 0.088, -0.27);
    this.rifleGroup.add(scopeBell);

    const scopeEye = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.07, 14), matSteel);
    scopeEye.rotation.x = Math.PI / 2;
    scopeEye.position.set(0, 0.088, 0.09);
    this.rifleGroup.add(scopeEye);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.023, 14), matLens);
    lens.position.set(0, 0.088, 0.126);
    this.rifleGroup.add(lens);

    // Elevation & Windage Turrets
    const topTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.028, 10), matBody);
    topTurret.position.set(0, 0.115, -0.08);
    this.rifleGroup.add(topTurret);

    // Bolt Handle (animated during bolt cycle)
    this.boltGroup = new THREE.Group();
    this.boltGroup.position.set(0.032, 0.022, 0.03);
    const boltStem = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.048, 8), matSteel);
    boltStem.rotation.z = Math.PI / 2;
    boltStem.position.x = 0.022;
    const boltKnob = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), matBody);
    boltKnob.position.x = 0.046;
    this.boltGroup.add(boltStem, boltKnob);
    this.rifleGroup.add(this.boltGroup);

    // Magazine
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.09, 0.085), matSteel);
    mag.position.set(0, -0.065, -0.04);
    this.rifleGroup.add(mag);

    // Folded Bipod legs
    [-0.028, 0.028].forEach((bx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.24, 6), matSteel);
      leg.rotation.x = Math.PI / 2;
      leg.position.set(bx, -0.02, -0.42);
      this.rifleGroup.add(leg);
    });
  }

  get zeroDistance() {
    return this.zeroDistances[this.zeroIndex];
  }

  get currentZoom() {
    return this.isScoped ? this.zoomLevels[this.zoomIndex] : 1;
  }

  get muzzleVelocity() {
    // Unsuppressed match rounds fly flatter/faster; suppressed rounds trade speed for stealth
    return this.suppressed ? 345 : 410;
  }

  reset() {
    this.magAmmo = this.magSize;
    this.reserveAmmo = 25;
    this.isCycling = false;
    this.isReloading = false;
    this.isScoped = false;
    this.zoomIndex = 1;
    this.zeroIndex = 2;
    this.breath = 100;
    this.holdingBreath = false;
    this.breathExhausted = false;
    this.heartRate = 64;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.currentFov = this.hipFov;
    this.camera.fov = this.hipFov;
    this.camera.updateProjectionMatrix();
    this.rifleGroup.visible = true;
  }

  setScoped(scoped) {
    if (this.isReloading) scoped = false;
    if (this.isScoped !== scoped) {
      this.isScoped = scoped;
      this.audio.playZeroClick();
    }
  }

  cycleZoom(dir) {
    if (!this.isScoped) return;
    const next = Math.max(0, Math.min(this.zoomLevels.length - 1, this.zoomIndex + dir));
    if (next !== this.zoomIndex) {
      this.zoomIndex = next;
      this.audio.playZeroClick();
    }
  }

  adjustZero(dir) {
    const next = Math.max(0, Math.min(this.zeroDistances.length - 1, this.zeroIndex + dir));
    if (next !== this.zeroIndex) {
      this.zeroIndex = next;
      this.audio.playZeroClick();
    }
  }

  toggleSuppressor() {
    this.suppressed = !this.suppressed;
    this.suppressorMesh.visible = this.suppressed;
    this.brakeMesh.visible = !this.suppressed;
    this.audio.playZeroClick();
  }

  startReload() {
    if (this.isReloading || this.magAmmo === this.magSize || this.reserveAmmo <= 0) return;
    this.isReloading = true;
    this.isCycling = false;
    this.reloadTimer = this.reloadDuration;
    this.isScoped = false;
    this.audio.playReload();
  }

  canFire() {
    return !this.isCycling && !this.isReloading && this.magAmmo > 0;
  }

  fire() {
    if (!this.canFire()) {
      if (this.magAmmo === 0 && !this.isReloading && this.reserveAmmo > 0) {
        this.startReload();
      }
      return false;
    }

    this.magAmmo--;
    this.isCycling = true;
    this.cycleTimer = this.cycleDuration;
    this.audio.playShot(this.suppressed);

    // Kick recoil upwards & slightly randomly sideways
    const kickMult = this.suppressed ? 0.78 : 1.15;
    this.recoilPitch += (0.022 + Math.random() * 0.006) * kickMult;
    this.recoilYaw += (Math.random() - 0.5) * 0.009 * kickMult;
    this.viewmodelKick = 0.095;
    this.heartRate = Math.min(115, this.heartRate + 8);

    setTimeout(() => {
      if (this.isCycling && !this.isReloading) {
        this.audio.playBoltCycle();
      }
    }, 170);

    return true;
  }

  update(dt, { isMoving, stance, wantBreath }) {
    this.swayTime += dt;

    // 1. Reload & bolt cycle timers
    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const needed = this.magSize - this.magAmmo;
        const take = Math.min(needed, this.reserveAmmo);
        this.magAmmo += take;
        this.reserveAmmo -= take;
        this.isReloading = false;
      }
    } else if (this.isCycling) {
      this.cycleTimer -= dt;
      if (this.cycleTimer <= 0) {
        this.isCycling = false;
        if (this.magAmmo === 0 && this.reserveAmmo > 0) {
          this.startReload();
        }
      }
    }

    // 2. Breath hold & Heart rate simulation
    if (wantBreath && this.isScoped && !this.breathExhausted && this.breath > 0) {
      this.holdingBreath = true;
      this.breath = Math.max(0, this.breath - dt * 24);
      this.heartRate = THREE.MathUtils.lerp(this.heartRate, 50, dt * 3);
      if (this.breath <= 0) {
        this.breathExhausted = true;
        this.holdingBreath = false;
        this.heartRate = 112;
      }
    } else {
      this.holdingBreath = false;
      const regenRate = this.breathExhausted ? 16 : 22;
      this.breath = Math.min(100, this.breath + dt * regenRate);
      if (this.breathExhausted && this.breath > 35) {
        this.breathExhausted = false;
      }
      const targetBpm = isMoving ? 92 : stance === 'prone' ? 58 : stance === 'crouch' ? 66 : 74;
      this.heartRate = THREE.MathUtils.lerp(this.heartRate, targetBpm, dt * 1.4);
    }

    // 3. Organic Figure-8 Scope Sway (scaled by stance & breath)
    const stanceMult =
      stance === 'prone' ? 0.32 : stance === 'crouch' ? 0.65 : 1.18;
    const moveMult = isMoving ? 2.4 : 1.0;
    const breathMult = this.holdingBreath ? 0.08 : this.breathExhausted ? 1.85 : 1.0;
    const swayAmp = 0.0024 * stanceMult * moveMult * breathMult;

    this.swayOffset.x =
      (Math.sin(this.swayTime * 1.15) + Math.sin(this.swayTime * 2.3) * 0.35) * swayAmp;
    this.swayOffset.y =
      (Math.cos(this.swayTime * 0.88) + Math.sin(this.swayTime * 1.95) * 0.4) * swayAmp;

    // 4. Recoil recovery
    this.recoilPitch = THREE.MathUtils.lerp(this.recoilPitch, 0, Math.min(1, dt * 6.5));
    this.recoilYaw = THREE.MathUtils.lerp(this.recoilYaw, 0, Math.min(1, dt * 7.5));
    this.viewmodelKick = THREE.MathUtils.lerp(this.viewmodelKick, 0, Math.min(1, dt * 10));

    // 5. Smooth Camera FOV Transition
    const targetFov = this.isScoped ? this.zoomFovs[this.zoomIndex] : this.hipFov;
    this.currentFov = THREE.MathUtils.lerp(this.currentFov, targetFov, Math.min(1, dt * 14));
    if (Math.abs(this.camera.fov - this.currentFov) > 0.01) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Hide 3D rifle mesh once zoomed inside tactical scope lens
    const hideRifle = this.isScoped && this.currentFov < 30;
    this.rifleGroup.visible = !hideRifle;

    // Animate viewmodel position, reload tilt & bolt cycling
    const targetPos = this.isScoped ? this.adsPos : this.restPos;
    this.rifleGroup.position.lerp(targetPos, Math.min(1, dt * 14));
    this.rifleGroup.position.z += this.viewmodelKick;

    if (this.isReloading) {
      this.rifleGroup.rotation.z = THREE.MathUtils.lerp(this.rifleGroup.rotation.z, 0.42, dt * 7);
      this.rifleGroup.rotation.x = THREE.MathUtils.lerp(this.rifleGroup.rotation.x, 0.22, dt * 7);
    } else {
      const bobX = isMoving ? Math.sin(this.swayTime * 8) * 0.008 : 0;
      const bobY = isMoving ? Math.abs(Math.cos(this.swayTime * 8)) * 0.008 : 0;
      this.rifleGroup.position.x += bobX;
      this.rifleGroup.position.y -= bobY;
      this.rifleGroup.rotation.z = THREE.MathUtils.lerp(this.rifleGroup.rotation.z, 0, dt * 10);
      this.rifleGroup.rotation.x = THREE.MathUtils.lerp(
        this.rifleGroup.rotation.x,
        this.viewmodelKick * 1.4,
        dt * 12
      );
    }

    // Bolt cycle handle animation
    if (this.isCycling) {
      const p = 1 - this.cycleTimer / this.cycleDuration;
      const lift = p < 0.25 ? p / 0.25 : p > 0.75 ? (1 - p) / 0.25 : 1;
      const pull = p > 0.2 && p < 0.8 ? Math.sin(((p - 0.2) / 0.6) * Math.PI) : 0;
      this.boltGroup.rotation.z = lift * 0.9;
      this.boltGroup.position.z = 0.03 + pull * 0.07;
    } else {
      this.boltGroup.rotation.z = 0;
      this.boltGroup.position.z = 0.03;
    }
  }
}

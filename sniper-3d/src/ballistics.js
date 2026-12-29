import * as THREE from 'three';

const GRAVITY = 9.81;
const WIND_DRAG = 0.52;

export class BallisticsSystem {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;

    this.bullets = [];
    this.effects = [];
    this.raycaster = new THREE.Raycaster();

    // Shared bullet & spark geometry
    this.bulletGeo = new THREE.CylinderGeometry(0.018, 0.025, 0.26, 8);
    this.bulletGeo.rotateX(Math.PI / 2);
    this.bulletMat = new THREE.MeshStandardMaterial({
      color: 0xffd27a,
      emissive: 0xff9b26,
      emissiveIntensity: 1.6,
      metalness: 0.9,
      roughness: 0.2,
    });

    // Cinematic Bullet Cam state
    this.bulletCam = {
      active: false,
      bullet: null,
      holdAfterImpact: 0,
      camPos: new THREE.Vector3(),
      lookTarget: new THREE.Vector3(),
      label: '',
    };
  }

  // Compute exact launch velocity vector accounting for rifle zeroing distance
  computeLaunchVelocity(forwardDir, muzzleVelocity, zeroDistance) {
    const dir = forwardDir.clone().normalize();
    // Pitch upward slightly so bullet crosses line-of-sight at zeroDistance
    const flightTimeAtZero = zeroDistance / muzzleVelocity;
    const dropAtZero = 0.5 * GRAVITY * flightTimeAtZero * flightTimeAtZero;
    const pitchAngle = Math.atan2(dropAtZero, zeroDistance);

    const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
    if (right.lengthSq() > 0.0001) {
      right.normalize();
      dir.applyAxisAngle(right, pitchAngle);
    }

    return dir.multiplyScalar(muzzleVelocity);
  }

  // Compute exact predicted impact point at a given target distance (for Marksman drop helper)
  predictImpactPoint(origin, forwardDir, muzzleVelocity, zeroDistance, windVec, targetDistance) {
    const vel = this.computeLaunchVelocity(forwardDir, muzzleVelocity, zeroDistance);
    const t = targetDistance / muzzleVelocity;
    return new THREE.Vector3(
      origin.x + vel.x * t + 0.5 * windVec.x * WIND_DRAG * t * t,
      origin.y + vel.y * t - 0.5 * GRAVITY * t * t,
      origin.z + vel.z * t + 0.5 * windVec.z * WIND_DRAG * t * t
    );
  }

  // Fast deterministic lookahead to detect cinematic long-range headshots / barrel kills
  _previewHit(origin, initVel, windVec, hitTargets) {
    const p = origin.clone();
    const v = initVel.clone();
    const step = 0.016;
    const segDir = new THREE.Vector3();

    for (let t = 0; t < 1.8; t += step) {
      const nextP = p.clone();
      v.y -= GRAVITY * step;
      v.x += windVec.x * WIND_DRAG * step;
      v.z += windVec.z * WIND_DRAG * step;
      nextP.addScaledVector(v, step);

      segDir.subVectors(nextP, p);
      const segLen = segDir.length();
      if (segLen > 0.0001) {
        this.raycaster.set(p, segDir.normalize());
        this.raycaster.far = segLen;
        const hits = this.raycaster.intersectObjects(hitTargets, false);
        if (hits.length > 0) {
          const hit = hits[0];
          return {
            hit,
            distance: origin.distanceTo(hit.point),
          };
        }
      }
      p.copy(nextP);
    }
    return null;
  }

  spawnBullet({
    origin,
    forwardDir,
    muzzleVelocity,
    zeroDistance,
    windVec,
    hitTargets,
    allowBulletCam = true,
    isLastTarget = false,
  }) {
    const velocity = this.computeLaunchVelocity(forwardDir, muzzleVelocity, zeroDistance);

    // Build tracer line + spinning brass bullet mesh
    const mesh = new THREE.Mesh(this.bulletGeo, this.bulletMat);
    mesh.position.copy(origin);
    mesh.lookAt(origin.clone().add(velocity));
    this.scene.add(mesh);

    const trailPoints = [origin.clone(), origin.clone()];
    const trailGeo = new THREE.BufferGeometry().setFromPoints(trailPoints);
    const trailMat = new THREE.LineBasicMaterial({
      color: 0xffe4a8,
      transparent: true,
      opacity: 0.72,
    });
    const trail = new THREE.Line(trailGeo, trailMat);
    this.scene.add(trail);

    const bullet = {
      origin: origin.clone(),
      position: origin.clone(),
      prevPosition: origin.clone(),
      velocity,
      windVec: windVec.clone(),
      mesh,
      trail,
      trailHistory: [origin.clone()],
      age: 0,
      maxAge: 3.2,
      alive: true,
      isCamTracked: false,
    };

    // Check if this shot deserves a slow-mo Bullet Cam!
    if (allowBulletCam && !this.bulletCam.active) {
      const preview = this._previewHit(origin, velocity, windVec, hitTargets);
      if (preview && preview.hit.object.userData) {
        const ud = preview.hit.object.userData;
        const isEpicHeadshot = ud.type === 'enemy' && ud.zone === 'head' && preview.distance > 180;
        const isEpicFinal = ud.type === 'enemy' && isLastTarget && preview.distance > 120;
        const isBarrelShot = ud.type === 'barrel' && preview.distance > 150;

        if (isEpicHeadshot || isEpicFinal || isBarrelShot) {
          bullet.isCamTracked = true;
          this.bulletCam.active = true;
          this.bulletCam.bullet = bullet;
          this.bulletCam.holdAfterImpact = 0;
          const distStr = `${Math.round(preview.distance)}m`;
          this.bulletCam.label = isBarrelShot
            ? `${distStr} · ORDNANCE DETONATION`
            : ud.zone === 'head'
              ? `${distStr} · HEADSHOT`
              : `${distStr} · FINAL ELIMINATION`;
        }
      }
    }

    this.bullets.push(bullet);
    return bullet;
  }

  skipBulletCam() {
    if (this.bulletCam.active) {
      this.bulletCam.active = false;
      if (this.bulletCam.bullet) {
        this.bulletCam.bullet.isCamTracked = false;
      }
      this.bulletCam.bullet = null;
      this.bulletCam.holdAfterImpact = 0;
    }
  }

  spawnImpactSpark(point, color = 0xd9cbb8, count = 8, scale = 1) {
    const geo = new THREE.SphereGeometry(0.11 * scale, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });

    for (let i = 0; i < count; i++) {
      const p = new THREE.Mesh(geo, mat.clone());
      p.position.copy(point);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 8 * scale,
        (Math.random() * 5 + 1.5) * scale,
        (Math.random() - 0.5) * 8 * scale
      );
      this.scene.add(p);
      this.effects.push({
        mesh: p,
        vel,
        age: 0,
        maxAge: 0.35 + Math.random() * 0.25,
        gravity: 12,
        expand: 0.4,
      });
    }
  }

  spawnExplosion(point, distanceToPlayer) {
    this.audio.playExplosion(distanceToPlayer);

    // Expanding fireball core
    const fireGeo = new THREE.SphereGeometry(1.1, 14, 12);
    const fireMat = new THREE.MeshBasicMaterial({
      color: 0xff7b1f,
      transparent: true,
      opacity: 0.95,
    });
    const fireball = new THREE.Mesh(fireGeo, fireMat);
    fireball.position.copy(point);
    this.scene.add(fireball);
    this.effects.push({
      mesh: fireball,
      vel: new THREE.Vector3(0, 2.5, 0),
      age: 0,
      maxAge: 0.65,
      gravity: 0,
      expand: 9.5,
    });

    // Dark smoke plume
    const smokeGeo = new THREE.SphereGeometry(1.4, 10, 8);
    const smokeMat = new THREE.MeshBasicMaterial({
      color: 0x262626,
      transparent: true,
      opacity: 0.72,
    });
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Mesh(smokeGeo, smokeMat.clone());
      s.position.copy(point).add(
        new THREE.Vector3((Math.random() - 0.5) * 2.5, Math.random() * 1.5, (Math.random() - 0.5) * 2.5)
      );
      this.scene.add(s);
      this.effects.push({
        mesh: s,
        vel: new THREE.Vector3((Math.random() - 0.5) * 3, 4 + Math.random() * 4, (Math.random() - 0.5) * 3),
        age: 0,
        maxAge: 2.2 + Math.random() * 0.8,
        gravity: -0.6,
        expand: 3.4,
      });
    }

    this.spawnImpactSpark(point, 0xffc64b, 16, 2.2);
  }

  update(rawDt, hitTargets, onHitCallback) {
    // Slow-motion time dilation during cinematic bullet cam
    const timeScale = this.bulletCam.active ? (this.bulletCam.holdAfterImpact > 0 ? 0.12 : 0.18) : 1.0;
    const dt = Math.min(0.05, rawDt) * timeScale;

    const segDir = new THREE.Vector3();

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.age += dt;
      b.prevPosition.copy(b.position);

      // Integrate gravity + crosswind drift
      b.velocity.y -= GRAVITY * dt;
      b.velocity.x += b.windVec.x * WIND_DRAG * dt;
      b.velocity.z += b.windVec.z * WIND_DRAG * dt;
      b.position.addScaledVector(b.velocity, dt);

      b.mesh.position.copy(b.position);
      b.mesh.lookAt(b.position.clone().add(b.velocity));
      b.mesh.rotateZ(dt * 35);

      // Update supersonic contrail
      b.trailHistory.push(b.position.clone());
      if (b.trailHistory.length > 10) b.trailHistory.shift();
      b.trail.geometry.setFromPoints(b.trailHistory);

      // Swept segment raycast to prevent tunneling at 400 m/s
      segDir.subVectors(b.position, b.prevPosition);
      const segLen = segDir.length();
      let hitResult = null;

      if (segLen > 0.0001) {
        this.raycaster.set(b.prevPosition, segDir.normalize());
        this.raycaster.far = segLen;
        const hits = this.raycaster.intersectObjects(hitTargets, false);
        if (hits.length > 0) {
          hitResult = hits[0];
        }
      }

      if (hitResult || b.age >= b.maxAge) {
        if (hitResult) {
          const dist = b.origin.distanceTo(hitResult.point);
          onHitCallback(hitResult, dist, b);
        }

        if (b.isCamTracked && this.bulletCam.bullet === b) {
          // Hold cinematic camera briefly on the impact moment
          this.bulletCam.bullet = null;
          this.bulletCam.holdAfterImpact = 0.72;
          if (hitResult) {
            this.bulletCam.lookTarget.copy(hitResult.point);
          }
        }

        this.scene.remove(b.mesh);
        this.scene.remove(b.trail);
        b.trail.geometry.dispose();
        b.trail.material.dispose();
        this.bullets.splice(i, 1);
      }
    }

    // Update bullet cam tracking pose
    if (this.bulletCam.active) {
      if (this.bulletCam.bullet) {
        const b = this.bulletCam.bullet;
        const velDir = b.velocity.clone().normalize();
        const side = new THREE.Vector3().crossVectors(velDir, new THREE.Vector3(0, 1, 0)).normalize();
        const desiredPos = b.position
          .clone()
          .addScaledVector(velDir, -2.6)
          .addScaledVector(side, 0.85)
          .add(new THREE.Vector3(0, 0.45, 0));

        if (b.age < 0.03) {
          this.bulletCam.camPos.copy(desiredPos);
        } else {
          this.bulletCam.camPos.lerp(desiredPos, Math.min(1, rawDt * 18));
        }
        this.bulletCam.lookTarget.copy(b.position).addScaledVector(velDir, 2.2);
      } else {
        this.bulletCam.holdAfterImpact -= rawDt;
        if (this.bulletCam.holdAfterImpact <= 0) {
          this.bulletCam.active = false;
        }
      }
    }

    // Update impact particles & explosions
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += dt;
      if (fx.age >= fx.maxAge) {
        this.scene.remove(fx.mesh);
        fx.mesh.material.dispose();
        this.effects.splice(i, 1);
        continue;
      }
      fx.vel.y -= fx.gravity * dt;
      fx.mesh.position.addScaledVector(fx.vel, dt);
      const t = fx.age / fx.maxAge;
      fx.mesh.scale.setScalar(1 + t * fx.expand);
      fx.mesh.material.opacity = Math.max(0, (1 - t) * 0.9);
    }

    return timeScale;
  }

  clearAll() {
    this.skipBulletCam();
    this.bullets.forEach((b) => {
      this.scene.remove(b.mesh);
      this.scene.remove(b.trail);
    });
    this.bullets = [];
    this.effects.forEach((fx) => this.scene.remove(fx.mesh));
    this.effects = [];
  }
}

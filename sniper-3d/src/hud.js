import * as THREE from 'three';

export class TacticalHUD {
  constructor() {
    this.scopeCanvas = document.getElementById('scope-canvas');
    this.ctx = this.scopeCanvas.getContext('2d');

    // DOM elements
    this.hudRoot = document.getElementById('hud');
    this.hipCrosshair = document.getElementById('hip-crosshair');
    this.hitmarker = document.getElementById('hitmarker');
    this.markersLayer = document.getElementById('markers-layer');
    this.killFeed = document.getElementById('kill-feed');
    this.damageVignette = document.getElementById('damage-vignette');
    this.breathVignette = document.getElementById('breath-vignette');
    this.bulletCamBanner = document.getElementById('bulletcam-banner');
    this.bcStats = document.getElementById('bc-stats');

    this.elWindArrow = document.getElementById('wind-arrow');
    this.elWindSpeed = document.getElementById('wind-speed');
    this.elCompassStrip = document.getElementById('compass-strip');
    this.elCompassBearing = document.getElementById('compass-bearing');
    this.elObjective = document.getElementById('objective-text');

    this.elHealthBar = document.getElementById('health-bar');
    this.elHealthVal = document.getElementById('health-val');
    this.elBreathBar = document.getElementById('breath-bar');
    this.elBpmVal = document.getElementById('bpm-val');
    this.elStanceBadge = document.getElementById('stance-badge');
    this.elAlertBadge = document.getElementById('alert-badge');
    this.elSupBadge = document.getElementById('suppressor-badge');

    this.elZeroVal = document.getElementById('zero-val');
    this.elZoomVal = document.getElementById('zoom-val');
    this.elRangeVal = document.getElementById('range-val');
    this.elAmmoMag = document.getElementById('ammo-mag');
    this.elAmmoReserve = document.getElementById('ammo-reserve');
    this.elChamberStatus = document.getElementById('chamber-status');

    this.hitmarkerTimer = 0;
    this.damageFlash = 0;
    this.markerNodes = new Map();

    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.scopeCanvas.width = Math.floor(this.width * dpr);
    this.scopeCanvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setVisible(visible) {
    this.hudRoot.classList.toggle('hidden', !visible);
    if (!visible) {
      this.ctx.clearRect(0, 0, this.width, this.height);
      this.markersLayer.innerHTML = '';
      this.markerNodes.clear();
      this.bulletCamBanner.classList.remove('active');
    }
  }

  showHitmarker(type = 'hit') {
    this.hitmarkerTimer = 0.24;
    this.hitmarker.className = 'show';
    if (type === 'headshot') this.hitmarker.classList.add('headshot');
    else if (type === 'kill') this.hitmarker.classList.add('kill');
  }

  flashDamage() {
    this.damageFlash = 1.0;
  }

  pushFeed(text, style = '') {
    const item = document.createElement('div');
    item.className = `feed-item ${style}`;
    item.textContent = text;
    this.killFeed.prepend(item);
    setTimeout(() => {
      item.style.opacity = '0';
      item.style.transition = 'opacity 0.4s ease';
      setTimeout(() => item.remove(), 420);
    }, 3600);
  }

  clearFeed() {
    this.killFeed.innerHTML = '';
  }

  update(dt, state) {
    const {
      camera,
      yaw,
      weapon,
      windVec,
      rangedDist,
      predictedScreenDot,
      difficulty,
      playerHealth,
      stance,
      alertLevel,
      enemies,
      hvtKilled,
      hvtTotal,
      kills,
      totalEnemies,
      bulletCam,
    } = state;

    // Bullet cam banner
    if (bulletCam.active) {
      this.bulletCamBanner.classList.add('active');
      this.bcStats.textContent = bulletCam.label;
      this.hipCrosshair.style.opacity = '0';
      this.ctx.clearRect(0, 0, this.width, this.height);
      return;
    } else {
      this.bulletCamBanner.classList.remove('active');
    }

    // Hitmarker decay
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer -= dt;
      if (this.hitmarkerTimer <= 0) {
        this.hitmarker.className = '';
      }
    }

    // Damage & Breath Vignettes
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);
    }
    const lowHealthOverlay = playerHealth < 40 ? ((40 - playerHealth) / 40) * 0.55 : 0;
    this.damageVignette.style.opacity = Math.min(1, this.damageFlash * 0.85 + lowHealthOverlay).toFixed(2);
    this.breathVignette.style.opacity = weapon.holdingBreath ? '0.85' : '0';

    // Top Wind Readout (relative to player view direction!)
    const windSpeed = windVec.length();
    this.elWindSpeed.textContent = `${windSpeed.toFixed(1)} m/s`;
    const worldWindAngle = Math.atan2(windVec.x, -windVec.z);
    // Relative angle to camera facing: 0 deg = tailwind, 90 deg = blowing right
    const relWindDeg = THREE.MathUtils.radToDeg(worldWindAngle + yaw) - 90;
    this.elWindArrow.style.transform = `rotate(${relWindDeg.toFixed(1)}deg)`;

    // Top Compass Strip (symmetric 5-tick centered layout aligned with center caret)
    let bearing = (THREE.MathUtils.radToDeg(-yaw) % 360 + 360) % 360;
    const cardinals = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const card = cardinals[Math.round(bearing / 45) % 8];
    this.elCompassBearing.textContent = `${String(Math.round(bearing)).padStart(3, '0')}° ${card}`;
    const centerDeg = Math.round(bearing / 10) * 10;
    const tickLabels = [];
    for (let offset = -20; offset <= 20; offset += 10) {
      const deg = ((centerDeg + offset) % 360 + 360) % 360;
      const lbl =
        deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg).padStart(3, '0');
      tickLabels.push(`<span>${lbl}</span>`);
    }
    this.elCompassStrip.innerHTML = tickLabels.join('');

    // Objective progress
    this.elObjective.textContent = `HVT OFFICERS (${hvtKilled}/${hvtTotal}) · HOSTILES (${kills}/${totalEnemies})`;

    // Vitals & Status
    this.elHealthBar.style.width = `${Math.max(0, playerHealth)}%`;
    this.elHealthBar.style.background = playerHealth < 35 ? '#ff4d4d' : '#74f2b8';
    this.elHealthVal.textContent = Math.ceil(playerHealth);

    this.elBreathBar.style.width = `${weapon.breath}%`;
    this.elBreathBar.style.background = weapon.breathExhausted ? '#ff6a4d' : '#59c3ff';
    this.elBpmVal.textContent = `${Math.round(weapon.heartRate)} BPM`;

    this.elStanceBadge.textContent = stance.toUpperCase();
    this.elSupBadge.textContent = weapon.suppressed ? 'SUPPRESSED' : 'LOUD · HIGH VEL';
    this.elSupBadge.style.color = weapon.suppressed ? '#8ad8ff' : '#f5b942';

    this.elAlertBadge.className = 'badge';
    if (alertLevel === 'combat') {
      this.elAlertBadge.textContent = 'COMPROMISED';
      this.elAlertBadge.classList.add('badge-alert');
    } else if (alertLevel === 'suspicious') {
      this.elAlertBadge.textContent = 'SEARCHING';
      this.elAlertBadge.classList.add('badge-sus');
    } else {
      this.elAlertBadge.textContent = 'UNDETECTED';
      this.elAlertBadge.classList.add('badge-clear');
    }

    // Weapon Telemetry
    this.elZeroVal.textContent = `${weapon.zeroDistance}m`;
    this.elZoomVal.textContent = `${weapon.currentZoom}×`;
    const showRange = difficulty !== 'ghost';
    this.elRangeVal.textContent =
      showRange && rangedDist ? `${Math.round(rangedDist)}m` : '---';
    this.elAmmoMag.textContent = weapon.magAmmo;
    this.elAmmoReserve.textContent = weapon.reserveAmmo;
    this.elChamberStatus.textContent = weapon.isReloading
      ? 'RELOADING...'
      : weapon.isCycling
        ? 'CYCLING BOLT'
        : weapon.magAmmo === 0
          ? 'EMPTY'
          : 'READY';

    // Toggle Hip Crosshair vs. Tactical Scope Overlay
    const scopeActive = weapon.isScoped && weapon.currentFov < 30;
    this.hipCrosshair.style.opacity = scopeActive ? '0' : '0.85';

    if (scopeActive) {
      this._drawScopeOverlay({
        camera,
        weapon,
        rangedDist,
        predictedScreenDot,
        difficulty,
        windSpeed,
        relWindDeg,
      });
    } else {
      this.ctx.clearRect(0, 0, this.width, this.height);
    }

    // Update 3D-projected enemy tags
    this._updateEnemyMarkers(camera, enemies);
  }

  _drawScopeOverlay({
    camera,
    weapon,
    rangedDist,
    predictedScreenDot,
    difficulty,
    windSpeed,
    relWindDeg,
  }) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) * 0.395;

    ctx.clearRect(0, 0, w, h);

    // 1. Opaque black scope housing outside lens circle
    ctx.save();
    ctx.fillStyle = '#050709';
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.arc(cx, cy, radius, 0, Math.PI * 2, true);
    ctx.fill('evenodd');

    // Subtle interior glass vignette
    const vig = ctx.createRadialGradient(cx, cy, radius * 0.65, cx, cy, radius);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(0.84, 'rgba(4,10,12,0.22)');
    vig.addColorStop(1, 'rgba(0,0,0,0.92)');
    ctx.fillStyle = vig;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    // Clip reticle inside lens
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 1, 0, Math.PI * 2);
    ctx.clip();

    // Compute true angular pixels-per-mil from current camera FOV!
    const fovRad = THREE.MathUtils.degToRad(camera.fov);
    const pxPerMil = (h / 2) / Math.tan(fovRad / 2) * 0.001;
    // Clamp step visually so ticks remain crisp across 4x/8x/16x
    const milStep = Math.max(8, pxPerMil);

    // 2. Heavy Outer Post Stadia + Fine Inner Crosshair
    ctx.strokeStyle = 'rgba(12, 16, 18, 0.88)';
    ctx.lineWidth = 1.25;

    ctx.beginPath();
    ctx.moveTo(cx - radius, cy);
    ctx.lineTo(cx + radius, cy);
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx, cy + radius);
    ctx.stroke();

    // Thick outer stadia bars
    ctx.lineWidth = 3.5;
    const innerSpan = radius * 0.56;
    ctx.beginPath();
    ctx.moveTo(cx - radius, cy);
    ctx.lineTo(cx - innerSpan, cy);
    ctx.moveTo(cx + innerSpan, cy);
    ctx.lineTo(cx + radius, cy);
    ctx.moveTo(cx, cy + innerSpan);
    ctx.lineTo(cx, cy + radius);
    ctx.stroke();

    // 3. Calibrated Mil-Dot Hash Marks (1-mil ticks, 2-mil bold ticks + windage Christmas tree)
    ctx.lineWidth = 1.3;
    ctx.font = '10px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = 'rgba(18, 22, 24, 0.85)';

    for (let m = 1; m <= 10; m++) {
      const offset = m * milStep;
      if (offset > innerSpan - 8) break;

      const tickLen = m % 2 === 0 ? 9 : 5;

      // Vertical drop ticks (below center) + subtle windage tree dots
      ctx.beginPath();
      ctx.moveTo(cx - tickLen, cy + offset);
      ctx.lineTo(cx + tickLen, cy + offset);
      ctx.stroke();

      if (m % 2 === 0) {
        ctx.fillText(String(m), cx + tickLen + 4, cy + offset + 3);
        // Windage tree dots at ±2, ±4 mils on even drop lines
        for (let wm = 1; wm <= 3; wm++) {
          const wx = wm * milStep;
          if (wx < innerSpan - 12) {
            ctx.beginPath();
            ctx.arc(cx - wx, cy + offset, 1.5, 0, Math.PI * 2);
            ctx.arc(cx + wx, cy + offset, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Upper vertical ticks (up to 4 mils)
      if (m <= 4) {
        ctx.beginPath();
        ctx.moveTo(cx - tickLen * 0.7, cy - offset);
        ctx.lineTo(cx + tickLen * 0.7, cy - offset);
        ctx.stroke();
      }

      // Horizontal windage ticks
      ctx.beginPath();
      ctx.moveTo(cx - offset, cy - tickLen * 0.8);
      ctx.lineTo(cx - offset, cy + tickLen * 0.8);
      ctx.moveTo(cx + offset, cy - tickLen * 0.8);
      ctx.lineTo(cx + offset, cy + tickLen * 0.8);
      ctx.stroke();
    }

    // Illuminated red/green tactical center dot
    ctx.fillStyle = weapon.holdingBreath ? '#74f2b8' : '#ff4d4d';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.3, 0, Math.PI * 2);
    ctx.fill();

    // 4. Marksman Difficulty: Live Ballistic Impact Predictor Dot
    if (difficulty === 'marksman' && predictedScreenDot) {
      const { x: px, y: py } = predictedScreenDot;
      const distFromCenter = Math.hypot(px - cx, py - cy);
      if (distFromCenter < radius - 14) {
        ctx.strokeStyle = 'rgba(116, 242, 184, 0.92)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(116, 242, 184, 0.9)';
        ctx.beginPath();
        ctx.arc(px, py, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 5. In-Scope Digital Telemetry Overlay (Range, Zero, Zoom, Crosswind)
    ctx.font = 'bold 12px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = 'rgba(116, 242, 184, 0.92)';
    ctx.textAlign = 'left';

    const hudY = cy + radius * 0.68;
    const rangeStr =
      difficulty === 'ghost'
        ? 'RNG  MANUAL'
        : rangedDist
          ? `RNG  ${Math.round(rangedDist)}m`
          : 'RNG  ---';
    ctx.fillText(rangeStr, cx - radius * 0.56, hudY);
    ctx.fillText(`ZRO  ${weapon.zeroDistance}m`, cx - radius * 0.56, hudY + 17);

    ctx.textAlign = 'right';
    ctx.fillText(`ZOOM ${weapon.currentZoom}x`, cx + radius * 0.56, hudY);
    const crossWindComp = Math.cos(THREE.MathUtils.degToRad(relWindDeg)) * windSpeed;
    const dirArrow = crossWindComp > 0.2 ? '→' : crossWindComp < -0.2 ? '←' : '·';
    ctx.fillText(
      `WND  ${windSpeed.toFixed(1)}m/s ${dirArrow}`,
      cx + radius * 0.56,
      hudY + 17
    );

    ctx.restore();

    // Crisp metallic scope bezel ring
    ctx.strokeStyle = 'rgba(70, 86, 80, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  _updateEnemyMarkers(camera, enemies) {
    const activeIds = new Set();
    const proj = new THREE.Vector3();

    enemies.forEach((enemy) => {
      if (!enemy.alive || !enemy.tagged) return;
      activeIds.add(enemy.id);

      proj.copy(enemy.position).add(new THREE.Vector3(0, 2.25, 0));
      const dist = camera.position.distanceTo(enemy.position);
      proj.project(camera);

      let el = this.markerNodes.get(enemy.id);
      if (!el) {
        el = document.createElement('div');
        el.className = `enemy-marker ${enemy.role === 'hvt' ? 'hvt' : ''}`;
        el.innerHTML = `<div class="marker-diamond"></div><div class="marker-dist"></div>`;
        this.markersLayer.appendChild(el);
        this.markerNodes.set(enemy.id, el);
      }

      if (proj.z > 1) {
        el.style.display = 'none';
      } else {
        const sx = (proj.x * 0.5 + 0.5) * this.width;
        const sy = (-proj.y * 0.5 + 0.5) * this.height;
        el.style.display = 'flex';
        el.style.left = `${sx}px`;
        el.style.top = `${sy}px`;
        const label = enemy.role === 'hvt' ? `HVT ${Math.round(dist)}m` : `${Math.round(dist)}m`;
        el.querySelector('.marker-dist').textContent = label;
      }
    });

    // Clean up dead/untagged markers
    for (const [id, el] of this.markerNodes.entries()) {
      if (!activeIds.has(id)) {
        el.remove();
        this.markerNodes.delete(id);
      }
    }
  }
}

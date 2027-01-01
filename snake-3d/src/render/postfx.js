import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CAMERA_MODES } from '../game/constants.js';

export class CameraAndPostFX {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    this._mode = CAMERA_MODES[0] || 'cinematic';

    // Determine initial drawing buffer size
    const size = new THREE.Vector2();
    renderer.getSize(size);
    const width = Math.max(1, size.x || window.innerWidth || 1280);
    const height = Math.max(1, size.y || window.innerHeight || 720);
    const pixelRatio = renderer.getPixelRatio ? renderer.getPixelRatio() : 1;

    // Use a multisampled HalfFloat render target on WebGL2 so specular HDR highlights
    // bloom cleanly above threshold (~0.92) with crisp MSAA edges before ACES OutputPass.
    const isWebGL2 = Boolean(renderer.capabilities && renderer.capabilities.isWebGL2);
    this._renderTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.round(width * pixelRatio)),
      Math.max(1, Math.round(height * pixelRatio)),
      {
        type: isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType,
        samples: isWebGL2 ? 4 : 0,
      }
    );

    this.composer = new EffectComposer(renderer, this._renderTarget);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);

    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    // Tasteful selective bloom: ONLY bright sunlight speculars, dew & golden bonus fruit bloom gently
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.24, // strength
      0.45, // radius
      0.92  // threshold
    );
    this.composer.addPass(this.bloomPass);

    // Accurate ACES Filmic tone mapping + sRGB conversion
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    // Camera state (all vectors pre-allocated -> zero per-frame GC)
    this._currentPos = new THREE.Vector3(0, 21.8, 15.6);
    this._currentLook = new THREE.Vector3(0, 0, -0.55);
    this._desiredPos = new THREE.Vector3();
    this._desiredLook = new THREE.Vector3();
    this._headPos = new THREE.Vector3();
    this._headFwd = new THREE.Vector3(1, 0, 0);
    this._chaseFwd = new THREE.Vector3(1, 0, 0);
    this._shakeOffset = new THREE.Vector3();
    this._shakeLookOffset = new THREE.Vector3();
    this._finalPos = new THREE.Vector3();
    this._finalLook = new THREE.Vector3();

    this._initialized = false;
    this._lastStatus = null;
    this._shakeTrauma = 0;

    // Position camera cleanly on frame 0
    this.camera.position.copy(this._currentPos);
    this.camera.lookAt(this._currentLook);
  }

  setMode(mode) {
    if (CAMERA_MODES.includes(mode)) {
      this._mode = mode;
    }
    return this._mode;
  }

  getMode() {
    return this._mode;
  }

  cycleMode() {
    const idx = CAMERA_MODES.indexOf(this._mode);
    const nextIdx = (idx + 1) % CAMERA_MODES.length;
    this._mode = CAMERA_MODES[nextIdx];
    return this._mode;
  }

  triggerShake(intensity = 0.5) {
    const clamped = THREE.MathUtils.clamp(intensity, 0, 1.4);
    this._shakeTrauma = Math.min(1.4, Math.max(this._shakeTrauma, clamped));
  }

  resize(width, height) {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    const pr = this.renderer.getPixelRatio ? this.renderer.getPixelRatio() : 1;
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.bloomPass.resolution.set(w, h);
  }

  update(engine, snakeMesh, timeSec, dtSec) {
    const dt = Math.min(Math.max(dtSec || 0.016, 0.001), 0.1);
    const status = engine ? engine.status : 'menu';

    // Retrieve live head position & forward vector from PhotorealisticSnake
    if (snakeMesh && typeof snakeMesh.getHeadWorldPosition === 'function') {
      snakeMesh.getHeadWorldPosition(this._headPos);
      snakeMesh.getHeadForward(this._headFwd);
    } else {
      this._headPos.set(0, 0.15, 0);
      this._headFwd.set(1, 0, 0);
    }

    // Keep entire 20x20 courtyard + all 4 mossy walls comfortably framed across viewports
    const aspect = this.camera.aspect || 1.6;
    const aspectBoost = aspect < 1.35 ? Math.min(1.68, 1.35 / Math.max(0.62, aspect)) : 1.0;

    let posSmoothRate = 5.2;
    let lookSmoothRate = 6.2;

    if (status === 'menu') {
      // Slow, lush scenic orbital camera circling the sunlit mossy courtyard.
      // Offset the look target along camera-left so the live breathing viper sits prominently
      // in the open right courtyard beside the centered start card!
      const angle = timeSec * 0.11 + 0.42;
      const orbitRadius = 15.2 * aspectBoost;
      const orbitHeight = (9.4 + Math.sin(timeSec * 0.24) * 0.85) * aspectBoost;
      const sinA = Math.sin(angle);
      const cosA = Math.cos(angle);

      this._desiredPos.set(
        sinA * orbitRadius,
        orbitHeight,
        cosA * orbitRadius
      );
      // Camera right vector in XZ is (cosA, 0, -sinA); shifting look slightly toward -right
      // places the idle viper cleanly beside the menu card on the right side of the frame.
      const sideOffset = 3.8 * aspectBoost;
      this._desiredLook.set(
        this._headPos.x * 0.35 - cosA * sideOffset,
        0.55,
        this._headPos.z * 0.35 + sinA * sideOffset
      );
      posSmoothRate = 2.8;
      lookSmoothRate = 3.4;
    } else if (this._mode === 'overhead') {
      // Crisp classic top-down view framed with generous margin so all 4 mossy walls
      // and all 20x20 cells sit cleanly below the top HUD bar with zero clipping!
      this._desiredPos.set(
        0,
        30.6 * aspectBoost,
        1.45 * aspectBoost
      );
      this._desiredLook.set(0, 0, -0.72);
      posSmoothRate = 6.0;
      lookSmoothRate = 6.5;
    } else if (this._mode === 'follow') {
      // Dramatic low-angle chase camera smoothly gliding behind the snake's head
      if (this._headFwd.lengthSq() > 1e-4) {
        const fwdLerp = 1.0 - Math.exp(-3.4 * dt);
        this._chaseFwd.lerp(this._headFwd, fwdLerp).normalize();
      }

      const backDist = 5.4;
      const camHeight = 4.2;
      const targetX = this._headPos.x - this._chaseFwd.x * backDist;
      const targetZ = this._headPos.z - this._chaseFwd.z * backDist;

      // Lift camera slightly when hovering outside the perimeter retaining wall
      const edgeDist = Math.max(Math.abs(targetX), Math.abs(targetZ));
      const wallClearance = Math.max(0, edgeDist - 10.2) * 0.32;

      this._desiredPos.set(
        THREE.MathUtils.clamp(targetX, -14.8, 14.8),
        camHeight + wallClearance,
        THREE.MathUtils.clamp(targetZ, -14.8, 14.8)
      );
      this._desiredLook.set(
        this._headPos.x + this._chaseFwd.x * 3.4,
        0.35,
        this._headPos.z + this._chaseFwd.z * 3.4
      );
      posSmoothRate = 6.2;
      lookSmoothRate = 7.4;
    } else {
      // Default 'cinematic': Elevated 3/4 courtyard angle framing all 4 mossy walls + botanical verge
      // cleanly below the top HUD with subtle living parallax so Up/Down/Left/Right stay 100% intuitive
      const px = this._headPos.x * 0.12;
      const pz = this._headPos.z * 0.06;
      this._desiredPos.set(
        px,
        21.8 * aspectBoost,
        15.6 * aspectBoost + pz
      );
      this._desiredLook.set(
        this._headPos.x * 0.10,
        0.0,
        this._headPos.z * 0.08 - 0.55
      );
      posSmoothRate = 5.2;
      lookSmoothRate = 6.0;
    }

    // Snap immediately on first frame (avoid initial swoop from origin)
    if (!this._initialized) {
      this._currentPos.copy(this._desiredPos);
      this._currentLook.copy(this._desiredLook);
      if (this._headFwd.lengthSq() > 1e-4) {
        this._chaseFwd.copy(this._headFwd);
      }
      this._initialized = true;
    } else {
      // Smoothly transition (slightly faster when entering gameplay from menu)
      const transitioningFromMenu = this._lastStatus === 'menu' && status === 'playing';
      if (transitioningFromMenu && this._headFwd.lengthSq() > 1e-4) {
        this._chaseFwd.copy(this._headFwd);
      }
      const alphaPos = 1.0 - Math.exp(-posSmoothRate * dt);
      const alphaLook = 1.0 - Math.exp(-lookSmoothRate * dt);
      this._currentPos.lerp(this._desiredPos, alphaPos);
      this._currentLook.lerp(this._desiredLook, alphaLook);
    }
    this._lastStatus = status;

    // Apply decaying organic camera shake (trauma squared for punchy impact + smooth settle)
    if (this._shakeTrauma > 0.001) {
      const mag = this._shakeTrauma * this._shakeTrauma * 0.58;
      this._shakeOffset.set(
        (Math.sin(timeSec * 47.3) + Math.cos(timeSec * 71.1) * 0.5) * mag,
        (Math.cos(timeSec * 53.7) + Math.sin(timeSec * 83.9) * 0.4) * mag * 0.7,
        (Math.sin(timeSec * 61.9) - Math.cos(timeSec * 41.3) * 0.5) * mag
      );
      this._shakeLookOffset.set(
        Math.cos(timeSec * 39.1) * mag * 0.35,
        Math.sin(timeSec * 43.7) * mag * 0.25,
        Math.sin(timeSec * 57.3) * mag * 0.35
      );
      this._shakeTrauma = Math.max(0, this._shakeTrauma - dt * 2.15);
    } else {
      this._shakeTrauma = 0;
      this._shakeOffset.set(0, 0, 0);
      this._shakeLookOffset.set(0, 0, 0);
    }

    this._finalPos.copy(this._currentPos).add(this._shakeOffset);
    this._finalLook.copy(this._currentLook).add(this._shakeLookOffset);

    this.camera.position.copy(this._finalPos);
    this.camera.lookAt(this._finalLook);
  }

  render() {
    this.composer.render();
  }

  dispose() {
    if (this.bloomPass && typeof this.bloomPass.dispose === 'function') {
      this.bloomPass.dispose();
    }
    if (this.outputPass && typeof this.outputPass.dispose === 'function') {
      this.outputPass.dispose();
    }
    if (this.composer && typeof this.composer.dispose === 'function') {
      this.composer.dispose();
    }
    if (this._renderTarget) {
      this._renderTarget.dispose();
    }
  }
}

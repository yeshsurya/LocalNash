import * as THREE from 'three';
import { gridToWorld } from '../game/constants.js';

const DROPLET_POOL_SIZE = 72;
const FLECK_POOL_SIZE = 32;
const RING_SEGMENTS = 64;

/**
 * Generate a soft radial dark contact shadow texture for grounding floating fruit
 * cleanly on the sunlit stone pavers.
 */
function createContactShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const c = size * 0.5;
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0.0, 'rgba(8, 12, 8, 0.58)');
  grad.addColorStop(0.38, 'rgba(10, 14, 10, 0.34)');
  grad.addColorStop(0.72, 'rgba(10, 14, 10, 0.10)');
  grad.addColorStop(1.0, 'rgba(10, 14, 10, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Build a photorealistic sculpted red apple geometry with genuine top stem cavity,
 * bottom calyx dimple, and subtle organic 5-lobed botanical asymmetry.
 */
function buildAppleGeometry() {
  const profile = [];
  const steps = 34;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = bottom center, 1 = top stem dimple center
    let r, y;
    if (t < 0.08) {
      // Bottom calyx dimple curving gently up then out
      const u = t / 0.08;
      r = u * 0.11;
      y = -0.25 + 0.038 * (1 - u) * (1 - u);
    } else if (t < 0.90) {
      // Plump botanical apple body (slightly broader upper shoulders)
      const u = (t - 0.08) / 0.82; // 0..1 from bottom rim to upper shoulder
      const angle = (u - 0.5) * Math.PI;
      const baseR = Math.cos(angle);
      // Slight fullness near upper cheek (u ~ 0.62)
      const shoulder = 1.0 + 0.13 * Math.sin(u * Math.PI) * (0.4 + 0.6 * u);
      r = Math.max(0.01, 0.11 + (0.315 * Math.pow(Math.max(0, baseR), 0.72)) * shoulder);
      y = -0.25 + u * 0.545;
    } else {
      // Deep realistic top stem cavity dipping downward into crown
      const u = THREE.MathUtils.clamp((t - 0.90) / 0.10, 0, 1);
      r = Math.max(0.004, 0.12 * (1 - u));
      y = 0.295 - 0.095 * Math.pow(u, 1.35);
    }
    profile.push(new THREE.Vector2(r, y));
  }

  const geo = new THREE.LatheGeometry(profile, 44);
  const pos = geo.attributes.position;

  // Apply subtle organic 5-lobed apple undulation so it looks grown, not machine-turned
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.01) {
      const ang = Math.atan2(z, x);
      const lobe = 1.0 + 0.028 * Math.cos(ang * 5.0 + 0.4) + 0.014 * Math.sin(ang * 3.0 - y * 2.2);
      const heightVar = 0.012 * Math.cos(ang * 5.0) * Math.max(0, y + 0.15);
      pos.setXYZ(i, x * lobe, y + heightVar, z * lobe);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build a photorealistic golden pear/fig bonus fruit with bulbous base,
 * slender tapered neck, subtle organic rib undulation, and crown dimple.
 */
function buildGoldenPearGeometry() {
  const profile = [];
  const steps = 36;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let r, y;
    if (t < 0.07) {
      const u = t / 0.07;
      r = u * 0.10;
      y = -0.32 + 0.022 * (1 - u) * (1 - u);
    } else if (t < 0.92) {
      const u = THREE.MathUtils.clamp((t - 0.07) / 0.85, 0, 1);
      // Classic Bartlett/Anjou pear silhouette: plump belly at u ~ 0.30, slender neck at u ~ 0.78
      const belly = Math.sin(Math.pow(u, 0.78) * Math.PI);
      const neckPinch = 1.0 - 0.36 * Math.exp(-(((u - 0.76) / 0.22) ** 2));
      const crownRound = u > 0.82 ? Math.cos(((u - 0.82) / 0.18) * Math.PI * 0.42) : 1.0;
      r = Math.max(0.012, (0.07 + 0.285 * belly * neckPinch) * crownRound);
      y = -0.32 + u * 0.71;
    } else {
      const u = THREE.MathUtils.clamp((t - 0.92) / 0.08, 0, 1);
      r = Math.max(0.004, 0.068 * (1 - u));
      y = 0.39 - 0.038 * Math.pow(u, 1.3);
    }
    profile.push(new THREE.Vector2(r, y));
  }

  const geo = new THREE.LatheGeometry(profile, 44);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.01) {
      const ang = Math.atan2(z, x);
      const lobe = 1.0 + 0.024 * Math.sin(ang * 5.0 + y * 1.4) + 0.015 * Math.cos(ang * 2.0);
      // Slight graceful botanical neck lean
      const leanX = Math.max(0, y - 0.05) * 0.095;
      pos.setXYZ(i, x * lobe + leanX, y, z * lobe);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build an organically curved botanical leaf with natural midrib V-fold and arched tip.
 */
function buildBotanicalLeafGeometry(length = 0.26, width = 0.145) {
  const geo = new THREE.PlaneGeometry(width, length, 8, 12);
  // Shift pivot to petiole base (y = 0 .. length)
  geo.translate(0, length * 0.5, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Clamp u strictly to [0, 1] so floating-point -1e-17 never produces NaN in Math.pow
    const u = THREE.MathUtils.clamp(y / length, 0, 1);
    const nx = THREE.MathUtils.clamp(x / (width * 0.5), -1, 1);

    // Graceful pointed botanical leaf outline
    const outline = Math.sin(Math.pow(u, 0.72) * Math.PI);
    const px = x * (0.12 + 0.88 * outline);

    // Arch gracefully outward and curl slightly downward near the tip
    const archZ = -0.055 * Math.pow(u, 1.8) + 0.018 * Math.abs(nx) * outline;
    // Subtle central midrib crease
    const midribLift = 0.012 * (1.0 - Math.abs(nx)) * Math.sin(u * Math.PI);

    pos.setXYZ(i, px, y * (1.0 - 0.06 * u * u), archZ - midribLift);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build a pre-allocated segmented flat ground ring for the diegetic bonus countdown timer.
 * Adjusting `geometry.setDrawRange(0, activeSegments * 6)` shrinks the arc with ZERO allocation.
 */
function buildCountdownArcGeometry(innerRadius, outerRadius, segments) {
  const vertCount = (segments + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = new Uint16Array(segments * 6);

  for (let i = 0; i <= segments; i++) {
    const frac = i / segments;
    // Start at top (-Z) and sweep clockwise around the cell
    const angle = -Math.PI * 0.5 + frac * Math.PI * 2;
    const c = Math.cos(angle);
    const s = Math.sin(angle);

    const vIn = i * 2;
    const vOut = vIn + 1;

    positions[vIn * 3] = c * innerRadius;
    positions[vIn * 3 + 1] = 0;
    positions[vIn * 3 + 2] = s * innerRadius;

    positions[vOut * 3] = c * outerRadius;
    positions[vOut * 3 + 1] = 0;
    positions[vOut * 3 + 2] = s * outerRadius;

    uvs[vIn * 2] = frac;
    uvs[vIn * 2 + 1] = 0;
    uvs[vOut * 2] = frac;
    uvs[vOut * 2 + 1] = 1;

    if (i < segments) {
      const idx = i * 6;
      indices[idx] = vIn;
      indices[idx + 1] = vIn + 2;
      indices[idx + 2] = vOut;
      indices[idx + 3] = vOut;
      indices[idx + 4] = vIn + 2;
      indices[idx + 5] = vOut + 2;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}

export class FoodVisuals {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures || {};

    this.root = new THREE.Group();
    this.root.name = 'FoodVisuals';
    this.scene.add(this.root);

    this._ownedGeometries = [];
    this._ownedMaterials = [];
    this._ownedTextures = [];

    this._shadowTex = createContactShadowTexture();
    this._ownedTextures.push(this._shadowTex);

    // Build Red Apple
    this._appleAnchor = new THREE.Group();
    this._appleBodyGroup = new THREE.Group();
    this._appleShadow = null;
    this._appleLight = null;
    this._lastAppleKey = '';
    this._appleSpawnTimer = 1;
    this._buildApple();
    this.root.add(this._appleAnchor);

    // Build Golden Pear/Fig Bonus + Diegetic Countdown Ring
    this._bonusAnchor = new THREE.Group();
    this._bonusBodyGroup = new THREE.Group();
    this._bonusShadow = null;
    this._bonusLight = null;
    this._bonusRingGeo = null;
    this._bonusRingMat = null;
    this._bonusTrackMat = null;
    this._lastBonusKey = '';
    this._bonusSpawnTimer = 1;
    this._buildBonusFruit();
    this._bonusAnchor.visible = false;
    this.root.add(this._bonusAnchor);

    // Build Eat Burst Particle Pools (glossy juice droplets + botanical leaf flecks + ground flash ring)
    this._initParticles();

    // Pre-allocated scratch helpers (zero per-frame GC)
    this._dummy = new THREE.Object3D();
    this._tmpColor = new THREE.Color();
    this._goldColor = new THREE.Color(0xffd65c);
    this._urgentColor = new THREE.Color(0xff5226);
    this._rubyColors = [
      new THREE.Color(0xd91c2b),
      new THREE.Color(0xff3847),
      new THREE.Color(0x9e0f1c),
      new THREE.Color(0xff7852),
    ];
    this._goldenColors = [
      new THREE.Color(0xffcf40),
      new THREE.Color(0xffe985),
      new THREE.Color(0xe69519),
      new THREE.Color(0xfff4b8),
    ];
    this._leafColors = [
      new THREE.Color(0x3f8c35),
      new THREE.Color(0x5eb844),
      new THREE.Color(0x2c6927),
    ];
  }

  _buildApple() {
    const appleTex = this.textures.appleSkin || {};
    const barkTex = this.textures.bark || {};
    const leafTex = this.textures.leaf || {};

    // Sculpted photorealistic apple body
    const appleGeo = buildAppleGeometry();
    this._ownedGeometries.push(appleGeo);

    const appleMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: appleTex.map || null,
      normalMap: appleTex.normalMap || null,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: appleTex.roughnessMap || null,
      roughness: 0.28,
      metalness: 0.02,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
      sheen: 0.12,
      sheenColor: new THREE.Color(0xffd4c4),
    });
    this._ownedMaterials.push(appleMat);

    const appleMesh = new THREE.Mesh(appleGeo, appleMat);
    appleMesh.castShadow = true;
    appleMesh.receiveShadow = true;
    this._appleBodyGroup.add(appleMesh);

    // Subtle dark dried calyx sepal tuft in bottom dimple
    const calyxGeo = new THREE.ConeGeometry(0.036, 0.04, 5);
    this._ownedGeometries.push(calyxGeo);
    const calyxMat = new THREE.MeshStandardMaterial({ color: 0x2b1d12, roughness: 0.92 });
    this._ownedMaterials.push(calyxMat);
    const calyx = new THREE.Mesh(calyxGeo, calyxMat);
    calyx.position.set(0, -0.225, 0);
    calyx.rotation.x = Math.PI;
    this._appleBodyGroup.add(calyx);

    // Curved woody stem rising from top dimple
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.195, 0),
      new THREE.Vector3(0.012, 0.285, 0.008),
      new THREE.Vector3(0.048, 0.365, 0.022),
      new THREE.Vector3(0.072, 0.405, 0.028),
    ]);
    const stemGeo = new THREE.TubeGeometry(stemCurve, 12, 0.019, 8, false);
    this._ownedGeometries.push(stemGeo);
    const stemMat = new THREE.MeshStandardMaterial({
      color: 0xc29e7a,
      map: barkTex.map || null,
      normalMap: barkTex.normalMap || null,
      roughnessMap: barkTex.roughnessMap || null,
      roughness: 0.84,
    });
    this._ownedMaterials.push(stemMat);
    const stemMesh = new THREE.Mesh(stemGeo, stemMat);
    stemMesh.castShadow = true;
    this._appleBodyGroup.add(stemMesh);

    // Organically curved veined green leaf attached to stem
    const leafGeo = buildBotanicalLeafGeometry(0.25, 0.14);
    this._ownedGeometries.push(leafGeo);
    const leafMat = new THREE.MeshPhysicalMaterial({
      color: 0xeafae6,
      map: leafTex.map || null,
      normalMap: leafTex.normalMap || null,
      normalScale: new THREE.Vector2(0.85, 0.85),
      alphaMap: leafTex.alphaMap || null,
      alphaTest: leafTex.alphaMap ? 0.35 : 0.0,
      side: THREE.DoubleSide,
      roughness: 0.42,
      clearcoat: 0.28,
      clearcoatRoughness: 0.26,
    });
    this._ownedMaterials.push(leafMat);

    const leafMesh = new THREE.Mesh(leafGeo, leafMat);
    leafMesh.position.set(0.022, 0.305, 0.012);
    leafMesh.rotation.set(1.12, -0.45, -0.78);
    leafMesh.castShadow = true;
    leafMesh.receiveShadow = true;
    this._appleBodyGroup.add(leafMesh);

    // 4 tiny glistening morning dewdrops clinging to the apple shoulder
    const dewGeo = new THREE.SphereGeometry(0.015, 10, 8);
    dewGeo.scale(1.0, 0.65, 1.0);
    this._ownedGeometries.push(dewGeo);
    const dewMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.02,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      transparent: true,
      opacity: 0.72,
      envMapIntensity: 2.2,
    });
    this._ownedMaterials.push(dewMat);

    const dewSpots = [
      [0.24, 0.16, 0.15, 1.1],
      [-0.19, 0.20, 0.19, 0.85],
      [0.14, 0.06, -0.27, 0.95],
      [-0.27, 0.09, -0.11, 0.75],
    ];
    for (const [dx, dy, dz, sc] of dewSpots) {
      const dew = new THREE.Mesh(dewGeo, dewMat);
      dew.position.set(dx, dy, dz);
      dew.scale.setScalar(sc);
      dew.lookAt(dx * 2, dy * 2, dz * 2);
      this._appleBodyGroup.add(dew);
    }

    // Subtle botanical tilt
    this._appleBodyGroup.rotation.z = 0.14;
    this._appleAnchor.add(this._appleBodyGroup);

    // Soft dark ground contact shadow decal
    const shadowGeo = new THREE.PlaneGeometry(0.92, 0.92);
    shadowGeo.rotateX(-Math.PI * 0.5);
    this._ownedGeometries.push(shadowGeo);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this._shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    });
    this._ownedMaterials.push(shadowMat);
    this._appleShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this._appleShadow.position.y = 0.012;
    this._appleAnchor.add(this._appleShadow);

    // Subtle warm crimson-amber ground bounce PointLight
    this._appleLight = new THREE.PointLight(0xff5a36, 0.65, 2.8, 2.0);
    this._appleLight.position.set(0, 0.34, 0);
    this._appleAnchor.add(this._appleLight);
  }

  _buildBonusFruit() {
    const goldTex = this.textures.goldenFruit || {};
    const barkTex = this.textures.bark || {};
    const leafTex = this.textures.leaf || {};

    // Sculpted golden pear/fig body
    const pearGeo = buildGoldenPearGeometry();
    this._ownedGeometries.push(pearGeo);

    const pearMat = new THREE.MeshPhysicalMaterial({
      color: 0xffe49e,
      map: goldTex.map || null,
      normalMap: goldTex.normalMap || null,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: goldTex.roughnessMap || null,
      roughness: 0.22,
      metalness: 0.26,
      clearcoat: 0.92,
      clearcoatRoughness: 0.10,
      iridescence: 0.22,
      iridescenceIOR: 1.4,
      emissive: new THREE.Color(0x804f0a),
      emissiveIntensity: 0.32,
    });
    this._ownedMaterials.push(pearMat);

    const pearMesh = new THREE.Mesh(pearGeo, pearMat);
    pearMesh.castShadow = true;
    pearMesh.receiveShadow = true;
    this._bonusBodyGroup.add(pearMesh);

    // Curved woody pear stem
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.03, 0.35, 0),
      new THREE.Vector3(0.048, 0.43, 0.01),
      new THREE.Vector3(0.088, 0.485, 0.018),
    ]);
    const stemGeo = new THREE.TubeGeometry(stemCurve, 10, 0.016, 7, false);
    this._ownedGeometries.push(stemGeo);
    const stemMat = new THREE.MeshStandardMaterial({
      color: 0x9c7b52,
      map: barkTex.map || null,
      normalMap: barkTex.normalMap || null,
      roughness: 0.78,
    });
    this._ownedMaterials.push(stemMat);
    const stemMesh = new THREE.Mesh(stemGeo, stemMat);
    stemMesh.castShadow = true;
    this._bonusBodyGroup.add(stemMesh);

    // Twin delicate sun-kissed leaves
    const leafGeo = buildBotanicalLeafGeometry(0.20, 0.11);
    this._ownedGeometries.push(leafGeo);
    const leafMat = new THREE.MeshPhysicalMaterial({
      color: 0xdaf294,
      map: leafTex.map || null,
      normalMap: leafTex.normalMap || null,
      alphaMap: leafTex.alphaMap || null,
      alphaTest: leafTex.alphaMap ? 0.35 : 0.0,
      side: THREE.DoubleSide,
      roughness: 0.36,
      clearcoat: 0.35,
    });
    this._ownedMaterials.push(leafMat);

    const leafA = new THREE.Mesh(leafGeo, leafMat);
    leafA.position.set(0.045, 0.40, 0.01);
    leafA.rotation.set(1.05, -0.5, -0.82);
    this._bonusBodyGroup.add(leafA);

    const leafB = new THREE.Mesh(leafGeo, leafMat);
    leafB.position.set(0.036, 0.39, -0.008);
    leafB.rotation.set(-1.18, 0.55, 0.76);
    leafB.scale.setScalar(0.76);
    this._bonusBodyGroup.add(leafB);

    this._bonusBodyGroup.rotation.z = -0.1;
    this._bonusAnchor.add(this._bonusBodyGroup);

    // Soft dark ground contact shadow
    const shadowGeo = new THREE.PlaneGeometry(0.88, 0.88);
    shadowGeo.rotateX(-Math.PI * 0.5);
    this._ownedGeometries.push(shadowGeo);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this._shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    });
    this._ownedMaterials.push(shadowMat);
    this._bonusShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this._bonusShadow.position.y = 0.012;
    this._bonusAnchor.add(this._bonusShadow);

    // Warm golden glow PointLight
    this._bonusLight = new THREE.PointLight(0xffc94d, 1.35, 4.2, 2.0);
    this._bonusLight.position.set(0, 0.42, 0);
    this._bonusAnchor.add(this._bonusLight);

    // Diegetic circular ground countdown track + dynamic progress arc
    const trackGeo = new THREE.RingGeometry(0.415, 0.465, RING_SEGMENTS);
    trackGeo.rotateX(-Math.PI * 0.5);
    this._ownedGeometries.push(trackGeo);
    this._bonusTrackMat = new THREE.MeshBasicMaterial({
      color: 0x362407,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this._ownedMaterials.push(this._bonusTrackMat);
    const trackMesh = new THREE.Mesh(trackGeo, this._bonusTrackMat);
    trackMesh.position.y = 0.016;
    this._bonusAnchor.add(trackMesh);

    this._bonusRingGeo = buildCountdownArcGeometry(0.408, 0.472, RING_SEGMENTS);
    this._ownedGeometries.push(this._bonusRingGeo);
    this._bonusRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd65c,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this._ownedMaterials.push(this._bonusRingMat);
    const progressMesh = new THREE.Mesh(this._bonusRingGeo, this._bonusRingMat);
    progressMesh.position.y = 0.019;
    this._bonusAnchor.add(progressMesh);
  }

  _initParticles() {
    // 1. Glossy translucent juice droplets (InstancedMesh pool)
    const dropGeo = new THREE.SphereGeometry(0.052, 10, 8);
    this._ownedGeometries.push(dropGeo);

    const dropMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.08,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.88,
      envMapIntensity: 1.6,
    });
    this._ownedMaterials.push(dropMat);

    this._dropletMesh = new THREE.InstancedMesh(dropGeo, dropMat, DROPLET_POOL_SIZE);
    this._dropletMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._dropletMesh.frustumCulled = false;
    this.root.add(this._dropletMesh);

    this._droplets = Array.from({ length: DROPLET_POOL_SIZE }, () => ({
      active: false,
      x: 0, y: -10, z: 0,
      vx: 0, vy: 0, vz: 0,
      life: 0, maxLife: 0.7,
      baseScale: 1,
    }));
    this._dropletCursor = 0;

    // 2. Tiny botanical leaf flecks (InstancedMesh pool)
    const fleckGeo = new THREE.PlaneGeometry(0.085, 0.055);
    this._ownedGeometries.push(fleckGeo);
    const fleckMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      side: THREE.DoubleSide,
    });
    this._ownedMaterials.push(fleckMat);

    this._fleckMesh = new THREE.InstancedMesh(fleckGeo, fleckMat, FLECK_POOL_SIZE);
    this._fleckMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._fleckMesh.frustumCulled = false;
    this.root.add(this._fleckMesh);

    this._flecks = Array.from({ length: FLECK_POOL_SIZE }, () => ({
      active: false,
      x: 0, y: -10, z: 0,
      vx: 0, vy: 0, vz: 0,
      rx: 0, ry: 0, rz: 0,
      vrx: 0, vry: 0, vrz: 0,
      life: 0, maxLife: 0.9,
      baseScale: 1,
    }));
    this._fleckCursor = 0;

    // Hide all initial particle instances cleanly
    const hiddenMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < DROPLET_POOL_SIZE; i++) {
      this._dropletMesh.setMatrixAt(i, hiddenMat);
      this._dropletMesh.setColorAt(i, white);
    }
    this._dropletMesh.instanceMatrix.needsUpdate = true;
    if (this._dropletMesh.instanceColor) this._dropletMesh.instanceColor.needsUpdate = true;

    for (let i = 0; i < FLECK_POOL_SIZE; i++) {
      this._fleckMesh.setMatrixAt(i, hiddenMat);
      this._fleckMesh.setColorAt(i, white);
    }
    this._fleckMesh.instanceMatrix.needsUpdate = true;
    if (this._fleckMesh.instanceColor) this._fleckMesh.instanceColor.needsUpdate = true;

    // 3. Subtle tactile expanding ground splash ring on eat
    const ringGeo = new THREE.RingGeometry(0.24, 0.34, 36);
    ringGeo.rotateX(-Math.PI * 0.5);
    this._ownedGeometries.push(ringGeo);
    this._burstRingMat = new THREE.MeshBasicMaterial({
      color: 0xff7050,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this._ownedMaterials.push(this._burstRingMat);
    this._burstRingMesh = new THREE.Mesh(ringGeo, this._burstRingMat);
    this._burstRingMesh.position.y = 0.02;
    this._burstRingMesh.visible = false;
    this.root.add(this._burstRingMesh);
    this._burstRingLife = 0;
    this._burstRingMaxLife = 0.38;
  }

  spawnEatBurst(worldX, worldZ, isBonus = false) {
    const dropCount = isBonus ? 28 : 20;
    const fleckCount = isBonus ? 12 : 8;
    const palette = isBonus ? this._goldenColors : this._rubyColors;

    for (let i = 0; i < dropCount; i++) {
      const idx = this._dropletCursor;
      this._dropletCursor = (this._dropletCursor + 1) % DROPLET_POOL_SIZE;
      const d = this._droplets[idx];

      const angle = Math.random() * Math.PI * 2;
      const speed = (isBonus ? 1.8 : 1.45) + Math.random() * 2.5;
      d.active = true;
      d.x = worldX + (Math.random() - 0.5) * 0.18;
      d.y = 0.30 + Math.random() * 0.18;
      d.z = worldZ + (Math.random() - 0.5) * 0.18;
      d.vx = Math.cos(angle) * speed;
      d.vy = 2.4 + Math.random() * 2.8;
      d.vz = Math.sin(angle) * speed;
      d.life = 0;
      d.maxLife = 0.58 + Math.random() * 0.38;
      d.baseScale = (isBonus ? 0.72 : 0.62) + Math.random() * 0.75;

      const col = palette[i % palette.length];
      this._dropletMesh.setColorAt(idx, col);
    }
    if (this._dropletMesh.instanceColor) {
      this._dropletMesh.instanceColor.needsUpdate = true;
    }

    for (let i = 0; i < fleckCount; i++) {
      const idx = this._fleckCursor;
      this._fleckCursor = (this._fleckCursor + 1) % FLECK_POOL_SIZE;
      const f = this._flecks[idx];

      const angle = Math.random() * Math.PI * 2;
      const speed = 1.1 + Math.random() * 2.1;
      f.active = true;
      f.x = worldX + (Math.random() - 0.5) * 0.22;
      f.y = 0.38 + Math.random() * 0.15;
      f.z = worldZ + (Math.random() - 0.5) * 0.22;
      f.vx = Math.cos(angle) * speed;
      f.vy = 2.0 + Math.random() * 2.2;
      f.vz = Math.sin(angle) * speed;
      f.rx = Math.random() * Math.PI;
      f.ry = Math.random() * Math.PI;
      f.rz = Math.random() * Math.PI;
      f.vrx = (Math.random() - 0.5) * 14;
      f.vry = (Math.random() - 0.5) * 14;
      f.vrz = (Math.random() - 0.5) * 14;
      f.life = 0;
      f.maxLife = 0.75 + Math.random() * 0.42;
      f.baseScale = 0.65 + Math.random() * 0.7;

      const col = isBonus && i % 2 === 0
        ? this._goldenColors[1]
        : this._leafColors[i % this._leafColors.length];
      this._fleckMesh.setColorAt(idx, col);
    }
    if (this._fleckMesh.instanceColor) {
      this._fleckMesh.instanceColor.needsUpdate = true;
    }

    // Trigger ground shockwave ring
    this._burstRingMesh.position.set(worldX, 0.022, worldZ);
    this._burstRingMesh.visible = true;
    this._burstRingMat.color.setHex(isBonus ? 0xffd24c : 0xff6242);
    this._burstRingLife = this._burstRingMaxLife;
  }

  update(engine, timeSec, dtSec) {
    if (!engine) return;
    const dt = Math.min(Math.max(dtSec || 0.016, 0.001), 0.1);

    // 1. Update Red Apple
    if (engine.food) {
      this._appleAnchor.visible = true;
      const key = `${engine.food.x},${engine.food.z}`;
      if (key !== this._lastAppleKey) {
        this._lastAppleKey = key;
        this._appleSpawnTimer = 0;
      }
      const pos = gridToWorld(engine.food.x, engine.food.z);
      this._appleAnchor.position.set(pos.x, 0, pos.z);

      // Springy botanical pop-in scale
      this._appleSpawnTimer = Math.min(1, this._appleSpawnTimer + dt * 4.2);
      const sp = this._appleSpawnTimer;
      const popScale = sp < 1
        ? 1 - Math.pow(1 - sp, 3) * Math.cos(sp * Math.PI * 1.5)
        : 1;

      const bob = Math.sin(timeSec * 2.5) * 0.042;
      this._appleBodyGroup.position.y = 0.34 + bob;
      this._appleBodyGroup.rotation.y = timeSec * 0.68;
      this._appleBodyGroup.scale.setScalar(popScale);

      // Contact shadow tightens as apple bobs closer to stone
      const shadowScale = (1.0 - bob * 1.9) * popScale;
      this._appleShadow.scale.setScalar(shadowScale);
      this._appleLight.position.y = 0.34 + bob;
      this._appleLight.intensity = (0.62 + Math.sin(timeSec * 2.5) * 0.10) * popScale;
    } else {
      this._appleAnchor.visible = false;
    }

    // 2. Update Golden Pear/Fig Bonus & Diegetic Countdown Ring
    if (engine.bonusFood) {
      this._bonusAnchor.visible = true;
      const bKey = `${engine.bonusFood.x},${engine.bonusFood.z}`;
      if (bKey !== this._lastBonusKey) {
        this._lastBonusKey = bKey;
        this._bonusSpawnTimer = 0;
      }
      const bPos = gridToWorld(engine.bonusFood.x, engine.bonusFood.z);
      this._bonusAnchor.position.set(bPos.x, 0, bPos.z);

      this._bonusSpawnTimer = Math.min(1, this._bonusSpawnTimer + dt * 4.0);
      const bp = this._bonusSpawnTimer;
      const popScale = bp < 1
        ? 1 - Math.pow(1 - bp, 3) * Math.cos(bp * Math.PI * 1.5)
        : 1;

      const ratio = THREE.MathUtils.clamp(
        typeof engine.bonusFood.remainingRatio === 'number' ? engine.bonusFood.remainingRatio : 1,
        0,
        1
      );

      // Gentle urgency pulse when bonus timer is below 25%
      const urgentPulse = ratio < 0.25 ? 1.0 + Math.sin(timeSec * 16.0) * 0.065 : 1.0;
      const bob = Math.sin(timeSec * 3.1 + 1.2) * 0.052;
      this._bonusBodyGroup.position.y = 0.42 + bob;
      this._bonusBodyGroup.rotation.y = timeSec * 1.05;
      this._bonusBodyGroup.scale.setScalar(popScale * urgentPulse);

      const bShadowScale = (0.98 - bob * 1.7) * popScale;
      this._bonusShadow.scale.setScalar(bShadowScale);
      this._bonusLight.position.y = 0.42 + bob;
      this._bonusLight.intensity = (1.28 + Math.sin(timeSec * 4.0) * 0.22) * popScale * urgentPulse;

      // Shrink circular ground countdown ring cleanly with remainingRatio (zero GC!)
      const activeSegs = Math.max(0, Math.round(ratio * RING_SEGMENTS));
      this._bonusRingGeo.setDrawRange(0, activeSegs * 6);

      // Smooth color transition from warm gold -> urgent coral near expiry
      const urgency = ratio < 0.28 ? 1.0 - ratio / 0.28 : 0.0;
      this._tmpColor.copy(this._goldColor).lerp(this._urgentColor, urgency);
      this._bonusRingMat.color.copy(this._tmpColor);
      this._bonusRingMat.opacity = (0.85 + 0.14 * Math.sin(timeSec * (urgency > 0 ? 14 : 4))) * popScale;
      this._bonusTrackMat.opacity = 0.42 * popScale;
    } else {
      this._bonusAnchor.visible = false;
      this._lastBonusKey = '';
    }

    // 3. Update Eat Burst Particle Physics
    this._updateParticles(dt);
  }

  _updateParticles(dt) {
    let dropsDirty = false;
    let flecksDirty = false;
    const dummy = this._dummy;

    // Juice droplets with gravity, velocity stretch & stone floor bounce
    for (let i = 0; i < DROPLET_POOL_SIZE; i++) {
      const d = this._droplets[i];
      if (!d.active) continue;
      dropsDirty = true;

      d.life += dt;
      if (d.life >= d.maxLife) {
        d.active = false;
        dummy.position.set(0, -10, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        this._dropletMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      d.vy -= 11.8 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;

      // Bounce off mossy stone paver surface
      if (d.y < 0.025) {
        d.y = 0.025;
        d.vy = Math.abs(d.vy) * 0.42;
        d.vx *= 0.68;
        d.vz *= 0.68;
      }

      const lifeFrac = d.life / d.maxLife;
      const fade = 1.0 - lifeFrac * lifeFrac;
      const sc = d.baseScale * fade;
      const speed = Math.hypot(d.vx, d.vy, d.vz);
      const stretch = 1.0 + Math.min(0.95, speed * 0.14);

      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(0, Math.atan2(d.vx, d.vz), 0);
      // Slight squash on floor contact, elongation when flying fast
      if (d.y <= 0.032 && d.vy < 0.4) {
        dummy.scale.set(sc * 1.25, sc * 0.42, sc * 1.25);
      } else {
        dummy.scale.set(sc * 0.85, sc * stretch, sc * 0.85);
      }
      dummy.updateMatrix();
      this._dropletMesh.setMatrixAt(i, dummy.matrix);
    }

    if (dropsDirty) {
      this._dropletMesh.instanceMatrix.needsUpdate = true;
    }

    // Fluttering tiny botanical leaf flecks
    for (let i = 0; i < FLECK_POOL_SIZE; i++) {
      const f = this._flecks[i];
      if (!f.active) continue;
      flecksDirty = true;

      f.life += dt;
      if (f.life >= f.maxLife) {
        f.active = false;
        dummy.position.set(0, -10, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        this._fleckMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      // Lighter air drag & slower gravity for fluttering leaves
      f.vy -= 5.8 * dt;
      f.vx *= (1.0 - 1.8 * dt);
      f.vz *= (1.0 - 1.8 * dt);
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;
      f.rx += f.vrx * dt;
      f.ry += f.vry * dt;
      f.rz += f.vrz * dt;

      if (f.y < 0.018) {
        f.y = 0.018;
        f.vy = 0;
        f.vx *= 0.4;
        f.vz *= 0.4;
        f.vrx *= 0.2;
        f.vrz *= 0.2;
      }

      const lifeFrac = THREE.MathUtils.clamp(f.life / f.maxLife, 0, 1);
      const sc = f.baseScale * (1.0 - Math.pow(lifeFrac, 2.2));
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(f.rx, f.ry, f.rz);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      this._fleckMesh.setMatrixAt(i, dummy.matrix);
    }

    if (flecksDirty) {
      this._fleckMesh.instanceMatrix.needsUpdate = true;
    }

    // Expanding ground splash ring
    if (this._burstRingLife > 0) {
      this._burstRingLife = Math.max(0, this._burstRingLife - dt);
      const u = 1.0 - this._burstRingLife / this._burstRingMaxLife;
      const easeOut = 1.0 - Math.pow(1.0 - u, 3);
      this._burstRingMesh.scale.setScalar(0.65 + easeOut * 2.1);
      this._burstRingMat.opacity = (1.0 - easeOut) * 0.65;
      if (this._burstRingLife <= 0) {
        this._burstRingMesh.visible = false;
      }
    }
  }

  dispose() {
    this.scene.remove(this.root);
    for (const g of this._ownedGeometries) g.dispose();
    for (const m of this._ownedMaterials) m.dispose();
    for (const t of this._ownedTextures) t.dispose();
    this._ownedGeometries.length = 0;
    this._ownedMaterials.length = 0;
    this._ownedTextures.length = 0;
  }
}

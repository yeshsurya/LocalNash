import * as THREE from 'three';
import { GRID_SIZE, CELL_SIZE, gridToWorld } from '../game/constants.js';

const MAX_RINGS = 192;
const RADIAL_SEGMENTS = 18;
const VERTS_PER_RING = RADIAL_SEGMENTS + 1;
const TOTAL_VERTS = MAX_RINGS * VERTS_PER_RING + 1; // +1 for tail tip cap vertex
const MAX_QUADS = (MAX_RINGS - 1) * RADIAL_SEGMENTS;
const MAX_INDICES = MAX_QUADS * 6 + RADIAL_SEGMENTS * 3;
const BELLY_SEG_START = 7; // radial segments 7..10 form the ventral belly strip (bottom ~80 deg)
const BELLY_SEG_END = 10;

const ARENA_HALF_BOUND = (GRID_SIZE * CELL_SIZE) * 0.5 - 0.34;
const EAT_PULSE_DURATION = 0.92;
const DEATH_RECOIL_DURATION = 0.7;
const MAX_EAT_PULSES = 4;

/**
 * Create a high-detail procedural golden-amber viper eye texture with radial iris
 * striations, copper limbal ring, and a crisp vertical slit pupil.
 */
function createSnakeEyeTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const cx = size * 0.5;
  const cy = size * 0.5;
  // Equirectangular SphereGeometry spans 360deg horizontally vs 180deg vertically (2:1),
  // so scale horizontal radius to produce a bold, crisp circular iris on the eyeball.
  const rx = size * 0.26;
  const ry = size * 0.44;

  // Deep scleral surround
  ctx.fillStyle = '#120b04';
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(rx / ry, 1.0);

  // Rich luminous golden-amber iris gradient
  const irisGrad = ctx.createRadialGradient(0, 0, ry * 0.08, 0, 0, ry);
  irisGrad.addColorStop(0.0, '#fff5a8');
  irisGrad.addColorStop(0.28, '#ffb82e');
  irisGrad.addColorStop(0.62, '#d46c0a');
  irisGrad.addColorStop(0.84, '#6e2a04');
  irisGrad.addColorStop(1.0, '#140902');

  ctx.beginPath();
  ctx.arc(0, 0, ry, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();

  // Organic radial iris fibers & subtle mottled amber flecks
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2 + Math.sin(i * 12.7) * 0.04;
    const inner = ry * (0.16 + (i % 5) * 0.03);
    const outer = ry * (0.88 + Math.sin(i * 3.1) * 0.05);
    ctx.strokeStyle = i % 3 === 0
      ? 'rgba(255, 246, 172, 0.36)'
      : i % 3 === 1
        ? 'rgba(128, 46, 4, 0.40)'
        : 'rgba(252, 176, 36, 0.30)';
    ctx.lineWidth = 1.5 + (i % 3) * 0.55;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
    ctx.stroke();
  }

  // Fine dark limbal shadow ring
  const limbGrad = ctx.createRadialGradient(0, 0, ry * 0.72, 0, 0, ry * 1.02);
  limbGrad.addColorStop(0, 'rgba(0,0,0,0)');
  limbGrad.addColorStop(0.7, 'rgba(18,7,2,0.52)');
  limbGrad.addColorStop(1, 'rgba(6,3,1,0.96)');
  ctx.beginPath();
  ctx.arc(0, 0, ry * 1.02, 0, Math.PI * 2);
  ctx.fillStyle = limbGrad;
  ctx.fill();

  // Crisp vertical reptilian slit pupil
  ctx.beginPath();
  ctx.moveTo(0, -ry * 0.76);
  ctx.bezierCurveTo(ry * 0.21, -ry * 0.32, ry * 0.21, ry * 0.32, 0, ry * 0.76);
  ctx.bezierCurveTo(-ry * 0.21, ry * 0.32, -ry * 0.21, -ry * 0.32, 0, -ry * 0.76);
  ctx.closePath();
  ctx.fillStyle = '#020203';
  ctx.fill();

  // Subtle bright golden inner pupil rim catchlight
  ctx.strokeStyle = 'rgba(255, 234, 148, 0.65)';
  ctx.lineWidth = 2.0;
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Sculpt a diamond-viper upper cranium + snout with temporal cheeks, brow ridges,
 * and flattened palate from a subdivided sphere.
 */
function buildCraniumGeometry() {
  const geo = new THREE.SphereGeometry(1, 32, 24);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i); // +Z = snout tip, -Z = occiput/neck collar

    // Length along Z: sleek snout forward (+0.40), smooth anatomical neck collar backward (-0.31)
    const nz = z >= 0 ? z * 0.40 : z * 0.31;

    // Width profile: viper cheekbones near z=-0.30, smoothly blending into neck ring (0.152) at z=-1,
    // and tapering gracefully toward a rounded snout tip at z=+1
    let widthScale;
    if (z >= 0) {
      widthScale = 0.232 * (1.0 - 0.56 * Math.pow(Math.max(0, z), 1.35));
    } else {
      const back = Math.max(0, -z);
      // Cheek flare peaks around back=0.35, then smoothly tapers to match neck ring 0 (~0.154)
      const cheek = 0.036 * Math.sin(Math.min(1, back * 1.4) * Math.PI);
      const neckBlend = back * back * (3 - 2 * back);
      widthScale = 0.232 * (1 - neckBlend) + 0.154 * neckBlend + cheek;
    }
    let nx = x * widthScale;

    // Height profile: rounded organic cranial dome (avoids flat specular slab),
    // smoothly blending into neck height at back and tucking neatly over the lower jaw at front
    let ny;
    if (y >= 0) {
      const crownHeight = z >= 0
        ? 0.142 * (1.0 - 0.44 * Math.pow(Math.max(0, z), 1.25))
        : 0.142 * (1.0 - 0.16 * Math.pow(Math.max(0, -z), 1.6));
      ny = Math.pow(Math.max(0, y), 0.92) * crownHeight;

      // Subtle central frontal valley between sculpted brow ridges
      const centerDip = Math.exp(-((x / 0.36) ** 2)) * Math.exp(-(((z - 0.18) / 0.42) ** 2));
      ny -= 0.015 * centerDip * y;

      // Arched supraorbital brow ridges framing the upper-lateral eyes
      const browSide = Math.exp(-(((Math.abs(x) - 0.56) / 0.22) ** 2));
      const browZ = Math.exp(-(((z - 0.22) / 0.24) ** 2));
      ny += 0.030 * browSide * browZ * Math.pow(Math.max(0, y), 0.55);
    } else {
      const back = Math.max(0, -z);
      // Deeper rounded throat collar at back (-0.078 matching neck belly) tapering to clean upper lip (-0.044)
      const lipDepth = 0.044 + 0.034 * back * back;
      ny = y * lipDepth;
    }

    // Recessed eye sockets right below the brow ridges so large amber eyes sit proudly exposed
    const socketX = Math.exp(-(((Math.abs(x) - 0.78) / 0.24) ** 2));
    const socketZ = Math.exp(-(((z - 0.24) / 0.20) ** 2));
    const socketY = Math.exp(-(((y - 0.32) / 0.32) ** 2));
    const socketIndent = socketX * socketZ * socketY;
    nx -= Math.sign(x) * 0.034 * socketIndent;

    // Subtle viper cheekbone flare
    if (z < 0.05 && z > -0.65 && Math.abs(x) > 0.55) {
      nx += Math.sign(x) * 0.014 * Math.exp(-(((z + 0.25) / 0.25) ** 2)) * (1.0 - Math.abs(y) * 0.6);
    }

    pos.setXYZ(i, nx, ny, nz);

    // Tile scale UVs cleanly over the head without distortion
    const u = nx * 2.5 + 0.5;
    const v = nz * 2.5 + 0.5;
    uv.setXY(i, u, v);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpt an articulated lower mandible matching the upper jaw contour.
 */
function buildLowerJawGeometry() {
  const geo = new THREE.SphereGeometry(1, 20, 14);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    // Pivot sits near the rear hinge (z = 0 in local space -> jaw extends to +0.39)
    const t = THREE.MathUtils.clamp((z + 1) * 0.5, 0, 1);
    const nz = t * 0.40 - 0.04;
    const widthScale = 0.195 * (1.0 - 0.58 * Math.pow(Math.max(0, t - 0.15) / 0.85, 1.35));
    const nx = x * widthScale;

    let ny;
    if (y >= 0) {
      // Slightly concave inner mouth floor tucked cleanly inside upper lip
      ny = y * 0.018 - 0.010 * (1.0 - x * x) * Math.sin(t * Math.PI);
    } else {
      // Tapered muscular throat/chin underside
      ny = y * (0.062 * (1.0 - 0.32 * t));
    }

    pos.setXYZ(i, nx, ny, nz);
    uv.setXY(i, nx * 2.6 + 0.5, nz * 2.8 + 0.5);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Build a delicate forked crimson snake tongue mesh (stem + 2 curved fork tines).
 */
function buildForkedTongueGeometry() {
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0.0),
    new THREE.Vector3(0, -0.002, 0.10),
    new THREE.Vector3(0, 0.002, 0.21),
  ]);
  const leftTineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.002, 0.205),
    new THREE.Vector3(-0.016, 0.004, 0.255),
    new THREE.Vector3(-0.040, 0.001, 0.305),
  ]);
  const rightTineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.002, 0.205),
    new THREE.Vector3(0.016, 0.004, 0.255),
    new THREE.Vector3(0.040, 0.001, 0.305),
  ]);

  const stem = new THREE.TubeGeometry(stemCurve, 10, 0.0085, 6, false);
  const leftTine = new THREE.TubeGeometry(leftTineCurve, 8, 0.0052, 5, false);
  const rightTine = new THREE.TubeGeometry(rightTineCurve, 8, 0.0052, 5, false);

  // Taper the tines toward their tips
  for (const tine of [leftTine, rightTine]) {
    const p = tine.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i);
      const frac = THREE.MathUtils.clamp((z - 0.205) / 0.10, 0, 1);
      // Thin slightly toward tip
      const scale = 1.0 - frac * 0.55;
      const cx = (tine === leftTine ? -1 : 1) * frac * 0.040;
      p.setX(i, cx + (p.getX(i) - cx) * scale);
      p.setY(i, p.getY(i) * scale);
    }
    tine.computeVertexNormals();
  }

  // Merge into a single lightweight non-indexed BufferGeometry
  const parts = [stem, leftTine, rightTine];
  let vertCount = 0;
  for (const g of parts) {
    vertCount += g.index ? g.index.count : g.attributes.position.count;
  }

  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  let offset = 0;

  for (const g of parts) {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    const p = nonIdx.attributes.position.array;
    const n = nonIdx.attributes.normal.array;
    positions.set(p, offset);
    normals.set(n, offset);
    offset += p.length;
    if (nonIdx !== g) nonIdx.dispose();
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

export class PhotorealisticSnake {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures || {};

    this.root = new THREE.Group();
    this.root.name = 'PhotorealisticSnake';
    this.scene.add(this.root);

    this._ownedGeometries = [];
    this._ownedMaterials = [];
    this._ownedTextures = [];

    // Pre-computed radial cross-section unit table (anatomic flattened belly + dorsal keel ridge)
    this._radialUnitX = new Float32Array(VERTS_PER_RING);
    this._radialUnitY = new Float32Array(VERTS_PER_RING);
    this._radialNormX = new Float32Array(VERTS_PER_RING);
    this._radialNormY = new Float32Array(VERTS_PER_RING);
    this._radialU = new Float32Array(VERTS_PER_RING);
    this._initCrossSectionTable();

    // Pre-allocated body geometry buffers (ZERO per-frame GC allocation)
    this._positions = new Float32Array(TOTAL_VERTS * 3);
    this._normals = new Float32Array(TOTAL_VERTS * 3);
    this._uvs = new Float32Array(TOTAL_VERTS * 2);
    this._colors = new Float32Array(TOTAL_VERTS * 3);
    this._indices = new Uint32Array(MAX_INDICES);

    this._bodyGeometry = new THREE.BufferGeometry();
    this._bodyGeometry.setAttribute('position', new THREE.BufferAttribute(this._positions, 3));
    this._bodyGeometry.setAttribute('normal', new THREE.BufferAttribute(this._normals, 3));
    this._bodyGeometry.setAttribute('uv', new THREE.BufferAttribute(this._uvs, 2));
    this._bodyGeometry.setAttribute('color', new THREE.BufferAttribute(this._colors, 3));
    this._bodyGeometry.setIndex(new THREE.BufferAttribute(this._indices, 1));
    this._ownedGeometries.push(this._bodyGeometry);

    // Materials: photorealistic emerald scale coat + warm ivory ribbed ventral belly
    const scales = this.textures.snakeScales || {};
    const belly = this.textures.snakeBelly || {};

    this._dorsalMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xd0ead4,
      vertexColors: true,
      map: scales.map || null,
      normalMap: scales.normalMap || null,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: scales.roughnessMap || null,
      roughness: 0.44,
      metalness: 0.04,
      bumpMap: scales.bumpMap || null,
      bumpScale: 0.022,
      clearcoat: 0.65,
      clearcoatRoughness: 0.24,
      iridescence: 0.25,
      iridescenceIOR: 1.35,
      iridescenceThicknessRange: [180, 420],
      sheen: 0.25,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(0x286336),
    });
    this._ownedMaterials.push(this._dorsalMaterial);

    this._bellyMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xf4ebd6,
      vertexColors: true,
      map: belly.map || null,
      normalMap: belly.normalMap || null,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: belly.roughnessMap || null,
      roughness: 0.48,
      metalness: 0.02,
      clearcoat: 0.35,
      clearcoatRoughness: 0.35,
    });
    this._ownedMaterials.push(this._bellyMaterial);

    this._bodyMesh = new THREE.Mesh(
      this._bodyGeometry,
      [this._dorsalMaterial, this._bellyMaterial]
    );
    this._bodyMesh.castShadow = true;
    this._bodyMesh.receiveShadow = true;
    this._bodyMesh.frustumCulled = false;
    this.root.add(this._bodyMesh);

    this._lastRingCount = -1;

    // Build sculpted 3D anatomical snake head
    this._headGroup = new THREE.Group();
    this._lowerJawPivot = null;
    this._tongueGroup = null;
    this._buildHead();
    this.root.add(this._headGroup);

    // Pre-allocated curve & spine scratch arrays (zero GC)
    this._maxControlPoints = 420;
    this._controlPointPool = Array.from({ length: this._maxControlPoints }, () => new THREE.Vector3());
    this._curve = new THREE.CatmullRomCurve3([], false, 'centripetal', 0.5);

    this._spineX = new Float32Array(MAX_RINGS);
    this._spineZ = new Float32Array(MAX_RINGS);
    this._spineArc = new Float32Array(MAX_RINGS);
    this._tanX = new Float32Array(MAX_RINGS);
    this._tanZ = new Float32Array(MAX_RINGS);
    this._slitherX = new Float32Array(MAX_RINGS);
    this._slitherZ = new Float32Array(MAX_RINGS);

    // Reusable scratch vectors & quaternions
    this._tmpPt = new THREE.Vector3();
    this._tmpFoodPos = new THREE.Vector3();
    this._headPos = new THREE.Vector3(0, 0.16, 0);
    this._headForward = new THREE.Vector3(1, 0, 0);
    this._desiredForward = new THREE.Vector3(1, 0, 0);
    this._prevHeadWorld = new THREE.Vector3();
    this._hasPrevHead = false;
    this._travelPhase = 0;

    // Head animation state
    this._jawOpen = 0;
    this._tongueTimer = 1.6;
    this._tongueFlickProgress = -1; // -1 = retracted
    this._tongueFlickDuration = 0.42;

    // Eat bulge pulses (fixed pool, zero GC)
    this._eatPulses = Array.from({ length: MAX_EAT_PULSES }, () => ({
      active: false,
      elapsed: 0,
    }));
    this._eatFlash = 0;

    // Death recoil state
    this._deathTimer = -1;
    this._deathRecoilDir = new THREE.Vector3(-1, 0, 0);

    this._headQuat = new THREE.Quaternion();
    this._targetQuat = new THREE.Quaternion();
    this._lookMat = new THREE.Matrix4();
    this._upVec = new THREE.Vector3(0, 1, 0);
    this._originVec = new THREE.Vector3(0, 0, 0);
    this._shudderEuler = new THREE.Euler();
    this._shudderQuat = new THREE.Quaternion();
  }

  _initCrossSectionTable() {
    // theta = 0 is dorsal top (+Y), PI/2 is right, PI is ventral bottom (-Y), 3PI/2 is left
    for (let j = 0; j < VERTS_PER_RING; j++) {
      const frac = j / RADIAL_SEGMENTS;
      const theta = frac * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      const x = sinT * 1.08;
      let y;
      if (cosT >= 0) {
        // Muscular rounded dorsal flanks + subtle peaked vertebral spine ridge
        y = cosT * 0.88 + 0.12 * Math.pow(cosT, 5);
      } else {
        // Broad flattened ventral belly resting flush on the stone surface
        y = -Math.pow(Math.max(0, -cosT), 0.74) * 0.52;
      }

      this._radialUnitX[j] = x;
      this._radialUnitY[j] = y;
      this._radialU[j] = frac * 2.0; // Wrap scale texture cleanly 2x around circumference
    }

    // Compute smooth outward normals via central finite differences around the cross-section
    for (let j = 0; j < VERTS_PER_RING; j++) {
      const prev = (j - 1 + RADIAL_SEGMENTS) % RADIAL_SEGMENTS;
      const next = (j + 1) % RADIAL_SEGMENTS;
      const dx = this._radialUnitX[next] - this._radialUnitX[prev];
      const dy = this._radialUnitY[next] - this._radialUnitY[prev];
      // As theta increases clockwise from +Y toward +X, outward normal is (-dy, dx)
      let nx = -dy;
      let ny = dx;
      const len = Math.hypot(nx, ny) || 1;
      nx /= len;
      ny /= len;
      // Ensure normal points outward from cross-section center
      if (nx * this._radialUnitX[j] + ny * this._radialUnitY[j] < 0) {
        nx = -nx;
        ny = -ny;
      }
      this._radialNormX[j] = nx;
      this._radialNormY[j] = ny;
    }
  }

  _buildHead() {
    const scales = this.textures.snakeScales || {};
    const belly = this.textures.snakeBelly || {};

    // Upper cranium material (rich deep emerald matching dorsal coat without flat blowout)
    const headDorsalMat = new THREE.MeshPhysicalMaterial({
      color: 0xc8e6cc,
      map: scales.map || null,
      normalMap: scales.normalMap || null,
      normalScale: new THREE.Vector2(1.22, 1.22),
      roughnessMap: scales.roughnessMap || null,
      roughness: 0.42,
      metalness: 0.04,
      bumpMap: scales.bumpMap || null,
      bumpScale: 0.020,
      clearcoat: 0.68,
      clearcoatRoughness: 0.24,
      iridescence: 0.26,
      iridescenceIOR: 1.35,
      sheen: 0.25,
      sheenColor: new THREE.Color(0x286336),
    });
    this._ownedMaterials.push(headDorsalMat);

    const jawMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6dec2,
      map: belly.map || scales.map || null,
      normalMap: belly.normalMap || null,
      roughnessMap: belly.roughnessMap || null,
      roughness: 0.46,
      clearcoat: 0.38,
      clearcoatRoughness: 0.32,
    });
    this._ownedMaterials.push(jawMat);

    // Upper cranium positioned to blend seamlessly with body ring 0
    const craniumGeo = buildCraniumGeometry();
    this._ownedGeometries.push(craniumGeo);
    const craniumMesh = new THREE.Mesh(craniumGeo, headDorsalMat);
    craniumMesh.position.set(0, 0.012, 0.02);
    craniumMesh.castShadow = true;
    craniumMesh.receiveShadow = true;
    this._headGroup.add(craniumMesh);

    // Inner rosy-crimson mouth palate (tucked cleanly inside closed lips; visible on lunge!)
    const palateGeo = new THREE.SphereGeometry(0.11, 14, 10);
    palateGeo.scale(0.88, 0.16, 1.55);
    this._ownedGeometries.push(palateGeo);
    const mouthMat = new THREE.MeshPhysicalMaterial({
      color: 0x8f2935,
      roughness: 0.28,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });
    this._ownedMaterials.push(mouthMat);
    const palateMesh = new THREE.Mesh(palateGeo, mouthMat);
    palateMesh.position.set(0, 0.008, 0.12);
    this._headGroup.add(palateMesh);

    // Two subtle glistening ivory fangs tucked inside upper snout (revealed when jaw opens)
    const fangGeo = new THREE.ConeGeometry(0.010, 0.048, 8);
    fangGeo.rotateX(Math.PI + 0.16);
    this._ownedGeometries.push(fangGeo);
    const fangMat = new THREE.MeshPhysicalMaterial({
      color: 0xf7f2e4,
      roughness: 0.14,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    });
    this._ownedMaterials.push(fangMat);
    for (const side of [-1, 1]) {
      const fang = new THREE.Mesh(fangGeo, fangMat);
      fang.position.set(side * 0.046, -0.008, 0.245);
      this._headGroup.add(fang);
    }

    // Articulated Lower Jaw
    this._lowerJawPivot = new THREE.Group();
    this._lowerJawPivot.position.set(0, -0.018, -0.01);
    const jawGeo = buildLowerJawGeometry();
    this._ownedGeometries.push(jawGeo);
    const jawMesh = new THREE.Mesh(jawGeo, jawMat);
    jawMesh.castShadow = true;
    jawMesh.receiveShadow = true;
    this._lowerJawPivot.add(jawMesh);
    this._headGroup.add(this._lowerJawPivot);

    // Glossy Golden-Amber Eyes seated PROUDLY on the upper-lateral brow ridges
    const eyeTex = createSnakeEyeTexture();
    this._ownedTextures.push(eyeTex);

    const eyeGeo = new THREE.SphereGeometry(0.066, 22, 18);
    this._ownedGeometries.push(eyeGeo);
    const eyeMat = new THREE.MeshPhysicalMaterial({
      map: eyeTex,
      emissive: new THREE.Color(0x472804),
      emissiveMap: eyeTex,
      emissiveIntensity: 0.42,
      roughness: 0.04,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      envMapIntensity: 2.0,
    });
    this._ownedMaterials.push(eyeMat);

    // Dark reptilian orbital spectacle rim framing each protruding eye
    const lidGeo = new THREE.TorusGeometry(0.064, 0.011, 8, 20);
    this._ownedGeometries.push(lidGeo);
    const lidMat = new THREE.MeshStandardMaterial({
      color: 0x162b19,
      roughness: 0.52,
    });
    this._ownedMaterials.push(lidMat);

    for (const side of [-1, 1]) {
      const eyeHolder = new THREE.Group();
      // Protrudes proudly outside the recessed socket (skull surface ~0.148, eye reaches 0.234)
      eyeHolder.position.set(side * 0.168, 0.088, 0.118);
      // Angled outward, forward, and subtly upward so gleaming amber iris is visible from all cameras
      eyeHolder.rotation.y = side * (Math.PI * 0.34);
      eyeHolder.rotation.x = -0.18;

      const eyeMesh = new THREE.Mesh(eyeGeo, eyeMat);
      eyeMesh.rotation.y = -Math.PI * 0.5;
      eyeHolder.add(eyeMesh);

      const lidMesh = new THREE.Mesh(lidGeo, lidMat);
      lidMesh.position.z = -0.012;
      eyeHolder.add(lidMesh);

      this._headGroup.add(eyeHolder);
    }

    // Crisp recessed nostrils seated cleanly on the outer upper snout surface
    const nostrilGeo = new THREE.SphereGeometry(0.015, 10, 8);
    nostrilGeo.scale(0.85, 0.65, 1.35);
    this._ownedGeometries.push(nostrilGeo);
    const nostrilMat = new THREE.MeshStandardMaterial({
      color: 0x09110a,
      roughness: 0.85,
    });
    this._ownedMaterials.push(nostrilMat);

    const nostrilRimGeo = new THREE.TorusGeometry(0.014, 0.0045, 6, 12);
    this._ownedGeometries.push(nostrilRimGeo);

    for (const side of [-1, 1]) {
      const nostril = new THREE.Mesh(nostrilGeo, nostrilMat);
      nostril.position.set(side * 0.076, 0.048, 0.332);
      nostril.rotation.y = side * 0.45;
      this._headGroup.add(nostril);

      const rim = new THREE.Mesh(nostrilRimGeo, headDorsalMat);
      rim.position.set(side * 0.074, 0.048, 0.330);
      rim.rotation.y = side * 0.52;
      this._headGroup.add(rim);
    }

    // Animated Forked Crimson Tongue
    this._tongueGroup = new THREE.Group();
    this._tongueGroup.position.set(0, 0.005, 0.18);
    const tongueGeo = buildForkedTongueGeometry();
    this._ownedGeometries.push(tongueGeo);
    const tongueMat = new THREE.MeshPhysicalMaterial({
      color: 0xa8182b,
      emissive: 0x260308,
      roughness: 0.24,
      metalness: 0.02,
      clearcoat: 0.88,
      clearcoatRoughness: 0.1,
    });
    this._ownedMaterials.push(tongueMat);

    const tongueMesh = new THREE.Mesh(tongueGeo, tongueMat);
    this._tongueGroup.add(tongueMesh);
    this._tongueGroup.visible = false;
    this._headGroup.add(this._tongueGroup);
  }

  /**
   * Re-write triangle index buffer cleanly separated into 2 material groups:
   * group 0 = dorsal & lateral scales (snakeScales), group 1 = ventral belly scutes (snakeBelly).
   * Only runs when ringCount changes (never on steady-state frames).
   */
  _rebuildIndicesForRingCount(ringCount) {
    this._lastRingCount = ringCount;
    const indices = this._indices;
    let cursor = 0;

    // Group 0: Dorsal & lateral quads + tail tip cap
    const dorsalStart = cursor;
    for (let i = 0; i < ringCount - 1; i++) {
      const rowA = i * VERTS_PER_RING;
      const rowB = (i + 1) * VERTS_PER_RING;
      for (let j = 0; j < RADIAL_SEGMENTS; j++) {
        if (j >= BELLY_SEG_START && j <= BELLY_SEG_END) continue;
        const a = rowA + j;
        const b = rowA + j + 1;
        const c = rowB + j;
        const d = rowB + j + 1;
        indices[cursor++] = a;
        indices[cursor++] = c;
        indices[cursor++] = b;
        indices[cursor++] = b;
        indices[cursor++] = c;
        indices[cursor++] = d;
      }
    }
    // Watertight conical tail tip cap (outward CCW winding)
    const tipIndex = ringCount * VERTS_PER_RING;
    const lastRow = (ringCount - 1) * VERTS_PER_RING;
    for (let j = 0; j < RADIAL_SEGMENTS; j++) {
      indices[cursor++] = lastRow + j;
      indices[cursor++] = tipIndex;
      indices[cursor++] = lastRow + j + 1;
    }
    const dorsalCount = cursor - dorsalStart;

    // Group 1: Ventral belly scutes
    const bellyStart = cursor;
    for (let i = 0; i < ringCount - 1; i++) {
      const rowA = i * VERTS_PER_RING;
      const rowB = (i + 1) * VERTS_PER_RING;
      for (let j = BELLY_SEG_START; j <= BELLY_SEG_END; j++) {
        const a = rowA + j;
        const b = rowA + j + 1;
        const c = rowB + j;
        const d = rowB + j + 1;
        indices[cursor++] = a;
        indices[cursor++] = c;
        indices[cursor++] = b;
        indices[cursor++] = b;
        indices[cursor++] = c;
        indices[cursor++] = d;
      }
    }
    const bellyCount = cursor - bellyStart;

    this._bodyGeometry.clearGroups();
    this._bodyGeometry.addGroup(dorsalStart, dorsalCount, 0);
    this._bodyGeometry.addGroup(bellyStart, bellyCount, 1);
    this._bodyGeometry.setDrawRange(0, cursor);
    this._bodyGeometry.index.needsUpdate = true;
  }

  triggerEatPulse() {
    // Find an inactive pulse slot (or recycle the oldest)
    let slot = this._eatPulses[0];
    let maxElapsed = -1;
    for (let i = 0; i < MAX_EAT_PULSES; i++) {
      if (!this._eatPulses[i].active) {
        slot = this._eatPulses[i];
        break;
      }
      if (this._eatPulses[i].elapsed > maxElapsed) {
        maxElapsed = this._eatPulses[i].elapsed;
        slot = this._eatPulses[i];
      }
    }
    slot.active = true;
    slot.elapsed = 0;
    this._eatFlash = 1.0;
  }

  triggerDeathEffect() {
    this._deathTimer = 0;
    this._deathRecoilDir.copy(this._headForward).negate();
  }

  getHeadWorldPosition(targetVec3) {
    const out = targetVec3 || new THREE.Vector3();
    return out.copy(this._headPos);
  }

  getHeadForward(targetVec3) {
    const out = targetVec3 || new THREE.Vector3();
    return out.copy(this._headForward);
  }

  _getNearestFoodDistance(engine, hx, hz) {
    let minDist = Infinity;
    if (engine.food) {
      const f = gridToWorld(engine.food.x, engine.food.z);
      const d = Math.hypot(f.x - hx, f.z - hz);
      if (d < minDist) minDist = d;
    }
    if (engine.bonusFood) {
      const bf = gridToWorld(engine.bonusFood.x, engine.bonusFood.z);
      const d = Math.hypot(bf.x - hx, bf.z - hz);
      if (d < minDist) minDist = d;
    }
    return minDist;
  }

  update(engine, timeSec, dtSec) {
    if (!engine) return;
    const dt = Math.min(Math.max(dtSec || 0.016, 0.001), 0.1);

    const rawPoints = engine.getInterpolatedPoints();
    if (!rawPoints || rawPoints.length < 2) return;

    // 1. Build clean, duplicate-free control points for CatmullRomCurve3 (zero allocations)
    let cpCount = 0;
    const maxCP = this._maxControlPoints;
    for (let i = 0; i < rawPoints.length && cpCount < maxCP; i++) {
      const pt = rawPoints[i];
      if (cpCount > 0) {
        const prev = this._controlPointPool[cpCount - 1];
        const dx = pt.x - prev.x;
        const dz = pt.z - prev.z;
        if (dx * dx + dz * dz < 1e-5) {
          continue; // Skip duplicate tail points during growth ticks
        }
      }
      this._controlPointPool[cpCount].set(pt.x, 0, pt.z);
      cpCount++;
    }

    // Guarantee at least 2 distinct points
    if (cpCount < 2) {
      const p0 = this._controlPointPool[0];
      const dir = engine.direction || { x: 1, z: 0 };
      this._controlPointPool[1].set(p0.x - dir.x * 0.5, 0, p0.z - dir.z * 0.5);
      cpCount = 2;
    }

    // Update curve points array in-place without allocating new Vector3s
    const curvePts = this._curve.points;
    curvePts.length = cpCount;
    for (let i = 0; i < cpCount; i++) {
      curvePts[i] = this._controlPointPool[i];
    }
    this._curve.updateArcLengths();

    const totalLength = Math.max(0.5, this._curve.getLength());

    // Adapt ring count smoothly with snake length (68..192 rings)
    const ringCount = Math.min(
      MAX_RINGS,
      Math.max(68, Math.round(totalLength * 7.5))
    );
    if (ringCount !== this._lastRingCount) {
      this._rebuildIndicesForRingCount(ringCount);
    }

    // Track head displacement to drive realistic serpentine slither phase
    const headPt = curvePts[0];
    if (this._hasPrevHead) {
      const moved = Math.hypot(headPt.x - this._prevHeadWorld.x, headPt.z - this._prevHeadWorld.z);
      if (moved < 2.5) {
        this._travelPhase += moved * 2.8;
      }
    } else {
      this._hasPrevHead = true;
    }
    this._prevHeadWorld.set(headPt.x, 0, headPt.z);

    // Subtle idle breathing wave when on menu or paused
    const isPlaying = engine.status === 'playing';
    const slitherPhase = this._travelPhase + timeSec * (isPlaying ? 1.8 : 1.15);

    // Advance eat pulses
    let maxShimmer = 0;
    for (let p = 0; p < MAX_EAT_PULSES; p++) {
      const pulse = this._eatPulses[p];
      if (!pulse.active) continue;
      pulse.elapsed += dt;
      if (pulse.elapsed >= EAT_PULSE_DURATION) {
        pulse.active = false;
      } else {
        const env = Math.sin((pulse.elapsed / EAT_PULSE_DURATION) * Math.PI);
        if (env > maxShimmer) maxShimmer = env;
      }
    }
    this._eatFlash = Math.max(0, this._eatFlash - dt * 2.4);

    // Subtle emerald iridescent shimmer on dorsal material when eating
    this._dorsalMaterial.iridescence = 0.25 + maxShimmer * 0.42;
    this._dorsalMaterial.clearcoat = 0.70 + this._eatFlash * 0.24;

    // Advance death recoil animation
    let deathShudder = 0;
    let deathRecoil = 0;
    if (this._deathTimer >= 0) {
      this._deathTimer += dt;
      if (this._deathTimer >= DEATH_RECOIL_DURATION) {
        this._deathTimer = -1;
      } else {
        const u = this._deathTimer / DEATH_RECOIL_DURATION;
        deathShudder = Math.exp(-u * 4.2) * Math.sin(u * Math.PI * 11.0);
        deathRecoil = Math.sin(Math.min(1, u * 2.4) * Math.PI) * Math.exp(-u * 2.2) * 0.24;
      }
    }

    // 2. Sample spine uniformly by arc length (t = 0 at neck/head, t = 1 at tail tip)
    const invRings = 1 / (ringCount - 1);
    let accumArc = 0;
    for (let i = 0; i < ringCount; i++) {
      const u = i * invRings;
      this._curve.getPointAt(u, this._tmpPt);
      this._spineX[i] = this._tmpPt.x;
      this._spineZ[i] = this._tmpPt.z;
      if (i === 0) {
        this._spineArc[0] = 0;
      } else {
        accumArc += Math.hypot(
          this._spineX[i] - this._spineX[i - 1],
          this._spineZ[i] - this._spineZ[i - 1]
        );
        this._spineArc[i] = accumArc;
      }
    }

    // Compute raw tangents along spine (pointing from tail toward head so +Z aligns forward)
    for (let i = 0; i < ringCount; i++) {
      let dx, dz;
      if (i === 0) {
        dx = this._spineX[0] - this._spineX[1];
        dz = this._spineZ[0] - this._spineZ[1];
      } else if (i === ringCount - 1) {
        dx = this._spineX[ringCount - 2] - this._spineX[ringCount - 1];
        dz = this._spineZ[ringCount - 2] - this._spineZ[ringCount - 1];
      } else {
        dx = this._spineX[i - 1] - this._spineX[i + 1];
        dz = this._spineZ[i - 1] - this._spineZ[i + 1];
      }
      const len = Math.hypot(dx, dz) || 1;
      this._tanX[i] = dx / len;
      this._tanZ[i] = dz / len;
    }

    // Apply subtle organic sinusoidal lateral slither undulation (clamped inside arena walls!)
    for (let i = 0; i < ringCount; i++) {
      const u = i * invRings;
      const s = this._spineArc[i];
      // Right horizontal normal perpendicular to forward tangent (tanX, tanZ)
      const rx = -this._tanZ[i];
      const rz = this._tanX[i];

      // Zero amplitude at head/neck so grid position & head alignment stay crystal clear
      const neckRamp = Math.min(1, s / 0.95);
      const tailFade = 1.0 - 0.30 * u * u;
      const wave = Math.sin(s * 2.15 - slitherPhase);
      let lateral = 0.044 * neckRamp * neckRamp * tailFade * wave;

      // Add brief shudder ripple on death
      if (deathShudder !== 0) {
        lateral += deathShudder * 0.085 * Math.sin(s * 4.5 + 0.8) * (1.0 - u * 0.5);
      }

      // Softly attenuate lateral offset near stone perimeter walls so zero clipping ever occurs
      let sx = this._spineX[i] + rx * lateral;
      let sz = this._spineZ[i] + rz * lateral;
      sx = THREE.MathUtils.clamp(sx, -ARENA_HALF_BOUND, ARENA_HALF_BOUND);
      sz = THREE.MathUtils.clamp(sz, -ARENA_HALF_BOUND, ARENA_HALF_BOUND);
      this._slitherX[i] = sx;
      this._slitherZ[i] = sz;
    }

    // Recompute tangents on slithered spine for silky normals
    for (let i = 0; i < ringCount; i++) {
      let dx, dz;
      if (i === 0) {
        dx = this._slitherX[0] - this._slitherX[1];
        dz = this._slitherZ[0] - this._slitherZ[1];
      } else if (i === ringCount - 1) {
        dx = this._slitherX[ringCount - 2] - this._slitherX[ringCount - 1];
        dz = this._slitherZ[ringCount - 2] - this._slitherZ[ringCount - 1];
      } else {
        dx = this._slitherX[i - 1] - this._slitherX[i + 1];
        dz = this._slitherZ[i - 1] - this._slitherZ[i + 1];
      }
      const len = Math.hypot(dx, dz) || 1;
      this._tanX[i] = dx / len;
      this._tanZ[i] = dz / len;
    }

    // 3. Populate tubular body vertex positions, normals, scale-preserving UVs, and shimmer colors
    const positions = this._positions;
    const normals = this._normals;
    const uvs = this._uvs;
    const colors = this._colors;

    const unitX = this._radialUnitX;
    const unitY = this._radialUnitY;
    const normX = this._radialNormX;
    const normY = this._radialNormY;
    const radU = this._radialU;

    const breathPulse = Math.sin(timeSec * 2.3) * 0.005;
    const tailStartS = Math.max(totalLength * 0.52, totalLength - 2.8);

    for (let i = 0; i < ringCount; i++) {
      const u = i * invRings;
      const s = this._spineArc[i];
      const cx = this._slitherX[i];
      const cz = this._slitherZ[i];
      const tx = this._tanX[i];
      const tz = this._tanZ[i];
      // Horizontal right vector (facing +tangent, right is (-tz, 0, tx))
      const rx = -tz;
      const rz = tx;

      // Sleek, lithe viper radius profile:
      // - Matches head occiput collar smoothly at s=0 (0.145) with supple neck pinch (0.136)
      // - Muscular lithe mid-body (0.202)
      // - Graceful taper down to slender pointed whip tail tip (0.012)
      let radius;
      if (s < 0.95) {
        const neckT = s / 0.95;
        const neckPinch = -0.016 * Math.sin(Math.min(1, s / 0.48) * Math.PI);
        radius = 0.145 + (0.202 - 0.145) * (neckT * neckT * (3 - 2 * neckT)) + neckPinch;
      } else {
        radius = 0.202;
      }

      if (s > tailStartS) {
        const tailU = THREE.MathUtils.clamp((s - tailStartS) / Math.max(0.25, totalLength - tailStartS), 0, 1);
        const taper = Math.pow(Math.max(0, 1.0 - tailU), 1.42);
        radius *= (0.055 + 0.945 * taper);
      }

      // Subtle living breathing rib expansion
      radius += breathPulse * Math.sin(u * Math.PI);

      // Digestive eat bulge + emerald specular shimmer pulse traveling head -> tail
      let shimmerBoost = 0;
      for (let p = 0; p < MAX_EAT_PULSES; p++) {
        const pulse = this._eatPulses[p];
        if (!pulse.active) continue;
        const progress = pulse.elapsed / EAT_PULSE_DURATION;
        const dist = u - progress;
        const g = Math.exp(-(dist * dist) / (0.075 * 0.075));
        const envelope = Math.sin(progress * Math.PI);
        radius += 0.082 * g * envelope;
        shimmerBoost = Math.max(shimmerBoost, g * envelope);
      }

      // Ground contact height: belly sits flush at y = 0.005 on stone pavers
      const centerY = radius * 0.52 + 0.005;

      // V coordinate scales directly by physical arc length so scales NEVER stretch as snake grows!
      const uvV = s * 1.18;

      // Subtle organic dorsal saddle banding along spine so body has rich rainforest-viper depth
      const saddleWave = Math.sin(s * 3.6);
      const saddleBand = saddleWave * saddleWave;

      const baseVert = i * VERTS_PER_RING;
      for (let j = 0; j < VERTS_PER_RING; j++) {
        const vi = baseVert + j;
        const v3 = vi * 3;
        const v2 = vi * 2;

        const lx = unitX[j] * radius;
        const ly = unitY[j] * radius;

        positions[v3] = cx + rx * lx;
        positions[v3 + 1] = centerY + ly;
        positions[v3 + 2] = cz + rz * lx;

        // World normal derived from cross-section normal in ring frame
        const nx = rx * normX[j];
        const ny = normY[j];
        const nz = rz * normX[j];
        normals[v3] = nx;
        normals[v3 + 1] = ny;
        normals[v3 + 2] = nz;

        uvs[v2] = radU[j];
        uvs[v2 + 1] = uvV;

        // Rich emerald-jade anatomical shading, subtle dorsal saddles, & eat-shimmer tint
        const dorsalFactor = Math.max(0, normY[j]);
        const saddleDarken = 1.0 - 0.14 * saddleBand * dorsalFactor * dorsalFactor;
        const flankAO = (0.82 + 0.14 * dorsalFactor) * saddleDarken;
        const tailShade = 1.0 - 0.15 * u * u;
        const cr = flankAO * tailShade * 0.90 + shimmerBoost * 0.12;
        const cg = flankAO * tailShade * 0.98 + shimmerBoost * 0.44;
        const cb = flankAO * tailShade * 0.90 + shimmerBoost * 0.22;
        colors[v3] = cr;
        colors[v3 + 1] = cg;
        colors[v3 + 2] = cb;
      }
    }

    // Set watertight tail tip cap vertex slightly past final ring
    const tipVert = ringCount * VERTS_PER_RING;
    const tip3 = tipVert * 3;
    const tip2 = tipVert * 2;
    const lastIdx = ringCount - 1;
    positions[tip3] = this._slitherX[lastIdx] - this._tanX[lastIdx] * 0.035;
    positions[tip3 + 1] = 0.012;
    positions[tip3 + 2] = this._slitherZ[lastIdx] - this._tanZ[lastIdx] * 0.035;
    normals[tip3] = -this._tanX[lastIdx];
    normals[tip3 + 1] = 0.25;
    normals[tip3 + 2] = -this._tanZ[lastIdx];
    uvs[tip2] = 0.5;
    uvs[tip2 + 1] = (totalLength + 0.035) * 1.15;
    colors[tip3] = 0.82;
    colors[tip3 + 1] = 0.84;
    colors[tip3 + 2] = 0.82;

    this._bodyGeometry.attributes.position.needsUpdate = true;
    this._bodyGeometry.attributes.normal.needsUpdate = true;
    this._bodyGeometry.attributes.uv.needsUpdate = true;
    this._bodyGeometry.attributes.color.needsUpdate = true;

    // 4. Position & orient sculpted 3D Snake Head smoothly along head tangent
    const headTanX = this._tanX[0];
    const headTanZ = this._tanZ[0];
    const dir = engine.direction;

    // Blend curve head tangent with engine heading for crisp yet organic turn anticipation
    if (dir && isPlaying) {
      this._desiredForward.set(headTanX * 0.65 + dir.x * 0.35, 0, headTanZ * 0.65 + dir.z * 0.35);
    } else {
      this._desiredForward.set(headTanX, 0, headTanZ);
    }
    if (this._desiredForward.lengthSq() < 1e-5) {
      this._desiredForward.set(1, 0, 0);
    } else {
      this._desiredForward.normalize();
    }

    // Smooth exponential orientation damping (zero snap, zero jitter)
    const turnSmooth = 1.0 - Math.exp(-15.5 * dt);
    this._headForward.lerp(this._desiredForward, turnSmooth).normalize();

    // Place head seamlessly aligned with neck ring 0 (zero vertical step or seam!)
    const headBaseY = 0.094 + Math.sin(timeSec * 2.3) * 0.004;
    const headX = THREE.MathUtils.clamp(
      this._slitherX[0] + this._headForward.x * 0.12 + this._deathRecoilDir.x * deathRecoil,
      -ARENA_HALF_BOUND,
      ARENA_HALF_BOUND
    );
    const headZ = THREE.MathUtils.clamp(
      this._slitherZ[0] + this._headForward.z * 0.12 + this._deathRecoilDir.z * deathRecoil,
      -ARENA_HALF_BOUND,
      ARENA_HALF_BOUND
    );
    this._headPos.set(headX, headBaseY + deathRecoil * 0.25, headZ);
    this._headGroup.position.copy(this._headPos);

    // Orient headGroup so local +Z points along _headForward
    this._lookMat.lookAt(this._headForward, this._originVec, this._upVec);
    this._targetQuat.setFromRotationMatrix(this._lookMat);

    // Subtle organic head pitch/roll breathing + death shudder
    const idlePitch = -0.04 + Math.sin(timeSec * 1.9) * 0.018;
    const deathPitch = deathRecoil * 1.4;
    const deathRoll = deathShudder * 0.28;
    this._shudderEuler.set(idlePitch - deathPitch, deathShudder * 0.16, deathRoll);
    this._shudderQuat.setFromEuler(this._shudderEuler);

    this._headQuat.copy(this._targetQuat).multiply(this._shudderQuat);
    this._headGroup.quaternion.copy(this._headQuat);

    // 5. Lunge-to-eat articulated jaw & proximity-reactive forked tongue
    const foodDist = this._getNearestFoodDistance(engine, headX, headZ);
    const nearFood = foodDist < 1.85 && engine.status !== 'gameover';
    const lungeAmount = nearFood ? THREE.MathUtils.clamp((1.85 - foodDist) / 1.15, 0, 1) : 0;
    const targetJaw = Math.max(
      lungeAmount * 0.50,
      this._eatFlash * 0.42,
      deathRecoil * 2.2
    );
    this._jawOpen += (targetJaw - this._jawOpen) * (1.0 - Math.exp(-14.0 * dt));
    if (this._lowerJawPivot) {
      this._lowerJawPivot.rotation.x = this._jawOpen;
    }

    // Forked crimson tongue animation (every 2.0-3.5s, faster when scenting nearby food!)
    this._updateTongue(dt, foodDist, engine.status);
  }

  _updateTongue(dt, foodDist, status) {
    if (!this._tongueGroup) return;

    if (status === 'gameover') {
      this._tongueGroup.visible = false;
      this._tongueFlickProgress = -1;
      return;
    }

    if (this._tongueFlickProgress < 0) {
      const rate = foodDist < 3.2 ? 2.4 : 1.0;
      this._tongueTimer -= dt * rate;
      if (this._tongueTimer <= 0) {
        this._tongueFlickProgress = 0;
        this._tongueFlickDuration = 0.36 + Math.random() * 0.14;
        this._tongueTimer = 2.0 + Math.random() * 1.5;
      }
      this._tongueGroup.visible = false;
      return;
    }

    this._tongueFlickProgress += dt / this._tongueFlickDuration;
    if (this._tongueFlickProgress >= 1.0) {
      this._tongueFlickProgress = -1;
      this._tongueGroup.visible = false;
      return;
    }

    const p = this._tongueFlickProgress;
    // Fast shoot out (0..0.22), hold & scent-flick (0.22..0.76), fast retract (0.76..1.0)
    let ext;
    if (p < 0.22) {
      ext = p / 0.22;
      ext = ext * (2 - ext);
    } else if (p < 0.76) {
      ext = 1.0;
    } else {
      ext = 1.0 - (p - 0.76) / 0.24;
      ext = ext * ext;
    }

    this._tongueGroup.visible = ext > 0.04;
    this._tongueGroup.position.z = 0.14 + ext * 0.26;
    this._tongueGroup.scale.set(1, 1, 0.35 + ext * 0.65);
    // Rapid vertical scent-testing flicks (2.5 oscillations during extension)
    const flickWave = Math.sin(p * Math.PI * 5.0) * ext;
    this._tongueGroup.rotation.x = -0.08 + flickWave * 0.32;
    this._tongueGroup.rotation.y = Math.sin(p * Math.PI * 2.0) * 0.08 * ext;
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

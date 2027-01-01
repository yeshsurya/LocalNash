import * as THREE from 'three';
import { GRID_SIZE, CELL_SIZE, gridToWorld } from '../game/constants.js';

// ---------------------------------------------------------------------------
// Deterministic seeded PRNG for organic hand-laid courtyard & foliage placement
// ---------------------------------------------------------------------------

function createRng(seed = 1337) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cellHash(gx, gz, salt) {
  let h = Math.imul(gx + 17, 374761393) + Math.imul(gz + 31, 668265263) + Math.imul(salt, 1442695041);
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// ---------------------------------------------------------------------------
// Custom Beveled Stone Paver Geometry (top face flush at y = 0)
// ---------------------------------------------------------------------------

function createBeveledPaverGeometry(tileSize = 0.955, thickness = 0.11) {
  const bevelSize = 0.022;
  const bevelThickness = 0.020;
  const innerHalf = tileSize * 0.5 - bevelSize;
  const cornerR = 0.045;

  const shape = new THREE.Shape();
  shape.moveTo(-innerHalf + cornerR, -innerHalf);
  shape.lineTo(innerHalf - cornerR, -innerHalf);
  shape.quadraticCurveTo(innerHalf, -innerHalf, innerHalf, -innerHalf + cornerR);
  shape.lineTo(innerHalf, innerHalf - cornerR);
  shape.quadraticCurveTo(innerHalf, innerHalf, innerHalf - cornerR, innerHalf);
  shape.lineTo(-innerHalf + cornerR, innerHalf);
  shape.quadraticCurveTo(-innerHalf, innerHalf, -innerHalf, innerHalf - cornerR);
  shape.lineTo(-innerHalf, -innerHalf + cornerR);
  shape.quadraticCurveTo(-innerHalf, -innerHalf, -innerHalf + cornerR, -innerHalf);

  const depth = Math.max(0.02, thickness - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize,
    bevelThickness,
    curveSegments: 3,
  });

  // Rotate so extrusion lies along Y, then shift top surface exactly to y = 0
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  const maxY = geo.boundingBox.max.y;
  geo.translate(0, -maxY, 0);

  // Recompute clean [0..1] planar top-down UVs so tile edge moss aligns perfectly
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const invSize = 1 / tileSize;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const pz = pos.getZ(i);
    uv.setXY(i, px * invSize + 0.5, pz * invSize + 0.5);
  }
  uv.needsUpdate = true;
  return geo;
}

// ---------------------------------------------------------------------------
// Custom Chamfered Retaining Wall Stone Block Geometry
// ---------------------------------------------------------------------------

function createChamferedBlockGeometry(width, height, depth, bevel = 0.045) {
  const hw = width * 0.5 - bevel;
  const hh = height * 0.5 - bevel;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, depth - bevel * 2),
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geo.center();

  // Tri-planar style box UVs scaled in world units (~1.4 units per repeat) so stone grain never stretches
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  const uvScale = 0.72;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    if (ny >= nx && ny >= nz) {
      uv.setXY(i, px * uvScale + 0.5, pz * uvScale + 0.5);
    } else if (nx >= nz) {
      uv.setXY(i, pz * uvScale + 0.5, py * uvScale + 0.5);
    } else {
      uv.setXY(i, px * uvScale + 0.5, py * uvScale + 0.5);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

// ---------------------------------------------------------------------------
// Sculpted 3D Arching Botanical Fern Frond Geometry
// ---------------------------------------------------------------------------

function createFernFrondGeometry(length = 1.65, maxWidth = 0.52, segments = 14) {
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  const baseColor = new THREE.Color(0x1f471c);
  const midColor = new THREE.Color(0x366f28);
  const tipColor = new THREE.Color(0x589134);
  const tmpColor = new THREE.Color();

  // Build an arching central rachis + serrated multi-pinnae blade silhouette
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const z = t * length;
    // Graceful parabolic arch upward then drooping slightly at tip
    const y = Math.sin(t * Math.PI * 0.86) * length * 0.34 - Math.pow(t, 2.6) * length * 0.14;
    // Pinnate fern blade envelope: narrow at stem, broad lower-mid, finely tapered tip
    const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI) * (1.0 - 0.28 * t);
    // Subtle pinnae notches along frond edge
    const pinnaWave = 0.78 + 0.22 * Math.abs(Math.sin(t * Math.PI * 10));
    const halfW = maxWidth * 0.5 * envelope * pinnaWave;
    // Gentle V-trough cross-section along frond rib
    const wingLift = halfW * 0.20;

    if (t < 0.5) {
      tmpColor.lerpColors(baseColor, midColor, t * 2);
    } else {
      tmpColor.lerpColors(midColor, tipColor, (t - 0.5) * 2);
    }

    // Left edge, center rib, right edge (3 vertices per ring)
    positions.push(-halfW, y + wingLift, z);
    uvs.push(0, t);
    colors.push(tmpColor.r * 1.06, tmpColor.g * 1.08, tmpColor.b * 0.96);

    positions.push(0, y, z);
    uvs.push(0.5, t);
    colors.push(tmpColor.r * 0.82, tmpColor.g * 0.88, tmpColor.b * 0.78);

    positions.push(halfW, y + wingLift, z);
    uvs.push(1, t);
    colors.push(tmpColor.r * 1.06, tmpColor.g * 1.08, tmpColor.b * 0.96);

    if (i < segments) {
      const row = i * 3;
      const next = (i + 1) * 3;
      // Left half
      indices.push(row, next, row + 1);
      indices.push(row + 1, next, next + 1);
      // Right half
      indices.push(row + 1, next + 1, row + 2);
      indices.push(row + 2, next + 1, next + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Tapered Curved Grass Blade Geometry
// ---------------------------------------------------------------------------

function createGrassBladeGeometry() {
  const height = 0.52;
  const baseW = 0.048;
  const positions = [
    // Base (y = 0)
    -baseW * 0.5, 0, 0,
    baseW * 0.5, 0, 0,
    // Lower mid
    -baseW * 0.42, height * 0.34, 0.02,
    baseW * 0.42, height * 0.34, 0.02,
    // Upper mid
    -baseW * 0.24, height * 0.70, 0.075,
    baseW * 0.24, height * 0.70, 0.075,
    // Pointed curved tip
    0, height, 0.16,
  ];
  const colors = [
    0.11, 0.22, 0.09,
    0.11, 0.22, 0.09,
    0.20, 0.42, 0.14,
    0.20, 0.42, 0.14,
    0.34, 0.58, 0.19,
    0.34, 0.58, 0.19,
    0.48, 0.72, 0.24,
  ];
  const indices = [
    0, 1, 2,
    1, 3, 2,
    2, 3, 4,
    3, 5, 4,
    4, 5, 6,
  ];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Organic Sculpted Mossy Boulder Geometry
// ---------------------------------------------------------------------------

function createMossyBoulderGeometry(radius, seed) {
  const geo = new THREE.IcosahedronGeometry(radius, 3);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();

  const stoneCol = new THREE.Color(0x525750);
  const mossCol = new THREE.Color(0x364f25);
  const darkBaseCol = new THREE.Color(0x232a21);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n1 = Math.sin(v.x * 2.4 + seed) * Math.cos(v.z * 2.1 - seed * 0.7);
    const n2 = Math.sin((v.x + v.y) * 4.5 + seed * 1.9) * 0.5;
    const scale = 1.0 + n1 * 0.18 + n2 * 0.09;
    v.multiplyScalar(scale);
    // Slightly flatten bottom & widen base so boulders sit naturally embedded in soil
    v.y *= v.y < 0 ? 0.58 : 0.76;
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  geo.computeVertexNormals();
  const norm = geo.attributes.normal;

  for (let i = 0; i < pos.count; i++) {
    const ny = norm.getY(i);
    const px = pos.getX(i);
    const pz = pos.getZ(i);
    const mossNoise = 0.5 + 0.5 * Math.sin(px * 4.2 + seed) * Math.cos(pz * 3.8 - seed);
    const mossBlend = THREE.MathUtils.smoothstep(ny + (mossNoise - 0.5) * 0.35, 0.25, 0.78);

    if (ny < -0.1) {
      tmpCol.lerpColors(stoneCol, darkBaseCol, Math.min(1, -ny * 1.5));
    } else {
      tmpCol.lerpColors(stoneCol, mossCol, mossBlend);
    }
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// ---------------------------------------------------------------------------
// Organic Bumpy Forest Moss Hummock Geometry (replaces flat half-sphere discs)
// ---------------------------------------------------------------------------

function createMossHummockGeometry() {
  const geo = new THREE.IcosahedronGeometry(0.55, 3);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();

  const deepMoss = new THREE.Color(0x24361a);
  const midMoss = new THREE.Color(0x3a5427);
  const oliveTip = new THREE.Color(0x4d6933);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const angle = Math.atan2(v.z, v.x);
    // Irregular multi-lobed organic moss pillow outline & lumpy velvety tufts
    const lobe =
      1.0 +
      0.22 * Math.sin(angle * 3.0 + 0.5) +
      0.14 * Math.cos(angle * 5.0 - 0.9);
    const tuft =
      0.085 * Math.sin(v.x * 13.0 + v.z * 9.0) * Math.cos(v.z * 11.0 - v.x * 7.0) +
      0.045 * Math.sin((v.x - v.z) * 21.0);

    v.x *= lobe;
    v.z *= lobe;
    if (v.y > 0) {
      v.y = v.y * 0.52 + tuft;
    } else {
      // Skirt plunges cleanly into the soil so no sharp disc rim ever shows
      v.y = v.y * 0.35 - 0.08;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  geo.computeVertexNormals();
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const ny = norm.getY(i);

    if (uv) {
      uv.setXY(i, px * 1.4 + 0.5, pz * 1.4 + 0.5);
    }

    const patch = 0.5 + 0.5 * Math.sin(px * 9.5 + 1.1) * Math.cos(pz * 8.5 - 0.7);
    const heightT = THREE.MathUtils.clamp((py + 0.05) / 0.36, 0, 1);
    const topLight = THREE.MathUtils.clamp(ny * 0.65 + heightT * 0.35, 0, 1);

    tmpCol.copy(deepMoss).lerp(midMoss, topLight * 0.85).lerp(oliveTip, topLight * patch * 0.55);
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  if (uv) uv.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// ---------------------------------------------------------------------------
// Cell Highlight Radial Glow Texture
// ---------------------------------------------------------------------------

function createHighlightGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Soft warm-emerald / golden-amber luminous ring + inner glow
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size * 0.49);
  grad.addColorStop(0.0, 'rgba(255, 240, 175, 0.75)');
  grad.addColorStop(0.45, 'rgba(130, 235, 148, 0.55)');
  grad.addColorStop(0.76, 'rgba(195, 245, 140, 0.78)');
  grad.addColorStop(0.92, 'rgba(95, 215, 120, 0.22)');
  grad.addColorStop(1.0, 'rgba(70, 180, 95, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function createArena(scene, textures) {
  const group = new THREE.Group();
  group.name = 'BotanicalStoneCourtyard';
  scene.add(group);

  const ownedGeometries = [];
  const ownedMaterials = [];
  const ownedTextures = [];
  const rng = createRng(90210);

  const boardSpan = GRID_SIZE * CELL_SIZE; // 20.0
  const halfBoard = boardSpan * 0.5; // 10.0

  // -------------------------------------------------------------------------
  // 1. Dark Damp Mossy Soil / Grout Substrate beneath pavers (y = -0.08)
  // -------------------------------------------------------------------------
  const groutGeo = new THREE.PlaneGeometry(boardSpan + 0.5, boardSpan + 0.5);
  groutGeo.rotateX(-Math.PI / 2);
  const groutMat = new THREE.MeshStandardMaterial({
    color: 0x1b2619,
    roughness: 0.94,
    metalness: 0.02,
  });
  const groutMesh = new THREE.Mesh(groutGeo, groutMat);
  groutMesh.position.y = -0.08;
  groutMesh.receiveShadow = true;
  group.add(groutMesh);
  ownedGeometries.push(groutGeo);
  ownedMaterials.push(groutMat);

  // -------------------------------------------------------------------------
  // 2. 400 Individual Beveled Stone Paver Tiles (Two InstancedMeshes)
  // -------------------------------------------------------------------------
  const paverGeo = createBeveledPaverGeometry(0.955 * CELL_SIZE, 0.11);
  ownedGeometries.push(paverGeo);

  const lightPaverMat = new THREE.MeshStandardMaterial({
    map: textures.stoneTileLight.map,
    normalMap: textures.stoneTileLight.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.stoneTileLight.roughnessMap,
    roughness: 0.95,
    metalness: 0.04,
  });
  const darkPaverMat = new THREE.MeshStandardMaterial({
    map: textures.stoneTileDark.map,
    normalMap: textures.stoneTileDark.normalMap,
    normalScale: new THREE.Vector2(0.92, 0.92),
    roughnessMap: textures.stoneTileDark.roughnessMap,
    roughness: 0.95,
    metalness: 0.05,
  });
  ownedMaterials.push(lightPaverMat, darkPaverMat);

  const halfCount = (GRID_SIZE * GRID_SIZE) / 2;
  const lightInst = new THREE.InstancedMesh(paverGeo, lightPaverMat, halfCount);
  const darkInst = new THREE.InstancedMesh(paverGeo, darkPaverMat, halfCount);
  lightInst.receiveShadow = true;
  darkInst.receiveShadow = true;
  lightInst.castShadow = false;
  darkInst.castShadow = false;

  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();
  let lightIdx = 0;
  let darkIdx = 0;

  for (let gz = 0; gz < GRID_SIZE; gz++) {
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const world = gridToWorld(gx, gz);
      const isLight = (gx + gz) % 2 === 0;

      // Tiny organic hand-laid height jitter (±0.008) & subtle micro-tilt
      const hJitter = (cellHash(gx, gz, 1) - 0.5) * 0.016;
      const tiltX = (cellHash(gx, gz, 2) - 0.5) * 0.014;
      const tiltZ = (cellHash(gx, gz, 3) - 0.5) * 0.014;
      const rotQuarter = Math.floor(cellHash(gx, gz, 4) * 4) * (Math.PI / 2);

      dummy.position.set(world.x, hJitter, world.z);
      dummy.rotation.set(tiltX, rotQuarter, tiltZ);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();

      // Subtle natural stone shade variation while preserving crisp light/dark readability
      const shade = 0.94 + cellHash(gx, gz, 5) * 0.11;
      const warmShift = (cellHash(gx, gz, 6) - 0.5) * 0.04;
      tintColor.setRGB(shade + warmShift, shade, shade - warmShift * 0.7);

      if (isLight) {
        lightInst.setMatrixAt(lightIdx, dummy.matrix);
        lightInst.setColorAt(lightIdx, tintColor);
        lightIdx++;
      } else {
        darkInst.setMatrixAt(darkIdx, dummy.matrix);
        darkInst.setColorAt(darkIdx, tintColor);
        darkIdx++;
      }
    }
  }

  lightInst.instanceMatrix.needsUpdate = true;
  darkInst.instanceMatrix.needsUpdate = true;
  if (lightInst.instanceColor) lightInst.instanceColor.needsUpdate = true;
  if (darkInst.instanceColor) darkInst.instanceColor.needsUpdate = true;
  group.add(lightInst, darkInst);

  // -------------------------------------------------------------------------
  // 3. Carved Beveled Mossy Stone Retaining Walls & Corner Plinths
  //    Inner vertical face aligned precisely at ±halfBoard (±10.0)
  // -------------------------------------------------------------------------
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.borderStone.map,
    normalMap: textures.borderStone.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: textures.borderStone.roughnessMap,
    roughness: 0.96,
    metalness: 0.03,
  });
  ownedMaterials.push(wallMat);

  const wallThickness = 0.86;
  const wallHeight = 0.62;
  const blocksPerSide = 10;
  const blockLen = boardSpan / blocksPerSide; // 2.0

  const blockGeo = createChamferedBlockGeometry(blockLen - 0.035, wallHeight, wallThickness, 0.048);
  const capGeo = createChamferedBlockGeometry(blockLen - 0.015, 0.12, wallThickness + 0.09, 0.032);
  ownedGeometries.push(blockGeo, capGeo);

  const totalWallBlocks = blocksPerSide * 4;
  const wallBlocksInst = new THREE.InstancedMesh(blockGeo, wallMat, totalWallBlocks);
  const wallCapsInst = new THREE.InstancedMesh(capGeo, wallMat, totalWallBlocks);
  wallBlocksInst.castShadow = true;
  wallBlocksInst.receiveShadow = true;
  wallCapsInst.castShadow = true;
  wallCapsInst.receiveShadow = true;

  let bIdx = 0;
  const wallCenterOffset = halfBoard + wallThickness * 0.5; // 10.43 (inner face at 10.00)
  const capCenterOffset = halfBoard + (wallThickness + 0.09) * 0.5; // exact 10.00 inner rim, 0.09 outer overhang

  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < blocksPerSide; i++) {
      const along = -halfBoard + (i + 0.5) * blockLen;
      const jitterY = (rng() - 0.5) * 0.018;
      const jitterRot = (rng() - 0.5) * 0.012;
      const shade = 0.90 + rng() * 0.18;
      tintColor.setRGB(shade, shade * 1.01, shade * 0.97);

      let bx = 0;
      let bz = 0;
      let cx = 0;
      let cz = 0;
      let rotY = 0;

      if (side === 0) {
        // North (-Z)
        bx = along; bz = -wallCenterOffset;
        cx = along; cz = -capCenterOffset;
        rotY = 0;
      } else if (side === 1) {
        // South (+Z)
        bx = along; bz = wallCenterOffset;
        cx = along; cz = capCenterOffset;
        rotY = Math.PI;
      } else if (side === 2) {
        // West (-X)
        bx = -wallCenterOffset; bz = along;
        cx = -capCenterOffset; cz = along;
        rotY = Math.PI * 0.5;
      } else {
        // East (+X)
        bx = wallCenterOffset; bz = along;
        cx = capCenterOffset; cz = along;
        rotY = -Math.PI * 0.5;
      }

      dummy.position.set(bx, wallHeight * 0.5 - 0.16 + jitterY, bz);
      dummy.rotation.set(0, rotY + jitterRot, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wallBlocksInst.setMatrixAt(bIdx, dummy.matrix);
      wallBlocksInst.setColorAt(bIdx, tintColor);

      dummy.position.set(cx, wallHeight - 0.12 + jitterY, cz);
      dummy.rotation.set(0, rotY, 0);
      dummy.updateMatrix();
      wallCapsInst.setMatrixAt(bIdx, dummy.matrix);
      wallCapsInst.setColorAt(bIdx, tintColor);

      bIdx++;
    }
  }

  wallBlocksInst.instanceMatrix.needsUpdate = true;
  wallCapsInst.instanceMatrix.needsUpdate = true;
  if (wallBlocksInst.instanceColor) wallBlocksInst.instanceColor.needsUpdate = true;
  if (wallCapsInst.instanceColor) wallCapsInst.instanceColor.needsUpdate = true;
  group.add(wallBlocksInst, wallCapsInst);

  // 4 Carved Corner Stone Plinths with Stepped Chamfered Capstones
  const plinthSize = 1.18;
  const plinthHeight = 0.88;
  const plinthGeo = createChamferedBlockGeometry(plinthSize, plinthHeight, plinthSize, 0.055);
  const plinthCapGeo = createChamferedBlockGeometry(plinthSize + 0.14, 0.14, plinthSize + 0.14, 0.04);
  const plinthFinialGeo = createChamferedBlockGeometry(plinthSize * 0.62, 0.11, plinthSize * 0.62, 0.032);
  ownedGeometries.push(plinthGeo, plinthCapGeo, plinthFinialGeo);

  const cornerOffset = halfBoard + plinthSize * 0.5 - 0.04;
  const corners = [
    [-cornerOffset, -cornerOffset],
    [cornerOffset, -cornerOffset],
    [-cornerOffset, cornerOffset],
    [cornerOffset, cornerOffset],
  ];

  for (const [px, pz] of corners) {
    const plinth = new THREE.Mesh(plinthGeo, wallMat);
    plinth.position.set(px, plinthHeight * 0.5 - 0.18, pz);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    const cap = new THREE.Mesh(plinthCapGeo, wallMat);
    cap.position.set(px, plinthHeight - 0.15, pz);
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);

    const finial = new THREE.Mesh(plinthFinialGeo, wallMat);
    finial.position.set(px, plinthHeight - 0.04, pz);
    finial.castShadow = true;
    finial.receiveShadow = true;
    group.add(finial);
  }

  // -------------------------------------------------------------------------
  // 4. Lush Botanical Outer Terrarium Apron (extending ~18 units out)
  // -------------------------------------------------------------------------
  // 4a. Sculpted Dark Garden Earth Terrain (with subtle normal grain & organic humus shading)
  const apronSize = 72;
  const earthGeo = new THREE.PlaneGeometry(apronSize, apronSize, 80, 80);
  earthGeo.rotateX(-Math.PI / 2);
  const ePos = earthGeo.attributes.position;
  const eUv = earthGeo.attributes.uv;
  const eCols = new Float32Array(ePos.count * 3);
  const loamDark = new THREE.Color(0x1b2218);
  const mossSoil = new THREE.Color(0x273720);
  const peatWarm = new THREE.Color(0x2c241a);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < ePos.count; i++) {
    const x = ePos.getX(i);
    const z = ePos.getZ(i);
    const maxCoord = Math.max(Math.abs(x), Math.abs(z));

    // Tile UVs across earth apron so soil normal/roughness texture shows rich granular detail
    eUv.setXY(i, x * 0.28, z * 0.28);

    let y;
    if (maxCoord < halfBoard + 0.55) {
      // Keep well recessed beneath the courtyard pavers and grout plane
      y = -0.28;
    } else {
      const distOut = maxCoord - (halfBoard + 0.55);
      const blend = Math.min(1, distOut / 2.2);
      const mound =
        Math.sin(x * 0.24 + 0.7) * Math.cos(z * 0.22 - 0.4) * 0.36 +
        Math.sin(x * 0.58 - z * 0.46) * 0.14 +
        Math.cos((x + z) * 0.16) * 0.20;
      const gentleSlope = Math.min(0.85, distOut * 0.028);
      y = THREE.MathUtils.lerp(-0.22, -0.06 + mound * 0.65 + gentleSlope, blend);
    }
    ePos.setY(i, y);

    const n = 0.5 + 0.5 * Math.sin(x * 0.45 + Math.cos(z * 0.38) * 1.4);
    const m = 0.5 + 0.5 * Math.cos(z * 0.52 - x * 0.27);
    tmpCol.copy(loamDark).lerp(mossSoil, n * 0.62).lerp(peatWarm, m * 0.34);
    // Slightly darken soil right along outer wall base for ambient occlusion feel
    const wallAO = THREE.MathUtils.smoothstep(Math.abs(maxCoord - (halfBoard + 0.9)), 0.0, 1.8);
    const aoFactor = 0.68 + 0.32 * wallAO;
    eCols[i * 3] = tmpCol.r * aoFactor;
    eCols[i * 3 + 1] = tmpCol.g * aoFactor;
    eCols[i * 3 + 2] = tmpCol.b * aoFactor;
  }

  eUv.needsUpdate = true;
  earthGeo.setAttribute('color', new THREE.BufferAttribute(eCols, 3));
  earthGeo.computeVertexNormals();

  const earthMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    normalMap: textures.borderStone.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: textures.borderStone.roughnessMap,
    roughness: 0.96,
    metalness: 0.02,
  });
  const earthMesh = new THREE.Mesh(earthGeo, earthMat);
  earthMesh.receiveShadow = true;
  group.add(earthMesh);
  ownedGeometries.push(earthGeo);
  ownedMaterials.push(earthMat);

  // Helper to approximate outer earth height for grounding rocks/pebbles/plants
  const sampleEarthY = (x, z) => {
    const maxCoord = Math.max(Math.abs(x), Math.abs(z));
    const distOut = Math.max(0, maxCoord - (halfBoard + 0.55));
    const blend = Math.min(1, distOut / 2.2);
    const mound =
      Math.sin(x * 0.24 + 0.7) * Math.cos(z * 0.22 - 0.4) * 0.36 +
      Math.sin(x * 0.58 - z * 0.46) * 0.14 +
      Math.cos((x + z) * 0.16) * 0.20;
    const gentleSlope = Math.min(0.85, distOut * 0.028);
    return THREE.MathUtils.lerp(-0.22, -0.06 + mound * 0.65 + gentleSlope, blend);
  };

  // 4b. Scattered Smooth Wet River Pebbles (InstancedMesh)
  const pebbleCount = 240;
  const pebbleGeo = new THREE.IcosahedronGeometry(1, 2);
  const pebbleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.32,
    metalness: 0.06,
  });
  const pebbleInst = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
  pebbleInst.castShadow = true;
  pebbleInst.receiveShadow = true;

  const pebblePalette = [
    new THREE.Color(0x4a524d),
    new THREE.Color(0x696c64),
    new THREE.Color(0x3a423e),
    new THREE.Color(0x787262),
    new THREE.Color(0x525d50),
  ];

  let placedPebbles = 0;
  let guard = 0;
  while (placedPebbles < pebbleCount && guard < pebbleCount * 8) {
    guard++;
    const x = (rng() - 0.5) * 34;
    const z = (rng() - 0.5) * 34;
    const maxC = Math.max(Math.abs(x), Math.abs(z));
    if (maxC < halfBoard + 1.05 || maxC > halfBoard + 7.8) continue;

    // Bias pebbles to cluster attractively closer to the retaining walls
    if (maxC > halfBoard + 3.6 && rng() < 0.45) continue;

    const sx = 0.09 + rng() * 0.20;
    const sz = sx * (0.68 + rng() * 0.55);
    const sy = Math.min(sx, sz) * (0.42 + rng() * 0.28);
    const groundY = sampleEarthY(x, z);

    dummy.position.set(x, groundY + sy * 0.42, z);
    dummy.rotation.set((rng() - 0.5) * 0.4, rng() * Math.PI * 2, (rng() - 0.5) * 0.4);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    pebbleInst.setMatrixAt(placedPebbles, dummy.matrix);

    const basePeb = pebblePalette[Math.floor(rng() * pebblePalette.length)];
    const vShade = 0.85 + rng() * 0.30;
    tintColor.copy(basePeb).multiplyScalar(vShade);
    pebbleInst.setColorAt(placedPebbles, tintColor);
    placedPebbles++;
  }
  pebbleInst.count = placedPebbles;
  pebbleInst.instanceMatrix.needsUpdate = true;
  if (pebbleInst.instanceColor) pebbleInst.instanceColor.needsUpdate = true;
  group.add(pebbleInst);
  ownedGeometries.push(pebbleGeo);
  ownedMaterials.push(pebbleMat);

  // 4c. Sculpted Mossy Rock Mounds & Velvet Moss Cushions around outer edges
  const boulderMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    normalMap: textures.borderStone.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.82,
    metalness: 0.03,
  });
  ownedMaterials.push(boulderMat);

  const boulderSpots = [
    [-12.4, -12.0, 1.15],
    [-13.5, -10.5, 0.72],
    [12.3, -12.4, 1.25],
    [11.2, -13.4, 0.68],
    [-12.6, 12.2, 1.18],
    [-11.0, 13.3, 0.74],
    [12.5, 12.3, 1.22],
    [13.6, 10.6, 0.78],
    [-12.2, -2.8, 0.92],
    [-12.6, 3.6, 0.86],
    [12.4, -4.2, 0.96],
    [12.1, 4.4, 0.88],
    [-3.8, -12.3, 0.94],
    [4.6, -12.5, 0.84],
    [-4.2, 12.4, 0.90],
    [3.9, 12.2, 0.82],
  ];

  for (let i = 0; i < boulderSpots.length; i++) {
    const [bx, bz, rad] = boulderSpots[i];
    const bGeo = createMossyBoulderGeometry(rad, i * 17.3 + 4.1);
    const boulder = new THREE.Mesh(bGeo, boulderMat);
    boulder.position.set(bx, sampleEarthY(bx, bz) + rad * 0.22, bz);
    boulder.rotation.y = rng() * Math.PI * 2;
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    group.add(boulder);
    ownedGeometries.push(bGeo);
  }

  // Organic bumpy forest-olive moss hummocks nestled into outer wall crevices & soil
  const mossCushionGeo = createMossHummockGeometry();
  const mossCushionMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    normalMap: textures.borderStone.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: textures.borderStone.roughnessMap,
    roughness: 0.96,
    metalness: 0.01,
  });
  const mossCushionCount = 42;
  const mossCushionInst = new THREE.InstancedMesh(mossCushionGeo, mossCushionMat, mossCushionCount);
  mossCushionInst.receiveShadow = true;
  mossCushionInst.castShadow = true;

  for (let i = 0; i < mossCushionCount; i++) {
    const side = i % 4;
    const t = (rng() - 0.5) * 21.5;
    const out = halfBoard + 1.02 + rng() * 1.65;
    let mx, mz;
    if (side === 0) { mx = t; mz = -out; }
    else if (side === 1) { mx = t; mz = out; }
    else if (side === 2) { mx = -out; mz = t; }
    else { mx = out; mz = t; }

    const sx = 0.52 + rng() * 0.78;
    const sz = 0.48 + rng() * 0.74;
    const sy = 0.45 + rng() * 0.55;
    dummy.position.set(mx, sampleEarthY(mx, mz) - 0.01, mz);
    dummy.rotation.set((rng() - 0.5) * 0.14, rng() * Math.PI * 2, (rng() - 0.5) * 0.14);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mossCushionInst.setMatrixAt(i, dummy.matrix);

    const gShift = 0.78 + rng() * 0.34;
    tintColor.setRGB(0.92 * gShift, 0.96 * gShift, 0.85 * gShift);
    mossCushionInst.setColorAt(i, tintColor);
  }
  mossCushionInst.instanceMatrix.needsUpdate = true;
  if (mossCushionInst.instanceColor) mossCushionInst.instanceColor.needsUpdate = true;
  group.add(mossCushionInst);
  ownedGeometries.push(mossCushionGeo);
  ownedMaterials.push(mossCushionMat);

  // 4d. Sculpted Multi-Frond 3D Botanical Fern Clusters (animated gently in update)
  const frondGeo = createFernFrondGeometry(1.75, 0.56, 14);
  const frondMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    normalMap: textures.leaf.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.46,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  ownedGeometries.push(frondGeo);
  ownedMaterials.push(frondMat);

  const fernClusters = [];
  const fernSpots = [
    // Lush corner clusters (positioned well clear of playable grid)
    [-11.8, -11.7, 1.15],
    [-13.4, -12.6, 1.32],
    [-12.8, -9.2, 0.92],
    [-9.4, -12.4, 0.96],
    [11.9, -11.6, 1.18],
    [13.5, -12.5, 1.28],
    [12.7, -8.8, 0.90],
    [9.2, -12.5, 0.95],
    [-11.7, 11.9, 1.14],
    [-13.3, 12.8, 1.30],
    [-12.5, 8.9, 0.94],
    [-9.1, 12.4, 0.92],
    [11.8, 11.8, 1.16],
    [13.4, 12.6, 1.34],
    [12.6, 8.6, 0.92],
    [9.4, 12.6, 0.98],
    // Mid-perimeter accent ferns
    [-12.3, -5.2, 0.88],
    [-12.8, 1.4, 1.05],
    [-12.2, 5.8, 0.86],
    [12.4, -1.6, 1.04],
    [12.7, 6.2, 0.90],
    [12.2, -6.4, 0.85],
    [-5.8, -12.5, 0.95],
    [1.6, -12.8, 1.02],
    [-1.8, 12.7, 0.98],
    [6.1, 12.4, 0.90],
  ];

  for (let i = 0; i < fernSpots.length; i++) {
    const [fx, fz, scale] = fernSpots[i];
    const cluster = new THREE.Group();
    cluster.position.set(fx, sampleEarthY(fx, fz) + 0.02, fz);

    // Angle fronds primarily radiating outward/around so nothing obstructs the grid view
    const outwardAngle = Math.atan2(fx, fz);
    const frondCount = 7 + (i % 4);
    for (let f = 0; f < frondCount; f++) {
      const frond = new THREE.Mesh(frondGeo, frondMat);
      const spread = (f / frondCount) * Math.PI * 2 + (rng() - 0.5) * 0.28;
      // Gently bias fronds pointing inward to be slightly shorter & steeper so they stay outside the wall
      const inwardDot = Math.cos(spread - outwardAngle);
      const fScale = scale * (0.72 + rng() * 0.36) * (inwardDot < -0.35 ? 0.72 : 1.0);
      const pitch = -0.18 - rng() * 0.24 - (inwardDot < -0.35 ? 0.22 : 0);

      frond.rotation.set(pitch, spread, (rng() - 0.5) * 0.14);
      frond.scale.set(fScale, fScale, fScale);
      frond.castShadow = true;
      frond.receiveShadow = true;
      cluster.add(frond);
    }

    group.add(cluster);
    fernClusters.push({
      object: cluster,
      phase: rng() * Math.PI * 2,
      speed: 0.95 + rng() * 0.55,
      amp: 0.028 + rng() * 0.018,
    });
  }

  // 4e. Fine Swaying Botanical Grass Blades (InstancedMesh + GPU Wind Shader)
  const grassBladeGeo = createGrassBladeGeometry();
  const grassUniforms = { uTime: { value: 0 } };
  const grassMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = grassUniforms.uTime;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
      uniform float uTime;`
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float bladeBend = clamp(position.y / 0.52, 0.0, 1.0);
      float windPhase = uTime * 1.65;
      #ifdef USE_INSTANCING
        windPhase += instanceMatrix[3].x * 0.42 + instanceMatrix[3].z * 0.36;
      #endif
      float sway = sin(windPhase) * 0.085 + sin(windPhase * 2.1 + 1.3) * 0.028;
      transformed.x += sway * bladeBend * bladeBend;
      transformed.z += cos(windPhase * 0.85) * 0.045 * bladeBend * bladeBend;`
    );
  };
  ownedGeometries.push(grassBladeGeo);
  ownedMaterials.push(grassMat);

  const grassCount = 860;
  const grassInst = new THREE.InstancedMesh(grassBladeGeo, grassMat, grassCount);
  grassInst.receiveShadow = true;
  grassInst.castShadow = false;

  // Create ~72 grass tufts along the outer wall seams, boulders, and corners
  const tuftCenters = [];
  for (let t = 0; t < 72; t++) {
    const side = t % 4;
    const along = (rng() - 0.5) * 24.5;
    const out = halfBoard + 1.02 + rng() * 4.4;
    let tx, tz;
    if (side === 0) { tx = along; tz = -out; }
    else if (side === 1) { tx = along; tz = out; }
    else if (side === 2) { tx = -out; tz = along; }
    else { tx = out; tz = along; }
    tuftCenters.push([tx, tz]);
  }

  for (let i = 0; i < grassCount; i++) {
    const tuft = tuftCenters[i % tuftCenters.length];
    const angle = rng() * Math.PI * 2;
    const dist = rng() * 0.58;
    const gx = tuft[0] + Math.cos(angle) * dist;
    const gz = tuft[1] + Math.sin(angle) * dist;

    // Ensure grass never encroaches onto the stone retaining wall interior
    if (Math.max(Math.abs(gx), Math.abs(gz)) < halfBoard + 0.94) {
      dummy.scale.set(0, 0, 0);
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);
      continue;
    }

    const gy = sampleEarthY(gx, gz) - 0.02;
    const hScale = 0.65 + rng() * 0.95;
    const wScale = 0.75 + rng() * 0.65;

    dummy.position.set(gx, gy, gz);
    dummy.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
    dummy.scale.set(wScale, hScale, wScale);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);

    const lush = 0.78 + rng() * 0.42;
    tintColor.setRGB(0.92 * lush, 1.04 * lush, 0.84 * lush);
    grassInst.setColorAt(i, tintColor);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  group.add(grassInst);

  // -------------------------------------------------------------------------
  // 5. Target / Eat Stone Highlight Glow Pool
  // -------------------------------------------------------------------------
  const glowTex = createHighlightGlowTexture();
  ownedTextures.push(glowTex);

  const highlightGeo = new THREE.PlaneGeometry(CELL_SIZE * 0.96, CELL_SIZE * 0.96);
  highlightGeo.rotateX(-Math.PI / 2);
  ownedGeometries.push(highlightGeo);

  const highlightSlots = [];
  const slotCount = 6;
  for (let i = 0; i < slotCount; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xb8ffaa,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(highlightGeo, mat);
    mesh.visible = false;
    mesh.position.y = 0.016;
    group.add(mesh);
    ownedMaterials.push(mat);

    highlightSlots.push({
      mesh,
      material: mat,
      gx: -1,
      gz: -1,
      intensity: 0,
      age: 0,
      duration: 0.75,
    });
  }

  let nextSlotCursor = 0;
  let lastTimeSec = 0;

  function highlightCell(gx, gz, intensity = 1.0) {
    if (gx < 0 || gx >= GRID_SIZE || gz < 0 || gz >= GRID_SIZE) return;

    // Reuse existing active slot for the same cell if present
    let slot = highlightSlots.find((s) => s.intensity > 0 && s.gx === gx && s.gz === gz);

    if (intensity <= 0) {
      if (slot) {
        slot.intensity = 0;
        slot.mesh.visible = false;
      }
      return;
    }

    if (!slot) {
      slot = highlightSlots[nextSlotCursor];
      nextSlotCursor = (nextSlotCursor + 1) % slotCount;
    }

    const world = gridToWorld(gx, gz);
    slot.gx = gx;
    slot.gz = gz;
    slot.intensity = Math.min(1.5, Math.max(0.05, intensity));
    slot.age = 0;
    slot.mesh.position.set(world.x, 0.016, world.z);
    slot.mesh.scale.set(0.88, 1, 0.88);
    slot.mesh.visible = true;
    slot.material.opacity = Math.min(0.85, slot.intensity * 0.75);
  }

  // -------------------------------------------------------------------------
  // Per-frame Gentle Wind & Highlight Decay Animation
  // -------------------------------------------------------------------------
  function update(timeSec) {
    const dt = lastTimeSec === 0 ? 0.016 : Math.min(0.05, Math.max(0, timeSec - lastTimeSec));
    lastTimeSec = timeSec;

    // Update GPU wind uniform for swaying grass blades
    grassUniforms.uTime.value = timeSec;

    // Gentle organic breeze sway for 3D fern clusters
    for (let i = 0; i < fernClusters.length; i++) {
      const f = fernClusters[i];
      const wave = Math.sin(timeSec * f.speed + f.phase);
      const wave2 = Math.cos(timeSec * f.speed * 0.73 + f.phase * 1.4);
      f.object.rotation.z = wave * f.amp;
      f.object.rotation.x = wave2 * f.amp * 0.72;
    }

    // Smoothly expand & fade active cell highlight glows
    for (let i = 0; i < highlightSlots.length; i++) {
      const slot = highlightSlots[i];
      if (slot.intensity <= 0) continue;

      slot.age += dt;
      const progress = slot.age / slot.duration;
      if (progress >= 1) {
        slot.intensity = 0;
        slot.mesh.visible = false;
        continue;
      }

      const easeOut = 1 - Math.pow(1 - progress, 3);
      const fade = Math.pow(1 - progress, 1.65);
      const scale = 0.88 + easeOut * 0.34;
      slot.mesh.scale.set(scale, 1, scale);
      slot.material.opacity = Math.min(0.85, slot.intensity * 0.78 * fade);
    }
  }

  function dispose() {
    scene.remove(group);
    for (const geo of ownedGeometries) geo.dispose();
    for (const mat of ownedMaterials) mat.dispose();
    for (const tex of ownedTextures) tex.dispose();
  }

  return {
    group,
    update,
    highlightCell,
    dispose,
  };
}

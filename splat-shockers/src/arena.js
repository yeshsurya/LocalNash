import * as THREE from 'three';

function createTileTexture(c1, c2, size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = c1;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = c2;
  ctx.fillRect(0, 0, size / 2, size / 2);
  ctx.fillRect(size / 2, size / 2, size / 2, size / 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.08)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCrateTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c48d52';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#8b5c2c';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 118, 118);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(10, 10);
  ctx.lineTo(118, 118);
  ctx.moveTo(118, 10);
  ctx.lineTo(10, 118);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildGreenhouseArena(scene) {
  const HALF = 30;
  const solidBoxes = []; // { minX, maxX, minY, maxY, minZ, maxZ }
  const ramps = [];      // { minX, maxX, minZ, maxZ, yStart, yEnd, axis: 'x'|'z', dir: 1|-1 }
  const jumpPads = [];   // { x, y, z, radius, boost, ring }
  const rayMeshes = [];  // Static meshes for bullet raycasts
  const splatDecals = [];

  // Bright, cheerful sunlit sky + soft garden mist
  scene.background = new THREE.Color(0x9bd3f5);
  scene.fog = new THREE.Fog(0xa8dbf7, 45, 125);

  const hemi = new THREE.HemisphereLight(0xf6fbff, 0x6b8e4e, 1.05);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff4d6, 1.65);
  sun.position.set(28, 46, 22);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.left = -38;
  sun.shadow.camera.right = 38;
  sun.shadow.camera.top = 38;
  sun.shadow.camera.bottom = -38;
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 110;
  sun.shadow.bias = -0.0006;
  scene.add(sun);

  // Materials
  const floorTex = createTileTexture('#d8cbb6', '#cfc0a7', 128);
  floorTex.repeat.set(18, 18);
  const matFloor = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85 });

  const crateTex = createCrateTexture();
  const matCrate = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.78 });
  const matWood = new THREE.MeshStandardMaterial({ color: 0x8b623f, roughness: 0.82 });
  const matTerracotta = new THREE.MeshStandardMaterial({ color: 0xc26a48, roughness: 0.84 });
  const matStone = new THREE.MeshStandardMaterial({ color: 0x9aa4a0, roughness: 0.88 });
  const matDirt = new THREE.MeshStandardMaterial({ color: 0x5c412d, roughness: 0.95 });
  const matLeaf = new THREE.MeshStandardMaterial({ color: 0x3b8c42, roughness: 0.75 });
  const matFrame = new THREE.MeshStandardMaterial({ color: 0x3e5245, roughness: 0.5, metalness: 0.4 });
  const matGlass = new THREE.MeshStandardMaterial({
    color: 0xdff5ff,
    transparent: true,
    opacity: 0.24,
    roughness: 0.15,
    metalness: 0.2,
  });

  // Main Floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), matFloor);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  rayMeshes.push(floor);

  const addBox = (x, y, z, w, h, d, mat, registerCollider = true) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    rayMeshes.push(mesh);
    if (registerCollider) {
      solidBoxes.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y,
        maxY: y + h,
        minZ: z - d / 2,
        maxZ: z + d / 2,
      });
    }
    return mesh;
  };

  // Visual sloped wedge + smooth mathematical ramp collider
  const addRamp = (cx, cz, width, length, yLow, yHigh, axis, dir) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(length, 0);
    shape.lineTo(length, yHigh - yLow);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
    geo.translate(-length / 2, 0, -width / 2);

    const mesh = new THREE.Mesh(geo, matWood);
    mesh.position.set(cx, yLow, cz);
    if (axis === 'x') {
      mesh.rotation.y = dir > 0 ? 0 : Math.PI;
    } else {
      mesh.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    rayMeshes.push(mesh);

    const halfX = axis === 'x' ? length / 2 : width / 2;
    const halfZ = axis === 'z' ? length / 2 : width / 2;
    ramps.push({
      minX: cx - halfX,
      maxX: cx + halfX,
      minZ: cz - halfZ,
      maxZ: cz + halfZ,
      yLow,
      yHigh,
      axis,
      dir,
    });
  };

  // 1. Perimeter Greenhouse Walls (Stone base + Glass panels + Steel Arches)
  const wallH = 12;
  addBox(0, 0, -HALF - 0.5, HALF * 2 + 2, 2.2, 1, matStone, false);
  addBox(0, 0, HALF + 0.5, HALF * 2 + 2, 2.2, 1, matStone, false);
  addBox(-HALF - 0.5, 0, 0, 1, 2.2, HALF * 2 + 2, matStone, false);
  addBox(HALF + 0.5, 0, 0, 1, 2.2, HALF * 2 + 2, matStone, false);

  // Translucent greenhouse glass upper walls
  const addGlassWall = (x, z, w, d) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, wallH - 2.2, d), matGlass);
    m.position.set(x, 2.2 + (wallH - 2.2) / 2, z);
    scene.add(m);
  };
  addGlassWall(0, -HALF - 0.4, HALF * 2, 0.25);
  addGlassWall(0, HALF + 0.4, HALF * 2, 0.25);
  addGlassWall(-HALF - 0.4, 0, 0.25, HALF * 2);
  addGlassWall(HALF + 0.4, 0, 0.25, HALF * 2);

  // Greenhouse steel beams & overhead skylight ribs
  for (let i = -HALF; i <= HALF; i += 10) {
    // Pillars along perimeter
    [
      [i, -HALF],
      [i, HALF],
      [-HALF, i],
      [HALF, i],
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.55, wallH, 0.55), matFrame);
      p.position.set(px, wallH / 2, pz);
      scene.add(p);
    });
    // Overhead greenhouse truss ribs
    const beam = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.45, 0.45), matFrame);
    beam.position.set(0, wallH, i);
    scene.add(beam);
  }

  // 2. Center Raised Planter Terrace ("The Coop / Greenhouse Heart")
  addBox(0, 0, 0, 10, 1.8, 10, matStone);
  addRamp(-7.5, 0, 4.2, 5.0, 0, 1.8, 'x', 1);  // West ramp up to center
  addRamp(7.5, 0, 4.2, 5.0, 0, 1.8, 'x', -1);  // East ramp up to center

  // Central planter pot + lush bush on terrace (provides 360° center peek cover)
  addBox(0, 1.8, 0, 3.2, 1.35, 3.2, matTerracotta);
  const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75, 1), matLeaf);
  bush.position.set(0, 4.25, 0);
  bush.castShadow = true;
  scene.add(bush);

  // 3. Elevated North & South Wooden Catwalks (height 3.6m) with Ramps & Cover
  addBox(0, 0, -18, 22, 3.6, 5.0, matWood);
  addBox(0, 0, 18, 22, 3.6, 5.0, matWood);

  // Ramps leading up to North & South catwalks
  addRamp(-15.0, -18, 4.0, 8.0, 0, 3.6, 'x', 1);
  addRamp(15.0, 18, 4.0, 8.0, 0, 3.6, 'x', -1);

  // Waist-high planter boxes on top of catwalks for sniping cover
  addBox(-5.5, 3.6, -16.2, 3.6, 1.15, 0.9, matTerracotta);
  addBox(5.5, 3.6, -16.2, 3.6, 1.15, 0.9, matTerracotta);
  addBox(-5.5, 3.6, 16.2, 3.6, 1.15, 0.9, matTerracotta);
  addBox(5.5, 3.6, 16.2, 3.6, 1.15, 0.9, matTerracotta);

  // 4. Symmetrical Produce Crate Cover & Garden Planter Beds
  const crates = [
    [-19, 0, -8, 3.2, 2.4, 3.2],
    [-22.2, 0, -8, 2.4, 1.4, 2.4],
    [19, 0, 8, 3.2, 2.4, 3.2],
    [22.2, 0, 8, 2.4, 1.4, 2.4],
    [-19, 0, 8, 3.0, 2.2, 3.0],
    [19, 0, -8, 3.0, 2.2, 3.0],
    [-9, 0, -9, 2.4, 1.6, 2.4],
    [9, 0, -9, 2.4, 1.6, 2.4],
    [-9, 0, 9, 2.4, 1.6, 2.4],
    [9, 0, 9, 2.4, 1.6, 2.4],
    [-22, 0, -23, 3.6, 2.6, 3.6],
    [22, 0, 23, 3.6, 2.6, 3.6],
    [22, 0, -23, 3.6, 2.6, 3.6],
    [-22, 0, 23, 3.6, 2.6, 3.6],
  ];
  crates.forEach(([x, y, z, w, h, d]) => addBox(x, y, z, w, h, d, matCrate));

  // Decorative herb planter beds along East/West flanks
  [-26.5, 26.5].forEach((px) => {
    [-12, 0, 12].forEach((pz) => {
      addBox(px, 0, pz, 2.6, 1.2, 6.2, matTerracotta);
      const soil = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.15, 5.8), matDirt);
      soil.position.set(px, 1.22, pz);
      scene.add(soil);
      for (let b = -2; b <= 2; b += 2) {
        const plant = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 6), matLeaf);
        plant.position.set(px, 1.75, pz + b);
        plant.castShadow = true;
        scene.add(plant);
      }
    });
  });

  // 5. Glowing Jump Pads (launch tomatoes onto catwalks / midair trickshots!)
  const padCoords = [
    [13.5, 0, -11.5],
    [-13.5, 0, 11.5],
  ];
  padCoords.forEach(([jx, jy, jz]) => {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.75, 0.25, 16),
      new THREE.MeshStandardMaterial({ color: 0x2a352f, metalness: 0.5, roughness: 0.4 })
    );
    base.position.set(jx, jy + 0.125, jz);
    scene.add(base);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.2, 0.14, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0x4bff85 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(jx, jy + 0.32, jz);
    scene.add(ring);

    jumpPads.push({ x: jx, y: jy, z: jz, radius: 1.55, boost: 14.8, ring });
  });

  // Spawn points (all placed in clear open lanes facing the arena!)
  const spawnPoints = [
    { x: -12, y: 0.1, z: 25, team: 'red' },
    { x: 0, y: 3.7, z: 18, team: 'red' },
    { x: 12, y: 0.1, z: 25, team: 'red' },
    { x: -14, y: 0.1, z: 16, team: 'red' },
    { x: 12, y: 0.1, z: -25, team: 'green' },
    { x: 0, y: 3.7, z: -18, team: 'green' },
    { x: -12, y: 0.1, z: -25, team: 'green' },
    { x: 14, y: 0.1, z: -16, team: 'green' },
    { x: -18, y: 0.1, z: 0, team: 'any' },
    { x: 18, y: 0.1, z: 0, team: 'any' },
  ];

  // Physics collision & ramp solver for players and tomato bots
  function resolveMovement(pos, vel, radius, height, dt) {
    const GRAV = 27;
    vel.y -= GRAV * dt;

    // 1. Horizontal move X
    pos.x += vel.x * dt;
    pos.x = THREE.MathUtils.clamp(pos.x, -HALF + radius + 0.2, HALF - radius - 0.2);
    for (const b of solidBoxes) {
      if (pos.y + 0.65 < b.maxY && pos.y + height > b.minY) {
        if (pos.z + radius > b.minZ && pos.z - radius < b.maxZ) {
          if (pos.x + radius > b.minX && pos.x - radius < b.maxX) {
            const overlapL = pos.x + radius - b.minX;
            const overlapR = b.maxX - (pos.x - radius);
            if (overlapL < overlapR) pos.x = b.minX - radius;
            else pos.x = b.maxX + radius;
            vel.x = 0;
          }
        }
      }
    }

    // 2. Horizontal move Z
    pos.z += vel.z * dt;
    pos.z = THREE.MathUtils.clamp(pos.z, -HALF + radius + 0.2, HALF - radius - 0.2);
    for (const b of solidBoxes) {
      if (pos.y + 0.65 < b.maxY && pos.y + height > b.minY) {
        if (pos.x + radius > b.minX && pos.x - radius < b.maxX) {
          if (pos.z + radius > b.minZ && pos.z - radius < b.maxZ) {
            const overlapF = pos.z + radius - b.minZ;
            const overlapB = b.maxZ - (pos.z - radius);
            if (overlapF < overlapB) pos.z = b.minZ - radius;
            else pos.z = b.maxZ + radius;
            vel.z = 0;
          }
        }
      }
    }

    // 3. Determine ground floor height (floor + boxes + smooth ramps)
    let groundY = 0;
    for (const b of solidBoxes) {
      if (
        pos.x + radius * 0.85 > b.minX &&
        pos.x - radius * 0.85 < b.maxX &&
        pos.z + radius * 0.85 > b.minZ &&
        pos.z - radius * 0.85 < b.maxZ
      ) {
        if (pos.y + 0.72 >= b.maxY) {
          groundY = Math.max(groundY, b.maxY);
        }
      }
    }

    for (const r of ramps) {
      if (pos.x >= r.minX && pos.x <= r.maxX && pos.z >= r.minZ && pos.z <= r.maxZ) {
        const t =
          r.axis === 'x'
            ? (pos.x - r.minX) / (r.maxX - r.minX)
            : (pos.z - r.minZ) / (r.maxZ - r.minZ);
        const factor = r.dir > 0 ? t : 1 - t;
        const rampY = r.yLow + factor * (r.yHigh - r.yLow);
        if (pos.y + 0.9 >= rampY) {
          groundY = Math.max(groundY, rampY);
        }
      }
    }

    // 4. Vertical integration & landing
    pos.y += vel.y * dt;
    let grounded = false;
    if (pos.y <= groundY) {
      pos.y = groundY;
      vel.y = 0;
      grounded = true;
    }

    // 5. Jump pad check
    let hitJumpPad = false;
    for (const jp of jumpPads) {
      const distSq = (pos.x - jp.x) ** 2 + (pos.z - jp.z) ** 2;
      if (distSq < jp.radius * jp.radius && Math.abs(pos.y - jp.y) < 0.7) {
        vel.y = jp.boost;
        grounded = false;
        hitJumpPad = true;
      }
    }

    return { grounded, hitJumpPad };
  }

  // Ketchup / Juice Floor Splatter Decals (pooled up to 36)
  const decalGeo = new THREE.CircleGeometry(1.15, 12);
  decalGeo.rotateX(-Math.PI / 2);

  function spawnSplatDecal(point, colorHex = 0xd6241c) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(decalGeo, mat);
    mesh.position.set(point.x, Math.max(0.03, point.y + 0.03), point.z);
    mesh.scale.set(0.8 + Math.random() * 0.75, 1, 0.8 + Math.random() * 0.75);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    scene.add(mesh);
    splatDecals.push(mesh);

    if (splatDecals.length > 36) {
      const old = splatDecals.shift();
      scene.remove(old);
      old.material.dispose();
    }
  }

  function updateArena(elapsed) {
    jumpPads.forEach((jp, idx) => {
      jp.ring.position.y = jp.y + 0.34 + Math.sin(elapsed * 4.5 + idx) * 0.12;
    });
  }

  return {
    HALF,
    solidBoxes,
    rayMeshes,
    spawnPoints,
    resolveMovement,
    spawnSplatDecal,
    updateArena,
  };
}

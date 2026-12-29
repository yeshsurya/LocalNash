import * as THREE from 'three';

// Deterministic smooth terrain heightmap for Iron Ridge Valley
export function getTerrainHeight(x, z) {
  // Base rolling micro-undulation
  const undulation =
    Math.sin(x * 0.018) * Math.cos(z * 0.016) * 2.2 +
    Math.sin(x * 0.045 + z * 0.032) * 0.8;

  // Flat tactical valley basin around the outpost (x in [-115, 115], z in [-225, 35])
  const valleyMaskX = smoothstep(75, 165, Math.abs(x));
  const northWall = smoothstep(-215, -340, z);

  // Sniper Ridge to the south (steep cliff face from z = 95 up to crest at z = 152)
  const ridgeRamp = smoothstep(90, 152, z);
  const ridgeHeight = ridgeRamp * 42.0;

  // Flanking mountain walls on East/West and far North
  const mountainSide =
    valleyMaskX * (42 + Math.sin(z * 0.025) * 14 + Math.cos(x * 0.03) * 10);
  const mountainBack =
    northWall * (68 + Math.sin(x * 0.022) * 22 + Math.cos(x * 0.05) * 9);

  // Flatten the central outpost yard so buildings & patrol paths sit cleanly
  const outpostFlat =
    1 -
    (1 - smoothstep(55, 115, Math.abs(x))) *
      (1 - smoothstep(95, 130, Math.abs(z + 105)));

  // Flatten player sniper perch shelf at x in [-42, 42], z in [150, 194]
  const perchFlat =
    1 -
    (1 - smoothstep(32, 52, Math.abs(x))) *
      (1 - smoothstep(18, 28, Math.abs(z - 170)));

  const rawUndulation = undulation * Math.min(outpostFlat, perchFlat);

  return Math.max(0, ridgeHeight + mountainSide + mountainBack + rawUndulation);
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Create a crisp procedural canvas texture for concrete/terrain detail
function createNoiseTexture(baseHex, grain = 24, size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * grain;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildWorld(scene) {
  const colliders = [];
  const barrels = [];
  const windFlags = [];
  const animatedProps = [];

  // 1. Sky Dome & Atmospheric Lighting (Golden-hour Alpine Valley)
  scene.fog = new THREE.FogExp2(0x7c8f99, 0.00145);

  const skyGeo = new THREE.SphereGeometry(950, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x284363) },
      horizonColor: { value: new THREE.Color(0xc59a7a) },
      bottomColor: { value: new THREE.Color(0x5d6e73) },
      sunDir: { value: new THREE.Vector3(-0.65, 0.28, -0.7).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      uniform vec3 sunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = dir.y;
        vec3 col = h >= 0.0
          ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.52))
          : mix(horizonColor, bottomColor, clamp(-h * 3.0, 0.0, 1.0));
        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += vec3(1.0, 0.82, 0.55) * pow(sunAmt, 24.0) * 0.45;
        col += vec3(1.0, 0.95, 0.85) * pow(sunAmt, 380.0) * 1.4;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  const hemiLight = new THREE.HemisphereLight(0xa9c8e8, 0x454e3c, 0.78);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffe1b8, 2.05);
  sunLight.position.set(-190, 145, -150);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 680;
  const d = 240;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  // Subtle rim fill light so soldiers remain crisp through 16x scope
  const fillLight = new THREE.DirectionalLight(0x88b2d6, 0.42);
  fillLight.position.set(140, 80, 180);
  scene.add(fillLight);

  // 2. Terrain Mesh with Vertex Color Blending (grass, dirt, alpine rock, snow peaks)
  const terrainSize = 860;
  const segs = 160;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cGrass = new THREE.Color(0x4c5d41);
  const cDirt = new THREE.Color(0x6c6351);
  const cRock = new THREE.Color(0x5a5f63);
  const cSnow = new THREE.Color(0xcbd5dc);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    // Outpost dirt yard tint
    const inYard =
      Math.abs(x) < 75 && z > -205 && z < -15
        ? 1 - Math.max(Math.abs(x) / 75, Math.abs(z + 110) / 100)
        : 0;

    if (y > 62) {
      tmpColor.copy(cRock).lerp(cSnow, smoothstep(62, 85, y));
    } else if (y > 26) {
      tmpColor.copy(cGrass).lerp(cRock, smoothstep(26, 56, y) * 0.72);
    } else {
      tmpColor.copy(cGrass).lerp(cDirt, Math.min(0.82, inYard * 1.2 + Math.random() * 0.08));
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainTex = createNoiseTexture('#ffffff', 28, 128);
  terrainTex.repeat.set(36, 36);
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: terrainTex,
    roughness: 0.94,
    metalness: 0.02,
  });

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.userData = { surface: 'terrain' };
  scene.add(terrainMesh);
  colliders.push(terrainMesh);

  // Shared materials for outpost structures
  const concreteTex = createNoiseTexture('#868984', 26, 128);
  concreteTex.repeat.set(2, 2);
  const matConcrete = new THREE.MeshStandardMaterial({
    map: concreteTex,
    roughness: 0.88,
    metalness: 0.05,
  });
  const matDarkMetal = new THREE.MeshStandardMaterial({
    color: 0x363e42,
    roughness: 0.55,
    metalness: 0.6,
  });
  const matWood = new THREE.MeshStandardMaterial({
    color: 0x6b533b,
    roughness: 0.85,
  });
  const matOlive = new THREE.MeshStandardMaterial({
    color: 0x4b5641,
    roughness: 0.78,
  });
  const matSandbag = new THREE.MeshStandardMaterial({
    color: 0x9b8e72,
    roughness: 0.92,
  });
  const matRoof = new THREE.MeshStandardMaterial({
    color: 0x444c50,
    roughness: 0.7,
    metalness: 0.3,
  });
  const matGlowWindow = new THREE.MeshStandardMaterial({
    color: 0xffd28a,
    emissive: 0xffa73b,
    emissiveIntensity: 0.9,
  });

  const addStaticBox = (w, h, d, x, y, z, mat, rotY = 0, surface = 'concrete') => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { surface };
    scene.add(mesh);
    colliders.push(mesh);
    return mesh;
  };

  // 3. Sniper Ridge Cover (low flanking sandbag nest at cliff crest — unobstructed crouch sightline!)
  const ridgeY = getTerrainHeight(0, 153);
  addStaticBox(3.6, 0.58, 0.65, 0, ridgeY + 0.25, 151.6, matSandbag, 0, 'dirt');
  addStaticBox(2.4, 0.78, 0.65, -3.4, ridgeY + 0.35, 152.5, matSandbag, 0.35, 'dirt');
  addStaticBox(2.4, 0.78, 0.65, 3.4, ridgeY + 0.35, 152.5, matSandbag, -0.35, 'dirt');

  // 4. Outpost Buildings & Landmarks
  // Command HQ (Center-North, ~320m from ridge)
  const buildBuilding = (cx, cz, w, h, d, rotY = 0, hasRadar = false) => {
    const gy = getTerrainHeight(cx, cz);
    const group = new THREE.Group();
    group.position.set(cx, gy, cz);
    group.rotation.y = rotY;

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matConcrete);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData = { surface: 'concrete' };
    group.add(body);
    colliders.push(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.55, d + 0.7), matRoof);
    roof.position.y = h + 0.27;
    roof.castShadow = true;
    roof.receiveShadow = true;
    roof.userData = { surface: 'metal' };
    group.add(roof);
    colliders.push(roof);

    // Glowing tactical window strip facing the sniper ridge (+Z)
    const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 0.85, 0.15), matGlowWindow);
    win.position.set(0, h * 0.62, d / 2 + 0.02);
    group.add(win);

    // Roof parapet trim
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.4, d + 0.3), matDarkMetal);
    trim.position.y = h + 0.7;
    group.add(trim);

    if (hasRadar) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 4.2, 8), matDarkMetal);
      mast.position.set(3.5, h + 2.4, -1.5);
      group.add(mast);

      const radarPivot = new THREE.Group();
      radarPivot.position.set(3.5, h + 4.4, -1.5);
      const dish = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.3, 0.28), matRoof);
      dish.castShadow = true;
      radarPivot.add(dish);
      group.add(radarPivot);
      animatedProps.push((dt) => {
        radarPivot.rotation.y += dt * 0.75;
      });
    }

    scene.add(group);
  };

  buildBuilding(0, -142, 18, 7.2, 12, 0, true);       // Command HQ (~320m)
  buildBuilding(-44, -108, 15, 5.4, 9, 0.15, false); // West Barracks (~290m)
  buildBuilding(44, -84, 14, 5.2, 8.5, -0.2, false); // East Supply Depot (~265m)
  buildBuilding(-14, -196, 16, 6.0, 10, 0.05, false);// North Motor Pool (~375m)
  buildBuilding(58, -168, 12, 4.8, 8, -0.35, false); // NE Comms Shed (~350m)

  // Guard Watchtowers (Elevated enemy sniper / lookout nests)
  const buildWatchtower = (tx, tz) => {
    const gy = getTerrainHeight(tx, tz);
    const group = new THREE.Group();
    group.position.set(tx, gy, tz);

    const towerH = 9.0;
    const legOffsets = [
      [-1.8, -1.8],
      [1.8, -1.8],
      [-1.8, 1.8],
      [1.8, 1.8],
    ];
    legOffsets.forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.35, towerH + 3.2, 0.35), matWood);
      leg.position.set(lx, (towerH + 3.2) / 2, lz);
      leg.castShadow = true;
      group.add(leg);
    });

    // Platform floor
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.4, 4.4), matWood);
    deck.position.y = towerH;
    deck.castShadow = true;
    deck.receiveShadow = true;
    deck.userData = { surface: 'wood' };
    group.add(deck);
    colliders.push(deck);

    // Waist-high protective railings (leaves upper torso & head exposed!)
    const railH = 1.05;
    const rails = [
      [4.4, railH, 0.2, 0, towerH + railH / 2 + 0.2, 2.1],
      [4.4, railH, 0.2, 0, towerH + railH / 2 + 0.2, -2.1],
      [0.2, railH, 4.2, -2.1, towerH + railH / 2 + 0.2, 0],
      [0.2, railH, 4.2, 2.1, towerH + railH / 2 + 0.2, 0],
    ];
    rails.forEach(([w, h, d, rx, ry, rz]) => {
      const r = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matOlive);
      r.position.set(rx, ry, rz);
      r.castShadow = true;
      r.userData = { surface: 'metal' };
      group.add(r);
      colliders.push(r);
    });

    // Canopy roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.35, 5.0), matRoof);
    roof.position.y = towerH + 3.2;
    roof.castShadow = true;
    roof.userData = { surface: 'metal' };
    group.add(roof);
    colliders.push(roof);

    // Red aviation/beacon warning light on roof
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff3b3b })
    );
    beacon.position.y = towerH + 3.6;
    group.add(beacon);

    scene.add(group);
    return { x: tx, y: gy + towerH + 0.2, z: tz };
  };

  const towerPositions = [
    buildWatchtower(-46, -40),  // SW Tower (~220m)
    buildWatchtower(52, -124),  // East Tower (~308m)
  ];

  // Perimeter Hesco walls, sandbag bunkers, supply crates & parked military trucks
  const barriers = [
    [-26, -32, 10, 2.2, 1.4, 0.1],
    [-8, -28, 12, 2.2, 1.4, 0],
    [16, -30, 12, 2.2, 1.4, -0.08],
    [34, -44, 10, 2.2, 1.4, -0.3],
    [-12, -92, 8, 1.5, 1.2, 0.2],
    [18, -112, 9, 1.5, 1.2, -0.15],
    [-24, -158, 9, 1.6, 1.2, 0.1],
    [22, -172, 10, 1.6, 1.2, -0.12],
  ];
  barriers.forEach(([bx, bz, w, h, d, ry]) => {
    const gy = getTerrainHeight(bx, bz);
    addStaticBox(w, h, d, bx, gy + h / 2, bz, matSandbag, ry, 'concrete');
  });

  // Armored Military Trucks (visual landmarks + cover)
  const buildTruck = (tx, tz, rotY) => {
    const gy = getTerrainHeight(tx, tz);
    const g = new THREE.Group();
    g.position.set(tx, gy, tz);
    g.rotation.y = rotY;

    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.0, 5.2), matOlive);
    bed.position.set(0, 1.85, -0.9);
    bed.castShadow = true;
    bed.userData = { surface: 'metal' };
    g.add(bed);
    colliders.push(bed);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.7, 2.1), matOlive);
    cab.position.set(0, 1.65, 2.6);
    cab.castShadow = true;
    cab.userData = { surface: 'metal' };
    g.add(cab);
    colliders.push(cab);

    const wheelGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.45, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1b1d1e, roughness: 0.9 });
    [
      [-1.35, 0.58, 2.4],
      [1.35, 0.58, 2.4],
      [-1.35, 0.58, -1.9],
      [1.35, 0.58, -1.9],
    ].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, wy, wz);
      g.add(w);
    });

    scene.add(g);
  };

  buildTruck(-16, -65, 0.45);
  buildTruck(26, -148, -0.65);
  buildTruck(-34, -182, 1.2);

  // Supply crates clusters
  const crateSpots = [
    [-28, -94],
    [28, -76],
    [12, -134],
    [-4, -172],
    [42, -158],
  ];
  crateSpots.forEach(([cx, cz]) => {
    const gy = getTerrainHeight(cx, cz);
    addStaticBox(2.2, 1.8, 2.2, cx, gy + 0.9, cz, matWood, 0.25, 'wood');
    addStaticBox(1.5, 1.3, 1.5, cx + 1.9, gy + 0.65, cz + 0.5, matOlive, -0.3, 'wood');
  });

  // 5. Destructible Explosive Red Fuel Barrels (tactical chain kills!)
  const matBarrel = new THREE.MeshStandardMaterial({
    color: 0xc92c25,
    roughness: 0.45,
    metalness: 0.35,
  });
  const matBarrelBand = new THREE.MeshStandardMaterial({
    color: 0xf2c94c,
    roughness: 0.5,
  });

  const barrelCoords = [
    [-19, -58],  // Near truck & front patrol
    [25, -79],   // Near East Supply Depot
    [-12, -136], // Command HQ courtyard
    [14, -168],  // North motor pool patrol
  ];

  barrelCoords.forEach(([bx, bz], idx) => {
    const gy = getTerrainHeight(bx, bz);
    const group = new THREE.Group();
    group.position.set(bx, gy + 0.72, bz);

    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.44, 12), matBarrel);
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    group.add(cyl);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.22, 12), matBarrelBand);
    group.add(band);

    scene.add(group);

    const barrelObj = {
      id: `barrel-${idx}`,
      mesh: cyl,
      group,
      position: new THREE.Vector3(bx, gy + 0.72, bz),
      exploded: false,
      blastRadius: 15,
    };
    cyl.userData = { type: 'barrel', barrel: barrelObj, surface: 'metal' };
    barrels.push(barrelObj);
  });

  // 6. Animated Wind Flags (visual wind direction & strength indicators!)
  const buildWindFlag = (fx, fz, scale = 1) => {
    const gy = getTerrainHeight(fx, fz);
    const poleH = 6.5 * scale;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * scale, 0.11 * scale, poleH, 8),
      matDarkMetal
    );
    pole.position.set(fx, gy + poleH / 2, fz);
    pole.castShadow = true;
    scene.add(pole);

    const pivot = new THREE.Group();
    pivot.position.set(fx, gy + poleH - 0.55 * scale, fz);

    // Segmented cloth flag pointing along +X in local space
    const flagGeo = new THREE.PlaneGeometry(2.6 * scale, 1.05 * scale, 8, 2);
    flagGeo.translate(1.3 * scale, 0, 0);
    const flagMat = new THREE.MeshStandardMaterial({
      color: 0xe6682e,
      roughness: 0.75,
      side: THREE.DoubleSide,
    });
    const flagMesh = new THREE.Mesh(flagGeo, flagMat);
    flagMesh.castShadow = true;
    pivot.add(flagMesh);
    scene.add(pivot);

    windFlags.push({
      pivot,
      geo: flagGeo,
      basePositions: flagGeo.attributes.position.array.slice(),
      scale,
    });
  };

  buildWindFlag(15, 146, 0.85);   // Sniper Ridge reference flag (close range!)
  buildWindFlag(-22, -26, 1.15);  // Outpost Gate flag (~185m)
  buildWindFlag(-7, -142, 1.3);   // Command HQ roof/yard flag (~300m)

  // 7. Instanced Pine Trees & Boulders (Crisp 60 FPS even with 400+ props)
  const treePositions = [];
  const seededRandom = (() => {
    let s = 42197;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  })();

  for (let i = 0; i < 420; i++) {
    const x = (seededRandom() - 0.5) * 620;
    const z = -290 + seededRandom() * 520;

    // Keep clear sightline corridor from sniper ridge down to the outpost!
    const inCorridor = Math.abs(x) < 62 && z > -210 && z < 168;
    const onPerch = Math.abs(x) < 38 && z > 152 && z < 205;
    const inOutpost = Math.abs(x) < 82 && z > -215 && z < -20;
    if (inCorridor || onPerch || inOutpost) continue;

    const y = getTerrainHeight(x, z);
    if (y > 68) continue; // Above timberline

    const scale = 0.75 + seededRandom() * 0.95;
    treePositions.push({ x, y, z, scale, rot: seededRandom() * Math.PI * 2 });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.45, 3.8, 6);
  trunkGeo.translate(0, 1.9, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.92 });

  const foliageGeo = new THREE.ConeGeometry(2.6, 8.8, 7);
  foliageGeo.translate(0, 6.8, 0);
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x263f2c, roughness: 0.88 });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const foliageInst = new THREE.InstancedMesh(foliageGeo, foliageMat, treePositions.length);
  foliageInst.castShadow = true;
  foliageInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  treePositions.forEach((t, idx) => {
    dummy.position.set(t.x, t.y - 0.2, t.z);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);
    foliageInst.setMatrixAt(idx, dummy.matrix);
  });
  scene.add(trunkInst, foliageInst);

  // Instanced Alpine Boulders
  const rockGeo = new THREE.DodecahedronGeometry(1.6, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x62676b, roughness: 0.92 });
  const rockCount = 95;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;

  let placedRocks = 0;
  for (let i = 0; i < 240 && placedRocks < rockCount; i++) {
    const x = (seededRandom() - 0.5) * 440;
    const z = -230 + seededRandom() * 440;
    if (Math.abs(x) < 16 && z > 158 && z < 192) continue; // Keep spawn clear
    if (Math.abs(x) < 62 && z > -195 && z < -32) continue; // Keep outpost interior clean
    const y = getTerrainHeight(x, z);
    dummy.position.set(x, y + 0.3, z);
    dummy.rotation.set(seededRandom() * 3, seededRandom() * 3, seededRandom() * 3);
    dummy.scale.set(
      0.8 + seededRandom() * 1.9,
      0.6 + seededRandom() * 1.1,
      0.8 + seededRandom() * 1.9
    );
    dummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks++, dummy.matrix);
  }
  rockInst.count = placedRocks;
  scene.add(rockInst);

  // Update function for animated world elements (radar dish + wind flags)
  function updateWorld(dt, elapsed, windVec) {
    animatedProps.forEach((fn) => fn(dt, elapsed));

    const windSpeed = windVec.length();
    // Point flag along wind direction (local +X points toward windVec)
    const windAngle = Math.atan2(-windVec.z, windVec.x);

    windFlags.forEach((f) => {
      f.pivot.rotation.y = windAngle;
      const posAttr = f.geo.attributes.position;
      const base = f.basePositions;
      const freq = 5 + windSpeed * 1.4;
      const amp = 0.08 + Math.min(0.45, windSpeed * 0.04);

      for (let i = 0; i < posAttr.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const ratio = bx / (2.6 * f.scale); // 0 at pole, 1 at tip
        const wave = Math.sin(elapsed * freq - ratio * 5.2) * amp * ratio;
        // Slight droop when wind is calm
        const droop = (1 - Math.min(1, windSpeed / 6)) * 0.45 * ratio * ratio;
        posAttr.setXYZ(i, bx, by - droop, wave);
      }
      posAttr.needsUpdate = true;
      f.geo.computeVertexNormals();
    });
  }

  return {
    colliders,
    barrels,
    towerPositions,
    updateWorld,
  };
}

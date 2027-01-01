import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Procedural HDRI Courtyard / Sunlit Canopy Environment Generator
// ---------------------------------------------------------------------------

function buildProceduralEnvMap(renderer, sunDirection) {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const disposables = [];

  // 1. Spherical sky/canopy/ground dome with HDR vertex colors
  const domeGeo = new THREE.SphereGeometry(40, 48, 32);
  const posAttr = domeGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const dir = new THREE.Vector3();

  for (let i = 0; i < posAttr.count; i++) {
    dir.fromBufferAttribute(posAttr, i).normalize();
    const y = dir.y;
    const az = Math.atan2(dir.z, dir.x);

    let r, g, b;
    if (y >= 0) {
      // Sky zenith (soft luminous azure) -> warm sunlit horizon haze
      const skyT = Math.pow(y, 0.55);
      r = THREE.MathUtils.lerp(1.22, 0.42, skyT);
      g = THREE.MathUtils.lerp(1.12, 0.72, skyT);
      b = THREE.MathUtils.lerp(0.88, 1.24, skyT);

      // Dappled warm leafy courtyard canopy band between y = 0.02 and y = 0.48
      const canopyBand = Math.exp(-Math.pow((y - 0.16) / 0.15, 2));
      const dapple =
        0.5 +
        0.28 * Math.sin(az * 7.0 + y * 9.0) +
        0.22 * Math.cos(az * 13.0 - y * 14.0);
      // Shaded emerald foliage pockets vs bright sunlit sky gaps through leaves
      if (dapple > 0.62) {
        const sunGap = (dapple - 0.62) / 0.38;
        r += canopyBand * sunGap * 1.15;
        g += canopyBand * sunGap * 1.02;
        b += canopyBand * sunGap * 0.62;
      } else {
        const leafShade = 1.0 - dapple / 0.62;
        r = THREE.MathUtils.lerp(r, 0.24, canopyBand * leafShade * 0.68);
        g = THREE.MathUtils.lerp(g, 0.44, canopyBand * leafShade * 0.62);
        b = THREE.MathUtils.lerp(b, 0.20, canopyBand * leafShade * 0.68);
      }
    } else {
      // Mossy stone & damp forest earth ground bounce
      const groundT = Math.min(1, -y * 2.2);
      r = THREE.MathUtils.lerp(0.26, 0.10, groundT);
      g = THREE.MathUtils.lerp(0.32, 0.14, groundT);
      b = THREE.MathUtils.lerp(0.21, 0.09, groundT);
    }

    // Subtle warm atmospheric scattering toward the sun direction
    const sunAlign = Math.max(0, dir.dot(sunDirection));
    const scatter = Math.pow(sunAlign, 4.0) * 1.35;
    r += scatter * 1.25;
    g += scatter * 0.92;
    b += scatter * 0.48;

    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
  }

  domeGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const domeMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    toneMapped: false,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));
  disposables.push(domeGeo, domeMat);

  // 2. High-radiance golden-hour Sun Disc + soft atmospheric corona
  const sunPos = sunDirection.clone().multiplyScalar(32);

  const sunDiscGeo = new THREE.SphereGeometry(2.6, 20, 16);
  const sunDiscMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color().setRGB(11.5, 8.8, 4.9),
    toneMapped: false,
  });
  const sunDisc = new THREE.Mesh(sunDiscGeo, sunDiscMat);
  sunDisc.position.copy(sunPos);
  envScene.add(sunDisc);
  disposables.push(sunDiscGeo, sunDiscMat);

  const coronaGeo = new THREE.SphereGeometry(6.2, 20, 16);
  const coronaMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color().setRGB(2.8, 2.05, 1.15),
    transparent: true,
    opacity: 0.42,
    toneMapped: false,
  });
  const corona = new THREE.Mesh(coronaGeo, coronaMat);
  corona.position.copy(sunPos);
  envScene.add(corona);
  disposables.push(coronaGeo, coronaMat);

  // 3. Soft studio-like sky bounce & cool-emerald rim cards for crisp scale speculars
  const panelGeo = new THREE.PlaneGeometry(18, 12);

  const skyBounceMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color().setRGB(1.05, 1.48, 1.85),
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const skyBounce = new THREE.Mesh(panelGeo, skyBounceMat);
  skyBounce.position.set(-18, 20, 10);
  skyBounce.lookAt(0, 0, 0);
  envScene.add(skyBounce);
  disposables.push(skyBounceMat);

  const rimCardMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color().setRGB(1.65, 2.15, 1.45),
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const rimCard = new THREE.Mesh(panelGeo, rimCardMat);
  rimCard.position.set(-16, 12, -18);
  rimCard.lookAt(0, 0, 0);
  envScene.add(rimCard);
  disposables.push(panelGeo, rimCardMat);

  const envRT = pmremGenerator.fromScene(envScene, 0.035);

  for (const item of disposables) {
    item.dispose();
  }
  pmremGenerator.dispose();

  return envRT;
}

// ---------------------------------------------------------------------------
// Sunlit Misty Botanical Forest / Canopy 3D Sky Dome
// Eliminates pitch-black horizon void at low & follow-cam angles
// ---------------------------------------------------------------------------

function createSunlitForestSkyDome(scene, sunDirection, fogColor) {
  const skyGeo = new THREE.SphereGeometry(86, 48, 32);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: sunDirection.clone().normalize() },
      uFogColor: { value: fogColor.clone() },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uTime;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float y = dir.y;
        float az = atan(dir.z, dir.x);

        // Linear-space radiance colors anchored to uFogColor for seamless horizon blend
        vec3 groundDeep = uFogColor * 0.42;
        vec3 mistHorizon = uFogColor;
        vec3 warmMist = vec3(0.18, 0.19, 0.095);
        vec3 canopyMid = vec3(0.024, 0.056, 0.032);
        vec3 skyUpper = vec3(0.072, 0.160, 0.195);
        vec3 skyZenith = vec3(0.045, 0.110, 0.185);

        // Soft undulating distant botanical forest treeline silhouette along horizon band
        float treeWave =
          0.082 +
          0.038 * sin(az * 5.0 + 0.6) +
          0.024 * sin(az * 11.0 - 1.2) +
          0.014 * cos(az * 23.0 + 2.1);

        // Smooth vertical sky gradient
        vec3 col;
        if (y < 0.0) {
          float gT = clamp(-y * 3.8, 0.0, 1.0);
          col = mix(mistHorizon, groundDeep, pow(gT, 0.7));
        } else {
          float midT = smoothstep(0.0, 0.30, y);
          float topT = smoothstep(0.24, 0.85, y);
          col = mix(mistHorizon, skyUpper, midT);
          col = mix(col, skyZenith, topT);

          // Soft hazy distant woodland canopy bathed in sunlit mist
          float treeMask = 1.0 - smoothstep(treeWave - 0.035, treeWave + 0.048, y);
          float dapple = 0.5 + 0.5 * sin(az * 17.0 + y * 18.0 + uTime * 0.05);
          vec3 treeCol = mix(canopyMid, mistHorizon * 1.18, dapple * 0.52);
          col = mix(col, treeCol, treeMask * 0.65);

          // Keep immediate horizon line locked cleanly to fog mist
          float seamBlend = 1.0 - smoothstep(0.0, 0.045, y);
          col = mix(col, mistHorizon, seamBlend * 0.85);
        }

        // Warm golden-hour atmospheric sun glow & sunlit mist scattering
        float sunDot = max(0.0, dot(dir, uSunDir));
        float horizonGlow = exp(-abs(y - 0.05) * 6.0) * smoothstep(-0.02, 0.04, y);
        col = mix(col, warmMist, horizonGlow * (0.20 + 0.42 * pow(sunDot, 1.8)));

        float sunHalo = pow(sunDot, 5.0) * 0.16 + pow(sunDot, 28.0) * 0.34;
        col += vec3(0.95, 0.72, 0.38) * sunHalo;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.name = 'SunlitForestSkyDome';
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  return {
    mesh: skyMesh,
    update(timeSec) {
      skyMat.uniforms.uTime.value = timeSec;
    },
    dispose() {
      scene.remove(skyMesh);
      skyGeo.dispose();
      skyMat.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// Atmospheric Forest Mist Fallback Backdrop
// ---------------------------------------------------------------------------

function buildBackdropTexture() {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createRadialGradient(w * 0.52, h * 0.44, 24, w * 0.5, h * 0.5, w * 0.68);
  grad.addColorStop(0.0, '#364d3b');
  grad.addColorStop(0.45, '#26382b');
  grad.addColorStop(0.82, '#1b291f');
  grad.addColorStop(1.0, '#141f18');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Floating Sunlit Dust Motes / Pollen System
// ---------------------------------------------------------------------------

function buildMoteSpriteTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 250, 224, 1.0)');
  grad.addColorStop(0.28, 'rgba(255, 236, 178, 0.68)');
  grad.addColorStop(0.62, 'rgba(218, 226, 162, 0.18)');
  grad.addColorStop(1.0, 'rgba(180, 210, 150, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSunlitDustMotes(scene) {
  const count = 170;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4); // phaseX, phaseY, speed, baseY

  // Deterministic LCG for reproducible floating mote layout
  let s = 48271;
  const rand = () => {
    s = (Math.imul(s, 16807) % 2147483647 + 2147483647) % 2147483647;
    return s / 2147483647;
  };

  const warmGold = new THREE.Color(0xffe6a6);
  const sunlitCream = new THREE.Color(0xfff7dc);
  const palePollen = new THREE.Color(0xd5f2b4);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const x = (rand() - 0.5) * 28;
    const y = 0.45 + rand() * 6.8;
    const z = (rand() - 0.5) * 28;

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    seeds[i * 4] = rand() * Math.PI * 2;
    seeds[i * 4 + 1] = rand() * Math.PI * 2;
    seeds[i * 4 + 2] = 0.25 + rand() * 0.45;
    seeds[i * 4 + 3] = y;

    const pick = rand();
    if (pick < 0.55) {
      tmpColor.copy(warmGold);
    } else if (pick < 0.85) {
      tmpColor.copy(sunlitCream);
    } else {
      tmpColor.copy(palePollen);
    }
    const brightness = 0.55 + rand() * 0.45;
    colors[i * 3] = tmpColor.r * brightness;
    colors[i * 3 + 1] = tmpColor.g * brightness;
    colors[i * 3 + 2] = tmpColor.b * brightness;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const spriteTex = buildMoteSpriteTexture();
  const material = new THREE.PointsMaterial({
    size: 0.26,
    map: spriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'SunlitDustMotes';
  points.frustumCulled = false;
  scene.add(points);

  function update(timeSec, dtSec) {
    const dt = Math.min(dtSec || 0.016, 0.05);
    const posAttr = geometry.attributes.position;
    const arr = posAttr.array;

    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      const pIdx = i * 4;
      const phaseX = seeds[pIdx];
      const phaseY = seeds[pIdx + 1];
      const speed = seeds[pIdx + 2];

      let x = arr[idx] + (Math.sin(timeSec * 0.35 + phaseX) * 0.14 + 0.08) * speed * dt;
      let y = arr[idx + 1] + Math.sin(timeSec * 0.55 + phaseY) * 0.12 * speed * dt + 0.025 * speed * dt;
      let z = arr[idx + 2] + Math.cos(timeSec * 0.3 + phaseX * 1.3) * 0.12 * speed * dt;

      if (x > 14.5) x = -14.5;
      if (x < -14.5) x = 14.5;
      if (z > 14.5) z = -14.5;
      if (z < -14.5) z = 14.5;
      if (y > 7.6) y = 0.45;
      if (y < 0.35) y = 7.4;

      arr[idx] = x;
      arr[idx + 1] = y;
      arr[idx + 2] = z;
    }

    posAttr.needsUpdate = true;
    // Gentle sunlit shimmer across motes
    material.opacity = 0.40 + Math.sin(timeSec * 0.65) * 0.06;
  }

  function dispose() {
    scene.remove(points);
    geometry.dispose();
    material.dispose();
    spriteTex.dispose();
  }

  return { points, update, dispose };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function createEnvironment(scene, renderer) {
  // Photorealistic filmic renderer pipeline
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // Sun key position (warm late-afternoon golden-hour diagonal angle)
  const sunPosition = new THREE.Vector3(14, 21, 10);
  const sunDirection = sunPosition.clone().normalize();

  // Procedural HDRI environment map
  const envRT = buildProceduralEnvMap(renderer, sunDirection);
  const envMap = envRT.texture;
  scene.environment = envMap;
  if ('environmentIntensity' in scene) {
    scene.environmentIntensity = 0.85;
  }

  // Sunlit misty botanical forest sky dome + seamless horizon fog
  const fogColor = new THREE.Color(0x3c5240);
  const bgTexture = buildBackdropTexture();
  scene.background = bgTexture;
  const skyDome = createSunlitForestSkyDome(scene, sunDirection, fogColor);
  scene.fog = new THREE.FogExp2(fogColor.getHex(), 0.0145);

  // 1. Warm golden-hour key DirectionalLight with crisp 2048x2048 soft shadows
  const sunLight = new THREE.DirectionalLight(0xfff0d4, 2.65);
  sunLight.position.copy(sunPosition);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.025;
  sunLight.shadow.radius = 2.4;
  sunLight.shadow.camera.left = -15;
  sunLight.shadow.camera.right = 15;
  sunLight.shadow.camera.top = 15;
  sunLight.shadow.camera.bottom = -15;
  sunLight.shadow.camera.near = 4;
  sunLight.shadow.camera.far = 54;
  sunLight.shadow.camera.updateProjectionMatrix();
  scene.add(sunLight);

  // 2. Cool azure sky / warm mossy earth hemisphere fill
  const hemiLight = new THREE.HemisphereLight(0xa2cde8, 0x3a452a, 0.72);
  hemiLight.position.set(0, 24, 0);
  scene.add(hemiLight);

  // 3. Subtle cool-emerald / warm-mint specular rim light to carve scale edges & fruit contours
  const rimLight = new THREE.DirectionalLight(0xaee8c8, 0.88);
  rimLight.position.set(-14, 11.5, -13);
  rimLight.castShadow = false;
  scene.add(rimLight);

  // 4. Floating sunlit courtyard dust motes / pollen
  const dustMotes = createSunlitDustMotes(scene);

  const baseSunIntensity = sunLight.intensity;

  function update(timeSec, dtSec) {
    skyDome.update(timeSec);
    dustMotes.update(timeSec, dtSec);

    // Subtle organic dappled-canopy sunlight breathing (±3%)
    const canopySway = Math.sin(timeSec * 0.42) * 0.055 + Math.sin(timeSec * 1.13) * 0.025;
    sunLight.intensity = baseSunIntensity + canopySway;
  }

  function dispose() {
    skyDome.dispose();
    dustMotes.dispose();
    scene.remove(sunLight);
    scene.remove(hemiLight);
    scene.remove(rimLight);
    if (scene.environment === envMap) {
      scene.environment = null;
    }
    if (scene.background === bgTexture) {
      scene.background = null;
    }
    envRT.dispose();
    bgTexture.dispose();
  }

  return {
    sunLight,
    hemiLight,
    rimLight,
    envMap,
    update,
    dispose,
  };
}

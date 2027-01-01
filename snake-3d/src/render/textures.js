import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Deterministic fast periodic noise & FBM utilities (100% seamlessly tileable)
// ---------------------------------------------------------------------------

function hash2i(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967295;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function tileableValueNoise(u, v, periodX, periodY, seed) {
  const x = u * periodX;
  const y = v * periodY;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;

  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const ix0 = ((x0 % periodX) + periodX) % periodX;
  const iy0 = ((y0 % periodY) + periodY) % periodY;
  const ix1 = (ix0 + 1) % periodX;
  const iy1 = (iy0 + 1) % periodY;

  const n00 = hash2i(ix0, iy0, seed);
  const n10 = hash2i(ix1, iy0, seed);
  const n01 = hash2i(ix0, iy1, seed);
  const n11 = hash2i(ix1, iy1, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileableFbm(u, v, basePeriodX, basePeriodY, octaves, seed, persistence = 0.5) {
  let sum = 0;
  let amp = 1;
  let maxAmp = 0;
  let px = basePeriodX;
  let py = basePeriodY;

  for (let o = 0; o < octaves; o++) {
    sum += tileableValueNoise(u, v, px, py, seed + o * 101) * amp;
    maxAmp += amp;
    amp *= persistence;
    px *= 2;
    py *= 2;
  }
  return sum / maxAmp;
}

function tileableWorley(u, v, cellsX, cellsY, seed) {
  const x = u * cellsX;
  const y = v * cellsY;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  let minD1 = 999;
  let minD2 = 999;
  let bestHash = 0;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const gx = cx + dx;
      const gy = cy + dy;
      const wx = ((gx % cellsX) + cellsX) % cellsX;
      const wy = ((gy % cellsY) + cellsY) % cellsY;
      const jx = 0.15 + 0.7 * hash2i(wx, wy, seed);
      const jy = 0.15 + 0.7 * hash2i(wx, wy, seed + 53);
      const px = gx + jx;
      const py = gy + jy;
      const ddx = px - x;
      const ddy = py - y;
      const d = Math.hypot(ddx, ddy);
      if (d < minD1) {
        minD2 = minD1;
        minD1 = d;
        bestHash = hash2i(wx, wy, seed + 137);
      } else if (d < minD2) {
        minD2 = d;
      }
    }
  }
  return { d1: minD1, d2: minD2, edge: minD2 - minD1, cellHash: bestHash };
}

// ---------------------------------------------------------------------------
// Canvas & Sobel tangent-space normal map builders
// ---------------------------------------------------------------------------

function createCanvasFromRGBA(width, height, rgba) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const imgData = new ImageData(rgba, width, height);
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

function configureTexture(canvas, { isColor = false, repeat = true, anisotropy = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Computes a real tangent-space OpenGL normal map via 3x3 Sobel filter on a
 * tileable (or clamped) heightfield Float32Array.
 * With CanvasTexture (flipY = true), canvas +Y corresponds to UV -V,
 * so tangent-space normal is (-dH/du, +dH/dy_canvas, 1).
 */
function buildNormalMapFromHeight(heightField, width, height, strength, tileable = true) {
  const rgba = new Uint8ClampedArray(width * height * 4);

  const sample = (x, y) => {
    let sx = x;
    let sy = y;
    if (tileable) {
      sx = ((x % width) + width) % width;
      sy = ((y % height) + height) % height;
    } else {
      sx = clamp(x, 0, width - 1);
      sy = clamp(y, 0, height - 1);
    }
    return heightField[sy * width + sx];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dx * strength;
      let ny = dy * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * width + x) * 4;
      rgba[idx] = clamp(Math.round((nx * 0.5 + 0.5) * 255), 0, 255);
      rgba[idx + 1] = clamp(Math.round((ny * 0.5 + 0.5) * 255), 0, 255);
      rgba[idx + 2] = clamp(Math.round((nz * 0.5 + 0.5) * 255), 0, 255);
      rgba[idx + 3] = 255;
    }
  }
  return createCanvasFromRGBA(width, height, rgba);
}

function buildGrayscaleCanvas(field, width, height) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const v = clamp(Math.round(field[i] * 255), 0, 255);
    const idx = i * 4;
    rgba[idx] = v;
    rgba[idx + 1] = v;
    rgba[idx + 2] = v;
    rgba[idx + 3] = 255;
  }
  return createCanvasFromRGBA(width, height, rgba);
}

// ---------------------------------------------------------------------------
// 1. Photorealistic Reptilian Snake Scales (512x512)
// ---------------------------------------------------------------------------

function generateSnakeScales(anisotropy) {
  const size = 512;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const heightField = new Float32Array(size * size);
  const roughField = new Float32Array(size * size);

  // Even counts ensure seamless staggered hexagonal/diamond tiling
  const cols = 14;
  const rows = 16;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    // Macro dorsal pattern along circumference/length (tileable)
    for (let x = 0; x < size; x++) {
      const u = x / size;

      // Subtle organic warp so scales feel biological rather than rigid plastic
      const warpU = (tileableFbm(u, v, 4, 4, 2, 11) - 0.5) * 0.014;
      const warpV = (tileableFbm(u, v, 4, 4, 2, 29) - 0.5) * 0.014;
      const su = (u + warpU + 1) % 1;
      const sv = (v + warpV + 1) % 1;

      const gx = su * cols;
      const gy = sv * rows;
      const baseRow = Math.floor(gy);
      const baseCol = Math.floor(gx);

      // Evaluate overlapping shield-diamond scales from posterior to anterior
      let bestH = 0;
      let bestMask = 0;
      let bestScaleHash = 0.5;
      let bestKeel = 0;
      let bestEdgeRim = 0;
      let bestLocalX = 0;
      let bestLocalY = 0;

      // Iterate rows so overlapping scales layer cleanly
      for (let dr = -1; dr <= 1; dr++) {
        const rIdx = baseRow + dr;
        const wrappedRow = ((rIdx % rows) + rows) % rows;
        const stagger = (wrappedRow & 1) ? 0.5 : 0.0;

        for (let dc = -1; dc <= 1; dc++) {
          const cIdx = Math.floor(gx - stagger) + dc;
          const wrappedCol = ((cIdx % cols) + cols) % cols;

          const centerX = cIdx + stagger + 0.5;
          const centerY = rIdx + 0.5;

          // Local coords relative to scale center
          const lx = gx - centerX;
          const ly = gy - centerY;

          // Organic hexagonal-diamond reptilian shield silhouette:
          // Rounded base, tapered diamond-almond crown tip
          const ax = Math.abs(lx);
          const ay = ly;
          // Taper width toward anterior tip (+ly) and gently round base (-ly)
          const tipTaper = 1.0 - 0.24 * clamp(ay, -0.7, 0.85);
          const nx = ax / (0.56 * tipTaper);
          const ny = ay / 0.66;

          // Superellipse / diamond hybrid metric (p ~ 1.45 gives authentic reptilian shield facets)
          const radial = Math.pow(Math.pow(Math.abs(nx), 1.48) + Math.pow(Math.abs(ny), 1.48), 1 / 1.48);

          if (radial < 1.04) {
            // Crisp beveled scale edge falling off into dark skin crevice
            const mask = 1.0 - smoothstep(0.84, 1.01, radial);
            // Convex raised pillow dome
            const dome = Math.sqrt(Math.max(0, 1.0 - clamp(radial * radial * 0.82, 0, 0.99)));
            // Subtle overlap ramp (anterior edge raised higher over next scale)
            const overlapTilt = smoothstep(-0.65, 0.65, ly) * 0.22;
            // Central longitudinal keratin keel ridge (classic viper/boa scale anatomy)
            const keelWidth = 0.16 * (1.0 - 0.3 * Math.abs(ny));
            const keel = Math.exp(-((lx * lx) / Math.max(0.004, keelWidth * keelWidth))) *
              smoothstep(-0.6, -0.1, ny) * (1.0 - smoothstep(0.55, 0.92, ny));

            // Fine keratin micro-striations radiating slightly along the scale
            const microGrain = Math.sin((lx * 24.0 + Math.abs(ly) * 6.0) * Math.PI) * 0.018;

            const scaleH = mask * (0.22 + 0.56 * dome + overlapTilt + 0.17 * keel + microGrain);

            // Slight layer priority so overlapping front scale wins cleanly
            const layerScore = scaleH + (dr * 0.045) * mask;
            if (layerScore > bestH) {
              bestH = layerScore;
              bestMask = mask;
              bestScaleHash = hash2i(wrappedCol, wrappedRow, 701);
              bestKeel = keel;
              bestEdgeRim = smoothstep(0.62, 0.86, radial) * mask;
              bestLocalX = lx;
              bestLocalY = ly;
            }
          }
        }
      }

      // Fine keratin micro-pitting noise across the whole hide
      const microNoise = tileableFbm(u, v, 24, 24, 3, 913, 0.55);
      const heightVal = clamp(bestH * 0.88 + microNoise * 0.08, 0, 1);
      heightField[y * size + x] = heightVal;

      // Macro diamond saddle markings (distinct dark emerald-charcoal viper saddles)
      const saddleWave = Math.sin(u * Math.PI * 6 + Math.sin(v * Math.PI * 4) * 0.9);
      const diamondBand = Math.cos(u * Math.PI * 6) * Math.cos(v * Math.PI * 4);
      const macroNoise = tileableFbm(u, v, 6, 6, 3, 419);
      const saddleFactor = smoothstep(0.10, 0.64, diamondBand * 0.72 + saddleWave * 0.28 + (macroNoise - 0.5) * 0.45);

      // Rich deep Emerald Tree Boa / Green Pit Viper dorsal coloration
      // Kept deeper in albedo so bright HDRI + clearcoat reads as lush jewel-emerald, not pastel mint
      const hueShift = bestScaleHash;
      let r = lerp(12, 29, hueShift);
      let g = lerp(52, 92, hueShift);
      let b = lerp(22, 42, hueShift);

      // Subtle warm golden-olive dorsal crown lift along raised domes & central keratin keels
      const crownLift = smoothstep(0.28, 0.88, heightVal);
      r += crownLift * 16 + bestKeel * 18;
      g += crownLift * 28 + bestKeel * 22;
      b += crownLift * 6 + bestKeel * 4;

      // Crisp dark forest-charcoal diamond saddle markings
      r = lerp(r, r * 0.26, saddleFactor * 0.78);
      g = lerp(g, g * 0.36, saddleFactor * 0.78);
      b = lerp(b, b * 0.32, saddleFactor * 0.78);

      // Subtle antique-gold / olive-chartreuse specular edge flecks on occasional scales
      const glint = bestEdgeRim * (0.28 + 0.72 * hash2i(Math.floor(u * 48), Math.floor(v * 48), 555));
      r += glint * 20;
      g += glint * 20;
      b += glint * 3;

      // Deep dark shadowed inter-scale skin crevices for unmistakable scale definition
      const creviceAO = smoothstep(0.10, 0.54, bestMask);
      const skinR = 5 + microNoise * 4;
      const skinG = 12 + microNoise * 6;
      const skinB = 7 + microNoise * 4;
      r = lerp(skinR, r, creviceAO);
      g = lerp(skinG, g, creviceAO);
      b = lerp(skinB, b, creviceAO);

      // Subtle micro texture variation inside scale keratin
      const microTone = 0.90 + microNoise * 0.18 + (bestLocalX * 0.05 - bestLocalY * 0.04);
      const idx = (y * size + x) * 4;
      albedo[idx] = clamp(Math.round(r * microTone), 0, 255);
      albedo[idx + 1] = clamp(Math.round(g * microTone), 0, 255);
      albedo[idx + 2] = clamp(Math.round(b * microTone), 0, 255);
      albedo[idx + 3] = 255;

      // Roughness: glossy keratin domes (0.15..0.25), polished keel (0.12), deep matte crevices (0.88)
      const domeRough = 0.25 - crownLift * 0.09 - bestKeel * 0.05 + (microNoise - 0.5) * 0.06;
      roughField[y * size + x] = clamp(lerp(0.88, domeRough, creviceAO), 0.12, 0.94);
    }
  }

  const mapCanvas = createCanvasFromRGBA(size, size, albedo);
  const normalCanvas = buildNormalMapFromHeight(heightField, size, size, 4.8, true);
  const roughCanvas = buildGrayscaleCanvas(roughField, size, size);
  const bumpCanvas = buildGrayscaleCanvas(heightField, size, size);

  return {
    map: configureTexture(mapCanvas, { isColor: true, repeat: true, anisotropy }),
    normalMap: configureTexture(normalCanvas, { isColor: false, repeat: true, anisotropy }),
    roughnessMap: configureTexture(roughCanvas, { isColor: false, repeat: true, anisotropy }),
    bumpMap: configureTexture(bumpCanvas, { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 2. Warm Ivory / Ochre Ribbed Ventral Scutes (snakeBelly, 256x256)
// ---------------------------------------------------------------------------

function generateSnakeBelly(anisotropy) {
  const size = 256;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const heightField = new Float32Array(size * size);
  const roughField = new Float32Array(size * size);

  const bands = 18;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;

      const wave = (tileableFbm(u, v, 4, 8, 2, 131) - 0.5) * 0.02;
      const bv = ((v + wave) * bands) % 1;
      const bandFrac = bv < 0 ? bv + 1 : bv;
      const bandIdx = ((Math.floor((v + wave) * bands) % bands) + bands) % bands;
      const bandTint = hash2i(bandIdx, 3, 211);

      // Transverse scute plate profile: sharp overlap tuck at seam, gently domed plate body
      const seam = smoothstep(0.0, 0.13, bandFrac) * (1.0 - smoothstep(0.88, 1.0, bandFrac));
      const dome = Math.sin(bandFrac * Math.PI);
      const subtleArch = 1.0 - 0.18 * Math.pow((u - 0.5) * 2, 2);
      const fineGrain = tileableFbm(u, v, 16, 16, 3, 241);

      const h = clamp(seam * (0.35 + 0.5 * dome * subtleArch) + fineGrain * 0.07, 0, 1);
      heightField[y * size + x] = h;

      // Warm ivory / parchment ochre with subtle pale olive edges
      const sideBlend = smoothstep(0.32, 0.5, Math.abs(u - 0.5));
      let r = lerp(218, 232, bandTint) - sideBlend * 38;
      let g = lerp(206, 218, bandTint) - sideBlend * 22;
      let b = lerp(164, 178, bandTint) - sideBlend * 34;

      // Darken overlapping ventral seams
      const seamAO = 0.52 + 0.48 * seam;
      const tone = seamAO * (0.94 + fineGrain * 0.12);

      const idx = (y * size + x) * 4;
      albedo[idx] = clamp(Math.round(r * tone), 0, 255);
      albedo[idx + 1] = clamp(Math.round(g * tone), 0, 255);
      albedo[idx + 2] = clamp(Math.round(b * tone), 0, 255);
      albedo[idx + 3] = 255;

      roughField[y * size + x] = clamp(lerp(0.74, 0.28 + fineGrain * 0.1, seam), 0.2, 0.85);
    }
  }

  return {
    map: configureTexture(createCanvasFromRGBA(size, size, albedo), { isColor: true, repeat: true, anisotropy }),
    normalMap: configureTexture(buildNormalMapFromHeight(heightField, size, size, 3.0, true), { isColor: false, repeat: true, anisotropy }),
    roughnessMap: configureTexture(buildGrayscaleCanvas(roughField, size, size), { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 3. Weathered Natural Garden Limestone & Slate Pavers (512x512)
// ---------------------------------------------------------------------------

function generateStoneTile(anisotropy, variant) {
  const size = 512;
  const isLight = variant === 'light';
  const seed = isLight ? 307 : 619;

  const albedo = new Uint8ClampedArray(size * size * 4);
  const heightField = new Float32Array(size * size);
  const roughField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;

      // Distance from tile perimeter (0 at outer edge, 0.5 at center)
      const edgeDist = Math.min(u, 1 - u, v, 1 - v);

      // Multi-scale sedimentary limestone / slate geology
      const macro = tileableFbm(u, v, 4, 4, 4, seed, 0.54);
      const strata = tileableFbm(u + macro * 0.18, v * 0.7 + macro * 0.12, 6, 6, 3, seed + 23, 0.5);
      const grain = tileableFbm(u, v, 24, 24, 3, seed + 59, 0.58);
      const fineSpeck = tileableValueNoise(u, v, 96, 96, seed + 83);
      const darkSpeck = tileableValueNoise(u, v, 128, 128, seed + 113);

      // Subtle weathered micro-pitting
      const pitNoise = tileableFbm(u, v, 18, 18, 2, seed + 149);
      const pit = smoothstep(0.24, 0.14, pitNoise) * 0.24;

      // Subtle chiseled edge bevel so tile rim catches golden sunlight cleanly
      const bevel = smoothstep(0.0, 0.055, edgeDist);

      // Natural damp sheen patches (cool wet stone reflections)
      const dampPatch = smoothstep(0.46, 0.72, tileableFbm(u, v, 3, 3, 3, seed + 197));

      // Delicate mossy edge accent hugging outer ~9% border of the flagstone
      const mossNoise = tileableFbm(u, v, 10, 10, 3, seed + 233);
      const mossReach = 0.045 + mossNoise * 0.085;
      const mossMask = smoothstep(mossReach, mossReach * 0.22, edgeDist) * smoothstep(0.32, 0.68, mossNoise);

      const h = clamp((0.55 + (macro - 0.5) * 0.26 + (strata - 0.5) * 0.18 + (grain - 0.5) * 0.14 - pit) * (0.65 + 0.35 * bevel) + mossMask * 0.12, 0, 1);
      heightField[y * size + x] = h;

      // Calibrated natural stone palettes (harmonious sunlit travertine & damp slate, clear without harsh chessboard contrast)
      let r, g, b;
      if (isLight) {
        // Warm sunlit weathered travertine / Cotswold limestone
        r = lerp(136, 162, macro * 0.6 + strata * 0.4);
        g = lerp(131, 154, macro * 0.55 + strata * 0.45);
        b = lerp(114, 136, macro * 0.5 + strata * 0.5);
      } else {
        // Weathered damp mossy bluestone / warm garden slate
        r = lerp(88, 112, macro * 0.6 + strata * 0.4);
        g = lerp(93, 116, macro * 0.55 + strata * 0.45);
        b = lerp(85, 106, macro * 0.5 + strata * 0.5);
      }

      // Quartz/calcite bright mineral flecks & biotite dark speckles
      if (fineSpeck > 0.86) {
        const spark = (fineSpeck - 0.86) / 0.14;
        r += spark * 22;
        g += spark * 21;
        b += spark * 18;
      }
      if (darkSpeck < 0.13) {
        const dk = 1.0 - (0.13 - darkSpeck) / 0.13 * 0.34;
        r *= dk;
        g *= dk;
        b *= dk;
      }

      // Darken pits & damp patches slightly (wet stone absorbs light!)
      const dampDarken = 1.0 - dampPatch * (isLight ? 0.10 : 0.13);
      const pitDarken = 1.0 - pit * 0.62;
      const edgeAO = 0.78 + 0.22 * bevel;
      r *= dampDarken * pitDarken * edgeAO;
      g *= dampDarken * pitDarken * edgeAO;
      b *= dampDarken * pitDarken * edgeAO;

      // Blend rich muted natural olive-forest moss near stone seams
      const mossR = 44 + grain * 20;
      const mossG = 64 + grain * 26;
      const mossB = 30 + grain * 14;
      r = lerp(r, mossR, mossMask * 0.74);
      g = lerp(g, mossG, mossMask * 0.74);
      b = lerp(b, mossB, mossMask * 0.74);

      const idx = (y * size + x) * 4;
      albedo[idx] = clamp(Math.round(r), 0, 255);
      albedo[idx + 1] = clamp(Math.round(g), 0, 255);
      albedo[idx + 2] = clamp(Math.round(b), 0, 255);
      albedo[idx + 3] = 255;

      // Roughness: damp patches glossy-satin (0.36..0.48), dry stone matte (0.72..0.86), moss very matte (0.94)
      let rough = lerp(isLight ? 0.80 : 0.74, isLight ? 0.44 : 0.36, dampPatch);
      rough += (grain - 0.5) * 0.12 + pit * 0.25;
      rough = lerp(rough, 0.94, mossMask);
      roughField[y * size + x] = clamp(rough, 0.24, 0.97);
    }
  }

  return {
    map: configureTexture(createCanvasFromRGBA(size, size, albedo), { isColor: true, repeat: true, anisotropy }),
    normalMap: configureTexture(buildNormalMapFromHeight(heightField, size, size, 3.2, true), { isColor: false, repeat: true, anisotropy }),
    roughnessMap: configureTexture(buildGrayscaleCanvas(roughField, size, size), { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 4. Chiseled Mossy Garden Retaining Wall Stone (borderStone, 512x512)
// ---------------------------------------------------------------------------

function generateBorderStone(anisotropy) {
  const size = 512;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const heightField = new Float32Array(size * size);
  const roughField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;

      // Coarse stratified hand-hewn granite/limestone wall blocks
      const warp = tileableFbm(u, v, 4, 4, 3, 811);
      const strata = tileableFbm(u + warp * 0.12, v * 1.4, 5, 8, 4, 827, 0.56);
      const chisel = tileableFbm(u * 1.8, v * 0.6, 12, 8, 3, 853, 0.55);
      const grain = tileableFbm(u, v, 28, 28, 3, 877, 0.6);
      const worley = tileableWorley(u, v, 6, 4, 907);

      // Subtle hairline stone fractures
      const crack = smoothstep(0.06, 0.012, worley.edge) * smoothstep(0.42, 0.72, warp);

      // Rich organic velvet moss pockets clinging to damp crevices & upper ledges
      const mossField = tileableFbm(u, v, 6, 6, 4, 941, 0.56);
      const mossCreviceBoost = smoothstep(0.24, 0.04, worley.edge) * 0.35;
      const mossMask = smoothstep(0.54, 0.72, mossField + mossCreviceBoost + (1 - v) * 0.12);

      const h = clamp(
        0.48 + (strata - 0.5) * 0.34 + (chisel - 0.5) * 0.22 + (grain - 0.5) * 0.14 - crack * 0.42 + mossMask * 0.16,
        0,
        1
      );
      heightField[y * size + x] = h;

      // Warm-cool weathered antique garden stone palette
      let r = lerp(84, 134, strata * 0.65 + worley.cellHash * 0.35);
      let g = lerp(86, 132, strata * 0.6 + worley.cellHash * 0.4);
      let b = lerp(78, 118, strata * 0.55 + worley.cellHash * 0.45);

      const crackAO = 1.0 - crack * 0.55;
      const microTone = (0.88 + grain * 0.24) * crackAO;
      r *= microTone;
      g *= microTone;
      b *= microTone;

      // Muted photorealistic olive-forest moss pockets
      const mossR = 42 + grain * 24;
      const mossG = 66 + grain * 30;
      const mossB = 28 + grain * 14;
      r = lerp(r, mossR, mossMask * 0.84);
      g = lerp(g, mossG, mossMask * 0.84);
      b = lerp(b, mossB, mossMask * 0.84);

      const idx = (y * size + x) * 4;
      albedo[idx] = clamp(Math.round(r), 0, 255);
      albedo[idx + 1] = clamp(Math.round(g), 0, 255);
      albedo[idx + 2] = clamp(Math.round(b), 0, 255);
      albedo[idx + 3] = 255;

      const stoneRough = clamp(0.66 + (grain - 0.5) * 0.22 + crack * 0.2, 0.48, 0.92);
      roughField[y * size + x] = lerp(stoneRough, 0.95, mossMask);
    }
  }

  return {
    map: configureTexture(createCanvasFromRGBA(size, size, albedo), { isColor: true, repeat: true, anisotropy }),
    normalMap: configureTexture(buildNormalMapFromHeight(heightField, size, size, 4.4, true), { isColor: false, repeat: true, anisotropy }),
    roughnessMap: configureTexture(buildGrayscaleCanvas(roughField, size, size), { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 5. Photorealistic Crimson-Ruby Apple Skin (appleSkin, 512x512)
// ---------------------------------------------------------------------------

function generateAppleSkin(anisotropy) {
  const size = 512;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const heightField = new Float32Array(size * size);
  const roughField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    // vCanvas = 0 at top (near stem in Three.js flipY=true -> actually flipY flips canvas y=0 to UV v=1!)
    // So y=0 corresponds to UV v=1 (top/stem shoulder of LatheGeometry), y=size-1 is UV v=0 (bottom calyx)
    const vTop = 1.0 - y / size; // 1 near top stem, 0 near bottom
    const v = y / size;

    for (let x = 0; x < size; x++) {
      const u = x / size;

      // Vertical orchard apple striations & organic mottled blush
      const stripe = tileableFbm(u, v * 0.25, 22, 4, 3, 1103, 0.55);
      const mottle = tileableFbm(u, v, 5, 5, 4, 1129, 0.52);
      const finePore = tileableFbm(u, v, 40, 40, 2, 1151, 0.5);

      // Golden-yellow / honey blush concentrated near the top stem shoulder
      const blushEdge = 0.66 + (mottle - 0.5) * 0.26 + (stripe - 0.5) * 0.14;
      const goldenBlush = smoothstep(blushEdge, blushEdge + 0.24, vTop);

      // Subtle warm russeting right inside the stem cavity (very top)
      const russetMask = smoothstep(0.89 + (mottle - 0.5) * 0.06, 0.97, vTop);

      // Deep heirloom ruby-crimson -> sunlit scarlet -> honey-gold shoulder
      const crimsonMix = clamp(stripe * 0.65 + mottle * 0.35, 0, 1);
      let r = lerp(128, 206, crimsonMix);
      let g = lerp(12, 34, crimsonMix);
      let b = lerp(18, 26, crimsonMix);

      // Blend golden-yellow orchard blush
      r = lerp(r, 224 + stripe * 22, goldenBlush * 0.84);
      g = lerp(g, 174 + mottle * 34, goldenBlush * 0.84);
      b = lerp(b, 52 + mottle * 24, goldenBlush * 0.84);

      // Subtle bottom calyx greenish-gold tint
      const bottomHint = smoothstep(0.14, 0.02, vTop);
      r = lerp(r, 148, bottomHint * 0.45);
      g = lerp(g, 134, bottomHint * 0.45);
      b = lerp(b, 48, bottomHint * 0.45);

      // Authentic pale apple skin lenticel specks
      const lenticelCell = tileableWorley(u, v, 34, 34, 1187);
      const lenticelChance = smoothstep(0.55, 0.95, lenticelCell.cellHash);
      const lenticelSpot = smoothstep(0.16, 0.05, lenticelCell.d1) * lenticelChance * (1 - russetMask);

      r = lerp(r, 232, lenticelSpot * 0.58);
      g = lerp(g, 206, lenticelSpot * 0.55);
      b = lerp(b, 148, lenticelSpot * 0.48);

      // Stem cavity woody russeting
      r = lerp(r, 122 + finePore * 24, russetMask * 0.85);
      g = lerp(g, 92 + finePore * 18, russetMask * 0.85);
      b = lerp(b, 54 + finePore * 12, russetMask * 0.85);

      const idx = (y * size + x) * 4;
      albedo[idx] = clamp(Math.round(r), 0, 255);
      albedo[idx + 1] = clamp(Math.round(g), 0, 255);
      albedo[idx + 2] = clamp(Math.round(b), 0, 255);
      albedo[idx + 3] = 255;

      // Subtle waxy organic skin undulation + tiny lenticel dimples
      const h = clamp(0.5 + (mottle - 0.5) * 0.16 + (finePore - 0.5) * 0.08 - lenticelSpot * 0.14 + russetMask * (finePore - 0.5) * 0.25, 0, 1);
      heightField[y * size + x] = h;

      // Glossy waxy low roughness (0.12..0.22), slightly matte on lenticels & russeting
      let rough = 0.15 + (finePore - 0.5) * 0.06 + lenticelSpot * 0.22;
      rough = lerp(rough, 0.62, russetMask);
      roughField[y * size + x] = clamp(rough, 0.10, 0.78);
    }
  }

  return {
    map: configureTexture(createCanvasFromRGBA(size, size, albedo), { isColor: true, repeat: true, anisotropy }),
    normalMap: configureTexture(buildNormalMapFromHeight(heightField, size, size, 1.8, true), { isColor: false, repeat: true, anisotropy }),
    roughnessMap: configureTexture(buildGrayscaleCanvas(roughField, size, size), { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 6. Rich Golden-Amber Pear / Fig Bonus Fruit (goldenFruit, 512x512)
// ---------------------------------------------------------------------------

function generateGoldenFruit(anisotropy) {
  const size = 512;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const heightField = new Float32Array(size * size);
  const roughField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const vTop = 1.0 - y / size;
    const v = y / size;

    for (let x = 0; x < size; x++) {
      const u = x / size;

      const mottle = tileableFbm(u, v, 5, 5, 4, 1301, 0.54);
      const streak = tileableFbm(u, v * 0.35, 16, 4, 3, 1327, 0.52);
      const grain = tileableFbm(u, v, 36, 36, 2, 1361, 0.55);

      // Luminous sunlit golden-amber body with warm honey-apricot cheek blush
      const cheek = smoothstep(0.32, 0.78, Math.sin(u * Math.PI * 2 + 0.8) * 0.5 + 0.5) *
        smoothstep(0.18, 0.55, vTop) * (1 - smoothstep(0.68, 0.95, vTop));

      let r = lerp(206, 246, mottle * 0.65 + streak * 0.35);
      let g = lerp(146, 198, mottle * 0.6 + streak * 0.4);
      let b = lerp(28, 66, mottle * 0.55 + streak * 0.45);

      // Warm apricot-amber sunlit blush
      r = lerp(r, 242, cheek * 0.35);
      g = lerp(g, 148, cheek * 0.32);
      b = lerp(b, 44, cheek * 0.28);

      // Organic cinnamon-russet freckles & pear skin speckles
      const russetPatch = smoothstep(0.62, 0.82, tileableFbm(u, v, 8, 8, 3, 1381));
      const speckleCell = tileableWorley(u, v, 42, 42, 1409);
      const speckle = smoothstep(0.22, 0.06, speckleCell.d1) * smoothstep(0.35, 0.9, speckleCell.cellHash);

      const russetAmount = clamp(russetPatch * 0.42 + speckle * 0.65, 0, 0.85);
      r = lerp(r, 154 + grain * 26, russetAmount);
      g = lerp(g, 98 + grain * 22, russetAmount);
      b = lerp(b, 38 + grain * 14, russetAmount);

      const idx = (y * size + x) * 4;
      albedo[idx] = clamp(Math.round(r), 0, 255);
      albedo[idx + 1] = clamp(Math.round(g), 0, 255);
      albedo[idx + 2] = clamp(Math.round(b), 0, 255);
      albedo[idx + 3] = 255;

      const h = clamp(0.5 + (mottle - 0.5) * 0.14 + (grain - 0.5) * 0.12 + speckle * 0.10, 0, 1);
      heightField[y * size + x] = h;

      // Satin-waxy golden sheen (0.18..0.30), slightly rougher on russet speckles (0.56)
      roughField[y * size + x] = clamp(lerp(0.21 + grain * 0.09, 0.58, russetAmount), 0.14, 0.72);
    }
  }

  return {
    map: configureTexture(createCanvasFromRGBA(size, size, albedo), { isColor: true, repeat: true, anisotropy }),
    normalMap: configureTexture(buildNormalMapFromHeight(heightField, size, size, 2.0, true), { isColor: false, repeat: true, anisotropy }),
    roughnessMap: configureTexture(buildGrayscaleCanvas(roughField, size, size), { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 7. Organic Veined Botanical Leaf (leaf, 256x256)
// ---------------------------------------------------------------------------

function generateLeaf(anisotropy) {
  const size = 256;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const heightField = new Float32Array(size * size);
  const alphaField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    // v = 0 at base petiole (bottom of UV), v = 1 at pointed leaf tip (top of UV -> canvas y=0)
    const vTip = 1.0 - y / (size - 1);
    const v = y / size;

    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const dx = (u - 0.5) * 2.0; // -1..1 across leaf blade

      // Graceful pointed ovate botanical leaf silhouette with delicate margin serration
      // Petiole stem at vTip in [0.03, 0.12], blade in [0.10, 0.94]
      const t = clamp((vTip - 0.10) / 0.84, 0, 1);
      const baseHalfWidth = Math.sin(Math.pow(t, 0.74) * Math.PI) * 0.78 * (1.0 - 0.18 * t);
      const serration = Math.sin(t * Math.PI * 16) * 0.022 * Math.sin(t * Math.PI);
      const halfWidth = Math.max(0, baseHalfWidth + serration);

      const inBlade = vTip >= 0.10 && vTip <= 0.95;
      const bladeAlpha = inBlade ? 1.0 - smoothstep(halfWidth - 0.032, halfWidth + 0.012, Math.abs(dx)) : 0;

      // Short slender petiole stem at base
      const stemHalfW = 0.032 * (1.0 - clamp((vTip - 0.02) / 0.12, 0, 1) * 0.3);
      const inStem = vTip >= 0.02 && vTip <= 0.14;
      const stemAlpha = inStem ? 1.0 - smoothstep(stemHalfW - 0.012, stemHalfW + 0.012, Math.abs(dx)) : 0;

      const alpha = clamp(Math.max(bladeAlpha, stemAlpha), 0, 1);
      alphaField[y * size + x] = alpha;

      // Central midrib vein tapering toward tip
      const midribW = lerp(0.042, 0.010, t);
      const midrib = Math.exp(-((dx * dx) / (midribW * midribW))) * smoothstep(0.02, 0.12, vTip) * (1 - smoothstep(0.90, 0.96, vTip));

      // Pinnate curving lateral veins branching from midrib
      const absX = Math.abs(dx);
      const veinCoord = (t * 8.5 - Math.pow(absX, 0.85) * 2.45);
      const veinFrac = Math.abs(((veinCoord % 1) + 1) % 1 - 0.5) * 2;
      const lateralVein = Math.pow(clamp(1.0 - veinFrac * 4.2, 0, 1), 2.2) *
        smoothstep(0.02, 0.12, absX) * (1 - smoothstep(Math.max(0.05, halfWidth - 0.06), Math.max(0.06, halfWidth), absX));

      // Fine chlorophyll cellular noise
      const cellNoise = tileableFbm(u, v, 12, 12, 3, 1511, 0.55);

      // Height: raised midrib & lateral veins, slight cupped curvature across blade
      const bladeCup = (1.0 - clamp(absX / Math.max(0.08, halfWidth), 0, 1)) * 0.15;
      const h = clamp((0.45 + bladeCup + midrib * 0.34 + lateralVein * 0.18 + (cellNoise - 0.5) * 0.08) * (0.2 + 0.8 * alpha), 0, 1);
      heightField[y * size + x] = h;

      // Deep rich chlorophyll green warming slightly toward sunlit tip & veins
      let r = lerp(42, 74, t * 0.65 + cellNoise * 0.35);
      let g = lerp(88, 136, t * 0.6 + cellNoise * 0.4);
      let b = lerp(30, 48, t * 0.5 + cellNoise * 0.5);

      // Brighter chartreuse-yellowish veins
      const veinGlow = clamp(midrib * 0.85 + lateralVein * 0.55, 0, 1);
      r = lerp(r, 118, veinGlow * 0.62);
      g = lerp(g, 166, veinGlow * 0.62);
      b = lerp(b, 64, veinGlow * 0.55);

      // Subtle darker margin edge
      const marginShade = smoothstep(Math.max(0.04, halfWidth - 0.08), Math.max(0.05, halfWidth), absX);
      r *= 1 - marginShade * 0.18;
      g *= 1 - marginShade * 0.15;
      b *= 1 - marginShade * 0.18;

      const idx = (y * size + x) * 4;
      albedo[idx] = clamp(Math.round(r), 0, 255);
      albedo[idx + 1] = clamp(Math.round(g), 0, 255);
      albedo[idx + 2] = clamp(Math.round(b), 0, 255);
      albedo[idx + 3] = 255;
    }
  }

  return {
    map: configureTexture(createCanvasFromRGBA(size, size, albedo), { isColor: true, repeat: false, anisotropy }),
    normalMap: configureTexture(buildNormalMapFromHeight(heightField, size, size, 3.0, false), { isColor: false, repeat: false, anisotropy }),
    alphaMap: configureTexture(buildGrayscaleCanvas(alphaField, size, size), { isColor: false, repeat: false, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// 8. Fine Woody Stem Bark Texture (bark, 256x256)
// ---------------------------------------------------------------------------

function generateBark(anisotropy) {
  const size = 256;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const heightField = new Float32Array(size * size);
  const roughField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;

      // Vertical fibrous bark furrows
      const warp = tileableFbm(u, v, 4, 4, 2, 1601) * 0.08;
      const ridge = tileableFbm((u + warp) % 1, v, 20, 4, 4, 1627, 0.56);
      const fiber = tileableFbm(u, v, 36, 8, 3, 1657, 0.55);
      const lichen = smoothstep(0.74, 0.88, tileableFbm(u, v, 8, 8, 3, 1693));

      const h = clamp(ridge * 0.65 + fiber * 0.35, 0, 1);
      heightField[y * size + x] = h;

      // Warm chestnut / dark umber woody bark
      let r = lerp(52, 108, h);
      let g = lerp(38, 78, h);
      let b = lerp(26, 54, h);

      // Faint pale sage-gray lichen flecks
      r = lerp(r, 114, lichen * 0.45);
      g = lerp(g, 120, lichen * 0.45);
      b = lerp(b, 96, lichen * 0.45);

      const idx = (y * size + x) * 4;
      albedo[idx] = clamp(Math.round(r), 0, 255);
      albedo[idx + 1] = clamp(Math.round(g), 0, 255);
      albedo[idx + 2] = clamp(Math.round(b), 0, 255);
      albedo[idx + 3] = 255;

      roughField[y * size + x] = clamp(0.86 - h * 0.16 + lichen * 0.08, 0.62, 0.96);
    }
  }

  return {
    map: configureTexture(createCanvasFromRGBA(size, size, albedo), { isColor: true, repeat: true, anisotropy }),
    normalMap: configureTexture(buildNormalMapFromHeight(heightField, size, size, 3.8, true), { isColor: false, repeat: true, anisotropy }),
    roughnessMap: configureTexture(buildGrayscaleCanvas(roughField, size, size), { isColor: false, repeat: true, anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function createTextureLibrary(renderer) {
  const maxAniso = renderer?.capabilities?.getMaxAnisotropy
    ? Math.min(8, renderer.capabilities.getMaxAnisotropy())
    : 4;

  const snakeScales = generateSnakeScales(maxAniso);
  const snakeBelly = generateSnakeBelly(maxAniso);
  const stoneTileLight = generateStoneTile(maxAniso, 'light');
  const stoneTileDark = generateStoneTile(maxAniso, 'dark');
  const borderStone = generateBorderStone(maxAniso);
  const appleSkin = generateAppleSkin(maxAniso);
  const goldenFruit = generateGoldenFruit(maxAniso);
  const leaf = generateLeaf(maxAniso);
  const bark = generateBark(maxAniso);

  const allSets = [
    snakeScales,
    snakeBelly,
    stoneTileLight,
    stoneTileDark,
    borderStone,
    appleSkin,
    goldenFruit,
    leaf,
    bark,
  ];

  function dispose() {
    for (const set of allSets) {
      for (const tex of Object.values(set)) {
        if (tex && typeof tex.dispose === 'function') {
          tex.dispose();
        }
      }
    }
  }

  return {
    snakeScales,
    snakeBelly,
    stoneTileLight,
    stoneTileDark,
    borderStone,
    appleSkin,
    goldenFruit,
    leaf,
    bark,
    dispose,
  };
}

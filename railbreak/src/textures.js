import * as THREE from 'three';

// Procedural PBR surfaces. Each one is generated from a height field, so albedo, normal and
// roughness all describe the same cracks, stones and panel seams.

function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;

// Tileable value noise, u/v in 0..1
function makeNoise(seed) {
  const r = prng(seed);
  const lut = Float32Array.from({ length: 65536 }, () => r());
  const at = (x, y, fx, fy) => lut[((((y % fy) + fy) % fy) * 256 + (((x % fx) + fx) % fx)) & 65535];
  const noise = (u, v, fx, fy = fx) => {
    const x = u * fx;
    const y = v * fy;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const tx = x - xi;
    const ty = y - yi;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    return mix(
      mix(at(xi, yi, fx, fy), at(xi + 1, yi, fx, fy), sx),
      mix(at(xi, yi + 1, fx, fy), at(xi + 1, yi + 1, fx, fy), sx),
      sy
    );
  };
  noise.fbm = (u, v, f, oct = 4) => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    for (let i = 0; i < oct; i++) {
      sum += noise(u, v, f) * amp;
      norm += amp;
      amp *= 0.5;
      f = Math.min(256, f * 2);
    }
    return sum / norm;
  };
  return noise;
}

function finish(tex, srgb) {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function normalFromHeight(h, w, hgt, strength) {
  const out = new Uint8Array(w * hgt * 4);
  for (let y = 0; y < hgt; y++) {
    const yu = ((y + 1) % hgt) * w;
    const yd = ((y - 1 + hgt) % hgt) * w;
    for (let x = 0; x < w; x++) {
      const dx = (h[y * w + ((x + 1) % w)] - h[y * w + ((x - 1 + w) % w)]) * strength;
      const dy = (h[yu + x] - h[yd + x]) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * w + x) * 4;
      out[i] = (-dx * inv * 0.5 + 0.5) * 255;
      out[i + 1] = (-dy * inv * 0.5 + 0.5) * 255;
      out[i + 2] = (inv * 0.5 + 0.5) * 255;
      out[i + 3] = 255;
    }
  }
  return finish(new THREE.DataTexture(out, w, hgt), false);
}

// sample(u, v, out) writes out.h (height), out.r/g/b (sRGB 0..1), out.rough, out.metal
function surface(size, strength, sample) {
  const n = size * size;
  const h = new Float32Array(n);
  const col = new Uint8Array(n * 4);
  const orm = new Uint8Array(n * 4);
  const o = { h: 0, r: 0, g: 0, b: 0, rough: 1, metal: 0 };
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      sample(x / size, y / size, o);
      h[i] = o.h;
      const j = i * 4;
      col[j] = clamp01(o.r) * 255;
      col[j + 1] = clamp01(o.g) * 255;
      col[j + 2] = clamp01(o.b) * 255;
      col[j + 3] = 255;
      orm[j] = 255;
      orm[j + 1] = clamp01(o.rough) * 255;
      orm[j + 2] = clamp01(o.metal) * 255;
      orm[j + 3] = 255;
    }
  }
  const ormTex = finish(new THREE.DataTexture(orm, size, size), false);
  return {
    map: finish(new THREE.DataTexture(col, size, size), true),
    normalMap: normalFromHeight(h, size, size, strength),
    roughnessMap: ormTex,
    metalnessMap: ormTex,
  };
}

// Crushed granite ballast: jittered Voronoi stones, each with its own tilt and mineral tint
export function ballast() {
  const N = 52;
  const r = prng(11);
  const noise = makeNoise(12);
  const pts = Array.from({ length: N * N }, () => ({
    x: r(), y: r(), tone: r(), warm: r(), gx: r() - 0.5, gy: r() - 0.5, lift: r(),
  }));
  return surface(1024, 7, (u, v, o) => {
    const x = u * N;
    const y = v * N;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    let d1 = 9;
    let d2 = 9;
    let best = null;
    let bx = 0;
    let by = 0;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const p = pts[((yi + j + N) % N) * N + ((xi + i + N) % N)];
        const dx = xi + i + p.x - x;
        const dy = yi + j + p.y - y;
        const d = Math.abs(dx) * 0.35 + Math.sqrt(dx * dx + dy * dy) * 0.75;
        if (d < d1) {
          d2 = d1;
          d1 = d;
          best = p;
          bx = dx;
          by = dy;
        } else if (d < d2) d2 = d;
      }
    }
    const edge = smooth(0, 0.17, d2 - d1);
    const grain = noise(u, v, 256);
    const dirt = noise.fbm(u, v, 5, 4);
    o.h = edge * (0.55 + best.lift * 0.5) + (bx * best.gx + by * best.gy) * 1.1 + grain * 0.07;
    const tone = (0.34 + best.tone * 0.34) * (0.42 + 0.58 * edge) * (0.82 + grain * 0.3) * (0.72 + dirt * 0.5);
    o.r = tone * (1.02 + best.warm * 0.14);
    o.g = tone * (0.98 + best.warm * 0.05);
    o.b = tone * (0.97 - best.warm * 0.07);
    o.rough = 0.84 + grain * 0.14;
    o.metal = 0;
  });
}

export function concrete() {
  const noise = makeNoise(21);
  return surface(512, 3, (u, v, o) => {
    const big = noise.fbm(u, v, 3, 5);
    const fine = noise(u, v, 200);
    const pit = smooth(0.8, 0.9, noise(u, v, 90));
    const crack = 1 - smooth(0, 0.004, Math.abs(noise.fbm(u, v, 3, 5) - 0.5));
    const streak = noise(u, v, 40, 2);
    const seam = Math.min(Math.abs(u - 0.5), 0.5 - Math.abs(u - 0.5)) < 0.004 ? 1 : 0;
    o.h = fine * 0.12 - pit * 0.22 - crack * 0.15 - seam;
    const t = (0.63 + (big - 0.5) * 0.3 + (fine - 0.5) * 0.08 - streak * 0.1) * (1 - crack * 0.14) * (1 - pit * 0.25) * (1 - seam * 0.6);
    o.r = t * 1.03;
    o.g = t;
    o.b = t * 0.94;
    o.rough = 0.78 + fine * 0.15;
    o.metal = 0;
  });
}

export function asphalt() {
  const noise = makeNoise(31);
  return surface(512, 2.5, (u, v, o) => {
    const g = noise(u, v, 256);
    const patch = noise.fbm(u, v, 4, 4);
    o.h = g * 0.5;
    const t = 0.13 + g * 0.09 + (patch - 0.5) * 0.1;
    o.r = t;
    o.g = t;
    o.b = t * 1.04;
    o.rough = 0.86 - patch * 0.15;
    o.metal = 0;
  });
}

// Painted / galvanised steel with rust bleeding out of chips. `rust` 0..1
export function weatheredSteel(rgb, rust, seed, bare = false) {
  const noise = makeNoise(seed);
  return surface(512, 2, (u, v, o) => {
    const n = noise.fbm(u, v, 5, 5);
    const run = noise(u, v, 64, 3);
    const fine = noise(u, v, 220);
    const chip = smooth(1 - rust * 0.62, 1 - rust * 0.62 + 0.05, n * 0.8 + run * 0.2 + (fine - 0.5) * 0.12);
    const grime = noise.fbm(u, v, 3, 3) * 0.35 + run * 0.12;
    const paint = 1 - grime * 0.75;
    o.h = (1 - chip) * 0.4 + fine * 0.06 * (1 + chip * 3);
    const rr = 0.3 + fine * 0.16;
    o.r = mix(rgb[0] * paint, rr, chip);
    o.g = mix(rgb[1] * paint, rr * 0.54, chip);
    o.b = mix(rgb[2] * paint, rr * 0.3, chip);
    o.rough = mix(bare ? 0.4 + grime * 0.4 : 0.42 + grime * 0.5, 0.93, chip);
    o.metal = mix(bare ? 0.95 : 0.15, 0.1, chip);
  });
}

// Five-bar anti-slip tread plate
export function treadPlate() {
  const noise = makeNoise(41);
  return surface(512, 3.5, (u, v, o) => {
    const N = 10;
    const cx = u * N;
    const cy = v * N;
    const ix = Math.floor(cx);
    const iy = Math.floor(cy);
    const s = (ix + iy) % 2 ? 1 : -1;
    const dx = cx - ix - 0.5;
    const dy = cy - iy - 0.5;
    const a = (dx + s * dy) * 0.7071;
    const b = (dx - s * dy) * 0.7071;
    const bar = 1 - smooth(0.75, 1, Math.sqrt((a / 0.42) ** 2 + (b / 0.12) ** 2));
    const n = noise.fbm(u, v, 4, 5);
    const fine = noise(u, v, 200);
    o.h = bar * 0.9 + fine * 0.07;
    const t = 0.42 + bar * 0.2 - n * 0.24;
    const rust = smooth(0.6, 0.72, n) * (1 - bar * 0.8);
    o.r = mix(t, 0.33, rust);
    o.g = mix(t, 0.19, rust);
    o.b = mix(t * 1.02, 0.11, rust);
    o.rough = mix(0.5 - bar * 0.2 + n * 0.15, 0.9, rust);
    o.metal = mix(0.9, 0.15, rust);
  });
}

// Woven cloth with soft folds
export function fabric(rgb, seed, folds = 1) {
  const noise = makeNoise(seed);
  return surface(512, 2.4, (u, v, o) => {
    const weave = Math.sin(u * Math.PI * 2 * 90) * Math.sin(v * Math.PI * 2 * 90);
    const warp = noise.fbm(u, v, 3, 3) * 0.5;
    const fold = noise.fbm(u + warp * 0.2, v + warp * 0.35, 5, 3);
    const fuzz = noise(u, v, 240);
    o.h = weave * 0.09 + fold * 4 * folds + fuzz * 0.06;
    const t = 0.72 + weave * 0.06 + (fold - 0.5) * 0.7 * folds + (fuzz - 0.5) * 0.16;
    o.r = rgb[0] * t;
    o.g = rgb[1] * t;
    o.b = rgb[2] * t;
    o.rough = 0.88;
    o.metal = 0;
  });
}

// --- Canvas-drawn surfaces -------------------------------------------------------------------

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}
const canvasTex = (c, srgb) => finish(new THREE.CanvasTexture(c), srgb);
const grey = (v) => `rgb(${v},${v},${v})`;
const orm = (rough, metal) => `rgb(255,${Math.round(rough * 255)},${Math.round(metal * 255)})`;

function canvasHeightToNormal(c, strength) {
  const { width: w, height: h } = c;
  const px = c.getContext('2d').getImageData(0, 0, w, h).data;
  const f = new Float32Array(w * h);
  // Canvas rows run top-down while DataTexture rows run bottom-up
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f[(h - 1 - y) * w + x] = px[(y * w + x) * 4] / 255;
  return normalFromHeight(f, w, h, strength);
}

function speckle(g, w, h, count, rnd, alpha) {
  for (let i = 0; i < count; i++) {
    const v = rnd() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${rnd() * alpha})`;
    const s = 1 + rnd() * 3;
    g.fillRect(rnd() * w, rnd() * h, s, s);
  }
}

function streaks(g, w, h, count, rnd, alpha) {
  for (let i = 0; i < count; i++) {
    const x = rnd() * w;
    const y = rnd() * h * 0.8;
    const len = h * (0.1 + rnd() * 0.5);
    const gr = g.createLinearGradient(0, y, 0, y + len);
    gr.addColorStop(0, `rgba(20,16,12,${alpha * rnd()})`);
    gr.addColorStop(1, 'rgba(20,16,12,0)');
    g.fillStyle = gr;
    g.fillRect(x, y, 1 + rnd() * 5, len);
  }
}

// 8 bays x 8 floors. style: 'glass' | 'concrete' | 'brick'
export function facade(style, seed) {
  const S = 1024;
  const N = 8;
  const cell = S / N;
  const rnd = prng(seed);
  const [cc, c] = canvas(S, S);
  const [ec, e] = canvas(S, S);
  const [rc, r] = canvas(S, S);
  const [hc, h] = canvas(S, S);
  const wall = { glass: '#4d565c', concrete: '#a39c90', brick: '#80503e' }[style];
  c.fillStyle = wall;
  c.fillRect(0, 0, S, S);
  if (style === 'brick') {
    for (let y = 0; y < S; y += 8) {
      for (let x = (y / 8) % 2 ? -10 : 0; x < S; x += 20) {
        const t = rnd();
        c.fillStyle = `rgb(${105 + t * 45},${62 + t * 26},${46 + t * 18})`;
        c.fillRect(x + 1, y + 1, 18, 6);
      }
    }
  }
  speckle(c, S, S, 9000, rnd, 0.08);
  e.fillStyle = '#000';
  e.fillRect(0, 0, S, S);
  r.fillStyle = orm(style === 'glass' ? 0.4 : 0.88, style === 'glass' ? 0.7 : 0);
  r.fillRect(0, 0, S, S);
  h.fillStyle = grey(200);
  h.fillRect(0, 0, S, S);

  const m = style === 'glass' ? [5, 7, 5, 24] : style === 'concrete' ? [16, 26, 16, 34] : [28, 26, 28, 36];
  for (let fy = 0; fy < N; fy++) {
    const officeFloor = rnd() < 0.24;
    for (let fx = 0; fx < N; fx++) {
      const x = fx * cell + m[0];
      const y = fy * cell + m[1];
      const w = cell - m[0] - m[2];
      const hh = cell - m[1] - m[3];
      // Frame and reveal
      c.fillStyle = style === 'glass' ? '#2b3136' : '#d0cbc0';
      c.fillRect(x - 4, y - 4, w + 8, hh + 8);
      h.fillStyle = grey(230);
      h.fillRect(x - 4, y - 4, w + 8, hh + 8);
      h.fillStyle = grey(110);
      h.fillRect(x, y, w, hh);
      const gl = c.createLinearGradient(0, y, 0, y + hh);
      const t = rnd() * 14;
      // Coated curtain-wall glass mirrors the sky; older windows stay dark and dielectric
      const k0 = style === 'glass' ? 3.1 : 1;
      gl.addColorStop(0, `rgb(${(30 + t) * k0},${(38 + t) * k0},${(46 + t) * k0})`);
      gl.addColorStop(1, `rgb(${(15 + t) * k0 * 1.3},${(19 + t) * k0 * 1.3},${(24 + t) * k0 * 1.3})`);
      c.fillStyle = gl;
      c.fillRect(x, y, w, hh);
      r.fillStyle = orm(0.06 + rnd() * 0.08, style === 'glass' ? 0.9 : 0);
      r.fillRect(x, y, w, hh);

      const lit = officeFloor || rnd() < 0.22;
      const blind = rnd() < 0.4 ? rnd() * 0.75 : 0;
      if (blind > 0) {
        c.fillStyle = 'rgba(190,184,170,0.55)';
        c.fillRect(x, y, w, hh * blind);
      }
      if (lit) {
        const [a, b, d] = officeFloor ? [214, 228, 255] : rnd() < 0.75 ? [255, 186, 108] : [255, 226, 180];
        const k = 0.35 + rnd() * 0.65;
        const lg = e.createLinearGradient(0, y, 0, y + hh);
        lg.addColorStop(0, `rgb(${a * k},${b * k},${d * k})`);
        lg.addColorStop(1, `rgb(${a * k * 0.3},${b * k * 0.27},${d * k * 0.24})`);
        e.fillStyle = lg;
        e.fillRect(x, y, w, hh);
        e.fillStyle = 'rgba(0,0,0,0.6)'; // furniture and people silhouettes
        for (let q = 0; q < 4; q++) {
          const fh = hh * (0.1 + rnd() * 0.35);
          e.fillRect(x + rnd() * w * 0.85, y + hh - fh, w * (0.06 + rnd() * 0.18), fh);
        }
        if (blind > 0) {
          e.fillStyle = 'rgba(40,28,14,0.55)';
          e.fillRect(x, y, w, hh * blind);
        }
      }
      // Mullions
      const bars = style === 'glass' ? 1 : 2;
      for (let q = 1; q <= bars; q++) {
        const bx = x + (w * q) / (bars + 1) - 2;
        c.fillStyle = style === 'glass' ? '#23282c' : '#c4bfb4';
        c.fillRect(bx, y, 4, hh);
        e.fillStyle = '#000';
        e.fillRect(bx, y, 4, hh);
        h.fillStyle = grey(210);
        h.fillRect(bx, y, 4, hh);
      }
      if (style !== 'glass') {
        c.fillStyle = '#b5afa3';
        c.fillRect(x - 7, y + hh + 4, w + 14, 7);
        h.fillStyle = grey(255);
        h.fillRect(x - 7, y + hh + 4, w + 14, 7);
        c.fillStyle = 'rgba(0,0,0,0.3)';
        c.fillRect(x - 5, y + hh + 11, w + 10, 5);
        if (rnd() < 0.2) {
          c.fillStyle = '#bdbab2'; // window AC unit
          c.fillRect(x + w * 0.3, y + hh - 20, 38, 26);
          c.fillStyle = '#5b5a56';
          for (let q = 0; q < 5; q++) c.fillRect(x + w * 0.3 + 4, y + hh - 16 + q * 4, 30, 2);
          e.fillStyle = '#000';
          e.fillRect(x + w * 0.3, y + hh - 20, 38, 26);
          r.fillStyle = orm(0.6, 0.2);
          r.fillRect(x + w * 0.3, y + hh - 20, 38, 26);
        }
      }
    }
    c.fillStyle = 'rgba(0,0,0,0.2)';
    c.fillRect(0, (fy + 1) * cell - 3, S, 3);
  }
  streaks(c, S, S, 260, rnd, 0.3);
  const ormTex = canvasTex(rc, false);
  return {
    map: canvasTex(cc, true),
    emissiveMap: canvasTex(ec, true),
    normalMap: canvasHeightToNormal(hc, 3),
    roughnessMap: ormTex,
    metalnessMap: ormTex,
  };
}

// One door bay (about 4.6 m) of a stainless-steel metro car. Canvas top = roof line.
export function trainSide(stripe, seed) {
  const W = 1024;
  const H = 512;
  const rnd = prng(seed);
  const [cc, c] = canvas(W, H);
  const [ec, e] = canvas(W, H);
  const [rc, r] = canvas(W, H);
  const [hc, h] = canvas(W, H);
  c.fillStyle = '#b3b7ba';
  c.fillRect(0, 0, W, H);
  // Horizontal brushing
  for (let i = 0; i < 1400; i++) {
    const v = rnd() < 0.5 ? 60 : 255;
    c.fillStyle = `rgba(${v},${v},${v},${rnd() * 0.07})`;
    c.fillRect(rnd() * W, rnd() * H, 80 + rnd() * 300, 1);
  }
  r.fillStyle = orm(0.32, 1);
  r.fillRect(0, 0, W, H);
  h.fillStyle = grey(128);
  h.fillRect(0, 0, W, H);
  e.fillStyle = '#000';
  e.fillRect(0, 0, W, H);
  // Corrugated lower panel
  for (let y = 352; y < 470; y += 13) {
    const g = h.createLinearGradient(0, y, 0, y + 13);
    g.addColorStop(0, grey(90));
    g.addColorStop(0.5, grey(190));
    g.addColorStop(1, grey(90));
    h.fillStyle = g;
    h.fillRect(0, y, W, 13);
    c.fillStyle = 'rgba(0,0,0,0.16)';
    c.fillRect(0, y, W, 2);
  }
  // Livery bands
  const paint = (y, hh, col) => {
    c.fillStyle = col;
    c.fillRect(0, y, W, hh);
    r.fillStyle = orm(0.28, 0.1);
    r.fillRect(0, y, W, hh);
  };
  paint(304, 34, stripe);
  paint(341, 6, '#eceae4');
  paint(26, 16, stripe);

  const glass = (x, y, w, hh) => {
    c.fillStyle = '#16181a';
    c.beginPath();
    c.roundRect(x - 7, y - 7, w + 14, hh + 14, 15);
    c.fill();
    r.fillStyle = orm(0.7, 0);
    r.beginPath();
    r.roundRect(x - 7, y - 7, w + 14, hh + 14, 15);
    r.fill();
    h.fillStyle = grey(165);
    h.beginPath();
    h.roundRect(x - 7, y - 7, w + 14, hh + 14, 15);
    h.fill();
    h.fillStyle = grey(95);
    h.beginPath();
    h.roundRect(x, y, w, hh, 9);
    h.fill();
    r.fillStyle = orm(0.05, 0);
    r.beginPath();
    r.roundRect(x, y, w, hh, 9);
    r.fill();
    e.save();
    e.beginPath();
    e.roundRect(x, y, w, hh, 9);
    e.clip();
    const lg = e.createLinearGradient(0, y, 0, y + hh);
    lg.addColorStop(0, '#fff3dc');
    lg.addColorStop(0.16, '#a89a84');
    lg.addColorStop(1, '#3b362f');
    e.fillStyle = lg;
    e.fillRect(x, y, w, hh);
    // Grab poles, seat backs and a few standing passengers
    e.fillStyle = '#c9a53a';
    e.fillRect(x + w * 0.3, y, 4, hh);
    e.fillStyle = '#17324a';
    e.fillRect(x, y + hh * 0.74, w, hh * 0.3);
    const people = Math.floor(rnd() * 3);
    for (let p = 0; p < people; p++) {
      const px = x + w * (0.12 + rnd() * 0.76);
      const hy = y + hh * (0.3 + rnd() * 0.16);
      e.fillStyle = `rgb(${18 + rnd() * 30},${16 + rnd() * 22},${18 + rnd() * 26})`;
      e.beginPath();
      e.ellipse(px, hy, 12, 15, 0, 0, 7);
      e.fill();
      e.beginPath();
      e.ellipse(px, hy + 62, 29, 48, 0, 0, 7);
      e.fill();
    }
    e.restore();
  };
  glass(34, 92, 278, 168);
  glass(712, 92, 278, 168);
  // Double sliding door
  h.fillStyle = grey(70);
  h.fillRect(372, 56, 280, 420);
  h.fillStyle = grey(115);
  h.fillRect(380, 62, 264, 410);
  c.fillStyle = 'rgba(30,32,34,0.9)';
  c.fillRect(372, 56, 6, 420);
  c.fillRect(646, 56, 6, 420);
  c.fillRect(372, 56, 280, 6);
  glass(398, 92, 94, 200);
  glass(532, 92, 94, 200);
  c.fillStyle = '#111';
  c.fillRect(508, 62, 8, 412);
  c.fillStyle = '#d9b400';
  c.fillRect(380, 466, 264, 7);
  // Panel seams and rivets
  [340, 684, 1020].forEach((x) => {
    c.fillStyle = 'rgba(0,0,0,0.5)';
    c.fillRect(x, 44, 2, 430);
    h.fillStyle = grey(60);
    h.fillRect(x, 44, 3, 430);
    for (let y = 56; y < 470; y += 17) {
      h.fillStyle = grey(210);
      h.fillRect(x - 9, y, 4, 4);
      h.fillRect(x + 8, y, 4, 4);
    }
  });
  // Brake dust building up toward the bottom
  const dust = c.createLinearGradient(0, 330, 0, H);
  dust.addColorStop(0, 'rgba(64,46,32,0)');
  dust.addColorStop(1, 'rgba(52,38,27,0.72)');
  c.fillStyle = dust;
  c.fillRect(0, 330, W, H - 330);
  streaks(c, W, H, 90, rnd, 0.35);
  const ormTex = canvasTex(rc, false);
  return {
    map: canvasTex(cc, true),
    emissiveMap: canvasTex(ec, true),
    normalMap: canvasHeightToNormal(hc, 3),
    roughnessMap: ormTex,
    metalnessMap: ormTex,
  };
}

// Cab front, planar-projected over the nose
export function trainFront(stripe, sign, seed) {
  const S = 512;
  const rnd = prng(seed);
  const [cc, c] = canvas(S, S);
  const [ec, e] = canvas(S, S);
  const [rc, r] = canvas(S, S);
  c.fillStyle = '#d5d6d4';
  c.fillRect(0, 0, S, S);
  c.fillStyle = stripe;
  c.beginPath();
  c.moveTo(0, 262);
  c.quadraticCurveTo(256, 302, 512, 262);
  c.lineTo(512, 372);
  c.quadraticCurveTo(256, 420, 0, 372);
  c.fill();
  e.fillStyle = '#000';
  e.fillRect(0, 0, S, S);
  r.fillStyle = orm(0.3, 0.1);
  r.fillRect(0, 0, S, S);
  const blob = (g, col) => {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(62, 92);
    g.quadraticCurveTo(256, 66, 450, 92);
    g.lineTo(470, 240);
    g.quadraticCurveTo(256, 278, 42, 240);
    g.closePath();
    g.fill();
  };
  blob(c, '#0b0d0f');
  blob(r, orm(0.05, 0));
  // Dim cab interior
  const cab = e.createRadialGradient(256, 200, 10, 256, 200, 170);
  cab.addColorStop(0, '#241a10');
  cab.addColorStop(1, '#040302');
  blob(e, cab);
  c.fillStyle = '#23262a';
  c.fillRect(252, 78, 7, 186);
  // Wipers
  c.strokeStyle = '#050505';
  c.lineWidth = 5;
  [[150, 1], [362, -1]].forEach(([x, s]) => {
    c.beginPath();
    c.moveTo(x, 256);
    c.lineTo(x + s * 62, 136);
    c.stroke();
  });
  // Destination LED sign
  c.fillStyle = '#070707';
  c.fillRect(150, 34, 212, 36);
  e.font = 'bold 27px "Courier New", monospace';
  e.textAlign = 'center';
  e.textBaseline = 'middle';
  e.fillStyle = '#ff9a1c';
  e.fillText(sign, 256, 53);
  e.fillStyle = '#000';
  for (let x = 150; x < 362; x += 3) e.fillRect(x, 34, 1, 36);
  // Lamp housings
  [92, 420].forEach((x) => {
    c.fillStyle = '#1a1c1e';
    c.beginPath();
    c.roundRect(x - 52, 316, 104, 46, 20);
    c.fill();
    r.fillStyle = orm(0.12, 0.2);
    r.beginPath();
    r.roundRect(x - 52, 316, 104, 46, 20);
    r.fill();
  });
  // Lower skirt and coupler recess
  c.fillStyle = '#2a2c2e';
  c.fillRect(0, 432, S, 80);
  c.fillStyle = '#0c0c0c';
  c.fillRect(196, 424, 120, 60);
  r.fillStyle = orm(0.75, 0.3);
  r.fillRect(0, 432, S, 80);
  c.fillStyle = 'rgba(40,30,22,0.05)';
  for (let i = 0; i < 500; i++) c.fillRect(rnd() * S, 280 + rnd() * 232, 2 + rnd() * 5, 2 + rnd() * 9);
  streaks(c, S, S, 50, rnd, 0.35);
  const ormTex = canvasTex(rc, false);
  return { map: canvasTex(cc, true), emissiveMap: canvasTex(ec, true), roughnessMap: ormTex, metalnessMap: ormTex };
}

// Retro-reflective diagonal hazard sheeting; `label` adds a warning plate
export function hazard(colA, colB, label, seed) {
  const W = 1024;
  const H = label ? 512 : 256;
  const rnd = prng(seed);
  const [cc, c] = canvas(W, H);
  const [rc, r] = canvas(W, H);
  c.fillStyle = colA;
  c.fillRect(0, 0, W, H);
  c.fillStyle = colB;
  const p = W / 8;
  for (let x = -H; x < W + H; x += p) {
    c.beginPath();
    c.moveTo(x, H);
    c.lineTo(x + p / 2, H);
    c.lineTo(x + p / 2 + H, 0);
    c.lineTo(x + H, 0);
    c.fill();
  }
  if (label) {
    c.fillStyle = '#f2c413';
    c.fillRect(54, 92, W - 108, H - 184);
    c.strokeStyle = '#121212';
    c.lineWidth = 11;
    c.strokeRect(70, 108, W - 140, H - 216);
    c.fillStyle = '#121212';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold 104px "Arial Narrow", Arial, sans-serif';
    c.fillText(label[0], W / 2, H / 2 - 44, W - 190);
    c.font = 'bold 62px "Arial Narrow", Arial, sans-serif';
    c.fillText(label[1], W / 2, H / 2 + 56, W - 190);
  }
  // Scuffs down to bare metal, plus grime
  r.fillStyle = orm(0.42, 0);
  r.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    const x = rnd() * W;
    const y = rnd() < 0.6 ? (rnd() < 0.5 ? rnd() * 22 : H - rnd() * 22) : rnd() * H;
    const w = 3 + rnd() * 34;
    const hh = 1 + rnd() * 6;
    c.fillStyle = rnd() < 0.5 ? '#6f6a63' : '#5a3a26';
    c.fillRect(x, y, w, hh);
    r.fillStyle = orm(0.6, 0.5);
    r.fillRect(x, y, w, hh);
  }
  speckle(c, W, H, 3500, rnd, 0.12);
  streaks(c, W, H, 120, rnd, 0.42);
  const ormTex = canvasTex(rc, false);
  return { map: canvasTex(cc, true), roughnessMap: ormTex, metalnessMap: ormTex };
}

// Alpha-tested leaf spray for foliage cards
export function leaves() {
  const S = 512;
  const rnd = prng(71);
  const [cc, c] = canvas(S, S);
  c.clearRect(0, 0, S, S);
  for (let i = 0; i < 620; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * S * 0.44;
    const t = rnd();
    c.save();
    c.translate(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d);
    c.rotate(rnd() * 7);
    c.fillStyle = `rgb(${50 + t * 55},${78 + t * 62},${26 + t * 26})`;
    c.beginPath();
    c.ellipse(0, 0, 15 + rnd() * 7, 6 + rnd() * 3, 0, 0, 7);
    c.fill();
    c.fillStyle = 'rgba(20,34,10,0.4)';
    c.fillRect(-14, -1, 28, 1.2);
    c.restore();
  }
  const t = canvasTex(cc, true);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Soft radial falloff: contact shadows and lamp glow
export function softBlob() {
  const S = 128;
  const [cc, c] = canvas(S, S);
  const g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.62)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, S, S);
  const t = canvasTex(cc, false);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function coinFace() {
  const S = 256;
  const [hc, h] = canvas(S, S);
  h.fillStyle = grey(90);
  h.fillRect(0, 0, S, S);
  h.strokeStyle = grey(210);
  h.lineWidth = 14;
  h.beginPath();
  h.arc(128, 128, 112, 0, 7);
  h.stroke();
  h.fillStyle = grey(220);
  h.font = 'bold 150px Georgia, serif';
  h.textAlign = 'center';
  h.textBaseline = 'middle';
  h.filter = 'blur(1.5px)';
  h.fillText('R', 128, 136);
  return canvasHeightToNormal(hc, 5);
}

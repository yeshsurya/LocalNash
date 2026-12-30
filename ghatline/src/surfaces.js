import * as THREE from 'three';
import { mulberry32 as prng, clamp } from './rng.js';

// Surfaces with no scanned source: asphalt, city facades, soft blobs, water ripples, sign art.

const clamp01 = (v) => clamp(v, 0, 1);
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

// Worn highway asphalt: aggregate, oil staining, sealed cracks. One tile is 5 m.
export function asphalt() {
  const noise = makeNoise(31);
  const r = prng(7), N = 150, pts = Array.from({ length: N * N }, () => [r(), r(), r()]);
  return surface(1024, 2.6, (u, v, o) => {
    const x = u * N, y = v * N, xi = Math.floor(x), yi = Math.floor(y);
    let d1 = 9, tone = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const p = pts[((yi + j + N) % N) * N + ((xi + i + N) % N)], d = (xi + i + p[0] - x) ** 2 + (yi + j + p[1] - y) ** 2;
      if (d < d1) { d1 = d; tone = p[2]; }
    }
    const chip = 1 - smooth(0.05, 0.4, d1), big = noise.fbm(u, v, 3, 5), fine = noise(u, v, 256);
    const line = Math.abs(noise.fbm(u + noise(u, v, 9) * 0.02, v, 4, 4) - 0.5);
    const crack = big > 0.52 ? 1 - smooth(0, 0.0035, line) : 0;
    o.h = chip * (0.4 + tone * 0.5) - crack * 0.9 + fine * 0.1;
    const t = (0.27 + tone * chip * 0.17 + (big - 0.5) * 0.16 + fine * 0.04) * (1 - crack * 0.55);
    o.r = t * 1.02; o.g = t; o.b = t * 0.98; o.rough = 0.86 - big * 0.12 - chip * tone * 0.08; o.metal = 0;
  });
}

export function ripples() {
  const noise = makeNoise(77);
  return surface(256, 5, (u, v, o) => { o.h = noise.fbm(u, v, 6, 5) * 1.6 + noise.fbm(v, u, 11, 3) * 0.6; o.r = o.g = o.b = 1; o.rough = 1; }).normalMap;
}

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


// Hand-painted signs: truck tailboards, bus destinations, shops and hoardings. All invented.
export function glow() {
  const S = 128, [cc, c] = canvas(S, S), d = c.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const r = Math.hypot(x - 63.5, y - 63.5) / 63.5, a = Math.max(0, Math.exp(-r * 5.2) - 0.0055) * 0.9; d.data.set([255, 255, 255, Math.min(1, a + (r < 0.07 ? 0.5 : 0)) * 255], (y * S + x) * 4); }
  c.putImageData(d, 0, 0); const t = canvasTex(cc, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

export function sign(kind, seed) {
  const r = prng(seed), W = 1024, H = kind === 'truck' ? 640 : kind === 'hoarding' ? 460 : 200;
  const [cc, c] = canvas(W, H), pick = (a) => a[Math.floor(r() * a.length)];
  const text = (t, x, y, px, col, f = 'Georgia, serif', stroke) => {
    c.font = `bold ${px}px ${f}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (stroke) { c.lineWidth = px * 0.13; c.lineJoin = 'round'; c.strokeStyle = stroke; c.strokeText(t, x, y, W * 0.9); }
    c.fillStyle = col; c.fillText(t, x, y, W * 0.9);
  };
  if (kind === 'truck') {
    const bg = pick(['#c4501b', '#1d6b52', '#23508a']);
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.lineWidth = 26; c.strokeStyle = '#f0b81e'; c.strokeRect(22, 22, W - 44, H - 44); c.lineWidth = 8; c.strokeStyle = '#f4ead2'; c.strokeRect(52, 52, W - 104, H - 104);
    const flower = (x, y, s) => { for (let k = 0; k < 8; k++) { c.fillStyle = k % 2 ? '#e33b5a' : '#f7d64a'; c.beginPath(); c.ellipse(x + Math.cos(k * 0.785) * s, y + Math.sin(k * 0.785) * s, s * 0.62, s * 0.34, k * 0.785, 0, 7); c.fill(); } c.fillStyle = '#fff6dc'; c.beginPath(); c.arc(x, y, s * 0.4, 0, 7); c.fill(); };
    [[130, 130], [W - 130, 130], [130, H - 130], [W - 130, H - 130]].forEach(([x, y]) => flower(x, y, 38));
    for (let x = 230; x < W - 200; x += 70) { c.fillStyle = '#f7d64a'; c.beginPath(); c.moveTo(x, 78); c.lineTo(x + 20, 104); c.lineTo(x, 130); c.lineTo(x - 20, 104); c.fill(); }
    text('HORN  OK  PLEASE', W / 2, 250, 104, '#fff4d6', 'Georgia, serif', '#38140a');
    text(pick(['KEEP DISTANCE', 'SLOW DRIVE LONG LIFE', 'USE DIPPER AT NIGHT']), W / 2, 390, 66, '#f7d64a', 'Georgia, serif', '#38140a');
    text(pick(['GL 07 K 4182', 'GL 12 T 9035', 'GL 03 R 2716']), W / 2, 510, 54, '#fff', 'Arial, sans-serif');
  } else if (kind === 'hoarding') {
    const [bg, ink, a, b] = pick([['#f2b705', '#14110a', 'CHAI', 'ROAD-SIDE STRONG'], ['#0d4f6b', '#f4efe2', 'NILA TYRES', 'GRIPS LIKE GRANDMA'], ['#b3262b', '#fff3da', 'MIRCHI MASALA', 'NOT FOR BEGINNERS'], ['#1d5b3a', '#f7e9b8', 'PANCHAM HOTEL', 'ROOMS  MEALS  PARKING']]);
    c.fillStyle = bg; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.arc(W * 0.86, H * 0.2, 260, 0, 7); c.fill();
    text(a, W / 2, H * 0.42, 170, ink, '"Arial Narrow", Arial, sans-serif'); text(b, W / 2, H * 0.76, 62, ink, 'Arial, sans-serif');
  } else {
    const [bg, a] = pick([['#1c5f8a', 'SRI DURGA DHABA'], ['#a8321f', 'HOTEL ANNAPURNA'], ['#266a3c', 'KAVERI TEA STALL'], ['#c98a10', 'RAJU PUNCTURE SHOP']]);
    c.fillStyle = bg; c.fillRect(0, 0, W, H); c.strokeStyle = '#f5e8c4'; c.lineWidth = 10; c.strokeRect(14, 14, W - 28, H - 28); text(a, W / 2, H / 2 + 4, 104, '#fff7df', 'Georgia, serif', 'rgba(0,0,0,.45)');
  }
  speckle(c, W, H, 3000, r, 0.12); streaks(c, W, H, 90, r, 0.35);
  const t = canvasTex(cc, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

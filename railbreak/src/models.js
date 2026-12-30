import * as THREE from 'three';
import * as T from './textures.js';
import { makeCurvedMaterial } from './curve.js';
import { bar, box, cyl, loft, merge, planarUV, sweep } from './geometry.js';

// All geometry here is built once and shared by every chunk.

const LANES = [-2.75, 0, 2.75];
export const RAIL_TOP = 0.15;

function prng(seed) {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

const std = (props, wet = 0) => makeCurvedMaterial(new THREE.MeshStandardMaterial(props), wet);
const glow = (hex, k) =>
  makeCurvedMaterial(new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) }));

export function buildMaterials() {
  const pbr = (maps, extra = {}, wet = 0) => std({ ...maps, roughness: 1, metalness: 1, ...extra }, wet);
  const blob = T.softBlob();
  const facades = [T.facade('concrete', 5), T.facade('glass', 6), T.facade('brick', 7)];
  const concrete = T.concrete();
  return {
    ballast: pbr(T.ballast(), { normalScale: new THREE.Vector2(1.3, 1.3) }, 1),
    concrete: pbr(concrete, {}, 2),
    sleeper: pbr(concrete, { color: 0xe6dfd2 }, 1),
    asphalt: pbr(T.asphalt(), {}, 2),
    railSide: pbr(T.weatheredSteel([0.3, 0.24, 0.2], 0.85, 51), {}, 1),
    railTop: std({ color: 0xc9ccd0, roughness: 0.16, metalness: 1 }),
    steel: pbr(T.weatheredSteel([0.4, 0.43, 0.44], 0.5, 52), {}, 1),
    galv: pbr(T.weatheredSteel([0.62, 0.64, 0.65], 0.28, 53, true)),
    dark: std({ color: 0x17181a, roughness: 0.75, metalness: 0.35 }),
    rubber: std({ color: 0x121212, roughness: 0.92 }),
    tread: pbr(T.treadPlate(), {}, 1),
    accent: std({ color: 0x000000, emissive: 0x59d8ff, emissiveIntensity: 2.4 }),
    accent2: std({ color: 0x000000, emissive: 0xff5a3c, emissiveIntensity: 2.4 }),
    lamp: std({ color: 0x222222, emissive: 0xfff0d8, emissiveIntensity: 6 }),
    headlight: glow(0xfff2da, 9),
    amber: glow(0xff9a1a, 5),
    red: glow(0xff2a18, 5),
    facades: facades.map((f) => pbr(f, { emissive: 0xffffff, emissiveIntensity: 1 })),
    trainLocal: pbr(T.trainSide('#1d5fa8', 61), { emissive: 0xffffff, emissiveIntensity: 1 }),
    trainExpress: pbr(T.trainSide('#b3261e', 62), { emissive: 0xffffff, emissiveIntensity: 1 }),
    frontLocal: pbr(T.trainFront('#1d5fa8', 'NOT IN SERVICE', 63), { emissive: 0xffffff, emissiveIntensity: 1.3 }),
    frontExpress: pbr(T.trainFront('#b3261e', 'EXPRESS', 64), { emissive: 0xffffff, emissiveIntensity: 1.8 }),
    trainRoof: pbr(T.weatheredSteel([0.5, 0.51, 0.51], 0.32, 54), {}, 1),
    hazard: pbr(T.hazard('#efece4', '#c3231a', null, 65)),
    warning: pbr(T.hazard('#191919', '#f0c010', ['LOW CLEARANCE', 'ROLL UNDER  1.1 m'], 66)),
    yellow: pbr(T.weatheredSteel([0.86, 0.62, 0.05], 0.4, 55)),
    leaves: std({ map: T.leaves(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.65 }),
    bark: std({ color: 0x4a3b2e, roughness: 0.95 }),
    gold: std({
      color: 0xffc04a, metalness: 1, roughness: 0.2, normalMap: T.coinFace(),
      emissive: 0xff9a1a, emissiveIntensity: 0.12, // keeps coins readable at night
    }),
    contact: makeCurvedMaterial(new THREE.MeshBasicMaterial({
      color: 0x000000, alphaMap: blob, transparent: true, opacity: 0.72, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    })),
    halo: makeCurvedMaterial(new THREE.MeshBasicMaterial({
      color: 0xffe2b8, map: blob, transparent: true, opacity: 0.4, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false,
    })),
  };
}

// --- Permanent way: identical in every chunk -------------------------------------------------

export function buildTrackModule(len) {
  const mid = -len / 2;
  const out = {};

  // Ballast bed with a gentle, chunk-periodic undulation
  const bed = new THREE.PlaneGeometry(10.1, len, 40, 48).rotateX(-Math.PI / 2);
  const p = bed.attributes.position;
  const uv = bed.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const k = (z / len) * Math.PI * 2;
    const between = Math.min(...LANES.map((l) => Math.abs(x - l)));
    p.setY(i, -0.11 + Math.sin(k * 7 + x * 3.1) * 0.018 + Math.sin(k * 11 - x * 5) * 0.014 + (between > 1.2 ? 0.05 : 0));
    uv.setXY(i, x / 2.1, (z / len) * 15);
  }
  bed.computeVertexNormals();
  bed.translate(0, 0, mid);
  out.ballast = bed;

  const sleepers = [];
  const clips = [];
  const count = 50;
  for (let i = 0; i < count; i++) {
    const z = -(i + 0.5) * (len / count);
    LANES.forEach((lx) => {
      // Tapered top edges, as on a cast concrete sleeper
      sleepers.push(planarUV(sweep(
        [[0.14, -0.14], [0.105, 0], [-0.105, 0], [-0.14, -0.14]], -1.12, 1.12, 1, () => [0, 0], true
      ).rotateY(Math.PI / 2).translate(lx, 0, z), 0.4));
      [-0.72, 0.72].forEach((ox) => {
        clips.push(box(0.09, 0.035, 0.13, lx + ox - 0.11, 0.015, z));
        clips.push(box(0.09, 0.035, 0.13, lx + ox + 0.11, 0.015, z));
      });
    });
  }
  out.sleeper = merge(sleepers);

  const sides = [...clips];
  const tops = [];
  LANES.forEach((lx) => {
    [-0.72, 0.72].forEach((ox) => {
      const c = lx + ox;
      [-1, 1].forEach((s) => {
        const prof = [[0.07, 0], [0.07, 0.012], [0.012, 0.03], [0.012, 0.1], [0.036, 0.115], [0.036, 0.148]].map(
          ([x, y]) => [c + s * x, y]
        );
        sides.push(sweep(s > 0 ? prof : prof.reverse(), -len, 0, 12, (x, y, z) => [z * 0.8, y * 4], true));
      });
      tops.push(box(0.07, 0.006, len, c, RAIL_TOP - 0.003, mid, 1, 12));
    });
  });
  out.railSide = merge(sides);
  out.railTop = merge(tops);

  // Walkway slab, cable trough and parapet on both sides
  const conc = [];
  const steel = [];
  const led = [];
  [-1, 1].forEach((s) => {
    conc.push(box(0.95, 0.4, len, s * 5.45, 0.0, mid, 0.4, 12));
    conc.push(box(0.26, 1.5, len, s * 6.02, 0.35, mid, 0.4, 12));
    conc.push(box(0.36, 0.1, len, s * 6.02, 1.14, mid, 0.4, 12));
    conc.push(box(0.5, 2.4, len, s * 6.1, -1.2, mid, 0.4, 12));
    for (let i = 0; i < 20; i++) conc.push(box(0.4, 0.05, 1.56, s * 5.62, 0.225, -(i + 0.5) * 1.6, 0.4));
    [0.55, 0.68, 0.8].forEach((y) => steel.push(box(0.045, 0.05, len, s * 5.87, y, mid, 1, 12)));
    for (let i = 0; i < 16; i++) steel.push(box(0.09, 0.42, 0.04, s * 5.87, 0.68, -(i + 0.5) * 2));
    led.push(box(0.02, 0.05, len, s * 4.965, 0.13, mid, 1, 12));
  });
  out.concrete = merge(conc);
  out.accent = merge(led);

  // Lattice gantry with catenary
  const lamps = [];
  const wires = [];
  [-1, 1].forEach((s) => {
    const x = s * 6.55;
    [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]].forEach(([a, b]) =>
      steel.push(bar([x + a, -2, mid + b], [x + a, 9.4, mid + b], 0.075))
    );
    for (let i = 0; i < 12; i++) {
      const y = -1.6 + i * 0.9;
      const f = i % 2 ? 1 : -1;
      [-0.22, 0.22].forEach((q) => {
        steel.push(bar([x - 0.22 * f, y, mid + q], [x + 0.22 * f, y + 0.9, mid + q], 0.035));
        steel.push(bar([x + q, y, mid - 0.22 * f], [x + q, y + 0.9, mid + 0.22 * f], 0.035));
      });
    }
    lamps.push(box(0.75, 0.05, 0.28, s * 3.9, 8.33, mid + 0.42));
    steel.push(box(0.85, 0.12, 0.36, s * 3.9, 8.42, mid + 0.42));
  });
  [[8.75, 0.22], [8.75, -0.22], [9.35, 0.22], [9.35, -0.22]].forEach(([y, z]) =>
    steel.push(bar([-6.7, y, mid + z], [6.7, y, mid + z], 0.085))
  );
  for (let i = 0; i < 18; i++) {
    const x = -6.4 + i * 0.711;
    const f = i % 2;
    [-0.22, 0.22].forEach((z) =>
      steel.push(bar([x, f ? 8.75 : 9.35, mid + z], [x + 0.711, f ? 9.35 : 8.75, mid + z], 0.035))
    );
  }
  const ins = [];
  LANES.forEach((lx) => {
    wires.push(box(0.022, 0.022, len, lx, 8.05, mid, 1, 12));
    // Messenger wire sags between gantries, with droppers down to the contact wire
    for (let i = 0; i < 12; i++) {
      const sag = (t) => 8.62 - 0.4 * 4 * t * (1 - t);
      const a = i / 12;
      const b = (i + 1) / 12;
      const z = (t) => mid - t * len;
      wires.push(bar([lx, sag(a), z(a)], [lx, sag(b), z(b)], 0.02));
      if (i % 2) wires.push(bar([lx, 8.05, z(a)], [lx, sag(a), z(a)], 0.01));
    }
    for (let i = 0; i < 4; i++) ins.push(cyl(0.075 - (i % 2) * 0.02, 0.035, 'y', lx, 8.63 + i * 0.035, mid, 10));
  });
  out.dark = merge([...wires, ...ins]);
  out.steel = merge(steel);
  out.lamp = merge(lamps);

  const road = new THREE.PlaneGeometry(190, len, 24, 12).rotateX(-Math.PI / 2);
  road.translate(0, -2, mid);
  out.asphalt = planarUV(road, 0.25);
  return out;
}

// --- City ------------------------------------------------------------------------------------

const FU = 1 / 24;
const FV = 1 / 25.6;
function facadeBox(w, h, d, x, y0, z, rnd) {
  const g = new THREE.BoxGeometry(w, h, d, 1, 1, 3);
  g.translate(0, h / 2, 0);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = g.attributes.uv;
  const ou = Math.floor(rnd() * 8) / 8;
  const ov = Math.floor(rnd() * 8) / 8;
  // Whole window bays only, so no window is sliced at a corner
  const bays = (len) => Math.max(1, Math.round(len / 3)) * 3;
  for (let i = 0; i < p.count; i++) {
    const side = Math.abs(n.getX(i)) > 0.5;
    if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, 0.002, 0.002);
    else {
      const t = side ? p.getZ(i) / d + 0.5 : p.getX(i) / w + 0.5;
      uv.setXY(i, ou + t * bays(side ? d : w) * FU, ov + p.getY(i) * FV);
    }
  }
  return g.translate(x, y0, z);
}

// Prototype towers centred on x = z = 0 with their base at y = 0
export function buildBuildings() {
  const rnd = prng(977);
  return Array.from({ length: 12 }, (_, i) => {
    const w = 5 + rnd() * 4.5;
    const h = 13 + rnd() * 21;
    const d = 9.5 + rnd() * 3.5;
    const walls = [facadeBox(w, h, d, 0, 0, 0, rnd)];
    const trim = [
      box(w + 0.5, 0.5, d + 0.5, 0, 4.2, 0, 0.4),
      box(w + 0.35, 0.7, 0.25, 0, h + 0.2, d / 2, 0.4),
      box(w + 0.35, 0.7, 0.25, 0, h + 0.2, -d / 2, 0.4),
      box(0.25, 0.7, d + 0.35, w / 2, h + 0.2, 0, 0.4),
      box(0.25, 0.7, d + 0.35, -w / 2, h + 0.2, 0, 0.4),
      box(w * 0.4, 2.4, d * 0.3, w * 0.1, h + 1.2, -d * 0.2, 0.4),
    ];
    const metal = [];
    for (let q = 0; q < 4; q++) {
      metal.push(box(1.1, 0.9, 1.4, (rnd() - 0.5) * w * 0.7, h + 0.45, (rnd() - 0.5) * d * 0.7));
    }
    metal.push(bar([w * 0.2, h + 2, -d * 0.2], [w * 0.2, h + 6 + rnd() * 3, -d * 0.2], 0.09));
    if (rnd() < 0.45) {
      // Rooftop water tank
      metal.push(cyl(1.15, 2.1, 'y', -w * 0.2, h + 2.6, d * 0.2, 18));
      metal.push(planarUV(new THREE.ConeGeometry(1.3, 0.7, 18).translate(-w * 0.2, h + 4, d * 0.2)));
      [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]].forEach(([a, b]) =>
        metal.push(bar([-w * 0.2 + a, h, d * 0.2 + b], [-w * 0.2 + a, h + 1.6, d * 0.2 + b], 0.12))
      );
    }
    if (rnd() < 0.6) {
      // Fire escape on both flanks, so either side can face the track
      [-1, 1].forEach((s) => {
        const x = s * (w / 2 + 0.55);
        for (let f = 1; f < Math.min(8, h / 3.2 - 1); f++) {
          const y = 2 + f * 3.2;
          metal.push(box(1, 0.06, 3.4, x, y, 0));
          metal.push(bar([x + s * 0.48, y + 0.95, -1.7], [x + s * 0.48, y + 0.95, 1.7], 0.05));
          [-1.7, 0, 1.7].forEach((z) => metal.push(bar([x + s * 0.48, y, z], [x + s * 0.48, y + 0.95, z], 0.04)));
          metal.push(bar([x, y, f % 2 ? -1.5 : 1.5], [x, y + 3.2, f % 2 ? 1.5 : -1.5], 0.09));
        }
      });
    }
    return { w, h, d, style: i % 3, walls: merge(walls), trim: merge(trim), metal: merge(metal) };
  });
}

// Mid-distance skyline: two arrangements, one merged mesh per facade style
export function buildSkyline(len) {
  return [401, 733].map((seed) => {
    const rnd = prng(seed);
    const lists = [[], [], []];
    [-1, 1].forEach((s) => {
      for (let i = 0; i < 5; i++) {
        const w = 9 + rnd() * 10;
        const h = 18 + rnd() * 46;
        const g = facadeBox(w, h, 9 + rnd() * 7, s * (27 + i * 13 + rnd() * 7), -2, -rnd() * len, rnd);
        lists[Math.floor(rnd() * 2.4)].push(g);
      }
    });
    return lists.map((l) => (l.length ? merge(l) : null));
  });
}

export function buildTrees() {
  return [31, 57, 83].map((seed) => {
    const rnd = prng(seed);
    const cards = [];
    const wood = [loft([
      { y: 0, rx: 0.2, rz: 0.2 }, { y: 1.4, rx: 0.13, rz: 0.13, x: 0.05 },
      { y: 3, rx: 0.1, rz: 0.1, x: -0.06 }, { y: 4.6, rx: 0.04, rz: 0.04 },
    ], 8)];
    const centre = new THREE.Vector3(0, 4.3, 0);
    for (let i = 0; i < 190; i++) {
      const dir = new THREE.Vector3(rnd() - 0.5, (rnd() - 0.4) * 1.1, rnd() - 0.5).normalize();
      const at = centre.clone().add(dir.clone().multiply(new THREE.Vector3(1.15, 1.6, 1.4)).multiplyScalar(0.35 + rnd() * 0.75));
      const s = 0.55 + rnd() * 0.5;
      const g = new THREE.PlaneGeometry(s, s);
      g.rotateX(rnd() * 6);
      g.rotateY(rnd() * 6);
      g.translate(at.x, at.y, at.z);
      // Point normals away from the crown so it shades as one volume
      const p = g.attributes.position;
      for (let v = 0; v < 4; v++) {
        const nn = new THREE.Vector3().fromBufferAttribute(p, v).sub(centre).normalize();
        g.attributes.normal.setXYZ(v, nn.x, nn.y, nn.z);
      }
      cards.push(g);
      if (i % 24 === 0) wood.push(bar([0, 2.4 + rnd(), 0], [at.x, at.y, at.z], 0.05));
    }
    return { leaves: merge(cards), bark: merge(wood) };
  });
}

// --- Rolling stock ---------------------------------------------------------------------------

const SIDE = [[1.07, 0.42], [1.12, 0.85], [1.125, 2.35], [1.085, 2.72]];
const ROOF = [[1.085, 2.72], [1.0, 2.9], [0.84, 3.03], [0.55, 3.11], [0, 3.14], [-0.55, 3.11], [-0.84, 3.03], [-1.0, 2.9], [-1.085, 2.72]];
const NOSE = 0.55;

export function buildTrain(length) {
  const L = length / 2;
  const zb = L - NOSE;
  const bays = Math.round((length - NOSE * 2) / 4.4);
  const sideUV = (x, y, z) => [((z + zb) / (zb * 2)) * bays, (y - 0.42) / 2.3];
  const side = merge([
    sweep(SIDE, -zb, zb, 8, sideUV),
    sweep(SIDE.map(([x, y]) => [-x, y]).reverse(), -zb, zb, 8, sideUV),
  ]);

  const roofParts = [sweep(ROOF, -zb, zb, 8, (x, y, z) => [x * 0.5, z * 0.5])];
  for (let z = -zb + 0.6; z < zb - 0.3; z += 0.8) {
    [-0.72, 0.72].forEach((x) => roofParts.push(box(0.46, 0.02, 0.05, x, 3.085, z)));
  }
  [-0.7, 0.7].forEach((x) => {
    roofParts.push(box(0.44, 0.13, 2, x, 3.12, -zb * 0.45));
    roofParts.push(box(0.44, 0.13, 2, x, 3.12, zb * 0.5));
  });
  const roof = merge(roofParts);
  const tread = box(0.72, 0.02, zb * 2 - 0.2, 0, 3.145, 0, 1.1, 8);

  // Nose: shrink the closed body outline forward along a quarter ellipse, then cap it
  const outline = [...SIDE, ...ROOF.slice(1), ...SIDE.map(([x, y]) => [-x, y]).reverse().slice(1)];
  const pos = [];
  const uv = [];
  const idx = [];
  const rings = 7;
  const n = outline.length;
  const put = (x, y, z) => {
    pos.push(x, y, z);
    uv.push(x / 2.25 + 0.5, (y - 0.42) / 2.73);
  };
  for (let k = 0; k < rings; k++) {
    const a = (k / (rings - 1)) * Math.PI * 0.5;
    const s = 1 - 0.17 * (1 - Math.cos(a));
    outline.forEach(([x, y]) => put(x * s, 1.55 + (y - 1.55) * s, zb + NOSE * Math.sin(a) * 0.94));
  }
  for (let k = 0; k < rings - 1; k++) {
    for (let i = 0; i < n; i++) {
      const a = k * n + i;
      const b = k * n + ((i + 1) % n);
      idx.push(a, b, a + n, b, b + n, a + n);
    }
  }
  const last = (rings - 1) * n;
  put(0, 1.55, L);
  for (let i = 0; i < n; i++) idx.push(last + i, last + ((i + 1) % n), rings * n);
  const nose = new THREE.BufferGeometry();
  nose.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  nose.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  nose.setIndex(idx);
  nose.computeVertexNormals();
  const front = merge([nose.clone().rotateY(Math.PI), nose]);

  // Underframe, bogies, coupler
  const dark = [box(1.9, 0.26, length - 1.2, 0, 0.42, 0, 1, 6)];
  const steel = [];
  for (let z = -zb * 0.35; z <= zb * 0.36; z += 1.7) dark.push(box(1.95, 0.34, 1.3, 0, 0.35, z));
  [-1, 1].forEach((e) => {
    const bz = e * (L - 2.6);
    [-0.92, 0.92].forEach((x) => {
      dark.push(box(0.16, 0.2, 2.6, x, 0.5, bz));
      dark.push(cyl(0.13, 0.12, 'x', x * 1.06, 0.48, bz - 0.95, 12));
      dark.push(cyl(0.13, 0.12, 'x', x * 1.06, 0.48, bz + 0.95, 12));
    });
    [-0.95, 0.95].forEach((dz) =>
      [-0.72, 0.72].forEach((x) => steel.push(cyl(0.36, 0.13, 'x', x, RAIL_TOP + 0.36, bz + dz, 24)))
    );
    dark.push(box(0.34, 0.26, 0.5, 0, 0.58, e * (L - 0.2)));
    dark.push(box(1.5, 0.05, 0.3, 0, 0.3, e * (L - 0.35)));
  });

  const lights = merge([-0.7, 0.7].flatMap((x) => [
    cyl(0.075, 0.02, 'z', x - 0.1, 1.3, L - 0.012),
    cyl(0.075, 0.02, 'z', x + 0.1, 1.3, L - 0.012),
  ]));
  const halo = merge([-0.7, 0.7].map((x) => new THREE.PlaneGeometry(1.25, 1.25).translate(x, 1.3, L + 0.06)));
  const contact = new THREE.PlaneGeometry(3.7, length + 1.4, 1, 8).rotateX(-Math.PI / 2).translate(0, 0.02, 0);
  // Light pool thrown on the ballast ahead of a running train
  const beam = new THREE.PlaneGeometry(3.2, 13, 1, 6).rotateX(-Math.PI / 2).translate(0, 0.17, L + 5);
  return { side, roof, tread, front, dark: merge(dark), steel: merge(steel), lights, halo, contact, beam };
}

// --- Obstacles -------------------------------------------------------------------------------

// Local origin: foot of the slope at y = 0, rising toward -Z
export function buildRamp(width, height, length) {
  const slope = Math.atan2(height, length);
  const len = Math.hypot(height, length);
  const place = (g) => planarUV(g).rotateX(slope).translate(0, height / 2, -length / 2);
  const slab = (w, h, d, x, y) => place(new THREE.BoxGeometry(w, h, d, 1, 1, 5).translate(x, y, 0));
  const tread = slab(width, 0.05, len, 0, -0.03);
  const yellow = [slab(0.1, 0.16, len, -width / 2, 0), slab(0.1, 0.16, len, width / 2, 0)];
  const steel = [slab(0.08, 0.24, len, -width / 2 + 0.12, -0.17), slab(0.08, 0.24, len, width / 2 - 0.12, -0.17)];
  for (let i = 1; i <= 4; i++) {
    const z = (-length * i) / 4 + 0.1;
    const y = (height * i) / 4 - 0.25;
    [-1, 1].forEach((s) => {
      const x = s * (width / 2 - 0.12);
      steel.push(bar([x, 0, z], [x, y, z], 0.1));
      if (i > 1) steel.push(bar([x, 0.05, z], [x, y - height / 4, z + length / 4], 0.055));
    });
    steel.push(bar([-width / 2 + 0.12, y - 0.05, z], [width / 2 - 0.12, y - 0.05, z], 0.08));
  }
  // Lit chevrons pointing up the deck
  const accent = [];
  for (let i = 0; i < 5; i++) {
    const z = len * 0.36 - i * 1.3;
    [-1, 1].forEach((s) => {
      const g = new THREE.BoxGeometry(0.6, 0.012, 0.06).rotateY(-s * 0.6).translate(s * 0.29, 0.002, z);
      accent.push(place(g));
    });
  }
  const contact = new THREE.PlaneGeometry(width + 1.2, length + 0.6).rotateX(-Math.PI / 2).translate(0, 0.02, -length / 2 - 0.2);
  return { tread, yellow: merge(yellow), steel: merge(steel), accent: merge(accent), contact };
}

function panel(w, h, d, y, z = 0) {
  // One texture repeat across the front and back faces
  const g = new THREE.BoxGeometry(w, h, d).translate(0, y, z);
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) if (Math.abs(n.getZ(i)) < 0.5) g.attributes.uv.setXY(i, 0.01, 0.99);
  return g;
}

export function buildLowBarrier() {
  const steel = [];
  [-0.92, 0.92].forEach((x) => {
    steel.push(bar([x, 0, -0.32], [x, 1.02, 0], 0.06), bar([x, 0, 0.32], [x, 1.02, 0], 0.06));
    steel.push(bar([x, 0.25, -0.24], [x, 0.25, 0.24], 0.045));
    steel.push(box(0.14, 0.03, 0.8, x, 0.015, 0));
  });
  const amber = [-0.92, 0.92].map((x) => cyl(0.07, 0.05, 'z', x, 1.11, 0.02, 16));
  const dark = [-0.92, 0.92].map((x) => box(0.17, 0.09, 0.09, x, 1.03, 0));
  const contact = new THREE.PlaneGeometry(2.9, 1.6).rotateX(-Math.PI / 2).translate(0, 0.02, 0);
  return {
    hazard: merge([panel(2.3, 0.3, 0.05, 0.86, 0.07), panel(2.3, 0.3, 0.05, 0.42, 0.17)]),
    galv: merge(steel), amber: merge(amber), dark: merge(dark), contact,
  };
}

export function buildHighGate() {
  const steel = [];
  [-1.1, 1.1].forEach((x) => {
    steel.push(box(0.14, 2.95, 0.05, x, 1.47, -0.07), box(0.14, 2.95, 0.05, x, 1.47, 0.07), box(0.04, 2.95, 0.12, x, 1.47, 0));
    steel.push(box(0.34, 0.04, 0.42, x, 0.02, 0));
    steel.push(bar([x, 0.1, -0.5], [x, 1.1, -0.05], 0.06));
  });
  steel.push(box(2.36, 0.14, 0.16, 0, 2.9, 0));
  const chains = [-0.7, 0.7].map((x) => bar([x, 2.6, 0], [x, 2.88, 0], 0.03));
  const contact = new THREE.PlaneGeometry(3, 1.4).rotateX(-Math.PI / 2).translate(0, 0.02, 0);
  return {
    warning: panel(2.14, 1.16, 0.06, 2.06, 0.06),
    yellow: box(2.14, 0.16, 0.13, 0, 1.33, 0.03),
    red: merge([box(2.0, 0.035, 0.02, 0, 1.33, 0.105), cyl(0.07, 0.05, 'z', -0.98, 2.76, 0.12), cyl(0.07, 0.05, 'z', 0.98, 2.76, 0.12)]),
    galv: merge(steel), dark: merge(chains), contact,
  };
}

// --- Collectables ----------------------------------------------------------------------------

export function buildCoin() {
  const g = new THREE.LatheGeometry(
    [[0, -0.032], [0.31, -0.032], [0.34, -0.045], [0.375, -0.036], [0.385, 0], [0.375, 0.036], [0.34, 0.045], [0.31, 0.032], [0, 0.032]]
      .map(([x, y]) => new THREE.Vector2(x, y)),
    36
  ).rotateX(Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / 0.77 + 0.5, p.getY(i) / 0.77 + 0.5);
  return g;
}

export function shoeGeometry() {
  // Lofted along its length, then laid flat with the toe toward -Z
  const upper = loft([
    { y: -0.13, rx: 0.03, rz: 0.03, z: 0.02 },
    { y: -0.12, rx: 0.042, rz: 0.055, z: 0.035 },
    { y: -0.05, rx: 0.046, rz: 0.062, z: 0.04 },
    { y: 0.03, rx: 0.05, rz: 0.05, z: 0.025 },
    { y: 0.11, rx: 0.052, rz: 0.036, z: 0.012 },
    { y: 0.17, rx: 0.04, rz: 0.026, z: 0.006 },
    { y: 0.195, rx: 0.012, rz: 0.01, z: 0 },
  ], 20, 0, 3).rotateX(-Math.PI / 2);
  const sole = loft([
    { y: -0.145, rx: 0.02, rz: 0.015 },
    { y: -0.135, rx: 0.046, rz: 0.02 },
    { y: -0.04, rx: 0.044, rz: 0.019, p: 3 },
    { y: 0.08, rx: 0.057, rz: 0.017, p: 3 },
    { y: 0.17, rx: 0.046, rz: 0.018, p: 3 },
    { y: 0.207, rx: 0.014, rz: 0.012 },
  ], 20).rotateX(-Math.PI / 2).translate(0, -0.022, 0);
  return { upper, sole };
}

export function buildPowerups(mat) {
  const mk = (list) => {
    const g = new THREE.Group();
    list.forEach(([geo, m]) => g.add(new THREE.Mesh(geo, m)));
    return g;
  };
  const paint = (hex) => std({ color: hex, roughness: 0.22, metalness: 0.25, emissive: hex, emissiveIntensity: 0.16 });
  const ring = (hex) => [new THREE.TorusGeometry(0.62, 0.022, 10, 48), glow(hex, 3.2)];
  const chrome = std({ color: 0xe6e8ea, roughness: 0.12, metalness: 1 });

  const tank = loft([
    { y: -0.34, rx: 0.02, rz: 0.02 }, { y: -0.3, rx: 0.1, rz: 0.1 }, { y: 0, rx: 0.125, rz: 0.125 },
    { y: 0.26, rx: 0.1, rz: 0.1 }, { y: 0.36, rx: 0.01, rz: 0.01 },
  ], 20);
  const jetpack = mk([
    ring(0x59c8ff),
    [merge([tank.clone().translate(-0.16, 0, 0), tank.clone().translate(0.16, 0, 0)]), paint(0xe8e8e8)],
    [merge([
      planarUV(new THREE.CylinderGeometry(0.05, 0.1, 0.13, 16).translate(-0.16, -0.38, 0)),
      planarUV(new THREE.CylinderGeometry(0.05, 0.1, 0.13, 16).translate(0.16, -0.38, 0)),
      box(0.2, 0.3, 0.1, 0, 0, 0),
    ]), chrome],
  ]);
  const magnet = mk([
    ring(0xff4a6a),
    [merge([new THREE.TorusGeometry(0.24, 0.095, 16, 32, Math.PI), cyl(0.095, 0.2, 'y', -0.24, -0.1, 0), cyl(0.095, 0.2, 'y', 0.24, -0.1, 0)]), paint(0xc41420)],
    [merge([cyl(0.097, 0.13, 'y', -0.24, -0.26, 0), cyl(0.097, 0.13, 'y', 0.24, -0.26, 0)]), chrome],
  ]);
  const shoe = shoeGeometry();
  const big = (g) => g.clone().scale(2.3, 2.3, 2.3).rotateY(Math.PI / 2);
  const boots = mk([
    ring(0x54ff8a),
    [big(shoe.upper), paint(0x1fae54)],
    [big(shoe.sole), paint(0xf2f2ee)],
  ]);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#0c0a06';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#ffb21e';
  g.font = 'bold 140px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('2×', 128, 136);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const face = std({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 2.2, roughness: 0.25 });
  const double = mk([
    ring(0xffb21e),
    [planarUV(new THREE.CylinderGeometry(0.43, 0.43, 0.1, 40).rotateX(Math.PI / 2)), mat.gold],
    [new THREE.CircleGeometry(0.37, 40).translate(0, 0, 0.055), face],
    [new THREE.CircleGeometry(0.37, 40).rotateY(Math.PI).translate(0, 0, -0.055), face],
  ]);
  return { jetpack, magnet, boots, double };
}

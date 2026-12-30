import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Metre-scaled box-projected UVs, so every surface shows its texture at true size
export function planarUV(g, scale = 1) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    if (ax > ay && ax > az) {
      uv[i * 2] = z * scale;
      uv[i * 2 + 1] = y * scale;
    } else if (ay > az) {
      uv[i * 2] = x * scale;
      uv[i * 2 + 1] = z * scale;
    } else {
      uv[i * 2] = x * scale;
      uv[i * 2 + 1] = y * scale;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

export function merge(list) {
  const flat = list.map((g) => {
    const f = g.index ? g.toNonIndexed() : g;
    Object.keys(f.attributes).forEach((k) => {
      if (!['position', 'normal', 'uv'].includes(k)) f.deleteAttribute(k);
    });
    return f;
  });
  const out = mergeGeometries(flat, false);
  flat.forEach((g) => g.dispose());
  return out;
}

export function box(w, h, d, x = 0, y = 0, z = 0, uvScale = 1, segZ = 1) {
  const g = new THREE.BoxGeometry(w, h, d, 1, 1, segZ);
  g.translate(x, y, z);
  return planarUV(g, uvScale);
}

// Round or square bar between two points
export function bar(a, b, t, round = false, uvScale = 1) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const g = round ? new THREE.CylinderGeometry(t / 2, t / 2, len, 8) : new THREE.BoxGeometry(t, len, t);
  g.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize())
  );
  g.translate((va.x + vb.x) / 2, (va.y + vb.y) / 2, (va.z + vb.z) / 2);
  return planarUV(g, uvScale);
}

export function cyl(r, len, axis, x, y, z, seg = 16) {
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return planarUV(g);
}

// Sweep an open 2D outline [[x, y], ...] along Z. Normals are averaged along the outline.
export function sweep(points, z0, z1, segZ, uvFn, hard = false) {
  const segs = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    segs.push([(by - ay) / l, -(bx - ax) / l]);
  }
  const normalAt = (i, s) => {
    if (hard) return segs[s];
    const a = segs[Math.max(0, i - 1)];
    const b = segs[Math.min(segs.length - 1, i)];
    const x = a[0] + b[0];
    const y = a[1] + b[1];
    const l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  };
  const pos = [];
  const nor = [];
  const uv = [];
  const push = (i, s, z) => {
    const n = normalAt(i, s);
    pos.push(points[i][0], points[i][1], z);
    nor.push(n[0], n[1], 0);
    uv.push(...uvFn(points[i][0], points[i][1], z, i));
  };
  for (let k = 0; k < segZ; k++) {
    const za = z0 + ((z1 - z0) * k) / segZ;
    const zb = z0 + ((z1 - z0) * (k + 1)) / segZ;
    for (let s = 0; s < segs.length; s++) {
      push(s, s, za);
      push(s + 1, s, za);
      push(s + 1, s, zb);
      push(s, s, za);
      push(s + 1, s, zb);
      push(s, s, zb);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  // Outlines run in either direction; make the winding agree with the normals
  const p = g.attributes.position.array;
  for (let i = 0; i < p.length; i += 9) {
    const e1 = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]];
    const e2 = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
    const nx = e1[1] * e2[2] - e1[2] * e2[1];
    const ny = e1[2] * e2[0] - e1[0] * e2[2];
    const na = g.attributes.normal.array;
    if (nx * na[i] + ny * na[i + 1] < 0) {
      [['position', 3], ['normal', 3], ['uv', 2]].forEach(([k, n]) => {
        const arr = g.attributes[k].array;
        const v = (i / 9) * 3;
        for (let q = 0; q < n; q++) {
          const t = arr[(v + 1) * n + q];
          arr[(v + 1) * n + q] = arr[(v + 2) * n + q];
          arr[(v + 2) * n + q] = t;
        }
      });
    }
  }
  return g;
}

// Organic tube through elliptical rings {y, rx, rz, x, z, p}; p > 2 squares the section off.
// `wrinkle` pushes the surface in and out like cloth.
export function loft(rings, seg = 28, wrinkle = 0, uvScale = 1, seed = 0) {
  const dense = [];
  const val = (r, k) => (k === 'p' ? r.p ?? 2 : r[k] ?? 0);
  for (let i = 0; i < rings.length - 1; i++) {
    const at = (j) => rings[Math.min(rings.length - 1, Math.max(0, j))];
    for (let s = 0; s < 4; s++) {
      const t = s / 4;
      const o = {};
      ['y', 'rx', 'rz', 'x', 'z', 'p'].forEach((k) => {
        const [a, b, c, d] = [val(at(i - 1), k), val(at(i), k), val(at(i + 1), k), val(at(i + 2), k)];
        o[k] = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      });
      dense.push(o);
    }
  }
  const l = rings[rings.length - 1];
  dense.push({ y: l.y, rx: l.rx, rz: l.rz, x: l.x ?? 0, z: l.z ?? 0, p: l.p ?? 2 });

  const pos = [];
  const uv = [];
  const idx = [];
  dense.forEach((r, i) => {
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const e = 2 / Math.max(1.4, r.p);
      const w = 1 + wrinkle * (
        Math.sin(r.y * 47 + Math.sin(a + seed) * 2.6 + seed) * 0.5 +
        Math.sin(r.y * 83 - Math.cos(a * 2 + seed) * 2.1) * 0.35
      );
      pos.push(
        r.x + Math.sign(c) * Math.abs(c) ** e * Math.max(0, r.rx) * w,
        r.y,
        r.z + Math.sign(s) * Math.abs(s) ** e * Math.max(0, r.rz) * w
      );
      uv.push((j / seg) * 1.1 * uvScale, r.y * uvScale);
    }
    if (i < dense.length - 1) {
      for (let j = 0; j < seg; j++) {
        const a = i * (seg + 1) + j;
        const b = a + seg + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // Rings listed top-down would otherwise turn the surface inside out
  if (rings[0].y > l.y) {
    const f = g.index.array;
    for (let i = 0; i < f.length; i += 3) [f[i + 1], f[i + 2]] = [f[i + 2], f[i + 1]];
  }
  g.computeVertexNormals();
  // Weld the shading seam where the ring closes
  const n = g.attributes.normal;
  for (let i = 0; i < dense.length; i++) {
    const a = i * (seg + 1);
    const b = a + seg;
    const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

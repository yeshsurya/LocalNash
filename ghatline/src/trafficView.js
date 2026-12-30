import * as THREE from 'three';
import { A, cloneMeshes, flatMaterial } from './assets.js';

const PAINT = { hatch: [0xd9dad6, 0x8d1f1c, 0x2b4f7a, 0xb9bcc0, 0x3a3d40, 0xc79a2a], suv: [0xe6e6e2, 0x23262a, 0x5b6a58, 0x7a1d1d, 0xa9adb2], auto: [0xffffff], bus: [0x1f6f5c, 0xb4531e, 0x24518a, 0xa8232a], truck: [0xc4651a, 0x9b2420, 0x1f5f86, 0x2f6b3a], tractor: [0xffffff] };
const haloGeo = new THREE.PlaneGeometry(1, 1);

export class TrafficView {
  constructor(scene, look) {
    this.scene = scene; this.look = look; this.free = {}; this.used = new Map();
    const halo = (c, o) => new THREE.MeshBasicMaterial({ map: A.glow, color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.white = halo(0xfff0d0, look.lamps > 0.5 ? 0.75 : 0.25); this.red = halo(0xff3020, look.lamps > 0.5 ? 0.45 : 0.12); this.amber = halo(0xffa020, 0.9);
    this.contact = new THREE.MeshBasicMaterial({ color: 0, alphaMap: A.blob, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  }
  _make(t) {
    const src = A.models[t.type], mat = flatMaterial({ lamp: 0.6 + this.look.lamps * 5 }), g = new THREE.Group();
    const extra = { rearArt: new THREE.MeshStandardMaterial({ map: A.truckArt[Math.floor(t.shade * 2.99)], roughness: 0.55 }), billboard: new THREE.MeshStandardMaterial({ map: A.shops[Math.floor(t.shade * 2.99)], roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.12 }), wood: new THREE.MeshStandardMaterial({ color: 0x7d5a3a, roughness: 0.85 }), tin: mat, window: mat };
    const list = Object.values(src.parts).flat();
    for (const p of list) if ((p.mat === 'rearArt' || p.mat === 'billboard') && !p.geo.userData.fit) { // stretch one sign across the panel
      p.geo.computeBoundingBox(); const b = p.geo.boundingBox, a = p.geo.attributes, s = b.getSize(new THREE.Vector3()); for (let i = 0; i < a.position.count; i++) { const u = (a.position.getX(i) - b.min.x) / s.x; a.uv.setXY(i, p.mat === 'rearArt' && a.normal.getZ(i) < 0 ? 1 - u : u, (a.position.getY(i) - b.min.y) / s.y); } p.geo.userData.fit = true;
    }
    const body = cloneMeshes(list, mat, extra); g.add(body);
    const w = t.wid * 0.36, y = t.h * 0.34, add = (m, x, z, s, yy = y) => { const h = new THREE.Mesh(haloGeo, m); h.position.set(x, yy, z); h.scale.setScalar(s); h.renderOrder = 6; g.add(h); return h; };
    const single = t.type === 'auto'; for (const x of single ? [0] : [w, -w]) add(this.white, x, t.len / 2 + 0.12, 1.5); for (const x of [w, -w]) add(this.red, x, -t.len / 2 - 0.08, 0.9);
    const blink = [1, -1].map((q) => { const b = [add(this.amber, q * t.wid * 0.46, -t.len / 2 - 0.1, 1), add(this.amber, q * t.wid * 0.46, t.len / 2 + 0.1, 1)]; return b; });
    const c = new THREE.Mesh(haloGeo, this.contact); c.rotation.x = -Math.PI / 2; c.position.y = 0.05; c.scale.set(t.wid * 1.5, t.len * 1.25, 1); c.renderOrder = 1; g.add(c);
    this.scene.add(g); return { g, mat, body, blink, type: t.type };
  }
  update(dt, race, view, time) {
    const live = new Set();
    for (const t of race.traffic) {
      if (t.s < view.s - 40 || t.s > view.s + 620) continue;
      live.add(t); let v = this.used.get(t);
      if (!v) { v = (this.free[t.type] ??= []).pop() || this._make(t); v.g.visible = true; const c = PAINT[t.type]; v.mat.userData.u.uPaint.value.set(c[Math.floor(t.shade * c.length)]); this.used.set(t, v); }
      const p = race.road.place(t.s, t.d, this.f || (this.f = {})); v.g.position.set(p.x, p.y + 0.02, p.z); v.g.rotation.set(-Math.atan(p.g) * t.dir, p.h + (t.dir < 0 ? Math.PI : 0), 0, 'YXZ');
      v.body.position.y = Math.sin(time * 9 + t.shade * 20) * 0.008; v.body.rotation.z = Math.sin(time * 2.3 + t.shade * 9) * 0.006;
      const on = t.signal && Math.floor(time * 3.2) % 2 === 0; v.blink[0].forEach((b) => (b.visible = false)); v.blink[1].forEach((b) => (b.visible = !!on)); // easing toward the centre is always to the driver's right
      const near = Math.abs(t.s - view.s) < 60; if (v.near !== near) { v.near = near; v.body.children.forEach((m) => (m.castShadow = near)); }
    }
    for (const [t, v] of this.used) if (!live.has(t)) { v.g.visible = false; this.free[v.type].push(v); this.used.delete(t); }
  }
  dispose() { for (const v of [...this.used.values(), ...Object.values(this.free).flat()]) { this.scene.remove(v.g); v.mat.dispose(); } }
}

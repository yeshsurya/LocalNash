import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { A, cloneMeshes, flatMaterial } from './assets.js';
import { BIKES } from './config.js';
import { clamp, lerp, smooth } from './rng.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const UP = V(0, 1, 0), X = V(1, 0, 0);
const _m = new THREE.Matrix4(), _a = V(), _b = V(), _c = V(), _d = V(), _e = V();

// Rotation taking one (direction, pole) frame onto another
function frame(dir, pole, out) {
  _a.copy(dir).normalize(); _b.copy(pole).addScaledVector(_a, -pole.dot(_a)).normalize(); _c.crossVectors(_a, _b);
  return out.setFromRotationMatrix(_m.makeBasis(_a, _b, _c));
}
const between = (bd, bp, d, p) => frame(d, p, Q()).multiply(frame(bd, bp, Q()).invert());

export class RiderView {
  constructor(scene, r, quality) {
    this.r = r; this.scene = scene; this.quality = quality;
    this.root = new THREE.Group(); scene.add(this.root);          // on the road, facing along it
    this.leanG = new THREE.Group(); this.root.add(this.leanG);     // rolls about the tyre contact line
    this.bike = new THREE.Group(); this.leanG.add(this.bike);
    this.setBike(r.bike);

    const src = A.models[r.player && quality.high ? 'rider' : 'rider_lod'];
    this.man = clone(src); this.scene.add(this.man); this.manParent = null;
    this.bones = {}; const rig = A.rig;
    this.man.traverse((o) => {
      if (rig.joints[o.name]) this.bones[o.name] = o;
      if (o.isMesh) {
        o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.material = o.material.clone();
        if (o.material.name === 'outfit') {
          // Dye the green jacket per rider and leave jeans and shirt alone
          const dye = { value: new THREE.Color(r.color) }; const k = r.cop ? 1.25 : 1;
          o.material.onBeforeCompile = (s) => { s.uniforms.uDye = dye; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uDye;').replace('#include <map_fragment>', `#include <map_fragment>
            vec3 jc = diffuseColor.rgb; float jl = dot( jc, vec3( .333 ) ), jm = max( jc.r, max( jc.g, jc.b ) );
            float jacket = smoothstep( .0, .012, jc.g - jc.b * 1.02 ) * smoothstep( .22, .12, jm );
            diffuseColor.rgb = mix( diffuseColor.rgb, uDye * ( .3 + jl * 11. ) * ${k.toFixed(2)}, jacket * .95 );`); };
          o.material.customProgramCacheKey = () => `ghat-dye-${k}`;
        }
      }
    });
    const hm = flatMaterial({ paint: r.helmet, lamp: 1 }); this.helmet = cloneMeshes(Object.values(A.models.helmet.parts).flat(), hm); this.helmet.position.set(0, 0.105, 0.022); this.bones.head.add(this.helmet);

    // Bind-pose limb data
    const J = (n) => V(...rig.joints[n]); this.off = {}; for (const n in rig.joints) this.off[n] = J(n).sub(rig.parents[n] ? J(rig.parents[n]) : V(0, 0, 0));
    this.limb = {};
    for (const s of ['L', 'R']) {
      const mk = (a, b, c, pole) => { const u = this.off[b].clone(), l = this.off[c].clone(); return { a, b, c, u, l, lu: u.length(), ll: l.length(), pole }; };
      const ab = this.off[`foreArm${s}`], bc = this.off[`hand${s}`], line = ab.clone().add(bc).normalize(), p = ab.clone().addScaledVector(line, -ab.dot(line)).normalize();
      this.limb[`arm${s}`] = mk(`upperArm${s}`, `foreArm${s}`, `hand${s}`, p); this.limb[`leg${s}`] = mk(`thigh${s}`, `shin${s}`, `foot${s}`, V(0, 0, 1));
      const h = rig[`hand${s}`]; this.limb[`hand${s}`] = { across: V(...h.across), dir: V(...h.dir), palm: V(...h.palm) };
    }
    this.weapon = null; this.pos = {}; this.rot = {}; this.t = Math.random() * 9; this.blend = 1;
    if (r.cop) this._cop();
  }

  setBike(id) {
    this.bike.clear(); this.bikeId = id;
    const m = A.models[this.r.player && this.quality.high ? id : `${id}_lod`], full = A.models[id];
    this.mat = flatMaterial({ paint: this.r.color, lamp: 2.5 }); this.parts = {};
    for (const [n, list] of Object.entries(m.parts)) { const g = cloneMeshes(list, this.mat); const p = full.points[`pivot_${n}`]; if (p) g.position.copy(p); this.parts[n] = g; this.bike.add(g); }
    this.pt = full.points; this.steerPivot = full.points.pivot_steer; this.radius = full.points.pivot_wheelR.y; this.spin = 0;
  }
  _cop() {
    const mk = (c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(6) }); this.strobes = [0xff2030, 0x2050ff].map((c, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), mk(c)); m.position.set(i ? 0.16 : -0.16, 1.02, -0.62); this.bike.add(m); return m; });
  }

  _setWeapon(kind) {
    if (this.weaponKind === kind) return; this.weaponKind = kind; this.weapon?.removeFromParent(); this.weapon = null;
    if (!kind) return;
    const g = new THREE.Group();
    if (kind === 'lathi') { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.018, 1.05, 10), WOOD); m.position.y = 0.4; m.castShadow = true; g.add(m); }
    else for (let i = 0; i < 15; i++) { const l = new THREE.Mesh(LINK, STEEL); l.position.y = 0.05 + i * 0.05; l.rotation.y = (i % 2) * Math.PI / 2; l.castShadow = true; g.add(l); }
    this.weapon = g;
  }

  // --- Skeleton helpers, all in rider space ---
  _fk(name, q) { // world position of a joint from its parent, and its orientation
    const p = A.rig.parents[name]; this.pos[name] = p ? this.off[name].clone().applyQuaternion(this.rot[p]).add(this.pos[p]) : this.pos[name]; this.rot[name] = q;
  }
  _ik(limb, target, pole) {
    const L = this.limb[limb], par = A.rig.parents[L.a]; this._fk(L.a, Q());
    const S = this.pos[L.a], d = _d.copy(target).sub(S), len = clamp(d.length(), 0.05, (L.lu + L.ll) * 0.998); d.normalize();
    const pp = _e.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), c = clamp((L.lu ** 2 + len ** 2 - L.ll ** 2) / (2 * L.lu * len), -1, 1), sn = Math.sqrt(1 - c * c);
    const du = d.clone().multiplyScalar(c).addScaledVector(pp, sn), mid = S.clone().addScaledVector(du, L.lu), end = S.clone().addScaledVector(d, len), dl = end.sub(mid).normalize(), pol = pp.clone();
    this.rot[L.a] = between(L.u, L.pole, du, pol); this.pos[L.b] = mid; this.rot[L.b] = between(L.l, L.pole, dl, pol); this.pos[L.c] = mid.clone().addScaledVector(dl, L.ll);
    return par;
  }
  _grip(s, at, across, dir) { const h = this.limb[`hand${s}`], q = between(h.dir, h.across, dir, across); return { q, wrist: at.clone().sub(h.palm.clone().multiplyScalar(1.02).applyQuaternion(q)) }; }
  _apply(k) {
    for (const n in this.bones) {
      const p = A.rig.parents[n], b = this.bones[n], q = p ? this.rot[p].clone().invert().multiply(this.rot[n]) : this.rot[n]; if (!q) continue;
      if (k >= 1) b.quaternion.copy(q); else b.quaternion.slerp(q, k);
    }
    if (k >= 1) this.bones.hips.position.copy(this.pos.hips); else this.bones.hips.position.lerp(this.pos.hips, k);
  }
  _torso(hips, lean, twist, roll, look) {
    const e = (x, y, z) => Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
    this.pos.hips = hips; this.rot.hips = e(lean * 0.45, twist * 0.2, roll * 0.3); this._fk('spine', e(lean * 0.75, twist * 0.5, roll * 0.6)); this._fk('chest', e(lean, twist, roll));
    this._fk('neck', e(lean * 0.55 + look * 0.5, twist * 0.4, roll * 0.3)); this._fk('head', e(look, twist * 0.3 + this.headYaw, -roll * 0.4)); this._fk('clavicleL', this.rot.chest.clone()); this._fk('clavicleR', this.rot.chest.clone());
  }
  _foot(s, q) { this.rot[`foot${s}`] = q; }

  _ride(dt) {
    const r = this.r, b = BIKES[this.bikeId], pt = this.pt, at = r.attack, seat = pt.seatPoint, tuck = r.player ? smooth(0.55, 1, r.v / r.top) * 0.22 : 0.1;
    const side = at ? at.side : 0, model = -side; // +d is right, which is -x on the model
    const u = at ? at.t / at.a.windup : 0, out = at ? (u < 1 ? smooth(0.35, 1, u) : 1 - smooth(1, 1.9, u)) : 0, back = at ? smooth(0, 0.45, u) * (1 - smooth(0.55, 1, u)) : 0;
    const kick = at?.type === 'kick', armed = at && !kick && at.type !== 'punch', hurt = r.staggered > 0 ? Math.sin(r.staggered * 20) * 0.12 : 0;
    this.headYaw = lerp(this.headYaw || 0, at ? model * 0.6 : -r.steer * 0.12, Math.min(1, dt * 10));
    const reach = at && !kick ? out * 0.5 : 0, lean = b.lean + tuck + 0.12 + hurt - r.brake * 0.08, jolt = Math.sin(this.t * 31) * 0.0025 * Math.min(1, r.v / 20);
    const roll = -model * (reach * 0.4) + (kick ? model * out * 0.22 : 0) + r.lean * 0.12;
    this._torso(V(seat.x + (kick ? -model * out * 0.05 : 0), seat.y + 0.075 + jolt + (r.air ? 0.1 : 0), seat.z), lean, model * reach * 0.8 * 0.6, roll, 0.12 + lean * 0.12);
    // Handlebar grips turn with the steering
    const st = this.steerA || 0, grip = (s) => { const g = pt[`grip${s}`].clone().sub(this.steerPivot); g.applyAxisAngle(UP, st); return g.add(this.steerPivot); };
    for (const s of ['L', 'R']) {
      const sx = s === 'L' ? 1 : -1, active = at && !kick && Math.sign(model) === sx; let G = this._grip(s, grip(s), V(sx, -0.12, -0.12), V(-sx * 0.1, -0.45, 1)), pole = V(sx * 0.75, -0.55, -0.5);
      if (active) {
        const sh = this.pos.chest.clone().add(V(sx * 0.2, 0.2, 0.05)), cock = sh.clone().add(armed ? V(sx * 0.12, 0.42, -0.28) : V(sx * 0.1, -0.05, 0.02)), hit = sh.clone().add(armed ? V(sx * 0.62, 0.02, 0.24) : V(sx * 0.66, 0.02, 0.12));
        const tgt = grip(s).lerp(cock, Math.min(1, back * 1.6 + out)).lerp(hit, out), H = this._grip(s, tgt, armed ? V(0, -0.2, -1) : V(0, -1, -0.2), V(sx, armed ? 0.35 - out * 0.5 : 0.05, 0.15)); const k = Math.min(1, back * 2 + out * 1.5);
        G = { q: G.q.slerp(H.q, k), wrist: G.wrist.lerp(H.wrist, k) }; pole = V(sx * 0.4, -0.6, -0.8);
      } else if (r.grabT > 0 && sx === (r.steer > 0 ? -1 : 1)) { const k = Math.sin((r.grabT / 0.35) * Math.PI), tgt = grip(s).lerp(this.pos.chest.clone().add(V(sx * 0.75, 0.12, 0.2)), k); const H = this._grip(s, tgt, V(0, -1, 0), V(sx, 0, 0.2)); G = { q: G.q.slerp(H.q, k), wrist: G.wrist.lerp(H.wrist, k) }; }
      this._ik(`arm${s}`, G.wrist, pole); this.rot[`hand${s}`] = G.q;
      // Legs: feet on the pegs, one swinging out for a kick or down at a standstill
      const peg = pt[`peg${s}`], foot = V(peg.x + sx * 0.02, peg.y + 0.095, peg.z - 0.07), kicking = kick && Math.sign(model) === sx; let fq = Q().setFromEuler(new THREE.Euler(0.2, sx * 0.12, 0)), kp = V(sx * 0.42, 0.65, 1);
      if (kicking) { foot.lerp(V(sx * 0.35, seat.y - 0.12, 0.25), Math.min(1, back * 1.5 + out)).lerp(V(sx * 0.98, seat.y - 0.08, 0.12), out); fq.slerp(Q().setFromEuler(new THREE.Euler(-0.5, sx * 1.1, sx * 0.9)), out); kp = V(sx * 0.3, 1, 0.5); }
      const park = s === 'L' ? 1 - smooth(0.6, 3.5, r.v) : 0; if (park > 0 && !kicking) { foot.lerp(V(0.36, 0.085, seat.z + 0.24), park); fq.slerp(Q(), park); }
      this._ik(`leg${s}`, foot, kp); this._foot(s, fq);
    }
    this._setWeapon(r.weapon);
    if (this.weapon) {
      const hs = at && armed && model > 0 ? 'L' : 'R', b2 = this.bones[`hand${hs}`]; if (this.weapon.parent !== b2) { b2.add(this.weapon); const h = this.limb[`hand${hs}`]; this.weapon.position.copy(h.palm).multiplyScalar(1.05); }
      // Rest across the bars, whip outward through the swing
      const h = this.limb[`hand${hs}`]; this.weapon.quaternion.setFromUnitVectors(UP, h.across.clone().multiplyScalar(-1).addScaledVector(h.dir, armed ? 0.25 + out * 0.5 : 0.15).normalize());
    }
  }

  _run(ph, stride = 1) {
    const s = Math.sin(ph), c = Math.cos(ph); this.headYaw = 0; this._torso(V(0, 0.86 + Math.abs(c) * 0.05, 0), 0.22 * stride, -s * 0.2, 0, 0.05);
    for (const [sd, q] of [['L', 1], ['R', -1]]) {
      const sx = q, sn = s * q, cn = c * q; const foot = V(sx * 0.09, 0.09 + Math.max(0, cn) * 0.42 * stride, sn * 0.46 * stride - 0.03); this._ik(`leg${sd}`, foot, V(sx * 0.06, 0.2, 1)); this._foot(sd, Q().setFromEuler(new THREE.Euler(clamp(-sn * 0.4 + Math.max(0, cn) * 0.9, -0.3, 1.2), 0, 0)));
      const hd = V(sx * 0.24, 1.08 - sn * 0.12, -sn * 0.36 + 0.14), G = this._grip(sd, hd, V(0, -1, 0.2), V(-sx * 0.2, 0.5, 1)); this._ik(`arm${sd}`, G.wrist, V(sx * 0.4, -0.3, -1)); this.rot[`hand${sd}`] = G.q;
    }
  }
  _tumble(t, lie) {
    this.headYaw = 0; const w = (k, a) => Math.sin(t * 9 + k) * a * (1 - lie); this._torso(V(0, 0.9, 0), 0.35 + w(0, 0.5), w(1, 0.5), w(2, 0.4), 0.1);
    for (const [sd, sx] of [['L', 1], ['R', -1]]) {
      this._ik(`arm${sd}`, this.pos.chest.clone().add(V(sx * (0.55 + w(3 * sx, 0.15)), 0.12 + w(4 + sx, 0.4), 0.22 + w(5 * sx, 0.3))), V(sx * 0.3, -0.5, -1)); this.rot[`hand${sd}`] = this.rot[`foreArm${sd}`].clone();
      this._ik(`leg${sd}`, V(sx * (0.2 + w(6 * sx, 0.12)), 0.2 + (sx > 0 ? 0.18 : 0) + w(7 + sx, 0.2), 0.12 + w(8 * sx, 0.45)), V(sx * 0.3, 0.1, 1)); this._foot(sd, this.rot[`shin${sd}`].clone());
    }
  }

  update(dt, road, view) {
    const r = this.r; this.t += dt;
    const far = r.gone || Math.abs(r.s - view.s) > 320 || r.s < view.s - 60; this.root.visible = this.man.visible = !far; if (far) return;
    const p = road.place(r.s, r.d, this.f || (this.f = {})), pitch = -Math.atan(p.g);
    this.root.position.set(p.x, p.y + 0.03 + r.y, p.z); this.yaw = p.h - Math.atan2(r.vd, Math.max(6, r.v)) * 0.6; this.root.rotation.set(pitch - (r.air ? 0.08 : 0), this.yaw, 0, 'YXZ');
    // Distant riders skip the shadow pass
    const cast = Math.abs(r.s - view.s) < 45; if (cast !== this.cast) { this.cast = cast; for (const g of [this.root, this.man]) g.traverse((o) => { if (o.isMesh) o.castShadow = cast; }); }
    const riding = r.state === 'ride';
    if (riding) {
      const wob = r.wobble > 0 ? Math.sin(this.t * 24) * 0.12 * r.wobble : 0, L = r.lean * 1.05 + wob;
      this.leanG.rotation.z = L; this.leanG.rotation.y = 0; this.leanG.position.y = 0; this.steerA = lerp(this.steerA || 0, clamp(-r.vd * 0.018, -0.3, 0.3) * (1.4 - Math.min(1, r.v / 30)) + wob * 0.5, Math.min(1, dt * 12));
      if (this.man.parent !== this.leanG) { this.leanG.add(this.man); this.man.position.set(0, 0, 0); this.man.rotation.set(0, 0, 0); this.blend = 0.2; }
      this.man.position.y = 0; this.blend = Math.min(1, this.blend + dt * 2.5); this._ride(dt); this._apply(this.blend >= 1 ? 1 : 0.25);
    } else this._crash(dt, road, p);
    this.spin += ((riding ? r.v : 0) / this.radius) * dt;
    this.parts.wheelF.rotation.set(this.spin, this.steerA || 0, 0, 'YXZ'); this.parts.wheelR.rotation.x = this.spin; this.parts.steer.rotation.y = this.steerA || 0;
    // Front wheel swings with the fork about the steering head
    const w = this.pt.pivot_wheelF.clone().sub(this.steerPivot).applyAxisAngle(UP, this.steerA || 0).add(this.steerPivot); this.parts.wheelF.position.copy(w);
    this.mat.userData.u.uBrake.value = r.brake > 0 ? 1 : 0; this.mat.userData.u.uLamp.value = view.lamps;
    if (this.strobes) { const on = Math.floor(this.t * 5) % 2; this.strobes[0].visible = !!on; this.strobes[1].visible = !on; }
  }

  _crash(dt, road, p) {
    const r = this.r, t = r.timer; this._setWeapon(null);
    if (this.man.parent !== this.scene) { this.scene.attach(this.man); this.from = this.man.position.clone(); this.man.rotation.order = 'YXZ'; this.side = Math.sign(r.lean || r.d) || 1; }
    // Bike drops onto its side and spins along the road
    const fall = smooth(0, 0.35, t), up = r.phase === 'mount' ? smooth(0, 0.6, r.mountT) : 0; this.leanG.rotation.z = this.side * 1.36 * fall * (1 - up); this.leanG.rotation.y = this.side * (1 - Math.exp(-t * 2.2)) * 2.1 * (1 - up); this.leanG.position.y = 0.13 * fall * (1 - up);
    const b = road.place(r.bodyS, r.bodyD, this.g || (this.g = {})), land = _a.set(b.x, b.y, b.z);
    if (r.phase === 'fly' || r.phase === 'lie') {
      const k = Math.min(1, t / 1.05), e = 1 - (1 - k) ** 1.7, lie = smooth(0.75, 1.15, t);
      this.man.position.lerpVectors(this.from, land, e); this.man.position.y = lerp(this.from.y, b.y, e) + Math.sin(Math.min(1, t / 0.75) * Math.PI) * (0.5 + Math.min(1.4, r.crashV * 0.03)) + 0.1 * lie;
      const spin = Math.PI * (r.crashV > 25 ? 4 : 2) * (1 - (1 - Math.min(1, t / 1.05)) ** 1.6);
      // Rotate about the body's middle, ending flat on the back
      const rx = spin * (1 - 0) - (Math.PI / 2) * smooth(0, 1.05, t); this.man.rotation.set(rx, b.h, 0);
      _b.set(0, 0.9, 0).applyEuler(this.man.rotation); this.man.position.x -= _b.x; this.man.position.z -= _b.z; this.man.position.y += 0.9 * (1 - lie) - _b.y * (1 - lie * 0) + 0.08 * lie;
      this._tumble(t, lie); this._apply(Math.min(1, dt * 14)); if (t < dt * 2) this._apply(0.3);
      this.lieRot = this.man.rotation.x; this.liePos = this.man.position.clone();
    } else {
      // Up and running back to the bike
      const rt = r.phase === 'mount' ? 1 : r.runT, start = _c.copy(land), end = _d.set(p.x, p.y, p.z).add(_e.set(Math.cos(this.yaw) * 0.55, 0, -Math.sin(this.yaw) * 0.55)), rise = smooth(0, 0.22, r.phase === 'mount' ? 1 : r.runT);
      this.man.position.lerpVectors(start, end, rt); const h = Math.atan2(end.x - start.x, end.z - start.z), m = r.mountT || 0;
      if (rise < 1) { this.man.rotation.set(lerp(this.lieRot % (2 * Math.PI), 0, rise), lerp(b.h, h, rise), 0); this.man.position.lerpVectors(this.liePos, this.man.position.clone(), rise); } else this.man.rotation.set(0, m > 0 ? lerp(h, this.yaw, smooth(0, 0.3, m)) : h, 0);
      if (m > 0.35) { this.headYaw = 0; this._ride(dt); const k = smooth(0.35, 1, m); this.man.position.lerp(this.root.position, k); this._apply(Math.min(1, dt * 12)); } else { this._run(this.t * 13, m > 0 ? 0.25 : 1); this._apply(Math.min(1, dt * 16)); }
    }
  }
  dispose() { this.scene.remove(this.root); this.man.removeFromParent(); this.mat.dispose(); this.man.traverse((o) => { if (o.isSkinnedMesh) { o.skeleton.dispose(); o.material.dispose(); } }); }
}
const WOOD = new THREE.MeshStandardMaterial({ color: 0x8a6237, roughness: 0.7 }), STEEL = new THREE.MeshStandardMaterial({ color: 0x9a9ea2, roughness: 0.35, metalness: 1 }), LINK = new THREE.TorusGeometry(0.024, 0.0065, 6, 12).scale(0.7, 1.25, 1);

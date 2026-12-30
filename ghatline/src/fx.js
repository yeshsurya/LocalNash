import * as THREE from 'three';
import { A } from './assets.js';

// One soft-particle pool for dust, spray, smoke and sparks
const N = 420;
export class Fx {
  constructor(scene) {
    const g = new THREE.BufferGeometry(); this.p = new Float32Array(N * 3); this.c = new Float32Array(N * 4); this.z = new Float32Array(N); this.s = Array.from({ length: N }, () => ({ life: 0 })); this.i = 0;
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('aSize', new THREE.BufferAttribute(this.z, 1)); this.g = g;
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { t: { value: A.blob }, uH: { value: 700 } }, transparent: true, depthWrite: false, toneMapped: false, vertexShader: 'attribute vec4 aCol; attribute float aSize; varying vec4 vC; uniform float uH; void main() { vC = aCol; vec4 m = modelViewMatrix * vec4( position, 1. ); gl_Position = projectionMatrix * m; gl_PointSize = min( 260., aSize * uH / max( .2, -m.z ) ); }', fragmentShader: 'uniform sampler2D t; varying vec4 vC; void main() { gl_FragColor = vec4( vC.rgb, vC.a * texture2D( t, gl_PointCoord ).a ); }' })); this.m.frustumCulled = false; this.m.renderOrder = 12; scene.add(this.m);
  }
  emit(x, y, z, vx, vy, vz, size, grow, life, r, g, b, a, grav = 0) { const s = this.s[this.i]; Object.assign(s, { x, y, z, vx, vy, vz, size, grow, life, max: life, r, g, b, a, grav }); this.i = (this.i + 1) % N; }
  sparks(p, v, n = 14) { for (let i = 0; i < n; i++) this.emit(p.x, p.y + 0.2, p.z, v.x * 0.7 + (Math.random() - 0.5) * 7, 1 + Math.random() * 4, v.z * 0.7 + (Math.random() - 0.5) * 7, 0.05, 0, 0.3 + Math.random() * 0.35, 9, 4.2, 1, 1, 12); }
  puff(p, v, col, n = 1, size = 0.5, a = 0.3) { for (let i = 0; i < n; i++) this.emit(p.x + (Math.random() - 0.5) * 0.4, p.y + 0.1, p.z + (Math.random() - 0.5) * 0.4, v.x * 0.35 + (Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 1.1, v.z * 0.35 + (Math.random() - 0.5) * 1.6, size, size * 3.2, 0.7 + Math.random() * 0.7, col.r, col.g, col.b, a); }
  update(dt, h) {
    this.m.material.uniforms.uH.value = h; for (let i = 0; i < N; i++) { const s = this.s[i]; if (s.life <= 0) { this.z[i] = 0; continue; } s.life -= dt; const k = Math.max(0, s.life / s.max); s.vy -= s.grav * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.size += s.grow * dt; this.p.set([s.x, s.y, s.z], i * 3); this.z[i] = s.size; this.c.set([s.r, s.g, s.b, s.a * k], i * 4); }
    for (const k of ['position', 'aCol', 'aSize']) this.g.attributes[k].needsUpdate = true;
  }
}

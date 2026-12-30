import * as THREE from 'three';
import { loadSky, A } from './assets.js';

const FRAG = /* glsl */ `
varying vec3 vD; uniform sampler2D tSky; uniform float uRot, uI, uMode, uTime, uFlash, uLift; uniform vec3 uFog;
float h( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float fbm( vec2 p ) { float s = 0., a = .5; for ( int i = 0; i < 6; i++ ) { s += a * n( p ); p = mat2( 1.6, 1.2, -1.2, 1.6 ) * p + 7.3; a *= .5; } return s; }
void main() {
  vec3 d = normalize( vD ); vec3 c;
  if ( uMode < .5 ) {
    float u = atan( d.x, d.z ) / 6.2831853 + uRot, el = asin( clamp( d.y, -1., 1. ) ), v = .5 - ( el + uLift * ( 1. - smoothstep( 0., 1.2, el ) ) ) / 3.1415927; // lift skips the photo's own trees and rooftops
    c = textureGrad( tSky, vec2( u, 1. - v / .53 ), vec2( .0004, 0. ), vec2( 0., .0004 ) ).rgb; c = c * uI * ( 1. + 1.6 * pow( max( c.r, max( c.g, c.b ) ), 5. ) );
  } else { // monsoon overcast
    vec2 p = d.xz / ( abs( d.y ) + .16 ); float a = fbm( p * .8 + uTime * .008 ), b = fbm( p * 2.1 - uTime * .013 );
    c = mix( vec3( .2, .235, .26 ), vec3( .74, .79, .82 ), smoothstep( .25, .85, a * .72 + b * .32 ) ) * mix( 1., .72, clamp( d.y, 0., 1. ) ); c += uFlash * vec3( .7, .8, 1. ) * ( .3 + a );
  }
  c = mix( uFog, c, uMode > .5 ? smoothstep( .1, .62, d.y ) : smoothstep( -.012, .1, d.y ) );
  gl_FragColor = vec4( c, 1. );
}`;
const RAIN_V = /* glsl */ `
attribute vec4 aSeed; uniform float uTime, uTravel; uniform vec3 uVel, uC; varying float vA;
void main() {
  float fall = 15. + aSeed.w * 5.; vec3 box = vec3( 26., 15., 30. );
  vec3 p = vec3( aSeed.x, aSeed.y, aSeed.z ) * box; p.y -= uTime * fall; p -= uC; p = mod( p, box ) - box * vec3( .5, .3, .5 ) + uC;
  vec3 dir = normalize( vec3( 0., -fall, 0. ) - uVel * .8 ), side = normalize( cross( dir, cameraPosition - p ) );
  vec3 q = p + dir * position.y * ( .35 + length( uVel ) * .012 ) + side * position.x * .0042; float dist = distance( cameraPosition, p );
  vA = ( .07 + .13 * aSeed.x ) * smoothstep( .7, 3., dist ) * smoothstep( 16., 8., dist ); gl_Position = projectionMatrix * viewMatrix * vec4( q, 1. );
}`;

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer; this.pmrem = new THREE.PMREMGenerator(renderer); this.flash = 0; this.next = 6;
    this.u = { tSky: { value: null }, uRot: { value: 0 }, uI: { value: 1 }, uMode: { value: 0 }, uTime: { value: 0 }, uFlash: { value: 0 }, uFog: { value: new THREE.Color() }, uLift: { value: 0 } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(2600, 48, 32), new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, toneMapped: false, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }', fragmentShader: FRAG }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true; const c = this.sun.shadow.camera; c.left = c.bottom = -44; c.right = c.top = 44; c.near = 1; c.far = 260; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    this.fill = new THREE.DirectionalLight(0xdfe8f2, 0.4); scene.add(this.sun, this.sun.target, this.fill, this.fill.target);
    scene.fog = new THREE.FogExp2(0, 0.002);
    const g = new THREE.InstancedBufferGeometry(), N = 2600, seed = Float32Array.from({ length: N * 4 }, Math.random); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = N;
    this.rainU = { uTime: { value: 0 }, uVel: { value: new THREE.Vector3() }, uC: { value: new THREE.Vector3() } };
    this.rain = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.rainU, vertexShader: RAIN_V, fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4( vec3( .72, .8, .86 ), vA ); }', transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); this.rain.frustumCulled = false; this.rain.renderOrder = 30; scene.add(this.rain);
  }
  async set(look) {
    this.look = look; const u = this.u, L = look; u.uMode.value = L.sky ? 0 : 1; u.uFog.value.copy(L.fog); u.uI.value = L.skyI; u.uLift.value = L.lift || 0; this.scene.fog.color.copy(L.fog); this.scene.fog.density = L.fogD;
    const cy = Math.cos(L.sunEl); this.dir = new THREE.Vector3(Math.sin(L.sunAz) * cy, Math.sin(L.sunEl), Math.cos(L.sunAz) * cy); this.sun.color.copy(L.sun); this.sun.intensity = L.sunI; this.rain.visible = !!L.rain; this.fill.intensity = L.night ? 0.6 : 0.35;
    this.env?.dispose(); let rt;
    if (L.sky) {
      const { hdr, img } = await loadSky(L.sky); u.tSky.value = img;
      u.uRot.value = L.skyU - L.sunAz / 6.2831853; // turn the panorama so its sun matches the light
      rt = this.pmrem.fromEquirectangular(hdr); this.scene.environmentRotation.set(0, L.sunAz - Math.PI / 2 + (L.skyU - 0.5) * 6.2831853 * 1 + Math.PI, 0);
    } else {
      const s = new THREE.Scene(), d = this.dome.clone(); d.scale.setScalar(0.02); d.position.set(0, 0, 0); const f = new THREE.Mesh(new THREE.CircleGeometry(48, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: L.fog.clone().multiplyScalar(0.3) })); f.position.y = -1.5; s.add(d, f); rt = this.pmrem.fromScene(s, 0, 0.1, 100); this.scene.environmentRotation.set(0, 0, 0);
    }
    this.env = rt; this.scene.environment = rt.texture; this.scene.environmentIntensity = L.env; this.renderer.toneMappingExposure = L.exposure;
  }
  update(dt, cam, focus, vel, time) {
    this.u.uTime.value = time; this.dome.position.copy(cam.position);
    // Snap the shadow frustum to whole texels so edges do not crawl
    const f = _f.copy(focus); f.x = Math.round(f.x * 2) / 2; f.y = Math.round(f.y * 2) / 2; f.z = Math.round(f.z * 2) / 2; this.sun.target.position.copy(f); this.sun.position.copy(f).addScaledVector(this.dir, 120); this.fill.target.position.copy(focus); this.fill.position.copy(cam.position).add(_g.set(2, 5, 0));
    if (this.look.rain) { this.flash = Math.max(0, this.flash - dt * 3); this.next -= dt; if (this.next < 0) { this.next = Math.random() < 0.3 ? 0.15 : 6 + Math.random() * 12; this.flash = 0.7; this.onFlash?.(); } this.u.uFlash.value = this.flash; this.scene.environmentIntensity = this.look.env * (1 + this.flash); this.rainU.uTime.value = time; this.rainU.uVel.value.copy(vel); this.rainU.uC.value.copy(cam.position); }
  }
}
const _f = new THREE.Vector3(), _g = new THREE.Vector3();
export const blob = () => A.blob;

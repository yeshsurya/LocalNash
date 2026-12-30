import * as THREE from 'three';
import { BIOMES } from './biomes.js';
import { curveUniforms } from './curve.js';

const COLOR_KEYS = ['zenith', 'horizon', 'fog', 'cloud', 'sun', 'accent', 'accent2'];
const NUM_KEYS = ['cloudCover', 'sunIntensity', 'fogDensity', 'env', 'night', 'wet', 'rain', 'exposure'];

const SKY_FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uZenith, uHorizon, uFog, uCloud, uSun, uSunDir;
uniform float uSunI, uCover, uNight, uTime, uFlash, uDisk;
float h( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float n( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ); f = f * f * f * ( f * ( f * 6. - 15. ) + 10. );
  return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y );
}
float fbm( vec2 p ) {
  float s = 0., a = .5;
  for ( int i = 0; i < 6; i++ ) { s += a * n( p ); p = mat2( 1.6, 1.2, -1.2, 1.6 ) * p + 7.3; a *= .5; }
  return s;
}
void main() {
  vec3 d = normalize( vDir );
  float up = max( d.y, 0. );
  vec3 col = mix( uHorizon, uZenith, 1. - exp( -up * 5.5 ) );
  float sd = max( dot( d, uSunDir ), 0. );
  // Forward scattering around the sun
  col += uSun * uSunI * ( .045 * pow( sd, 6. ) + .16 * pow( sd, 60. ) ) * ( 1. - uCover * .6 );
  // Afterglow only burns on the sun's side of the horizon
  float side = .5 + .5 * dot( normalize( d.xz + 1e-4 ), normalize( uSunDir.xz ) );
  col = mix( col, mix( uZenith * 1.3, col, mix( 1., .3 + .7 * side, uNight ) ), exp( -up * 3. ) );
  // Stars
  vec2 sp = floor( d.xz / ( up + .35 ) * 170. );
  col += step( .9975, h( sp ) ) * h( sp + 3. ) * uNight * smoothstep( .15, .5, up ) * ( 1. - uCover ) * .7;
  // Two-sample cloud lighting: density here against density toward the sun
  if ( d.y > .01 ) {
    vec2 p = d.xz / ( d.y + .13 ) * 1.05 + vec2( uTime * .006, uTime * .003 );
    float a = fbm( p );
    float b = fbm( p + uSunDir.xz * .22 );
    float lo = mix( .72, .2, uCover );
    float dens = smoothstep( lo, lo + .26, a );
    float light = clamp( .5 + ( a - b ) * 3.2, 0., 1. );
    vec3 cc = mix( uCloud * .38, uCloud + uSun * uSunI * .07, light );
    cc += uSun * uSunI * .22 * pow( sd, 10. ) * ( 1. - dens * .7 );
    cc += uFlash * vec3( .8, .9, 1.1 ) * ( .4 + a );
    col = mix( col, cc, dens * smoothstep( .01, .2, d.y ) * .94 );
  }
  // Solar disk is left out of the reflection probe, where the directional light already covers it
  col += uDisk * uSun * uSunI * 9. * smoothstep( .99955, .9998, sd ) * ( 1. - uCover );
  col = mix( uFog, col, smoothstep( -.02, .1, d.y ) );
  gl_FragColor = vec4( col, 1. );
}`;

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. );
}`;

const RAIN_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime, uSpeed, uTravel, uRain;
varying float vA;
void main() {
  float fall = 26. + aSeed.w * 8.;
  vec3 c = vec3( ( aSeed.x - .5 ) * 34., 0., -aSeed.z * 42. + 9. );
  c.y = mod( aSeed.y * 24. - uTime * fall, 24. ) - 1.;
  c.z = mod( c.z + uTravel + 33., 42. ) - 33.;
  vec3 dir = normalize( vec3( .06, fall, -uSpeed * .55 ) );
  vec3 side = normalize( cross( dir, cameraPosition - c ) );
  vec3 p = c + dir * position.y * ( .5 + aSeed.w * .5 ) + side * position.x * .011;
  vA = uRain * ( .1 + .2 * aSeed.x ) * smoothstep( .8, 4., distance( cameraPosition, c ) );
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1. );
}`;

export class Environment {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.probe = null;
    this.probeTimer = 0;
    this.flash = 0;
    this.nextFlash = 5;
    this.speed = 0;

    // Blended state, always travelling toward the active biome
    const b = BIOMES[0];
    this.cur = { sunDir: b.sunDir.clone() };
    COLOR_KEYS.forEach((k) => (this.cur[k] = b[k].clone()));
    NUM_KEYS.forEach((k) => (this.cur[k] = b[k]));

    const u = (this.uniforms = {
      uZenith: { value: this.cur.zenith },
      uHorizon: { value: this.cur.horizon },
      uFog: { value: this.cur.fog },
      uCloud: { value: this.cur.cloud },
      uSun: { value: this.cur.sun },
      uSunDir: { value: this.cur.sunDir },
      uSunI: { value: 1 },
      uCover: { value: 0.5 },
      uNight: { value: 0 },
      uTime: { value: 0 },
      uFlash: { value: 0 },
      uDisk: { value: 1 },
    });
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(240, 48, 32),
      new THREE.ShaderMaterial({
        uniforms: u, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
        side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
      })
    );
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    scene.add(this.sky);

    // The probe sees the same sky above a dark ground, so undersides do not glow
    this.probeScene = new THREE.Scene();
    this.probeSky = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), this.sky.material);
    this.probeGround = new THREE.Mesh(
      new THREE.CircleGeometry(49, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ toneMapped: false })
    );
    this.probeGround.position.y = -1.5;
    this.probeScene.add(this.probeSky, this.probeGround);

    scene.fog = new THREE.FogExp2(0x000000, 0.008);
    scene.fog.color = this.cur.fog;

    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -34;
    sc.right = 34;
    sc.top = 34;
    sc.bottom = -34;
    sc.near = 1;
    sc.far = 150;
    this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.radius = 3;
    scene.add(this.sun, this.sun.target);
    this.sun.target.position.set(0, 0, -22);

    // Faint fill from behind the camera keeps the runner readable against a low sun
    const fill = new THREE.DirectionalLight(0xdfe8f2, 0.55);
    fill.position.set(2, 7, 12);
    scene.add(fill);

    this._buildRain();
    this._apply();
    this.refreshProbe();
  }

  _buildRain() {
    const N = 2600;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(N * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    g.instanceCount = N;
    this.rainU = { uTime: { value: 0 }, uSpeed: { value: 20 }, uTravel: { value: 0 }, uRain: { value: 0 }, uCol: { value: new THREE.Color() } };
    this.rain = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.rainU,
      vertexShader: RAIN_VERT,
      fragmentShader: 'varying float vA; uniform vec3 uCol; void main() { gl_FragColor = vec4( uCol, vA ); }',
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 20;
    this.scene.add(this.rain);
  }

  refreshProbe() {
    const c = this.cur;
    this.probeGround.material.color.copy(c.fog).multiplyScalar(0.22);
    this.uniforms.uDisk.value = 0;
    const next = this.pmrem.fromScene(this.probeScene, 0, 0.1, 100);
    this.uniforms.uDisk.value = 1;
    this.scene.environment = next.texture;
    if (this.probe) this.probe.dispose();
    this.probe = next;
  }

  snapTo(biome) {
    this._blend(biome, 1);
    this._apply();
    this.refreshProbe();
  }

  _blend(b, t) {
    const c = this.cur;
    let delta = 0;
    COLOR_KEYS.forEach((k) => c[k].lerp(b[k], t));
    NUM_KEYS.forEach((k) => {
      delta = Math.max(delta, Math.abs(b[k] - c[k]));
      c[k] += (b[k] - c[k]) * t;
    });
    c.sunDir.lerp(b.sunDir, t).normalize();
    return delta;
  }

  _apply() {
    const c = this.cur;
    const u = this.uniforms;
    u.uSunI.value = c.sunIntensity;
    u.uCover.value = c.cloudCover;
    u.uNight.value = c.night;
    u.uFlash.value = this.flash;
    this.scene.fog.density = c.fogDensity;
    this.scene.environmentIntensity = c.env * (1 + this.flash * 1.6);
    this.sun.color.copy(c.sun);
    this.sun.intensity = c.sunIntensity;
    this.sun.position.copy(this.sun.target.position).addScaledVector(c.sunDir, 75);
    this.renderer.toneMappingExposure = c.exposure;
    curveUniforms.uWet.value = c.wet;
    this.rainU.uRain.value = c.rain;
    this.rainU.uCol.value.copy(c.fog).multiplyScalar(1.7);
    this.rain.visible = c.rain > 0.02;
  }

  update(dt, elapsed, speed, biome, camera) {
    const delta = this._blend(biome, Math.min(1, dt * 1.4));
    this.uniforms.uTime.value = elapsed;
    // Integrate distance so rain does not jump when the speed changes
    this.speed = THREE.MathUtils.lerp(this.speed, speed, Math.min(1, dt * 2));
    this.rainU.uTime.value = elapsed % 600;
    this.rainU.uSpeed.value = this.speed;
    this.rainU.uTravel.value = (this.rainU.uTravel.value + this.speed * dt) % 42;

    // Sheet lightning, storm only
    this.flash = Math.max(0, this.flash - dt * 3.2);
    this.nextFlash -= dt;
    if (this.nextFlash <= 0) {
      this.nextFlash = Math.random() < 0.3 ? 0.18 : 4 + Math.random() * 7;
      if (this.cur.rain > 0.6) this.flash = 0.5 + Math.random() * 0.5;
    }
    this._apply();

    // Reflections only need rebuilding while the sky is changing
    this.probeTimer -= dt;
    if (delta > 0.02 && this.probeTimer <= 0) {
      this.probeTimer = 0.3;
      this.refreshProbe();
    }
    this.sky.position.copy(camera.position);
  }
}

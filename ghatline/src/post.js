import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// Lens and film response: radial speed blur, slight fringing, vignette, grain
const LensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uBlur: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform float uTime, uBlur;
    float h( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
    void main() {
      vec2 c = vUv - vec2( .5, .56 );
      float r = dot( c, c );
      float j = h( gl_FragCoord.xy + uTime );
      vec3 col = vec3( 0. );
      float amt = uBlur * smoothstep( .06, .46, r );
      for ( int i = 0; i < 8; i++ ) col += texture2D( tDiffuse, vUv - c * amt * ( float( i ) + j ) / 8. ).rgb;
      col /= 8.;
      vec2 ca = c * r * .0022;
      col.r += texture2D( tDiffuse, vUv + ca ).r - texture2D( tDiffuse, vUv ).r;
      col.b += texture2D( tDiffuse, vUv - ca ).b - texture2D( tDiffuse, vUv ).b;
      col *= 1. - smoothstep( .15, .8, r ) * .38;
      float l = dot( col, vec3( .299, .587, .114 ) );
      col = mix( vec3( l ), col, 1.06 );
      col += ( h( gl_FragCoord.xy * 1.3 + fract( uTime ) * 91. ) - .5 ) * .026 * ( 1. - l * .6 );
      gl_FragColor = vec4( max( col, 0. ), 1. );
    }`,
};

export class PostPipeline {
  constructor(renderer, scene, camera, quality) {
    this.renderer = renderer;
    this.maxRatio = Math.min(window.devicePixelRatio || 1, quality.maxRatio);
    this.ratio = this.maxRatio;
    renderer.setPixelRatio(this.ratio);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: quality.high ? 4 : 2 });
    this.composer = new EffectComposer(renderer, target);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.24, 0.55, 1.1);
    this.lens = new ShaderPass(LensShader);
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(this.lens);
    this.avg = 1 / 60;
    this.cool = 3;
  }

  setSize(w, h) {
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  }

  // Trade resolution for frame rate on slower GPUs
  adapt(dt) {
    this.avg += (dt - this.avg) * 0.04;
    this.cool -= dt;
    if (this.cool > 0) return;
    let next = this.ratio;
    if (this.avg > 1 / 45) next = Math.max(0.6, this.ratio * 0.82);
    else if (this.avg < 1 / 58) next = Math.min(this.maxRatio, this.ratio * 1.1);
    if (Math.abs(next - this.ratio) > 0.01) {
      // Climb back slowly so quality does not oscillate
      this.cool = next > this.ratio ? 8 : 1.5;
      this.ratio = next;
      this.renderer.setPixelRatio(next);
      this.composer.setPixelRatio(next);
    }
  }

  render(dt, elapsed, blur) {
    this.lens.uniforms.uTime.value = elapsed % 10;
    const u = this.lens.uniforms.uBlur;
    u.value += (blur - u.value) * Math.min(1, dt * 5);
    this.composer.render(dt);
  }
}

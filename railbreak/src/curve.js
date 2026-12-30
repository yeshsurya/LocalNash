import * as THREE from 'three';

// Shared Curved-World Uniforms (bends straight tracks into sweeping curves & hills in GPU vertex shader!)
export const curveUniforms = {
  uCurve: { value: new THREE.Vector2(0.0, -0.00055) },
  uWet: { value: 0 }, // 0 = bone dry, 1 = soaked
};

const WET_PARS = `
uniform float uWet;
float rbHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float rbNoise( vec2 p ) {
  vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( rbHash( i ), rbHash( i + vec2( 1., 0. ) ), f.x ),
              mix( rbHash( i + vec2( 0., 1. ) ), rbHash( i + vec2( 1., 1. ) ), f.x ), f.y );
}
float rbPuddle = 0.0;
`;

// wet: 0 = ignores rain, 1 = darkens when wet, 2 = also collects standing puddles
export function makeCurvedMaterial(material, wet = 0) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCurve = curveUniforms.uCurve;
    shader.vertexShader =
      `uniform vec2 uCurve;\n` +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
        vec4 rbPos = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          rbPos = instanceMatrix * rbPos;
        #endif
        vec4 rbWorld = modelMatrix * rbPos;
        float rbDz = max( 0.0, -rbWorld.z );
        float rbD2 = rbDz * rbDz;
        rbWorld.x += uCurve.x * rbD2;
        rbWorld.y += uCurve.y * rbD2;
        vec4 mvPosition = viewMatrix * rbWorld;
        gl_Position = projectionMatrix * mvPosition;
        `
      );
    if (wet > 0) {
      shader.uniforms.uWet = curveUniforms.uWet;
      const puddle =
        wet > 1
          ? `float rbN = rbNoise( vMapUv * 1.7 ) * 0.65 + rbNoise( vMapUv * 5.3 ) * 0.35;
             rbPuddle = smoothstep( 0.62 - 0.2 * uWet, 0.72 - 0.2 * uWet, rbN ) * step( 0.01, uWet );`
          : '';
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${WET_PARS}`)
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          ${puddle}
          diffuseColor.rgb *= mix( 1.0, 0.5, uWet );
          roughnessFactor = mix( roughnessFactor, roughnessFactor * 0.45, uWet );
          roughnessFactor = mix( roughnessFactor, 0.04, rbPuddle );`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `vec3 rbFlat = normal;
          #include <normal_fragment_maps>
          normal = normalize( mix( normal, rbFlat, rbPuddle * 0.96 ) );`
        );
    }
  };
  material.customProgramCacheKey = () => `railbreak-curved-v2-${wet}`;
  return material;
}

// Smoothly sweep world curvature left/right & slightly up/down as distance advances
export function updateWorldCurve(elapsed, distance) {
  const targetX =
    Math.sin(distance * 0.0042) * 0.00068 +
    Math.sin(elapsed * 0.19) * 0.00022;
  const targetY = -0.00048 + Math.cos(distance * 0.0031) * 0.00026;
  curveUniforms.uCurve.value.x = THREE.MathUtils.lerp(curveUniforms.uCurve.value.x, targetX, 0.04);
  curveUniforms.uCurve.value.y = THREE.MathUtils.lerp(curveUniforms.uCurve.value.y, targetY, 0.04);
}

import * as THREE from 'three';

// Shared Curved-World Uniforms (bends straight tracks into sweeping curves & hills in GPU vertex shader!)
export const curveUniforms = {
  uCurve: { value: new THREE.Vector2(0.0, -0.00055) },
};

export function makeCurvedMaterial(material) {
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
  };
  material.customProgramCacheKey = () => 'railbreak-curved-v1';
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

import * as THREE from 'three';
const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);

// Light, weather and ground for each track. sunAz is the sun's bearing from the direction of
// travel (radians, + = left); skyU is where the sun sits across the panorama.
export const LOOKS = {
  coast: { sky: 'coast', lift: 0.06, skyU: 0.666, sunAz: -0.62, sunEl: 0.17, sun: C(0xffb070), sunI: 3.4, env: 0.75, skyI: 1.25, exposure: 1.12, fog: C(0xd99a86, 0.62), fogD: 0.0011, ground: 'grass', rock: 'rock', edge: 'sand', tint: [0.95, 1.18, 0.78], lamps: 0.6, ridge: { h: 120, col: C(0x5a4652), haze: 0.62, snow: 0 }, water: true },
  ghat: { sky: null, sunAz: 0.8, sunEl: 0.95, sun: C(0xd5e2ea), sunI: 0.75, env: 1.05, skyI: 1, exposure: 1.12, fog: C(0xa3b1b8, 0.62), fogD: 0.0042, ground: 'grass', rock: 'mossy', edge: 'dirt', tint: [0.55, 0.72, 0.42], lamps: 0.75, ridge: { h: 420, col: C(0x3d5040), haze: 0.86, snow: 0 }, rain: true },
  desert: { sky: 'desert', lift: 0.27, skyU: 0.6, sunAz: 0.75, sunEl: 0.6, sun: C(0xfff0d6), sunI: 5.4, env: 0.95, skyI: 1.3, exposure: 0.8, fog: C(0xd8c6ab, 0.78), fogD: 0.0013, ground: 'sand', rock: 'rock', edge: 'dirt', tint: [1, 0.94, 0.86], lamps: 0.25, ridge: { h: 170, col: C(0xa98a68), haze: 0.6, snow: 0 } },
  city: { sky: 'city', lift: 0.05, skyU: 0.341, sunAz: 0.5, sunEl: 0.7, sun: C(0x9fb6e0), sunI: 0.5, env: 2.6, skyI: 2.2, exposure: 1.35, fog: C(0x3a3346, 0.3), fogD: 0.0026, ground: 'dirt', rock: 'concrete', edge: 'dirt', tint: [0.6, 0.6, 0.62], lamps: 1.6, night: 1, wet: 0.5 },
  pass: { sky: 'pass', lift: 0.05, skyU: 0.603, sunAz: 0.55, sunEl: 0.3, sun: C(0xffe6c8), sunI: 3.6, env: 0.95, skyI: 1.35, exposure: 0.95, fog: C(0xc3d0da, 0.8), fogD: 0.0023, ground: 'snow', rock: 'rock', edge: 'snow', tint: [1, 1, 1], rockTint: [0.72, 0.78, 0.86], lamps: 0.4, ridge: { h: 620, col: C(0x5f6570), haze: 0.55, snow: 1 } },
};

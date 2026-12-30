import * as THREE from 'three';

// Each biome is a time of day plus weather. Colours are scene-linear light, not paint.
const C = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

export const BIOMES = [
  {
    name: 'NEON MAGLEV YARD', // blue hour, just after rain
    zenith: C(0x1b2f5c, 0.55),
    horizon: C(0xe08a5a, 0.62),
    fog: C(0x6f6470, 0.42),
    cloud: C(0x8a5a5c, 0.5),
    cloudCover: 0.5,
    sun: C(0xffa06a),
    sunIntensity: 1.5,
    sunDir: new THREE.Vector3(-0.55, 0.26, -0.8).normalize(),
    fogDensity: 0.0078,
    env: 1.55,
    night: 0.85,
    wet: 0.75,
    rain: 0,
    exposure: 1.3,
    accent: C(0x59d8ff),
    accent2: C(0xff5a3c),
  },
  {
    name: 'SOLARPUNK VIADUCT', // clear late afternoon
    zenith: C(0x2a6fc4, 0.8),
    horizon: C(0xc4d8e6, 1.05),
    fog: C(0xb4c8d8, 0.86),
    cloud: C(0xffffff, 1.5),
    cloudCover: 0.42,
    sun: C(0xffdfb4),
    sunIntensity: 5.2,
    sunDir: new THREE.Vector3(0.62, 0.62, -0.42).normalize(),
    fogDensity: 0.0046,
    env: 1.35,
    night: 0,
    wet: 0,
    rain: 0,
    exposure: 0.82,
    accent: C(0x7dffb0),
    accent2: C(0xffbe3b),
  },
  {
    name: 'BIOLUMINESCENT METRO', // moonlit sea fog
    zenith: C(0x0a2434, 0.5),
    horizon: C(0x2f7d84, 0.42),
    fog: C(0x23626a, 0.36),
    cloud: C(0x3c7480, 0.3),
    cloudCover: 0.55,
    sun: C(0xa8e4f0),
    sunIntensity: 1.0,
    sunDir: new THREE.Vector3(0.4, 0.6, -0.68).normalize(),
    fogDensity: 0.0125,
    env: 1.25,
    night: 1,
    wet: 0.55,
    rain: 0,
    exposure: 1.35,
    accent: C(0x3dffce),
    accent2: C(0xb27cff),
  },
  {
    name: 'STORMY SKYRAIL', // heavy overcast downpour
    zenith: C(0x46525f, 0.62),
    horizon: C(0x8a98a4, 0.72),
    fog: C(0x7c8a96, 0.6),
    cloud: C(0x39434d, 0.6),
    cloudCover: 0.92,
    sun: C(0xcfdce8),
    sunIntensity: 0.7,
    sunDir: new THREE.Vector3(-0.3, 0.85, -0.3).normalize(),
    fogDensity: 0.0105,
    env: 1.1,
    night: 0.6,
    wet: 1,
    rain: 1,
    exposure: 1.0,
    accent: C(0x9fe6ff),
    accent2: C(0xff6b4a),
  },
];

export const BIOME_SEGMENT_DIST = 450;

export function getBiomeIndex(distance) {
  return Math.floor(distance / BIOME_SEGMENT_DIST) % BIOMES.length;
}

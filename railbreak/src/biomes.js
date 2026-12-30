import * as THREE from 'three';

export const BIOMES = [
  {
    name: 'NEON MAGLEV YARD',
    sky: new THREE.Color(0x0d1430),
    fog: new THREE.Color(0x131d42),
    sun: new THREE.Color(0x9be2ff),
    hemiSky: new THREE.Color(0x3a64b8),
    hemiGround: new THREE.Color(0x191229),
    accent: new THREE.Color(0x2cf4ff),
    accent2: new THREE.Color(0xff3e9d),
    building: new THREE.Color(0x1c2547),
    track: new THREE.Color(0x1c2338),
  },
  {
    name: 'SOLARPUNK VIADUCT',
    sky: new THREE.Color(0x52a8e8),
    fog: new THREE.Color(0x88c9f0),
    sun: new THREE.Color(0xffe7b3),
    hemiSky: new THREE.Color(0xbce7ff),
    hemiGround: new THREE.Color(0x4a7542),
    accent: new THREE.Color(0x46e885),
    accent2: new THREE.Color(0xffbe3b),
    building: new THREE.Color(0xdce6df),
    track: new THREE.Color(0x454f54),
  },
  {
    name: 'BIOLUMINESCENT METRO',
    sky: new THREE.Color(0x061b26),
    fog: new THREE.Color(0x0b2a38),
    sun: new THREE.Color(0x6effdf),
    hemiSky: new THREE.Color(0x1f7f8a),
    hemiGround: new THREE.Color(0x130b29),
    accent: new THREE.Color(0x3dffce),
    accent2: new THREE.Color(0xb25cff),
    building: new THREE.Color(0x123240),
    track: new THREE.Color(0x152530),
  },
  {
    name: 'STORMY SKYRAIL',
    sky: new THREE.Color(0x1f2b3d),
    fog: new THREE.Color(0x2d3d52),
    sun: new THREE.Color(0xdbefff),
    hemiSky: new THREE.Color(0x6c88ad),
    hemiGround: new THREE.Color(0x1d232e),
    accent: new THREE.Color(0x66e3ff),
    accent2: new THREE.Color(0xff6b4a),
    building: new THREE.Color(0x2f3b4d),
    track: new THREE.Color(0x252c36),
  },
];

export const BIOME_SEGMENT_DIST = 450;

export function getBiomeIndex(distance) {
  return Math.floor(distance / BIOME_SEGMENT_DIST) % BIOMES.length;
}

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { asphalt, glow, ripples, sign, softBlob } from './surfaces.js';

const BASE = `${import.meta.env?.BASE_URL ?? '/'}assets/`;
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const texLoader = new THREE.TextureLoader();
const cache = new Map();
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };

export const A = { models: {}, tex: {} };

function tex(name, srgb) {
  return once(`t:${name}`, () => texLoader.loadAsync(`${BASE}tex/${name}.webp`).then((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return (A.tex[name] = t);
  }));
}
export const surface = (n) => Promise.all([tex(`${n}_col`, true), tex(`${n}_nor`), tex(`${n}_orm`)]).then(([map, normalMap, orm]) => ({ map, normalMap, orm }));

// Flatten a GLB into plain float geometry per node, relative to that node's exported pivot
function model(name) {
  return once(`m:${name}`, () => gltf.loadAsync(`${BASE}models/${name}.glb`).then((g) => {
    g.scene.updateMatrixWorld(true);
    const parts = {}, points = {};
    g.scene.traverse((o) => { if (!o.isMesh && o.name && o !== g.scene) points[o.name] = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); });
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const geo = new THREE.BufferGeometry(), src = o.geometry, nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld), v = new THREE.Vector4(), v3 = new THREE.Vector3();
      let node = o; while (node.parent && node.parent !== g.scene && !points[`pivot_${node.name}`]) node = node.parent;
      const pivot = points[`pivot_${node.name}`];
      for (const [key, at] of Object.entries(src.attributes)) {
        const n = key === 'uv1' ? 0 : key === 'color' ? 4 : at.itemSize, out = new Float32Array(at.count * n); if (!n) continue;
        for (let i = 0; i < at.count; i++) {
          v.fromBufferAttribute(at, i);
          if (key === 'position') { v3.set(v.x, v.y, v.z).applyMatrix4(o.matrixWorld); if (pivot) v3.sub(pivot); v3.toArray(out, i * 3); }
          else if (key === 'normal') v3.set(v.x, v.y, v.z).applyMatrix3(nm).normalize().toArray(out, i * 3);
          else for (let q = 0; q < n; q++) out[i * n + q] = q < at.itemSize ? v.getComponent(q) : 1;
        }
        geo.setAttribute(key, new THREE.BufferAttribute(out, n));
      }
      geo.setIndex(src.index); geo.computeBoundingSphere();
      (parts[node.name] ??= []).push({ geo, mat: o.material.name });
    });
    return (A.models[name] = { parts, points });
  }));
}

// One material for everything modelled in Blender: colour, roughness and metalness live in the vertices
export function flatMaterial({ paint = 0xffffff, lamp = 1.4, env = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: env });
  m.userData.u = { uPaint: { value: new THREE.Color(paint) }, uLamp: { value: lamp }, uBrake: { value: 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRM; uniform vec3 uPaint; uniform float uLamp, uBrake;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * mix( uPaint, vec3( 1. ), vColor.a );')
      .replace('#include <roughnessmap_fragment>', 'float rbLamp = step( 1.5, vRM.x ); float roughnessFactor = mix( vRM.x, .3, rbLamp );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += rbLamp * vColor.rgb * uLamp * mix( 1., 1. + uBrake * 5., step( vColor.g * 4., vColor.r ) );');
  };
  m.customProgramCacheKey = () => 'ghat-flat';
  return m;
}

export const cloneMeshes = (list, mat, extra = {}) => {
  const g = new THREE.Group();
  for (const p of list) { const m = new THREE.Mesh(p.geo, p.mat === 'flat' ? mat : extra[p.mat] || mat); m.castShadow = m.receiveShadow = true; g.add(m); }
  return g;
};

export async function loadCore(onProgress) {
  const jobs = [
    ...['bijli', 'toofan', 'garuda', 'vajra'].flatMap((b) => [model(b), model(`${b}_lod`)]),
    ...['helmet', 'hatch', 'suv', 'auto', 'bus', 'truck', 'tractor', 'kmstone', 'guardrail', 'chevron', 'pole'].map(model),
    ...['rider', 'rider_lod'].map((n) => gltf.loadAsync(`${BASE}models/${n}.glb`).then((g) => (A.models[n] = g.scene))),
    fetch(`${BASE}models/rider.json`).then((r) => r.json()).then((j) => (A.rig = j)),
    surface('dirt').then((s) => (A.dirt = s)),
  ];
  let done = 0;
  await Promise.all(jobs.map((j) => j.then(() => onProgress?.(++done / (jobs.length + 1)))));
  A.asphalt = asphalt(); A.ripples = ripples(); A.blob = softBlob(); A.glow = glow();
  A.truckArt = [1, 2, 3].map((i) => sign('truck', i * 13)); A.hoardings = [1, 2, 3, 4, 5].map((i) => sign('hoarding', i * 7)); A.shops = [1, 2, 4].map((i) => sign('shop', i * 5));
  onProgress?.(1);
}

export const loadModels = (names) => Promise.all(names.map(model));
export const loadLeaf = (n) => tex(n, true);
export const loadSky = (n) => once(`s:${n}`, async () => {
  const [hdr, img] = await Promise.all([new RGBELoader().loadAsync(`${BASE}sky/${n}.hdr`), texLoader.loadAsync(`${BASE}sky/${n}.webp`)]);
  hdr.mapping = THREE.EquirectangularReflectionMapping; img.colorSpace = THREE.SRGBColorSpace; img.wrapS = THREE.RepeatWrapping; img.minFilter = THREE.LinearFilter; img.generateMipmaps = false;
  return { hdr, img };
});

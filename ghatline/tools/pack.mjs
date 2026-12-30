// Turn raw Blender GLBs into web assets: flat materials become vertex attributes, then meshopt.
// COLOR_0 = rgb base colour x AO, alpha 0 marks paint. TEXCOORD_0 = (roughness, metalness), +2 in x marks a lamp.
import fs from 'fs';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, meshopt, textureCompress, dedup, prune, join } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
const [,, IN, OUT] = process.argv;
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const KEEP = new Set(['rearArt', 'billboard', 'cardLeaf', 'cardPalm', 'cardPine', 'plaster', 'brick', 'concrete', 'tile', 'wood', 'tin', 'bark', 'window']);

function flatten(doc, keep) {
  const flat = doc.createMaterial('flat').setBaseColorFactor([1, 1, 1, 1]);
  const buf = doc.getRoot().listBuffers()[0];
  for (const mesh of doc.getRoot().listMeshes()) {
    const P = [], N = [], C = [], U = [], I = [];
    for (const pr of mesh.listPrimitives()) {
      const m = pr.getMaterial(), n = m?.getName() || '';
      if (keep && KEEP.has(n)) continue;
      const pos = pr.getAttribute('POSITION').getArray(), nor = pr.getAttribute('NORMAL').getArray(), col = pr.getAttribute('COLOR_0');
      const base = P.length / 3, c = m.getBaseColorFactor(), lamp = m.getEmissiveFactor().some((v) => v > 0), paint = n === 'paint' ? 0 : 1, v = [];
      for (let i = 0; i < pos.length / 3; i++) {
        const ao = col ? col.getElement(i, v)[0] : 1, k = lamp ? 1 : ao;
        P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); N.push(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]);
        if (paint) C.push(c[0] * k, c[1] * k, c[2] * k, 1); else C.push(k, k, k, 0);
        U.push(m.getRoughnessFactor() + (lamp ? 2 : 0), m.getMetallicFactor());
      }
      for (const q of pr.getIndices().getArray()) I.push(base + q);
      mesh.removePrimitive(pr); pr.dispose();
    }
    if (!P.length) continue;
    const acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
    mesh.addPrimitive(doc.createPrimitive().setMaterial(flat).setIndices(acc('SCALAR', new Uint32Array(I))).setAttribute('POSITION', acc('VEC3', new Float32Array(P)))
      .setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setAttribute('COLOR_0', acc('VEC4', new Float32Array(C))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(U))));
  }
}
async function out(name, file, { flat = true, keep = true, ratio = 1, error = 0.002, tex = 0 } = {}) {
  const doc = await io.read(`${IN}/${name}_raw.glb`);
  if (flat) flatten(doc, keep);
  const t = [dedup(), prune({ keepLeaves: true, keepAttributes: true }), weld()];
  if (ratio < 1) t.push(simplify({ simplifier: MeshoptSimplifier, ratio, error }));
  if (tex) t.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 84 }));
  await doc.transform(...t);
  let tris = 0; doc.getRoot().listMeshes().forEach((m) => m.listPrimitives().forEach((p) => (tris += p.getIndices().getCount() / 3)));
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeTexcoord: 12, quantizeColor: 8 }));
  await io.write(`${OUT}/${file}.glb`, doc);
  console.log(file.padEnd(14), tris, (fs.statSync(`${OUT}/${file}.glb`).size / 1024).toFixed(0) + ' KB');
}
for (const b of ['bijli', 'toofan', 'garuda', 'vajra']) { await out(b, b, { ratio: 0.8, error: 0.0004 }); await out(b, b + '_lod', { ratio: 0.2, error: 0.006 }); }
await out('rider', 'rider', { flat: false, tex: 1024 }); await out('rider', 'rider_lod', { flat: false, tex: 512, ratio: 0.42, error: 0.01 });
await out('helmet', 'helmet', { ratio: 0.5, error: 0.002 });
for (const v of ['hatch', 'suv', 'auto', 'bus', 'truck', 'tractor']) await out(v, v, { ratio: 0.6, error: 0.002 });
for (const v of ['kmstone', 'guardrail', 'chevron', 'pole', 'streetlamp', 'billboard', 'prayerflags', 'house1', 'house2', 'shop']) await out(v, v);
for (const v of ['palm1', 'palm2', 'broad1', 'broad2', 'pine1', 'pine2', 'shrub1']) await out(v, v, { ratio: 0.5, error: 0.01 });

"""Minimal GLB writer: static or skinned meshes, joints kept axis-aligned in the bind pose."""
import json, struct
import numpy as np

class Glb:
    def __init__(self):
        self.j = dict(asset=dict(version='2.0', generator='ghatline tools'), scene=0, scenes=[dict(nodes=[])],
                      nodes=[], meshes=[], accessors=[], bufferViews=[], materials=[], textures=[], images=[], samplers=[dict(wrapS=10497, wrapT=10497, magFilter=9729, minFilter=9987)])
        self.bin = bytearray()

    def view(self, data, target=None):
        while len(self.bin) % 4: self.bin.append(0)
        v = dict(buffer=0, byteOffset=len(self.bin), byteLength=len(data))
        if target: v['target'] = target
        self.bin += data
        self.j['bufferViews'].append(v)
        return len(self.j['bufferViews']) - 1

    def acc(self, a, typ, comp, target=None, mm=False, norm=False):
        a = np.ascontiguousarray(a)
        d = dict(bufferView=self.view(a.tobytes(), target), componentType=comp, count=len(a), type=typ)
        if mm: d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
        if norm: d['normalized'] = True
        self.j['accessors'].append(d)
        return len(self.j['accessors']) - 1

    def image(self, path):
        mime = 'image/png' if path.endswith('png') else 'image/jpeg'
        self.j['images'].append(dict(bufferView=self.view(open(path, 'rb').read()), mimeType=mime))
        self.j['textures'].append(dict(source=len(self.j['images']) - 1, sampler=0))
        return len(self.j['textures']) - 1

    def material(self, **k):
        self.j['materials'].append(k)
        return len(self.j['materials']) - 1

    def prim(self, pos, nor, uv, idx, mat, joints=None, weights=None, col=None):
        at = dict(POSITION=self.acc(pos.astype('<f4'), 'VEC3', 5126, 34962, True), NORMAL=self.acc(nor.astype('<f4'), 'VEC3', 5126, 34962))
        if uv is not None: at['TEXCOORD_0'] = self.acc(uv.astype('<f4'), 'VEC2', 5126, 34962)
        if joints is not None:
            at['JOINTS_0'] = self.acc(joints.astype('u1'), 'VEC4', 5121, 34962)
            at['WEIGHTS_0'] = self.acc(weights.astype('<f4'), 'VEC4', 5126, 34962)
        return dict(attributes=at, indices=self.acc(idx.astype('<u4').reshape(-1), 'SCALAR', 5125, 34963), material=mat)

    def node(self, parent=None, **k):
        self.j['nodes'].append(k)
        i = len(self.j['nodes']) - 1
        if parent is None: self.j['scenes'][0]['nodes'].append(i)
        else: self.j['nodes'][parent].setdefault('children', []).append(i)
        return i

    def save(self, path):
        self.j['buffers'] = [dict(byteLength=len(self.bin))]
        for k in ('images', 'textures', 'materials'):
            if not self.j[k]: del self.j[k]
        js = json.dumps(self.j, separators=(',', ':')).encode()
        js += b' ' * (-len(js) % 4)
        b = bytes(self.bin) + b'\0' * (-len(self.bin) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(b)))
            f.write(struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(b), 0x004E4942) + b)

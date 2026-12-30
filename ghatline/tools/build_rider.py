"""Rider: MakeHuman CC0 body + photo-textured clothes, fitted, gripping hands, 19-bone skeleton."""
import sys, os
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import mhdata
from glb import Glb

A = os.environ['ARA_DATA']
OUT = sys.argv[1]
meta, base = mhdata.load(A + '/base.pack')
tm, tg = mhdata.load(A + '/targets.pack')
P = base['positions'].reshape(-1, 3).astype(float)
P0 = P.copy()

def s16(lo, hi):
    v = lo.astype(int) | (hi.astype(int) << 8)
    return np.where(v > 32767, v - 65536, v)

def apply(name, w):
    off, n, sc = tm['targets'][name]
    s = slice(off, off + n)
    idx = np.cumsum(tg['idx'][s].astype(int))  # stored as deltas
    d = np.cumsum(np.stack([s16(tg[a + 'lo'][s], tg[a + 'hi'][s]) for a in 'xyz'], 1), 0) * sc
    np.add.at(P, idx, d * w)

apply('macrodetails/asian-male-young', 1.0)
if 'macrodetails/universal-male-young-maxmuscle-averageweight' in tm['targets']:
    apply('macrodetails/universal-male-young-maxmuscle-averageweight', 0.4)
apply('macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions', 0.7)

joints = {k: P[v].mean(0) for k, v in meta['joints'].items()}
bones = meta['bones']
bi = {b['name']: i for i, b in enumerate(bones)}
head = np.array([joints[b['head']] for b in bones])
tail = np.array([joints[b['tail']] for b in bones])
par = [bi.get(b['parent'], -1) for b in bones]
nb = len(bones)
W = np.zeros((len(P), nb))
for v in range(len(P)):
    a, b = base['wOff'][v], base['wOff'][v + 1]
    np.add.at(W[v], base['wBone'][a:b].astype(int), base['wVal'][a:b])
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)

def fitted(path):
    m, a = mhdata.load(A + '/proxies/' + path)
    refs = a['refs'].reshape(-1, 3).astype(int); w = a['weights'].reshape(-1, 3); off = a['offsets'].reshape(-1, 3)
    sc = np.array([abs(P[r[0], k] - P[r[1], k]) / r[2] for k, r in enumerate(m['scale'])]) if m.get('scale') else np.ones(3)
    v = (P[refs] * w[..., None]).sum(1) + off * sc
    ww = np.maximum((W[refs] * w[..., None]).sum(1), 0)
    # A few vertices extrapolate far outside their reference triangle and tear once the body
    # changes shape: move and skin those like their neighbours instead.
    s0 = np.array([abs(P0[r[0], k] - P0[r[1], k]) / r[2] for k, r in enumerate(m['scale'])])
    v0 = (P0[refs] * w[..., None]).sum(1) + off * s0
    disp = v - v0
    jump = np.zeros(len(v)); f = a['faceVerts'].reshape(-1, 4).astype(int)
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 3]], f[:, [3, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    bad = (np.abs(w) > 1.15).any(1) | (w < -0.12).any(1)
    for _ in range(12):
        ok = ~bad[e[:, 1]] if _ == 0 else np.ones(len(e), bool)
        cnt = np.bincount(e[ok, 0], minlength=len(v))
        md = np.stack([np.bincount(e[ok, 0], disp[e[ok, 1], k], len(v)) for k in range(3)], 1) / np.maximum(cnt, 1)[:, None]
        mw = np.zeros_like(ww); np.add.at(mw, e[ok, 0], ww[e[ok, 1]]); mw /= np.maximum(cnt, 1)[:, None]
        t = bad & (cnt > 0); disp[t] = md[t]; ww[t] = mw[t]
    v = v0 + disp
    return a, v, np.maximum(ww, 0), a['deleteVerts']

# --- Curl the fingers round a grip, using the full skeleton ---
def rot(axis, ang):
    x, y, z = axis / np.linalg.norm(axis); c, s = np.cos(ang), np.sin(ang); C = 1 - c
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s], [y*x*C + z*s, c + y*y*C, y*z*C - x*s], [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])

local = [np.eye(3)] * nb
for side in 'LR':
    k = head[bi[f'finger2-1.{side}']]; l = head[bi[f'finger5-1.{side}']]
    across = l - k                      # index knuckle to little-finger knuckle
    down = tail[bi[f'finger3-1.{side}']] - head[bi[f'finger3-1.{side}']]
    s = 1 if side == 'L' else -1
    for f in range(2, 6):
        for q, ang in ((1, 62), (2, 78), (3, 45)):
            n = f'finger{f}-{q}.{side}'
            if n in bi: local[bi[n]] = rot(across * s, np.radians(ang) * float(os.environ.get('CURL', 1)))
    for q, ang in ((1, 25), (2, 35), (3, 35)):
        n = f'finger1-{q}.{side}'
        if n in bi: local[bi[n]] = rot(down * s, np.radians(ang) * float(os.environ.get('THUMB', -1)))
G = [None] * nb
def glob(i):
    if G[i] is None:
        R, t = (np.eye(3), np.zeros(3)) if par[i] < 0 else glob(par[i])
        R2 = R @ local[i]
        G[i] = (R2, R @ head[i] + t - R2 @ head[i])
    return G[i]
RT = [glob(i) for i in range(nb)]
def lbs(v, w):
    o = np.zeros_like(v)
    for i in range(nb):
        k = w[:, i]
        if k.any(): o += k[:, None] * (v @ RT[i][0].T + RT[i][1])
    return o / np.maximum(w.sum(1, keepdims=True), 1e-9)

# --- Reduced skeleton ---
SK = [('hips', None), ('spine', 'hips'), ('chest', 'spine'), ('neck', 'chest'), ('head', 'neck')]
for s in 'LR':
    SK += [(f'clavicle{s}', 'chest'), (f'upperArm{s}', f'clavicle{s}'), (f'foreArm{s}', f'upperArm{s}'), (f'hand{s}', f'foreArm{s}'),
           (f'thigh{s}', 'hips'), (f'shin{s}', f'thigh{s}'), (f'foot{s}', f'shin{s}')]
si = {n: i for i, (n, _) in enumerate(SK)}
def reduced(n):
    s = n[-1] if n[-2:] in ('.L', '.R') else ''
    b = n.split('.')[0]
    if b.startswith(('upperarm', 'shoulder')): return 'upperArm' + s if b.startswith('upperarm') else 'clavicle' + s
    if b.startswith('clavicle'): return 'clavicle' + s
    if b.startswith('lowerarm'): return 'foreArm' + s
    if b.startswith(('wrist', 'metacarpal', 'finger')): return 'hand' + s
    if b.startswith('upperleg'): return 'thigh' + s
    if b.startswith('lowerleg'): return 'shin' + s
    if b.startswith(('foot', 'toe')): return 'foot' + s
    if b.startswith('neck'): return 'neck'
    if b in ('root', 'spine05') or b.startswith('pelvis'): return 'hips'
    if b in ('spine04', 'spine03'): return 'spine'
    if b in ('spine02', 'spine01') or b.startswith('breast'): return 'chest'
    return 'head'
M = np.zeros((nb, len(SK)))
for i, b in enumerate(bones): M[i, si[reduced(b['name'])]] = 1
def J(n): return head[bi[n]]
JP = dict(hips=J('spine05'), spine=J('spine04'), chest=J('spine02'), neck=J('neck01'), head=J('head'))
for s in 'LR':
    JP.update({f'clavicle{s}': J(f'clavicle.{s}'), f'upperArm{s}': J(f'upperarm01.{s}'), f'foreArm{s}': J(f'lowerarm01.{s}'), f'hand{s}': J(f'wrist.{s}'),
               f'thigh{s}': J(f'upperleg01.{s}'), f'shin{s}': J(f'lowerleg01.{s}'), f'foot{s}': J(f'foot.{s}')})

floor = None
parts = {}
S = 0.1  # decimetres to metres
def build(name, fv, fu, uvs, v, w, keep, mat):
    """Weld per (vertex, uv) and triangulate the kept faces."""
    f = fv.reshape(-1, 4)[keep]; u = fu.reshape(-1, 4)[keep]
    nor = np.zeros_like(v); 
    n = np.cross(v[f[:, 2]] - v[f[:, 0]], v[f[:, 3]] - v[f[:, 1]])
    for k in range(4): np.add.at(nor, f[:, k], n)
    nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-12)
    key = f.reshape(-1).astype(np.int64) * 1000003 + u.reshape(-1)
    uq, first, inv = np.unique(key, return_index=True, return_inverse=True)
    vi = f.reshape(-1)[first]; ui = u.reshape(-1)[first]
    q = inv.reshape(-1, 4)
    tri = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    rw = (w @ M)[vi]
    top = np.argsort(-rw, 1)[:, :4]
    tw = np.take_along_axis(rw, top, 1); tw /= tw.sum(1, keepdims=True)
    uv = uvs.reshape(-1, 2)[ui].copy(); uv[:, 1] = 1 - uv[:, 1]
    parts[name] = (v[vi], nor[vi], uv, tri, top, tw, mat)

suit = os.environ.get('SUIT', 'male_casualsuit05'); shoe = os.environ.get('SHOE', 'shoes02')
hide = np.zeros(len(P), bool)
for nm, f in (('outfit', f'outfit_{suit}.pack'), ('boots', f'shoes_{shoe}.pack')):
    a, v, w, dele = fitted(f); hide[dele] = True
    v = lbs(v, w)
    n4 = np.arange(len(a['faceSizes']))
    build(nm, a['faceVerts'], a['faceUVs'], a['uvs'], v, w, n4, nm)
f = base['faceVerts'].reshape(-1, 4)
body = (f < 13380).all(1) & ~hide[f].all(1)
rw = W @ M
isHead = rw[:, si['head']] > 0.5
isHand = np.array([rw[:, si['handL']], rw[:, si['handR']]]).max(0) > 0.45
Pb = lbs(P, W)
hand = isHand[f].any(1)
build('gloves', base['faceVerts'], base['faceUVs'], base['uvs'], Pb, W, body & hand, 'gloves')
build('skin', base['faceVerts'], base['faceUVs'], base['uvs'], Pb, W, body & ~hand & ~isHead[f].all(1), 'skin')

g = Glb()
tex = A + '/textures/'
def pbr(name, img=None, nimg=None, rough=0.85, color=(1, 1, 1, 1)):
    m = dict(name=name, pbrMetallicRoughness=dict(roughnessFactor=rough, metallicFactor=0, baseColorFactor=list(color)), doubleSided=name == 'outfit')
    if img and os.path.exists(tex + img): m['pbrMetallicRoughness']['baseColorTexture'] = dict(index=g.image(tex + img))
    if nimg and os.path.exists(tex + nimg): m['normalTexture'] = dict(index=g.image(tex + nimg))
    return g.material(**m)
mats = dict(outfit=pbr('outfit', f'outfit_{suit}.jpg', f'outfit_{suit}_normal.jpg'), boots=pbr('boots', f'outfit_{shoe}.jpg', f'outfit_{shoe}_normal.jpg', 0.6),
            skin=pbr('skin', 'skin_young_asian_male.jpg', None, 0.55), gloves=pbr('gloves', None, None, 0.62, (0.02, 0.02, 0.022, 1)))
ymin = min(p[0][:, 1].min() for p in parts.values())
o = np.array([0, ymin, 0])
prims = []
for n, (v, nn, uv, tri, jt, wt, mat) in parts.items():
    prims.append(g.prim((v - o) * S, nn, uv, tri, mats[mat], jt, wt)); print(n, len(v), len(tri), v.min(0).round(2), v.max(0).round(2))
g.j['meshes'].append(dict(name='rider', primitives=prims))
ids = {}
for n, p in SK:
    t = (JP[n] - (JP[p] if p else o)) * S
    ids[n] = g.node(ids.get(p), name=n, translation=t.tolist())
ibm = np.tile(np.eye(4), (len(SK), 1, 1))
for i, (n, _) in enumerate(SK): ibm[i, 3, :3] = -(JP[n] - o) * S  # column-major storage
g.j['skins'] = [dict(joints=[ids[n] for n, _ in SK], skeleton=ids['hips'], inverseBindMatrices=g.acc(ibm.reshape(-1, 16).astype('<f4'), 'MAT4', 5126))]
g.node(name='riderMesh', mesh=0, skin=0)
g.save(OUT)
print({n: ((JP[n] - o) * S).round(3).tolist() for n in ('hips', 'chest', 'head', 'upperArmL', 'foreArmL', 'handL', 'thighL', 'shinL', 'footL')})

import json
meta_out = dict(joints={n: ((JP[n] - o) * S).round(4).tolist() for n, _ in SK}, parents={n: p for n, p in SK})
for s in 'LR':
    k = lambda n: lbs(joints[n + '.' + s + '____head'][None], np.eye(nb)[[bi['wrist.' + s]]])[0]
    a, b, w = k('finger2-1'), k('finger5-1'), k('wrist')
    meta_out['hand' + s] = dict(across=((b - a) / np.linalg.norm(b - a)).round(4).tolist(), dir=(((a + b) / 2 - w) / np.linalg.norm((a + b) / 2 - w)).round(4).tolist(), palm=(((a + b) / 2 - w) * S).round(4).tolist())
json.dump(meta_out, open(os.path.join(os.path.dirname(OUT), 'rider.json'), 'w'))

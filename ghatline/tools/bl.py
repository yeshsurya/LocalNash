"""Small Blender modelling kit. Model frame: F(orward), U(p), L(eft) in metres; exports as glTF +Z forward."""
import math
import bpy, bmesh
from mathutils import Vector, Matrix

MATS = {}
PARTS = {}   # node name -> list of objects
CUR = ['body']

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear(); PARTS.clear(); CUR[0] = 'body'

def V(f, u, l=0.0): return Vector((l, -f, u))

def mat(name, color=(.5, .5, .5), rough=.5, metal=0., emit=None, alpha=1.):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1
    if alpha < 1: b.inputs['Alpha'].default_value = alpha
    MATS[name] = m
    return m

STD = dict(
    paint=((.55, .02, .02), .28, .0), paint2=((.03, .03, .035), .3, .0), black=((.012, .012, .013), .45, .2), plastic=((.018, .018, .019), .62, 0),
    rubber=((.016, .016, .017), .88, 0), steel=((.36, .36, .37), .38, 1), chrome=((.78, .78, .8), .09, 1), alloy=((.42, .43, .45), .42, 1),
    engine=((.17, .17, .18), .5, .85), gold=((.75, .5, .16), .28, 1), leather=((.022, .02, .019), .72, 0), glass=((.02, .022, .025), .04, 0),
    lens=((.85, .87, .9), .06, 0), headlamp=((.9, .9, .88), .1, 0, (1, .96, .88)), taillamp=((.4, .01, .01), .2, 0, (1, .04, .02)),
    amber=((.7, .22, .02), .2, 0), plate=((.82, .72, .12), .45, 0), burnt=((.32, .2, .15), .32, 1), mirror=((.85, .87, .9), .02, 1))

def M(name):
    if name in MATS: return MATS[name]
    if name in STD: s = STD[name]; return mat(name, *s)
    return mat(name)

def part(name): CUR[0] = name

def add(me, material, smooth=True, mods=()):
    o = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(o)
    if isinstance(material, str): me.materials.clear(); me.materials.append(M(material))
    for p in me.polygons: p.use_smooth = smooth
    for k, kw in mods:
        md = o.modifiers.new(k, k)
        for a, b in kw.items(): setattr(md, a, b)
    PARTS.setdefault(CUR[0], []).append(o)
    return o

def mesh(verts, faces, material, smooth=True, mods=(), mirror=False):
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(v) for v in verts], [], faces); me.validate(); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = add(me, material, smooth, mods)
    if mirror:
        md = o.modifiers.new('mir', 'MIRROR'); md.use_axis = (True, False, False)
    return o

def box(c, size, material, bevel=.006, rot=(0, 0, 0), seg=2, mirror=False):
    """c = (f,u,l) centre; size = (f,u,l); rot = (pitch, yaw, roll) degrees."""
    x, y, z = size[2] / 2, size[0] / 2, size[1] / 2
    vs = [Vector((sx * x, sy * y, sz * z)) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    R = Matrix.Rotation(math.radians(rot[1]), 3, 'Z') @ Matrix.Rotation(math.radians(-rot[0]), 3, 'X') @ Matrix.Rotation(math.radians(rot[2]), 3, 'Y')
    vs = [R @ v + V(*c) for v in vs]
    mods = [('BEVEL', dict(width=bevel, segments=seg, limit_method='NONE', harden_normals=False))] if bevel else []
    return mesh(vs, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], material, bool(bevel), mods, mirror)

def tube(pts, r, material, seg=12, mirror=False, smooth_path=True, res=8, cap=True):
    """Bent pipe through (f,u,l) points; r is a number or one radius per point."""
    P = [V(*p) for p in pts]; rs = r if isinstance(r, (list, tuple)) else [r] * len(P)
    if smooth_path and len(P) > 2:
        Q, RR = [], []
        for i in range(len(P) - 1):
            a, b, c, d = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
            for k in range(res):
                t = k / res
                Q.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)); RR.append(rs[i] + (rs[i + 1] - rs[i]) * t)
        Q.append(P[-1]); RR.append(rs[-1]); P, rs = Q, RR
    vs, fs = [], []
    T0 = (P[1] - P[0]).normalized(); N = T0.orthogonal().normalized()
    for i, p in enumerate(P):
        T = ((P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)])).normalized()
        N = (N - T * N.dot(T)).normalized(); B = T.cross(N)
        for k in range(seg):
            a = 2 * math.pi * k / seg; vs.append(p + (N * math.cos(a) + B * math.sin(a)) * rs[i])
    n = len(P)
    for i in range(n - 1):
        for k in range(seg): fs.append((i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k))
    if cap: fs += [tuple(range(seg)), tuple(range((n - 1) * seg, n * seg))]
    return mesh(vs, fs, material, True, [('EDGE_SPLIT', dict(split_angle=.9))], mirror)

def lathe(prof, c, material, axis='L', seg=48, mirror=False, arc=(0, 360), split=.7):
    """Revolve [(radius, along-axis)] about an axis ('L','F','U' or a vector) through c."""
    ax = {'L': V(0, 0, 1), 'F': V(1, 0, 0), 'U': V(0, 1, 0)}.get(axis) if isinstance(axis, str) else V(*axis).normalized()
    N = V(1, 0, 0) if abs(ax.dot(V(1, 0, 0))) < .9 else V(0, 1, 0)
    N = (N - ax * N.dot(ax)).normalized(); B = N.cross(ax); C = V(*c)  # 0 deg = forward, 90 = up
    if B.z < -.01: B = -B
    full = arc[1] - arc[0] >= 360; ns = seg if full else seg + 1
    vs, fs = [], []
    for i in range(ns):
        a = math.radians(arc[0] + (arc[1] - arc[0]) * i / seg)
        for r, h in prof: vs.append(C + ax * h + (N * math.cos(a) + B * math.sin(a)) * r)
    m = len(prof)
    for i in range(seg):
        j = (i + 1) % ns
        for k in range(m - 1): fs.append((i * m + k, j * m + k, j * m + k + 1, i * m + k + 1))
    return mesh(vs, fs, material, True, [('EDGE_SPLIT', dict(split_angle=split))], mirror)

def dense(stations, res):
    """Catmull-Rom resample, so a few stations give a smooth body with crisp sections."""
    S = [tuple(s) + ((2.4,) if len(s) < 6 else ()) for s in stations]; out = []
    for i in range(len(S) - 1):
        a, b, c, d = S[max(0, i - 1)], S[i], S[i + 1], S[min(len(S) - 1, i + 2)]
        for k in range(res):
            t = k / res; out.append(tuple(.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in range(6)))
    return out + [S[-1]]

def cabin(profile, w0, w1, pillar, glass='glass', roof='paint', r=.03):
    """Greenhouse from a side profile (rear foot, rear top, front top, front foot): flush glass, roof skin, pillars."""
    (f0, u0), (f1, u1), (f2, u2), (f3, u3) = profile
    L = [V(f0, u0, w0), V(f1, u1, w1), V(f2, u2, w1), V(f3, u3, w0)]; R = [V(f0, u0, -w0), V(f1, u1, -w1), V(f2, u2, -w1), V(f3, u3, -w0)]
    mesh(L + R, [(0, 1, 2, 3), (4, 7, 6, 5), (3, 2, 6, 7), (0, 4, 5, 1)], glass, False)
    n = 8; vs = [V(f1 + (f2 - f1) * i / n - (.05 if i == 0 else 0) + (.05 if i == n else 0), (u1 + (u2 - u1) * i / n) + .035 * math.sin(math.pi * i / n) + .035 * (1 - (2 * j / n - 1) ** 2), (w1 + .015) * (2 * j / n - 1)) for i in range(n + 1) for j in range(n + 1)]
    mesh(vs, [(i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j) for i in range(n) for j in range(n)], roof, True, [('SOLIDIFY', dict(thickness=.035))])
    for q in (-1, 1):
        for a, b, m in (((f0, u0, w0), (f1, u1, w1), pillar), ((f2, u2, w1), (f3, u3, w0), pillar), ((f1, u1, w1), (f2, u2, w1), roof), (((f0 + f3) / 2 - .05, u0, w0), ((f1 + f2) / 2 - .05, u1 + .01, w1), 'black')):
            tube([(a[0], a[1], q * a[2]), (b[0], b[1], q * b[2])], r, m, 8, smooth_path=False)
        tube([(f0, u0, q * w0), (f3, u3, q * w0)], .012, 'black', 6, smooth_path=False)

def loft(stations, material, seg=20, sub=1, mirror=False, cap=True, along='F', res=0):
    """Superellipse sections: (pos, centre-u, half-u-up, half-u-down, half-l[, power, centre-l])."""
    vs, fs = [], []
    if res: stations = dense(stations, res)
    for s in stations:
        f, cu, hu, hd, hl = s[:5]; p = s[5] if len(s) > 5 else 2.4; cl = s[6] if len(s) > 6 else 0
        for k in range(seg):
            a = 2 * math.pi * k / seg; ca, sa = math.cos(a), math.sin(a); e = 2 / p
            l = cl + math.copysign(abs(ca) ** e, ca) * hl; u = cu + math.copysign(abs(sa) ** e, sa) * (hu if sa > 0 else hd)
            vs.append(V(f, u, l) if along == 'F' else V(u, f, l))
    n = len(stations)
    for i in range(n - 1):
        for k in range(seg): fs.append((i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k))
    if cap: fs += [tuple(range(seg)), tuple(range((n - 1) * seg, n * seg))]
    return mesh(vs, fs, material, True, [('SUBSURF', dict(levels=sub, render_levels=sub))] if sub else [('EDGE_SPLIT', dict(split_angle=.6))], mirror)

def sphere(c, r, material, scale=(1, 1, 1), seg=20, mirror=False):
    return lathe([(math.sin(math.pi * i / 12) * r, -math.cos(math.pi * i / 12) * r) for i in range(13)], c, material, 'U', seg, mirror) if scale == (1, 1, 1) else _ell(c, r, material, scale, seg, mirror)

def _ell(c, r, material, s, seg, mirror):
    vs, fs = [], []
    for i in range(13):
        t = math.pi * i / 12
        for k in range(seg):
            a = 2 * math.pi * k / seg
            vs.append(V(c[0] + math.sin(t) * math.cos(a) * r * s[0], c[1] - math.cos(t) * r * s[1], c[2] + math.sin(t) * math.sin(a) * r * s[2]))
    for i in range(12):
        for k in range(seg): fs.append((i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k))
    return mesh(vs, fs, material, True, (), mirror)

def panel(outline, l0, l1, material, bevel=.006, mirror=False):
    """Extrude an (f,u) outline from l0 to l1."""
    n = len(outline); vs = [V(f, u, l0) for f, u in outline] + [V(f, u, l1) for f, u in outline]
    fs = [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return mesh(vs, fs, material, True, [('BEVEL', dict(width=bevel, segments=2, limit_method='ANGLE', angle_limit=.6))] if bevel else [], mirror)

def spring(a, b, r, wire, turns, material, mirror=False):
    a, b = Vector(a), Vector(b); n = turns * 14; d = b - a
    N = d.orthogonal().normalized(); B = d.normalized().cross(N)
    return tube([tuple(a + d * i / n + (N * math.cos(i / 14 * 2 * math.pi) + B * math.sin(i / 14 * 2 * math.pi)) * r) for i in range(n + 1)], wire, material, 6, mirror, False)

def card(c, right, up, material, uv=(0, 0, 1, 1)):
    """Textured quad centred on c with half-extent vectors in (f,u,l)."""
    C, R, U = V(*c), V(*right), V(*up)
    me = bpy.data.meshes.new('card'); me.from_pydata([tuple(C - R - U), tuple(C + R - U), tuple(C + R + U), tuple(C - R + U)], [], [(0, 1, 2, 3)])
    l = me.uv_layers.new(name='UVMap'); u0, v0, u1, v1 = uv
    for i, q in enumerate([(u0, v0), (u1, v0), (u1, v1), (u0, v1)]): l.data[i].uv = q
    return add(me, material, True)

def finish(path, pivots=None, empties=None, ao=True, uv_scale=1.0, samples=24):
    """Apply modifiers, join each part, bake ambient occlusion to vertex colour, export."""
    pivots = pivots or {}; sc = bpy.context.scene; dg = bpy.context.evaluated_depsgraph_get(); joined = []
    for name, objs in PARTS.items():
        bm_all = bmesh.new(); mats = []
        for o in objs:
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); base = {}
            if me.uv_layers and me.uv_layers[0].name != 'UVMap': me.uv_layers[0].name = 'UVMap'
            for i, m in enumerate(me.materials):
                if m not in mats: mats.append(m)
                base[i] = mats.index(m)
            for p in me.polygons: p.material_index = base.get(p.material_index, 0)
            me.transform(o.matrix_world); bm_all.from_mesh(me); bpy.data.meshes.remove(me)
        me = bpy.data.meshes.new(name)
        uv = bm_all.loops.layers.uv.get('UVMap') or bm_all.loops.layers.uv.new('UVMap')
        for f in bm_all.faces:   # box-projected, metre-scaled (cards keep their own mapping)
            if mats[f.material_index].name.startswith('card'): continue
            n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
            for lp in f.loops:
                c = lp.vert.co
                lp[uv].uv = ((c[1], c[2]) if ax == 0 else (c[0], c[2]) if ax == 1 else (c[0], c[1]))
                lp[uv].uv *= uv_scale
        bm_all.to_mesh(me); bm_all.free()
        for m in mats: me.materials.append(m)
        o = bpy.data.objects.new(name, me); piv = V(*pivots.get(name, (0, 0, 0)))
        me.transform(Matrix.Translation(-piv)); o.location = piv; joined.append(o)
    for o in list(sc.collection.objects): bpy.data.objects.remove(o)
    for o in joined: sc.collection.objects.link(o)
    if ao:
        sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.render.bake.target = 'VERTEX_COLORS'
        w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = .6
        for o in joined:
            a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = a
            for m in o.data.materials: m.use_nodes = True
        for o in joined:
            bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
            bpy.ops.object.bake(type='AO')
            for d in o.data.color_attributes['Col'].data:
                k = .25 + .75 * max(0, min(1, d.color[0])) ** .9; d.color = (k, k, k, 1)
    empties = {**(empties or {}), **{f'pivot_{k}': v for k, v in pivots.items()}}
    for n, p in empties.items():
        e = bpy.data.objects.new(n, None); e.location = V(*p); sc.collection.objects.link(e)
    tris = sum(len(p.vertices) - 2 for o in joined for p in o.data.polygons)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE' if ao else 'NONE', export_all_vertex_colors=False, export_animations=False, export_apply=False)
    print(path.split('/')[-1], 'tris', tris)

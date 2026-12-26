"""A small 3D cartoon rig for Blender (bpy): original characters with big eyes, sculpted hair, clothes, hands and
a mouth that opens on the voice. Characters face -Y; the head is centred on its own origin and is about 2.2 tall."""
import math
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

rng = np.random.default_rng(7)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
gau = lambda p, c, s: np.exp(-(((p - np.array(c)) / np.array(s)) ** 2).sum(1))


# ---------- materials
def rgb(h, a=1):
    h = h.lstrip('#')
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (a,)


def mat(name, col, rough=0.5, sss=0.0, coat=0.0, bump=None, emit=0.0, sheen=0.0, metal=0.0, attr=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = rgb(col)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.05
    b.inputs['Sheen Weight'].default_value = sheen
    b.inputs['Sheen Roughness'].default_value = 0.4
    if sss:
        b.inputs['Subsurface Weight'].default_value = sss
        b.inputs['Subsurface Radius'].default_value = (1, 0.35, 0.2)
        b.inputs['Subsurface Scale'].default_value = 0.12
    if emit:
        b.inputs['Emission Color'].default_value = rgb(col)
        b.inputs['Emission Strength'].default_value = emit
    if attr:  # colour painted on the points
        a = n.new('ShaderNodeVertexColor')
        a.layer_name = 'Col'
        l.new(a.outputs['Color'], b.inputs['Base Color'])
    if bump:  # (kind, scale, strength)
        kind, scale, strength = bump
        co = n.new('ShaderNodeTexCoord')
        if kind == 'knit':
            t = n.new('ShaderNodeTexWave')
            t.inputs['Scale'].default_value = scale
            t.inputs['Distortion'].default_value = 0.6
            t.bands_direction = 'X'
        else:
            t = n.new('ShaderNodeTexNoise')
            t.inputs['Scale'].default_value = scale
            t.inputs['Detail'].default_value = 3
        l.new(co.outputs['Object'], t.inputs['Vector'])
        bp = n.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value = strength
        bp.inputs['Distance'].default_value = 0.03
        l.new(t.outputs['Fac'], bp.inputs['Height'])
        l.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m


def eye_mat(iris):
    m = mat('eye', '#FFFFFF', 0.12, coat=1)
    n, l = m.node_tree.nodes, m.node_tree.links
    co, sep, r = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeVectorMath'), n.new('ShaderNodeValToRGB')
    nm = n.new('ShaderNodeVectorMath')
    nm.operation = 'NORMALIZE'
    sep.operation = 'DOT_PRODUCT'
    sep.inputs[1].default_value = (0, -1, 0)
    l.new(co.outputs['Object'], nm.inputs[0])
    l.new(nm.outputs[0], sep.inputs[0])
    l.new(sep.outputs['Value'], r.inputs['Fac'])
    e = r.color_ramp.elements
    c = rgb(iris)
    dark, lit = tuple(x * 0.25 for x in c[:3]) + (1,), tuple(min(1, x * 1.9 + 0.02) for x in c[:3]) + (1,)
    e[0].position, e[0].color = 0.80, rgb('#F7F3EE')
    e[1].position, e[1].color = 0.995, rgb('#050308')
    for p, q in ((0.812, dark), (0.84, c), (0.925, lit), (0.945, rgb('#050308'))):
        k = e.new(p)
        k.color = q
    l.new(r.outputs['Color'], n['Principled BSDF'].inputs['Base Color'])
    return m


# ---------- geometry
def obj(name, v, f, m, parent=None, smooth=True, sub=0):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in v], [], [tuple(map(int, q)) for q in f])
    me.update()
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if m:
        me.materials.append(m)
    if parent:
        o.parent = parent
    if sub:
        s = o.modifiers.new('s', 'SUBSURF')
        s.levels = s.render_levels = sub
    return o


def empty(name, parent=None, loc=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(o)
    o.parent = parent
    o.location = loc
    return o


def ball(nu=48, nv=32):
    v = [(0, 0, 1)]
    for i in range(1, nv):
        a = math.pi * i / nv
        v += [(math.sin(a) * math.cos(2 * math.pi * j / nu), math.sin(a) * math.sin(2 * math.pi * j / nu), math.cos(a)) for j in range(nu)]
    v.append((0, 0, -1))
    f = [(0, 1 + j, 1 + (j + 1) % nu) for j in range(nu)]
    for i in range(nv - 2):
        for j in range(nu):
            a, b = 1 + i * nu + j, 1 + i * nu + (j + 1) % nu
            f.append((a, a + nu, b + nu, b))
    n = len(v) - 1
    f += [(n, n - nu + (j + 1) % nu, n - nu + j) for j in range(nu)]
    return np.array(v), f


def blob(name, loc, scale, m, parent=None, rot=(0, 0, 0), nu=40, nv=26):
    v, f = ball(nu, nv)
    v = v * np.array(scale)
    v = np.array([Euler(rot).to_matrix() @ Vector(p) for p in v]) + np.array(loc)
    return obj(name, v, f, m, parent)


def spline(pts, n):  # smooth path through the points
    p = np.array(pts, float)
    if len(p) == 2:
        return p[0] + (p[1] - p[0]) * np.linspace(0, 1, n)[:, None]
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for t in np.linspace(0, len(p) - 1 - 1e-6, n):
        i, u = int(t), t - int(t)
        a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
        out.append(0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u**2 + (3 * b - a - 3 * c + d) * u**3))
    return np.array(out)


def tube_vf(path, radii, sides=12, flat=1.0, up=None, closed=False):
    path = np.asarray(path, float)
    n = len(path)
    rad = np.broadcast_to(np.asarray(radii, float), (n,)) if np.ndim(radii) < 2 else radii
    tan = np.roll(path, -1, 0) - np.roll(path, 1, 0)
    if not closed:
        tan[0], tan[-1] = path[1] - path[0], path[-1] - path[-2]
    tan /= np.linalg.norm(tan, axis=1)[:, None] + 1e-9
    v = []
    ref = np.array(up if up is not None else (0.13, 0.2, 0.97))
    ref = ref - tan[0] * ref.dot(tan[0])
    for i in range(n):
        ref = ref - tan[i] * ref.dot(tan[i])
        ref /= np.linalg.norm(ref) + 1e-9
        side = np.cross(tan[i], ref)
        for j in range(sides):
            a = 2 * math.pi * j / sides
            v.append(path[i] + rad[i] * (math.cos(a) * side + math.sin(a) * ref * flat))
    f = []
    for i in range(n if closed else n - 1):
        for j in range(sides):
            k = (i + 1) % n
            f.append((i * sides + j, i * sides + (j + 1) % sides, k * sides + (j + 1) % sides, k * sides + j))
    if not closed:
        f += [tuple(range(sides))[::-1], tuple((n - 1) * sides + j for j in range(sides))]
    return np.array(v), f


def tube(name, pts, radii, m, parent=None, n=24, sides=14, flat=1.0, up=None, closed=False):
    path = np.asarray(pts, float) if closed else spline(pts, n)
    r = np.interp(np.linspace(0, 1, len(path)), np.linspace(0, 1, np.size(radii)), np.atleast_1d(radii))
    return obj(name, *tube_vf(path, r, sides, flat, up, closed), m, parent)


def merge(parts):
    v, f, k = [], [], 0
    for a, b in parts:
        v.append(a)
        f += [tuple(i + k for i in q) for q in b]
        k += len(a)
    return np.vstack(v), f


def loft(name, rings, m, parent=None, nu=56, n=40, squash=2.3):
    """rings: (z, half width, half depth, y)"""
    r = spline(rings, n)
    v = []
    for z, rx, ry, y in r:
        for j in range(nu):
            a = 2 * math.pi * j / nu
            c, s = math.cos(a), math.sin(a)
            v.append((rx * math.copysign(abs(c) ** (2 / squash), c), y + ry * math.copysign(abs(s) ** (2 / squash), s), z))
    f = [(i * nu + j, i * nu + (j + 1) % nu, (i + 1) * nu + (j + 1) % nu, (i + 1) * nu + j) for i in range(n - 1) for j in range(nu)]
    f += [tuple(range(nu))[::-1], tuple((n - 1) * nu + j for j in range(nu))]
    return obj(name, v, f, m, parent)


def fuse(o, size=0.02, it=6):  # melt overlapping parts into one skin
    bpy.context.view_layer.objects.active = o
    r = o.modifiers.new('r', 'REMESH')
    r.mode, r.voxel_size, r.use_smooth_shade = 'VOXEL', size, True
    s = o.modifiers.new('m', 'SMOOTH')
    s.iterations, s.factor = it, 0.6
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o.modifiers.clear()
    o.data = me
    return o


def move_verts(o, v):
    o.data.vertices.foreach_set('co', np.asarray(v, np.float32).ravel())
    o.data.update()


# ---------- the character
class Toon:
    def __init__(self, name, skin='#D08F62', hair='short', hc='#1B1216', iris='#5A3316', top='#EA580C', outfit='hoodie', female=False,
                 wide=1.0, chin=0.0, nose=1.0, brow=1.0, extras=(), scale=1.0, age=0, lip=None, eye=1.0, inner='#F8FAFC', body=1.0, trim='#FBBF24'):
        self.name, self.female, self.extras, self.eye, self.age, self.trim, self.bodyw = name, female, extras, eye, age, trim, body
        self.root = empty(name)
        self.root.scale = (scale,) * 3
        self.chest = empty(name + '_chest', self.root, (0, 0, -3.2))
        self.neck = empty(name + '_neck', self.chest, (0, 0.08, 2.25))
        self.head = empty(name + '_head', self.neck, (0, 0, 1.08))
        self.head.scale = (1.2,) * 3
        self.skin_hex = skin
        self.skin = mat(name + 'skin', skin, 0.42, sss=0.22, attr=True)
        self.skin2 = mat(name + 'skin2', skin, 0.45, sss=0.2)
        self.hairm = mat(name + 'hair', hc, 0.5, bump=('noise', 14, 0.3), sheen=0.35)
        self.make_head(wide, chin, nose)
        self.make_eyes(iris)
        self.make_mouth(lip)
        self.browk = brow
        self.brows = [obj(f'{name}brow{s}', *tube_vf(np.zeros((12, 3)) + np.arange(12)[:, None], 0.05, 10), self.hairm, self.head) for s in (-1, 1)]
        getattr(self, 'hair_' + hair)()
        self.make_body(outfit, top, inner)
        self.pose()

    # --- head
    def make_head(self, wide, chin, nose):
        import bmesh
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=6, radius=1)
        for r in (0.62, 0.5):  # finer around the mouth and nose
            fs = [f for f in bm.faces if f.calc_center_median().y < -0.5 and abs(f.calc_center_median().x) < r and -0.95 < f.calc_center_median().z < 0.12]
            bmesh.ops.subdivide_edges(bm, edges=list({e for f in fs for e in f.edges}), cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        me = bpy.data.meshes.new(self.name + 'head')
        bm.to_mesh(me)
        bm.free()
        d = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', d)
        d = d.reshape(-1, 3).astype(float)
        d /= np.linalg.norm(d, axis=1)[:, None]
        x, y, z = d.T
        p = d * np.array([0.93 * wide, 0.93, 1.06])
        low = ss(0.05, 1.0, -z)
        p[:, 0] *= 1 - (0.24 - 0.14 * chin) * low
        p[:, 1] *= 1 - 0.16 * low
        p[:, 1] -= 0.07 * low * (y < 0.4) * ss(0.4, -0.4, y)
        p[:, 2] *= 1 + 0.03 * low
        for s in (-1, 1):
            p += d * (0.075 * gau(d, (s * 0.52, -0.72, -0.3), (0.26, 0.4, 0.24)))[:, None]  # cheeks
            p -= d * (0.10 * gau(d, (s * 0.36, -0.9, 0.12), (0.24, 0.5, 0.2)))[:, None]  # sockets
            p += d * (0.045 * gau(d, (s * 0.36, -0.85, 0.42), (0.3, 0.5, 0.1)))[:, None]  # brow bone
        p += np.array([0, -1, 0.1]) * (0.06 * gau(d, (0, -0.8, -0.93), (0.28, 0.6, 0.18)))[:, None]  # chin
        n0 = 0.21 * nose
        p += np.array([0, -1, -0.05]) * (n0 * gau(d, (0, -1, -0.17), (0.125 * nose**0.5, 0.6, 0.10 * nose**0.5)) + 0.08 * gau(d, (0, -1, 0.02), (0.09, 0.6, 0.16)))[:, None]
        for s in (-1, 1):
            p += np.array([s * 0.4, -1, 0]) * (0.075 * nose * gau(d, (s * 0.125 * nose**0.5, -1, -0.2), (0.06, 0.6, 0.06)))[:, None]
        self.base = p
        o = bpy.data.objects.new(self.name + 'head', me)
        bpy.context.scene.collection.objects.link(o)
        o.parent = self.head
        me.materials.append(self.skin)
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        self.headm = o
        move_verts(o, p)
        self.tree = BVHTree.FromPolygons([tuple(q) for q in p], [tuple(f.vertices) for f in me.polygons])
        c = np.tile(np.array(rgb(self.skin_hex)), (len(p), 1))
        blush = np.array(rgb('#E0503C'))
        k = 0.30 * sum(gau(d, (s * 0.55, -0.75, -0.24), (0.2, 0.5, 0.16)) for s in (-1, 1)) + 0.22 * gau(d, (0, -1, -0.17), (0.12, 0.5, 0.1))
        self.paint = c * (1 - k[:, None]) + blush * k[:, None]
        me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        self.front = np.where((p[:, 1] < -0.3) & (np.abs(p[:, 0]) < 0.75) & (p[:, 2] < 0) )[0]
        for s in (-1, 1):  # ears
            v = [blobv((s * 0.93 * wide, 0.06, -0.02), (0.1, 0.17, 0.24), (0.1, 0, s * 0.35)), blobv((s * 0.95 * wide, 0.03, -0.2), (0.08, 0.1, 0.1))]
            e = fuse(obj('ear', *merge(v), self.skin2, self.head), 0.02, 4)
            q = np.array([w.co for w in e.data.vertices])
            dent = gau(q, (s * 1.02 * wide, -0.02, 0.0), (0.1, 0.09, 0.13))
            q[:, 0] -= s * 0.075 * dent
            move_verts(e, q)
        self.earx = 0.97 * wide
        self.neckm = loft(self.name + 'neck', [(-1.5, 0.52, 0.5, 0.05), (-1.1, 0.4, 0.4, 0.05), (-0.6, 0.38, 0.4, 0.1), (-0.3, 0.4, 0.4, 0.12)], self.skin2, self.neck, n=16, squash=2)
        self.neckm.location = (0, 0, 0.95)

    def surf(self, x, z, off=0.0):
        h = self.tree.ray_cast(Vector((x, -3, z)), Vector((0, 1, 0)))
        if h[0] is None:
            return np.array([x, -0.5, z])
        return np.array(h[0] + h[1] * off)

    def make_eyes(self, iris):
        self.eyes, self.lids = [], []
        r = 0.262 * self.eye
        m, lash = eye_mat(iris), mat('lash', '#120A0C', 0.6)
        v, f = ball(48, 32)
        for s in (-1, 1):
            o = empty('eyepos', self.head, (s * 0.335, -0.675, 0.10))
            o.scale = (1, 0.92, 1.12)
            e = obj('eye', v * r, f, m, o)
            up, lo = empty('up', o), empty('lo', o)
            for holder, sign, rr in ((up, 1, 1.07), (lo, -1, 1.055)):
                keep = [q for q in f if all(sign * v[i][2] > -0.02 for i in q)]
                sh = obj('lid', v * r * rr, keep, self.skin2, holder)
                sh.modifiers.new('t', 'SOLIDIFY').thickness = 0.012
                a = np.linspace(math.pi * 1.04, math.pi * 1.96, 26)
                ring = np.stack([np.cos(a) * r * rr * 1.01, np.sin(a) * r * rr * 1.01, 0 * a], 1)
                if sign == 1:
                    w = (0.021 if self.female else 0.013) * np.sin(np.linspace(0.25, math.pi - 0.25, 26)) ** 0.5
                    if self.female:  # a small flick at the outer corner
                        k = 0 if s == -1 else -1
                        ring[k] += np.array([s * 0.05, -0.03, 0.05])
                    obj('lash', *tube_vf(ring, w, 8), lash, holder)
            self.eyes.append(e)
            self.lids.append((up, lo))

    def make_mouth(self, lip):
        sk = np.array(rgb(self.skin_hex)[:3])
        self.lipm = mat('lip', lip or '#FFFFFF', 0.33 if self.female else 0.45, sss=0.15)
        if not lip:
            self.lipm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*(sk * np.array([0.80, 0.55, 0.52])), 1)
        self.lips = obj('lips', *tube_vf(np.random.rand(64, 3), 0.02, 10, closed=True), self.lipm, self.head)
        self.teeth = obj('teeth', *self.band(0.3, -0.45, 0.1), mat('teeth', '#FFFDF7', 0.25, coat=0.4, emit=0.25), self.head)
        self.tongue = blob('tongue', (0, 0, 0), (0.17, 0.2, 0.08), mat('tongue', '#E8606C', 0.35), self.head)

    def band(self, w, z, h, y=None):
        n = 20
        v = []
        for zz in (z, z - h):
            for i in range(n):
                a = (i / (n - 1) * 2 - 1)
                v.append((a * w, (y if y is not None else -0.72) + 0.16 * a * a, zz + 0.0))
        return np.array(v), [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)]

    def set_mouth(self, open=0.0, wide=0.0, smile=0.4, round=0.0):
        """open 0-1, wide -1..1, smile -1..1, round 0-1 (an 'oh')"""
        w = 0.27 + 0.05 * wide + 0.05 * max(smile, 0) - 0.13 * round
        h = 0.012 + 0.30 * open
        mz = -0.485 + 0.02 * smile
        n = 32
        u = -np.cos(np.linspace(0, np.pi, n))
        arc = np.sqrt(np.clip(1 - np.abs(u) ** (2.2 + 0.6 * max(smile, 0) * (1 - round)), 0, 1))
        curve = 0.10 * smile * (np.abs(u) ** 2 - 0.35) * (1 - 0.7 * round)
        up, lo = mz + curve + h * 0.28 * arc, mz + curve - h * 0.72 * arc
        x = u * w
        p = self.base.copy()
        i = self.front
        q = p[i]
        inside = np.abs(q[:, 0]) < w
        zu, zl = np.interp(q[:, 0], x, up), np.interp(q[:, 0], x, lo)
        t = np.where(inside, np.minimum(zu - q[:, 2], q[:, 2] - zl), -1)
        k = ss(-0.012, 0.02, t)
        # jaw and cheeks follow the mouth
        jaw = open * 0.11 * ss(mz, mz - 0.25, q[:, 2]) * np.exp(-((q[:, 0] / 0.55) ** 2))
        lift = max(smile, 0) * sum(np.exp(-(((q[:, 0] - s * 0.5) / 0.2) ** 2 + ((q[:, 2] + 0.27) / 0.16) ** 2)) for s in (-1, 1))
        q[:, 2] -= jaw
        q[:, 1] -= 0.045 * lift
        q[:, 2] += 0.02 * lift
        q[:, 1] += 0.42 * k
        p[i] = q
        move_verts(self.headm, p)
        c = self.paint.copy()
        dark = np.array(rgb('#4A0F18'))
        c[i] = c[i] * (1 - k[:, None]) + dark * k[:, None]
        self.headm.data.color_attributes['Col'].data.foreach_set('color', c.astype(np.float32).ravel())
        full = 0.026 if self.female else 0.02
        pts = [self.surf(a, b + full * 0.6, 0.0) for a, b in zip(x, up)] + [self.surf(a, b - full * 0.8, 0.0) for a, b in zip(x[::-1], lo[::-1])]
        taper = np.clip(1.25 - np.abs(u) ** 3, 0.3, 1) * full
        rad = np.concatenate([taper, taper[::-1] * 1.25])
        v, _ = tube_vf(np.array(pts), rad, 10, up=(0, -1, 0.05), closed=True)
        move_verts(self.lips, v)
        front = self.surf(0, mz)[1]
        tw = w * 0.86
        v, _ = self.band(tw, 0, 0.055 + 0.05 * open, front + 0.10)
        v[:, 2] += np.interp(v[:, 0], x, up) + 0.012
        move_verts(self.teeth, v)
        self.tongue.location = (0, front + 0.24, mz - h * 0.72 + 0.03)
        self.teeth.hide_render = open < 0.06 or round > 0.75
        self.tongue.hide_render = open < 0.2

    def set_eyes(self, blink=0.0, look=(0, 0), wide=0.0, squint=0.0):
        for e, (up, lo) in zip(self.eyes, self.lids):
            e.rotation_euler = (math.radians(-look[1] * 26), 0, math.radians(look[0] * 28))
            # upper lid: 0 closes the eye, larger opens it
            openup = 50 + 26 * wide - 14 * squint
            up.rotation_euler = (math.radians(-openup * (1 - blink) + 14 * blink), 0, 0)
            lo.rotation_euler = (math.radians((46 + 14 * wide - 24 * squint) * (1 - blink) + 14 * blink), 0, 0)

    def set_brows(self, raise_=0.0, sad=0.0, angry=0.0):
        for s, o in zip((-1, 1), self.brows):
            u = np.linspace(0, 1, 12)
            x = s * (0.13 + 0.46 * u)
            z = 0.47 + 0.10 * raise_ + 0.05 * np.sin(np.pi * u * 0.85) - 0.03 * u + sad * (0.12 * (1 - u) - 0.06 * u) - angry * 0.13 * (1 - u)
            pts = np.array([self.surf(a, b, 0.012) for a, b in zip(x, z)])
            rad = 0.056 * self.browk * np.interp(u, [0, 0.12, 0.45, 1], [0.55, 1, 0.95, 0.22])
            v, _ = tube_vf(pts, rad, 10, 0.55, up=(0, -1, 0.1))
            move_verts(o, v)

    # --- hair
    def cap(self, line, thick=0.09, z0=None):
        """A shell of hair over the skull. line(angle from the front, 0 to pi) gives the height where hair starts."""
        v, f = ball(96, 64)
        ang = np.abs(np.arctan2(v[:, 0], -v[:, 1]))
        k = ss(-0.03, 0.12, v[:, 2] - line(ang))
        p = v * np.array([0.93, 0.93, 1.06])
        groove = 0.012 * np.sin(np.arctan2(v[:, 0], v[:, 2]) * 34)
        p = p * (0.965 + (thick + 0.035 + groove)[:, None] * k[:, None])
        keep = [q for q in f if max(k[i] for i in q) > 0.01]
        return obj('cap', p, keep, self.hairm, self.head)

    def clumps(self, items, name='clumps', m=None):
        """items: (points, widths, flatness)"""
        parts = []
        for pts, wid, flat in items:
            path = spline(pts, 26)
            r = np.interp(np.linspace(0, 1, 26), np.linspace(0, 1, len(wid)), wid)
            mid = path[13]
            parts.append(tube_vf(path, r, 9, flat, up=mid / (np.linalg.norm(mid) + 1e-6)))
        return obj(name, *merge(parts), m or self.hairm, self.head)

    def on_skull(self, a, b, r=1.0):
        """a: angle round from the front (radians, + is right), b: height angle (pi/2 is the top)"""
        return np.array([0.93 * math.sin(a) * math.cos(b), -0.93 * math.cos(a) * math.cos(b), 1.06 * math.sin(b)]) * r

    def hair_short(self, quiff=0.7, seed=5, messy=0.28):
        g = np.random.default_rng(seed)
        self.cap(lambda a: np.interp(a, [0, 0.7, 1.15, 1.45, 1.8, 3.14], [0.62, 0.55, 0.30, -0.12, -0.2, -0.45]), 0.08)
        it = []
        for a in np.linspace(-3.0, 3.0, 26):  # sides and back, lying down
            fr = abs(a)
            if fr < 1.0:
                continue
            for b0 in (0.95, 0.55):
                a1 = a + g.normal(0, 0.06)
                low = np.interp(fr, [1.0, 1.45, 3.1], [0.35, -0.05, -0.35])
                it.append(([self.on_skull(a1, b0, 1.06), self.on_skull(a1, (b0 + low) / 2, 1.115), self.on_skull(a1 + g.normal(0, 0.05), low, 1.03)], [0.05, 0.12, 0.09, 0.015], 0.5))
        for i in range(46):  # the top sweeps forward and up
            u, w = g.uniform(-1, 1), g.uniform(0, 1)
            start = np.array([u * 0.62, 0.45 - 1.0 * w, 0]) 
            start[2] = 1.06 * math.sqrt(max(0.05, 1 - (start[0] / 0.93) ** 2 - (start[1] / 0.93) ** 2))
            side = 0.22 + 0.22 * u + messy * g.normal(0, 0.5)
            L = 0.42 + 0.22 * w
            up = (0.16 + 0.20 * w) * quiff + messy * g.uniform(0, 0.25)
            mid = start * 1.04 + np.array([side * 0.4, -L * 0.45, up])
            end = start * 1.0 + np.array([side, -L * (0.85), up * 0.55 - 0.05 * w])
            it.append(([start * 0.97, mid, end], [0.10, 0.20, 0.15, 0.012], 0.55))
        for i, u in enumerate(np.linspace(-1.02, 1.02, 11)):
            b = 0.60 - 0.22 * max(0, abs(u) - 0.55)
            t = np.array([0.18 + 0.12 * u + messy * g.normal(0, 0.22), 0, messy * 0.1 * g.random()])
            it.append(([self.on_skull(u, b - 0.05, 0.99), self.on_skull(u, b + 0.14, 1.12 + 0.05 * quiff) + t * 0.3, self.on_skull(u * 0.85, b + 0.36, 1.24 + 0.10 * quiff) + t * 0.6, self.on_skull(u * 0.8, b + 0.62, 1.22 + 0.06 * quiff) + t * 0.8], [0.08, 0.20, 0.19, 0.02], 0.6))
        self.clumps(it)

    def hair_neat(self):  # side parting, combed flat
        self.cap(lambda a: np.interp(a, [0, 0.7, 1.15, 1.45, 1.8, 3.14], [0.66, 0.58, 0.32, -0.05, -0.2, -0.45]), 0.075)
        it, g = [], np.random.default_rng(4)
        for i in range(34):
            t = i / 33
            y0 = 0.62 - 1.2 * t
            for s in (-1, 1):
                px = 0.42
                top = np.array([px, y0 * 0.85, 0])
                top[2] = 1.09 * math.sqrt(max(0.05, 1 - (top[0] / 0.95) ** 2 - (top[1] / 0.95) ** 2))
                a = np.interp(t, [0, 1], [2.7, 0.75]) * s
                low = 0.02 if t < 0.75 else np.interp(t, [0.75, 1], [0.1, 0.62])
                it.append(([top, self.on_skull(a * 0.8, 0.95 if s < 0 else 0.8, 1.15 if s < 0 else 1.08), self.on_skull(a, low, 1.05)], [0.05, 0.15, 0.13, 0.02], 0.5))
        self.clumps(it)

    def hair_messy(self):
        self.hair_short(0.7, 11, 0.5)

    def long_strands(self, length, part=0.12, seed=5, curl=0.05, front=True):
        g = np.random.default_rng(seed)
        it = []
        for s in (-1, 1):
            for i in range(30):
                t = i / 29  # 0 is the front edge, 1 the back
                y0 = -0.80 + 1.5 * t
                top = np.array([part + s * 0.03, y0 * 0.8, 0])
                top[2] = 1.08 * math.sqrt(max(0.03, 1 - (top[0] / 0.95) ** 2 - (top[1] / 0.95) ** 2)) + 0.05
                a = s * np.interp(t, [0, 0.3, 1], [0.92, 1.35, 2.9])
                out = 1.13 + 0.05 * g.random()
                p1 = self.on_skull(a * 0.80, 0.72, out + 0.02)
                p2 = self.on_skull(a, 0.12, out + 0.03)
                p3 = p2 * np.array([1.0, 1, 0]) + np.array([s * 0.02, 0.04, -0.75])
                e = p2 * np.array([0.97, 0.95, 0]) + np.array([g.normal(0, 0.05) + s * curl, g.normal(0, 0.03), -length + g.normal(0, 0.08)])
                it.append(([top, p1, p2, p3, (p3 + e) / 2 + np.array([s * curl * 2.2, 0, 0]), e - np.array([s * curl * 1.5, 0, 0])], [0.05, 0.13, 0.15, 0.15, 0.14, 0.1, 0.012], 0.55))
        return it

    def hair_long(self):
        self.cap(lambda a: np.interp(a, [0, 0.5, 1.0, 1.4, 3.14], [0.80, 0.70, 0.45, -0.1, -0.7]), 0.07)
        self.clumps(self.long_strands(1.9))

    def hair_bob(self):
        self.cap(lambda a: np.interp(a, [0, 0.5, 1.0, 1.4, 3.14], [0.80, 0.70, 0.45, -0.1, -0.7]), 0.07)
        self.clumps(self.long_strands(0.95, -0.2, 8, -0.06))

    def hair_bun(self, bun=(0, 0.75, 0.75), r=0.42, part=0.0):
        self.cap(lambda a: np.interp(a, [0, 0.35, 1.0, 1.4, 1.7, 3.14], [0.72, 0.62, 0.36, 0.0, -0.2, -0.45]), 0.075)
        it = []
        b = np.array(bun, float)
        for s in (-1, 1):
            for i in range(20):
                t = i / 19
                a0, h0 = s * np.interp(t, [0, 0.55, 1], [0.06, 1.0, 1.5]), np.interp(t, [0, 0.55, 1], [0.80, 0.42, -0.05])
                start = self.on_skull(a0, h0, 1.02)
                a1 = s * np.interp(t, [0, 1], [0.5, 2.1])
                mid = self.on_skull(a1, np.interp(t, [0, 1], [1.05, 0.25]), 1.12)
                it.append(([start, mid, b * 0.86 + np.array([s * 0.12, -0.05, 0])], [0.03, 0.12, 0.13, 0.08], 0.5))
        self.clumps(it)
        blob('bun', b, (r, r * 0.9, r * 0.85), self.hairm, self.head)
        sw = []
        for k in range(9):
            a = np.linspace(0, 4.4, 10) + k * 0.7
            rr = np.linspace(0.96, 0.25, 10) * r
            sw.append((np.stack([np.cos(a) * rr, -0.35 * r - 0.5 * r * np.linspace(0, 1, 10), np.sin(a) * rr * 0.92], 1) + b, [0.03, 0.09, 0.07, 0.02], 0.7))
        self.clumps(sw, 'swirl')

    def hair_topbun(self):
        self.hair_bun((0, 0.25, 1.33), 0.36)

    def hair_curly(self):
        self.cap(lambda a: np.interp(a, [0, 0.7, 1.15, 1.45, 1.8, 3.14], [0.62, 0.55, 0.30, -0.05, -0.2, -0.45]), 0.10)
        g, parts = np.random.default_rng(12), []
        for i in range(190):
            z = 1 - 1.5 * (i + 0.5) / 190
            a = (i * 2.39996) % (2 * math.pi) - math.pi
            b = math.asin(z)
            if b < np.interp(abs(a), [0, 0.7, 1.15, 1.5, 3.14], [0.62, 0.56, 0.34, -0.05, -0.4]):
                continue
            parts.append(blobv(self.on_skull(a, b, 1.13 + 0.05 * g.random()), np.array([0.165, 0.165, 0.165]) * g.uniform(0.85, 1.2)))
        obj('curls', *merge(parts), self.hairm, self.head)

    def hair_puff(self):  # combed straight back, very high, very proud
        self.cap(lambda a: np.interp(a, [0, 0.7, 1.15, 1.45, 1.8, 3.14], [0.70, 0.62, 0.34, -0.15, -0.2, -0.45]), 0.08)
        it, g = [], np.random.default_rng(3)
        for a in np.concatenate([np.linspace(-3.0, -1.0, 12), np.linspace(1.0, 3.0, 12)]):
            low = np.interp(abs(a), [1.0, 1.45, 3.1], [0.3, -0.2, -0.35])
            it.append(([self.on_skull(a, 0.95, 1.06), self.on_skull(a, 0.4, 1.11), self.on_skull(a, low, 1.03)], [0.06, 0.14, 0.10, 0.02], 0.5))
        for u in np.linspace(-0.95, 0.95, 13):
            h = 1 - 0.45 * abs(u) ** 2
            it.append(([self.on_skull(u, 0.60 - 0.1 * abs(u), 1.0), self.on_skull(u, 0.82, 1.18 + 0.26 * h), self.on_skull(u * 0.9, 1.3, 1.16 + 0.24 * h), np.array([0.55 * u, 0.55, 0.95])], [0.08, 0.19, 0.2, 0.05], 0.7))
        self.clumps(it)

    def hair_bald(self):
        it = []
        g = np.random.default_rng(2)
        for a in np.linspace(-3.1, 3.1, 40):
            if abs(a) < 1.25:
                continue
            lo = np.interp(abs(a), [1.25, 1.6, 3.1], [0.0, -0.25, -0.45])
            it.append(([self.on_skull(a, 0.38 + g.normal(0, 0.04), 1.0), self.on_skull(a, 0.12, 1.12), self.on_skull(a, lo, 1.02)], [0.04, 0.13, 0.12, 0.03], 0.7))
        self.clumps(it)

    # --- body
    def make_body(self, outfit, top, inner):
        n, w = self.name, self.bodyw
        fab = {'hoodie': dict(rough=0.85, bump=('noise', 26, 0.35), sheen=0.5), 'blazer': dict(rough=0.62, bump=('noise', 60, 0.2), sheen=0.3)}.get(outfit, dict(rough=0.7, bump=('noise', 40, 0.22), sheen=0.35))
        self.top = m = mat(n + 'top', top, **fab)
        self.outfit = outfit
        nar = 0.9 if self.female else 1.0
        self.sh = 1.02 * w * nar  # shoulder half width
        rings = [(2.36, 0.36, 0.38, 0.06), (2.2, 0.52 * nar, 0.42, 0.06), (2.0, 0.80 * w * nar, 0.5, 0.05), (1.7, 0.98 * w * nar, 0.6, 0.03), (1.2, 1.02 * w * nar, 0.68, 0.0), (0.5, (0.90 if self.female else 0.98) * w, 0.68, -0.02), (-0.4, (0.80 if self.female else 0.95) * w, 0.64, 0.0), (-1.4, 1.0 * w, 0.70, 0.0), (-3.2, 1.05 * w, 0.75, 0.0), (-7, 1.1 * w, 0.75, 0.0)]
        self.torso = loft(n + 'torso', rings, m, self.chest, n=64)
        inn = mat(n + 'inner', inner, 0.7, bump=('noise', 50, 0.12))
        gold = mat('gold', '#E9A820', 0.25, metal=1)
        F = lambda x, z, off=0.02: self.on_torso(x, z, off)
        if outfit == 'hoodie':
            a = np.linspace(0, 2 * np.pi, 40, endpoint=False)
            ring = np.stack([0.56 * np.cos(a), 0.10 + 0.52 * np.sin(a), 2.26 + 0.14 * np.sin(a)], 1)
            obj('hood', *tube_vf(ring, 0.17 + 0.07 * np.sin(a), 14, closed=True), m, self.chest)
            blob('hoodback', (0, 0.62, 2.1), (0.72, 0.34, 0.5), m, self.chest)
            for s in (-1, 1):
                tube('cord', [F(s * 0.2, 2.02, 0.10), F(s * 0.23, 1.7, 0.05), F(s * 0.21, 1.25, 0.05)], 0.026, inn, self.chest)
                blob('tip', F(s * 0.21, 1.2, 0.05), (0.035, 0.035, 0.07), inn, self.chest)
            tube('pocket', [F(-0.55, -0.55), F(-0.42, 0.15), F(0.42, 0.15), F(0.55, -0.55)], 0.03, m, self.chest)
        if outfit in ('blazer', 'shirt', 'layer'):
            v = [F(x, z, 0.012) for z in np.linspace(2.2, 0.0 if outfit == 'blazer' else -1.4, 24) for x in np.linspace(-1, 1, 13) * (0.05 + 0.42 * ((z + 1.6) / 3.8 if outfit != 'blazer' else max(0.02, z / 2.2)))]
            obj('inner', v, [(i * 13 + j, i * 13 + j + 1, (i + 1) * 13 + j + 1, (i + 1) * 13 + j) for i in range(23) for j in range(12)], inn, self.chest)
            for s in (-1, 1):
                if outfit == 'blazer':
                    tube('lapel', [F(s * 0.42, 2.12, 0.05), F(s * 0.52, 1.6, 0.05), F(s * 0.36, 0.9, 0.05), F(s * 0.02, 0.0, 0.03)], [0.10, 0.17, 0.12, 0.03], m, self.chest, flat=0.35, up=(0, -1, 0))
                tube('collar', [(s * 0.40, 0.2, 2.42), (s * 0.36, -0.3, 2.36), F(s * 0.16, 2.02, 0.08)], [0.08, 0.13, 0.04], inn if outfit == 'blazer' else m, self.chest, flat=0.45)
            for z in (1.5, 1.1, 0.7):
                blob('button', F(0, z, 0.02), (0.035, 0.02, 0.035), mat('btn', '#CBD5E1', 0.3), self.chest)
        if outfit in ('kurta', 'saree'):
            a = np.linspace(0, 2 * np.pi, 40, endpoint=False)
            ring = np.array([(0.47 * math.cos(t), 0.06 + 0.47 * math.sin(t), 2.2 + 0.10 * math.sin(t)) for t in a])
            obj('neckline', *tube_vf(ring, 0.05, 10, closed=True), mat('trim', self.trim, 0.45, bump=('noise', 60, 0.3)), self.chest)
        if outfit == 'kurta':
            tr = mat('trim2', self.trim, 0.5, bump=('noise', 60, 0.3))
            tube('placket', [F(0, 2.0, 0.02), F(0, 1.4, 0.02), F(0, 0.9, 0.02)], 0.05, tr, self.chest, flat=0.5, up=(0, -1, 0))
            for z in (1.75, 1.45, 1.15):
                blob('btn', F(0, z, 0.06), (0.032, 0.02, 0.032), gold, self.chest)
        if outfit == 'saree':  # the pallu crosses the chest and falls over the shoulder
            pal = mat('pallu', self.trim, 0.5, bump=('noise', 34, 0.2), sheen=0.6)
            bord = mat('border', '#B91C5C', 0.4, sheen=0.4)
            N, K = 40, 11
            u = np.linspace(0, 1, N)
            va, ba = [], []
            for t in u:
                cx, cz = np.interp(t, [0, 0.8, 1], [-1.05, 0.62, 0.66]), np.interp(t, [0, 0.8, 1], [-0.9, 2.02, 2.16])
                for k in range(K):
                    q = (k / (K - 1) - 0.5) * np.interp(t, [0, 1], [1.7, 0.95])
                    x, z = cx + q * 0.72, cz - q * 0.55
                    va.append(F(np.clip(x, -1.25, 1.25), z, 0.05 + 0.028 * math.sin(k * 2.1 + t * 3)))
            idx = [(i * K + j, i * K + j + 1, (i + 1) * K + j + 1, (i + 1) * K + j) for i in range(N - 1) for j in range(K - 1)]
            o = obj('pallu', va, idx, pal, self.chest)
            o.modifiers.new('t', 'SOLIDIFY').thickness = 0.03
            for e in (0, K - 1):
                obj('border', *tube_vf(np.array(va)[e::K], 0.055, 8, 0.4, up=(0, -1, 0)), bord, self.chest)
            blob('fall', (0.72 * self.sh, 0.25, 1.75), (0.42, 0.45, 0.42), pal, self.chest)
        if 'lanyard' in self.extras:
            r = mat('ribbon', '#FF7A45', 0.6)
            for s in (-1, 1):
                tube('ribbon', [(s * 0.40, 0.1, 2.42), F(s * 0.36, 1.95, 0.08), F(s * 0.06, 0.95, 0.10)], 0.035, r, self.chest, flat=0.4, up=(0, -1, 0))
            c = F(0, 0.62, 0.12)
            card(c, 0.27, 0.36, self.chest)
        if 'chain' in self.extras:  # thick, gold, impossible to miss
            a = np.linspace(math.pi * 1.02, math.pi * 1.98, 30)
            for t in a:
                blob('link', self.on_torso(0.6 * math.cos(t), 2.05 + 0.75 * math.sin(t), 0.05), (0.062, 0.05, 0.062), gold, self.chest, nu=12, nv=8)
            blob('medal', self.on_torso(0, 1.22, 0.06), (0.17, 0.05, 0.17), gold, self.chest)
        if 'necklace' in self.extras:
            a = np.linspace(math.pi * 1.08, math.pi * 1.92, 26)
            for k in range(26):
                p = self.on_torso(0.43 * math.cos(a[k]), 2.12 + 0.35 * math.sin(a[k]), 0.03)
                blob('bead', p, (0.034,) * 3, gold, self.chest, nu=12, nv=8)
        self.head_extras(gold)
        self.arms = {}
        for s in (-1, 1):
            sl = obj('sleeve', *tube_vf(np.random.rand(26, 3), 0.3, 18), m, self.chest)
            fore = obj('fore', *tube_vf(np.random.rand(14, 3), 0.2, 16), self.skin2, self.chest)
            cuff = obj('cuff', *tube_vf(np.random.rand(24, 3), 0.06, 10, closed=True), mat('cuff', self.trim if outfit in ('kurta', 'saree') else top, 0.8), self.chest)
            hand = empty('hand', self.chest)
            shapes = {k: self.hand_mesh(s, k, hand) for k in ('open', 'relax', 'fist', 'point')}
            self.arms[s] = (sl, fore, cuff, hand, shapes)
        self.short = outfit in ('saree', 'tee')

    def on_torso(self, x, z, off=0.0):
        if not hasattr(self, 'ttree'):
            me = self.torso.data
            self.ttree = BVHTree.FromPolygons([v.co[:] for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
        h = self.ttree.ray_cast(Vector((x, -4, z)), Vector((0, 1, 0)))
        if h[0] is None:
            return np.array([x, 0.0 - off, z])
        nm = np.array(h[1])
        return np.array(h[0]) + nm * (off if nm[1] < 0 else -off)

    def head_extras(self, gold):
        E = self.extras
        if 'specs' in E:
            fr = mat('frame', '#1C1430', 0.25, coat=0.6)
            a = np.linspace(0, 2 * np.pi, 40, endpoint=False)
            for s in (-1, 1):
                obj('rim', *tube_vf(np.stack([s * 0.345 + 0.31 * np.cos(a), -1.0 + 0.10 * np.cos(a) ** 2 * 1.0 + 0 * a, 0.08 + 0.29 * np.sin(a)], 1), 0.028, 10, closed=True), fr, self.head)
                tube('temple', [(s * 0.65, -0.91, 0.12), (s * 0.95, -0.45, 0.12), (s * 1.0, 0.1, 0.08)], 0.024, fr, self.head)
            tube('bridge', [(-0.05, -1.0, 0.1), (0, -1.03, 0.13), (0.05, -1.0, 0.1)], 0.026, fr, self.head)
        if 'bindi' in E:
            blob('bindi', self.surf(0, 0.44, 0.0), (0.045, 0.018, 0.045), mat('bindi', '#C81E3A', 0.4), self.head)
        if 'earrings' in E:
            for s in (-1, 1):
                blob('stud', (s * self.earx, -0.05, -0.32), (0.05,) * 3, gold, self.head)
                blob('drop', (s * self.earx, -0.05, -0.45), (0.055, 0.055, 0.085), gold, self.head)
        if 'tache' in E:
            it = []
            g = np.random.default_rng(1)
            for s in (-1, 1):
                for k in range(9):
                    a = self.surf(s * (0.02 + 0.015 * k), -0.325 - 0.004 * k, 0.03)
                    b = self.surf(s * (0.15 + 0.018 * k), -0.345 - 0.004 * k, 0.07)
                    c = self.surf(s * (0.27 + 0.012 * k), -0.42 + g.normal(0, 0.012), 0.03)
                    it.append(([a, b, c], [0.03, 0.055, 0.045, 0.008], 0.8))
            self.clumps(it, 'tache')
        if 'bigtache' in E:  # it curls up at the ends
            it, m = [], mat('tachem', '#1C1418', 0.45, bump=('noise', 14, 0.3), sheen=0.3)
            for s in (-1, 1):
                for k in range(7):
                    q = 0.012 * k
                    it.append(([self.surf(s * 0.02, -0.31 - q, 0.04), self.surf(s * 0.2, -0.36 - q, 0.10), self.surf(s * 0.4, -0.35 - 0.5 * q, 0.09), self.surf(s * (0.5 + 0.2 * q), -0.23 + q, 0.10)], [0.05, 0.085, 0.06, 0.012], 0.85))
            self.clumps(it, 'bigtache', m)
        if 'tilak' in E:
            blob('tilak', self.surf(0, 0.48, 0.0), (0.035, 0.018, 0.12), mat('tilak', '#DC2626', 0.6), self.head)
        if 'headphones' in E:
            m, c = mat('hpm', '#F8FAFC', 0.3, coat=0.6), mat('hpc', '#FF7A45', 0.6)
            a = np.linspace(-0.05, math.pi + 0.05, 30)
            tube('hpband', np.stack([1.13 * np.cos(a), 0.05 + 0 * a, 0.02 + 1.27 * np.sin(a)], 1), 0.065, m, self.head, n=40)
            for s in (-1, 1):
                blob('hpcup', (s * 1.10, 0.02, -0.02), (0.13, 0.30, 0.34), m, self.head)
                blob('hppad', (s * 1.18, 0.02, -0.02), (0.09, 0.19, 0.22), c, self.head)
        if 'stubble' in E:
            d = self.base
            k = 0.32 * ss(-0.25, -0.5, d[:, 2]) * ss(0.1, -0.3, d[:, 1])
            self.paint = self.paint * (1 - k[:, None]) + np.array(rgb('#3B2A2A')) * k[:, None]

    def hand_mesh(self, s, kind, parent):
        """Fingers point along +Z, the palm faces -Y. The thumb is on the inside."""
        curl = {'open': 0.12, 'relax': 0.75, 'fist': 1.75, 'point': 1.75}[kind]
        parts = [blobv((0, 0, 0.17), (0.19, 0.095, 0.21)), blobv((0, 0, 0.03), (0.135, 0.10, 0.13))]
        for i, x in enumerate((-0.135, -0.047, 0.045, 0.13)):
            c = 0.05 if kind == 'point' and (i == (3 if s < 0 else 0)) else curl
            L = (0.25, 0.29, 0.28, 0.22)[i if s > 0 else 3 - i]
            p = np.array([x, 0, 0.32])
            pts, ang = [p.copy()], (x * (1.6 if kind == 'open' else 0.5))
            b = 0
            for seg in range(3):
                b += c * (0.6 if seg == 0 else 0.55)
                p = p + L / 2.6 * np.array([math.sin(ang) * math.cos(b), -math.sin(b), math.cos(b) * math.cos(ang)])
                pts.append(p.copy())
            parts.append(tube_vf(spline(pts, 9), [0.062] * 6 + [0.06, 0.055, 0.035], 10))
        t = -s
        tp = {'open': [(t * 0.13, 0, 0.08), (t * 0.26, -0.03, 0.18), (t * 0.36, -0.05, 0.30)], 'relax': [(t * 0.13, -0.02, 0.08), (t * 0.22, -0.1, 0.18), (t * 0.20, -0.18, 0.30)]}.get(kind, [(t * 0.13, -0.02, 0.08), (t * 0.18, -0.15, 0.2), (t * 0.02, -0.24, 0.27)])
        parts.append(tube_vf(spline(tp, 9), [0.075] * 6 + [0.068, 0.06, 0.035], 10))
        o = fuse(obj('hand' + kind, *merge(parts), self.skin2, parent), 0.022, 4)
        return o

    def set_arm(self, s, elbow, wrist, hand='relax', rot=(0, 0, 0)):
        """Points are in chest space. rot turns the hand from straight up."""
        sl, fore, cuff, h, shapes = self.arms[s]
        sh = np.array([s * self.sh * 0.70, 0.05, 1.80])
        path = spline([sh, (sh + np.array(elbow)) / 2 + np.array([s * 0.14, 0, 0.16]), elbow, (np.array(elbow) + np.array(wrist)) / 2, wrist], 40)
        end = 15 if self.short else 36
        k = self.bodyw
        rs = np.interp(np.arange(26) / 25, [0, 0.22, 0.55, 1], np.array([0.26, 0.40, 0.35, 0.29 if not self.short else 0.33]) * (0.86 if self.female else 1) * k ** 0.5)
        sp = path[np.linspace(0, end, 26).astype(int)] + 0
        q = np.linspace(0, end, 26)
        sp = np.stack([np.interp(q, np.arange(40), path[:, i]) for i in range(3)], 1)
        move_verts(sl, tube_vf(sp, rs, 18)[0])
        q = np.linspace(max(0, end - 4), 39, 14)
        fp = np.stack([np.interp(q, np.arange(40), path[:, i]) for i in range(3)], 1)
        move_verts(fore, tube_vf(fp, np.linspace(0.23 if self.short else 0.15, 0.115, 14), 16)[0])
        d = sp[-1] - sp[-3]
        d /= np.linalg.norm(d)
        a = np.cross(d, (0.1, 0.9, 0.3))
        a /= np.linalg.norm(a)
        b = np.cross(d, a)
        t = np.linspace(0, 2 * np.pi, 24, endpoint=False)[:, None]
        move_verts(cuff, tube_vf(sp[-1] + (rs[-1] * 0.93) * (np.cos(t) * a + np.sin(t) * b), 0.055, 10, closed=True)[0])
        h.location = tuple(wrist)
        h.rotation_euler = rot
        h.scale = (1.12 if not self.female else 1.0,) * 3
        for n, o in shapes.items():
            o.hide_render = n != hand

    def rest_arm(self, s, lift=0.0):
        w = self.sh
        self.set_arm(s, (s * (w + 0.32), 0.12, 0.45 + lift * 0.1), (s * (w + 0.18), -0.22, -0.85 + lift * 0.15), 'relax', (math.pi - 0.2, 0, s * 0.3))

    def pose(self, yaw=0, pitch=0, roll=0, lean=0, turn=0, y=0):
        """Degrees. The body follows the head a little."""
        r = math.radians
        self.head.rotation_euler = (r(pitch), r(roll), r(yaw))
        self.neck.rotation_euler = (r(pitch * 0.15), r(roll * 0.25), r(yaw * 0.2))
        self.chest.rotation_euler = (r(lean), r(roll * 0.12), r(turn))
        self.chest.location = (0, 0, -3.2 + y)


def blobv(loc, scale, rot=(0, 0, 0)):
    v, f = ball(28, 18)
    v = np.array([Euler(rot).to_matrix() @ Vector(p) for p in v * np.array(scale)]) + np.array(loc)
    return v, f


def box(name, size, m, parent=None, loc=(0, 0, 0), bevel=0.03, rot=(0, 0, 0)):
    x, y, z = (s / 2 for s in size)
    v = [(a, b, c) for a in (-x, x) for b in (-y, y) for c in (-z, z)]
    o = obj(name, v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m, parent, smooth=False)
    o.location, o.rotation_euler = loc, rot
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments = min(bevel, min(size) * 0.49), 4
        o.data.polygons.foreach_set('use_smooth', [True] * 6)
    return o


def card(c, w, h, parent):
    box('id', (w * 2, 0.04, h * 2), mat('card', '#F8FAFC', 0.35, coat=0.5), parent, tuple(c), 0.05)
    blob('idhead', (c[0], c[1] - 0.03, c[2] + 0.1), (0.09, 0.02, 0.1), mat('idp', '#4338CA', 0.5), parent, nu=20, nv=12)
    box('idline', (0.32, 0.02, 0.05), mat('idl', '#94A3B8', 0.5), parent, (c[0], c[1] - 0.025, c[2] - 0.12), 0.01)
    box('idline', (0.22, 0.02, 0.04), mat('idl2', '#CBD5E1', 0.5), parent, (c[0], c[1] - 0.025, c[2] - 0.21), 0.01)


# ---------- light, camera, render
def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def area(loc, target, size, power, col='#FFFFFF'):
    l = bpy.data.lights.new('a', 'AREA')
    l.size, l.energy, l.color = size, power, rgb(col)[:3]
    o = bpy.data.objects.new('a', l)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o


def studio(key='#FFE3C2', fill='#B9C8FF', rim='#FFC58A', amb='#8C93B8', a=0.55, k=1.0):
    w = bpy.data.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = rgb(amb)
    w.node_tree.nodes['Background'].inputs[1].default_value = a
    area((-5, -8, 5), (0, 0, -0.5), 4, 900 * k, key)
    area((7, -6, 1), (0, 0, -1), 6, 260 * k, fill)
    area((5, 6, 4.5), (0, 0, -0.5), 3, 1100 * k, rim)
    area((-6, 5, 3), (0, 0, -0.5), 3, 600 * k, rim)


def camera(loc, target, lens=60):
    c = bpy.data.cameras.new('c')
    c.lens, c.sensor_fit, c.sensor_height = lens, 'VERTICAL', 36
    o = bpy.data.objects.new('c', c)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = o
    return o


def engine(w, h, spp=24, alpha=True):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = spp
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.05
    s.cycles.use_denoising = True
    s.cycles.denoiser = 'OPENIMAGEDENOISE'
    s.cycles.max_bounces, s.cycles.diffuse_bounces, s.cycles.glossy_bounces, s.cycles.transmission_bounces = 3, 1, 2, 2
    s.cycles.sample_clamp_indirect = 4
    s.cycles.seed = 1
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100
    s.render.film_transparent = alpha
    s.render.use_persistent_data = True
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA' if alpha else 'RGB'
    s.render.image_settings.compression = 30
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.view_settings.exposure = 0.35


def shoot(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)

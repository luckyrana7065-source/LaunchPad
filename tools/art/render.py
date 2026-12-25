"""Draws the app's 3D pictures (assets/art/*.webp). See README.md in this folder.

    python render.py <out dir> [name ...]
"""
import math
import sys
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

SIZE = 384
PI = math.pi

# NaukriSwitch's colours (src/theme/tokens.ts): professional blue with orange, softened a little for clay.
# The names are the parts' roles, kept from the first palette: "indigo" is the main blue, "lav" its light tint.
C = dict(
    indigo="#2F86E0", deep="#0A5AB8", lav="#9CC8F5", pale="#D6E8FB", navy="#0B2E5C",
    orange="#FF7A45", peach="#FFB08A", cream="#FFF3E8", white="#FBFDFF",
    yellow="#FFC63A", green="#2FC58E", mint="#A6EBCF", red="#F2595B", brown="#B9714A", grey="#C9D3DF",
)


def lin(hexa):
    v = [int(hexa[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in v] + [1]


_mats = {}


def mat(name, metal=0.0, rough=0.42, glow=0.0, alpha=1.0):
    key = (name, metal, rough, glow, alpha)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(str(key))
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(C[name])
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = 0.25
    b.inputs["Coat Roughness"].default_value = 0.25
    b.inputs["Alpha"].default_value = alpha
    if glow:
        b.inputs["Emission Color"].default_value = lin(C[name])
        b.inputs["Emission Strength"].default_value = glow
    _mats[key] = m
    return m


def done(o, color, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.0, seg=5, **m):
    o.location = loc
    o.rotation_euler = [math.radians(a) for a in rot]
    o.data.materials.clear()
    o.data.materials.append(mat(color, **m))
    if o.type == "MESH":
        for p in o.data.polygons:
            p.use_smooth = True
        if bevel:
            b = o.modifiers.new("b", "BEVEL")
            b.width, b.segments, b.limit_method, b.harden_normals = bevel, seg, "ANGLE", True
    return o


def box(size, color, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.08, **m):
    x, y, z = (s / 2 for s in size)
    v = [(a, b, c) for a in (-x, x) for b in (-y, y) for c in (-z, z)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me = bpy.data.meshes.new("box")
    me.from_pydata(v, [], f)
    o = bpy.data.objects.new("box", me)
    bpy.context.collection.objects.link(o)
    return done(o, color, loc, rot, min(bevel, min(size) / 2 * 0.98), **m)


def lathe(profile, color, loc=(0, 0, 0), rot=(0, 0, 0), n=72, bevel=0.0, **m):
    """Turns (radius, height) points around the up axis."""
    v, f = [], []
    k = len(profile)
    for i in range(n):
        a = 2 * PI * i / n
        v += [(r * math.cos(a), r * math.sin(a), z) for r, z in profile]
    for i in range(n):
        j = (i + 1) % n
        f += [(i * k + p, j * k + p, j * k + p + 1, i * k + p + 1) for p in range(k - 1)]
    me = bpy.data.meshes.new("lathe")
    me.from_pydata(v, [], f)
    me.validate()
    import bmesh

    b = bmesh.new()
    b.from_mesh(me)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    b.to_mesh(me)
    b.free()
    o = bpy.data.objects.new("lathe", me)
    bpy.context.collection.objects.link(o)
    return done(o, color, loc, rot, bevel, **m)


def smooth(points, k=8):
    """A flowing line through the points."""
    p = [points[0], *points, points[-1]]
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for i in range(k):
            t = i / k
            out.append(tuple(0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t**3) for j in (0, 1)))
    return [(max(x, 0), z) for x, z in out] + [points[-1]]


def cyl(r, h, color, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.05, r2=None, **m):
    r2 = r if r2 is None else r2
    return lathe([(0, -h / 2), (r, -h / 2), (r2, h / 2), (0, h / 2)], color, loc, rot, bevel=min(bevel, h * 0.49), **m)


def ball(r, color, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), **m):
    o = lathe([(r * math.sin(PI * i / 32), -r * math.cos(PI * i / 32)) for i in range(33)], color, loc, rot, **m)
    o.scale = scale
    return o


def tube(points, r, color, loc=(0, 0, 0), rot=(0, 0, 0), closed=False, smooth=True, **m):
    c = bpy.data.curves.new("tube", "CURVE")
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.use_fill_caps = "3D", r, 8, True
    s = c.splines.new("BEZIER" if smooth else "POLY")
    if smooth:
        s.bezier_points.add(len(points) - 1)
        for p, q in zip(s.bezier_points, points):
            p.co = q
            p.handle_left_type = p.handle_right_type = "AUTO"
    else:
        s.points.add(len(points) - 1)
        for p, q in zip(s.points, points):
            p.co = (*q, 1)
    s.use_cyclic_u = closed
    s.resolution_u = 24
    o = bpy.data.objects.new("tube", c)
    bpy.context.collection.objects.link(o)
    done(o, color, loc, rot, **m)
    if not closed:
        for q in (points[0], points[-1]):
            e = ball(r, color, (0, 0, 0), **m)
            e.parent = o
            e.location = q
    return o


def ring(R, r, color, loc=(0, 0, 0), rot=(0, 0, 0), **m):
    return tube([(R * math.cos(a), R * math.sin(a), 0) for a in (i * PI / 8 for i in range(16))], r, color, loc, rot, closed=True, **m)


def plate(points, depth, color, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.06, smooth=False, holes=(), grow=False, **m):
    """A flat shape drawn in x and z, facing the viewer, `depth` thick with round edges.

    `grow` lets the round edge stick out instead of cutting in: for shapes with sharp or narrow parts.
    """
    c = bpy.data.curves.new("plate", "CURVE")
    c.dimensions, c.fill_mode = "2D", "BOTH"
    c.extrude, c.bevel_depth, c.bevel_resolution, c.offset = max(depth / 2 - bevel, 0.001), bevel, 6, 0 if grow else -bevel
    for ps in (points, *holes):
        s = c.splines.new("BEZIER" if smooth else "POLY")
        if smooth:
            s.bezier_points.add(len(ps) - 1)
            for p, q in zip(s.bezier_points, ps):
                p.co = (*q, 0)
                p.handle_left_type = p.handle_right_type = "AUTO"
        else:
            s.points.add(len(ps) - 1)
            for p, q in zip(s.points, ps):
                p.co = (*q, 0, 1)
        s.use_cyclic_u = True
    o = bpy.data.objects.new("plate", c)
    bpy.context.collection.objects.link(o)
    return done(o, color, loc, (rot[0] + 90, rot[1], rot[2]), **m)


def round_poly(pts, r, n=8):
    """Rounds the corners of a polygon."""
    out = []
    for i, p in enumerate(pts):
        p = Vector(p)
        a, b = Vector(pts[i - 1]) - p, Vector(pts[(i + 1) % len(pts)]) - p
        k = min(r, a.length * 0.45, b.length * 0.45)
        s, e = p + a.normalized() * k, p + b.normalized() * k
        for j in range(n + 1):
            t = j / n
            out.append(tuple((1 - t) ** 2 * s + 2 * t * (1 - t) * p + t * t * e))
    return out


def rrect(w, h, r):
    return round_poly([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], r)


def circle(r, x=0, y=0, n=48):
    return [(x + r * math.cos(2 * PI * i / n), y + r * math.sin(2 * PI * i / n)) for i in range(n)]


def star(R, r, n=5):
    return round_poly([((R if i % 2 == 0 else r) * math.sin(PI * i / n), (R if i % 2 == 0 else r) * math.cos(PI * i / n)) for i in range(2 * n)], 0.12)


def group(rot=(0, 0, 0), loc=(0, 0, 0), scale=1.0):
    """Moves everything drawn since the last group together."""
    e = bpy.data.objects.new("group", None)
    bpy.context.collection.objects.link(e)
    for o in list(bpy.context.collection.objects):
        if o is not e and o.parent is None and o.type in ("MESH", "CURVE", "EMPTY"):
            o.parent = e
    e.rotation_euler = [math.radians(a) for a in rot]
    e.location = loc
    e.scale = (scale,) * 3
    return e


# ---- shared parts -------------------------------------------------------------------------------


def lines(y, zs, color="lav", w=1.0, x=0.0, h=0.1):
    for i, z in enumerate(zs):
        k = w * (0.62 if i == len(zs) - 1 else 1)
        box((k, 0.05, h), color, (x - (w - k) / 2, y, z), bevel=0.03)


def sparkle(x, z, s=0.2, color="yellow", y=-0.3):
    p = [(s * (1 if i % 2 == 0 else 0.34) * math.sin(PI * i / 4), s * (1 if i % 2 == 0 else 0.34) * math.cos(PI * i / 4)) for i in range(8)]
    plate(p, s * 0.5, color, (x, y, z), bevel=s * 0.14)


def cap(z=0.0, s=1.0, tassel="yellow"):
    cyl(0.62 * s, 0.5 * s, "deep", (0, 0, z - 0.3 * s), r2=0.68 * s, bevel=0.08)
    box((1.75 * s, 1.75 * s, 0.14 * s), "indigo", (0, 0, z), (0, 0, 45), bevel=0.06)
    cyl(0.1 * s, 0.1 * s, tassel, (0, 0, z + 0.1 * s), bevel=0.04)
    tube([(0, 0, z + 0.12 * s), (0.55 * s, -0.42 * s, z + 0.12 * s), (0.86 * s, -0.66 * s, z - 0.02 * s), (0.88 * s, -0.68 * s, z - 0.45 * s)], 0.035 * s, tassel)
    cyl(0.075 * s, 0.34 * s, tassel, (0.88 * s, -0.68 * s, z - 0.62 * s), r2=0.05 * s)


def book(w, d, h, color, loc, rz=0):
    x, y, z = loc
    box((w, d, h * 0.2), color, (x, y, z - h * 0.4), (0, 0, rz), bevel=0.05)
    box((w, d, h * 0.2), color, (x, y, z + h * 0.4), (0, 0, rz), bevel=0.05)
    a = math.radians(rz)
    box((w * 0.92, d * 0.9, h * 0.62), "cream", (x, y, z), (0, 0, rz), bevel=0.03)
    sx = -w / 2 + h * 0.1
    box((h * 0.22, d, h), color, (x + sx * math.cos(a), y + sx * math.sin(a), z), (0, 0, rz), bevel=0.05)


def pot():
    lathe([(0, -0.95), (0.42, -0.95), (0.56, -0.25), (0.66, -0.25), (0.66, -0.02), (0.52, -0.02), (0.5, -0.12), (0, -0.12)], "orange", bevel=0.05)
    cyl(0.52, 0.1, "brown", (0, 0, -0.12), bevel=0.02, rough=0.8)


def leaf(x, z, size, angle, color="green", y=-0.02):
    p = round_poly([(0, 0), (0.42, 0.42), (0.36, 1.0), (0, 1.4), (-0.36, 1.0), (-0.42, 0.42)], 0.4)
    plate([(a * size, b * size) for a, b in p], 0.16 * size + 0.03, color, (x, y, z), (0, 0, 0), bevel=0.06 * size + 0.01).rotation_euler = (PI / 2, math.radians(angle), 0)


def coin(x, y, z, r=0.5, rot=(0, 0, 0)):
    cyl(r, 0.17, "yellow", (x, y, z), rot, bevel=0.05, metal=0.15, rough=0.3)


def paper(w=1.5, h=1.95, color="white"):
    plate(rrect(w, h, 0.16), 0.12, color, bevel=0.04)


def bubble(w, h, color, x, z, y, tail=1):
    plate(rrect(w, h, min(w, h) * 0.42), 0.42, color, (x, y, z), bevel=0.16)
    plate(round_poly([(-0.2, 0.2), (0.24, 0.2), (0.14 * tail, -0.24)], 0.05), 0.3, color, (x + tail * w * 0.26, y, z - h / 2), bevel=0.08, grow=True)


# ---- the pictures -------------------------------------------------------------------------------


def backpack():
    tube([(-0.28, 0.05, 1.0), (-0.2, 0.05, 1.36), (0.2, 0.05, 1.36), (0.28, 0.05, 1.0)], 0.08, "deep")
    plate(round_poly([(-0.9, -1.05), (0.9, -1.05), (0.86, 0.6), (0.5, 1.12), (-0.5, 1.12), (-0.86, 0.6)], 0.42), 1.0, "indigo", bevel=0.24)
    for s in (-1, 1):
        box((0.3, 0.6, 0.85), "deep", (s * 0.98, 0, -0.55), bevel=0.14)
    plate(rrect(1.26, 0.86, 0.22), 0.4, "orange", (0, -0.55, -0.48), bevel=0.14)
    box((1.28, 0.1, 0.07), "peach", (0, -0.76, -0.26), bevel=0.03)
    box((0.1, 0.1, 0.24), "yellow", (0.34, -0.8, -0.36), bevel=0.04)
    plate(star(0.26, 0.12), 0.12, "yellow", (0, -0.55, 0.48), bevel=0.04)
    group((0, 0, 24))


def gradcap():
    cap()
    group((14, 0, 12))


def diploma():
    cyl(0.36, 2.1, "cream", rot=(0, 90, 0), bevel=0.05)
    for s in (-1, 1):
        ring(0.2, 0.05, "peach", (s * 1.05, 0, 0), (0, 90, 0))
        cyl(0.24, 0.04, "peach", (s * 1.03, 0, 0), (0, 90, 0), bevel=0.01)
    cyl(0.4, 0.3, "orange", rot=(0, 90, 0), bevel=0.05)
    for s in (-1, 1):
        plate([(-0.12, 0), (0.12, 0), (0.14, -0.8), (0, -0.66), (-0.14, -0.8)], 0.08, "orange", (s * 0.16, -0.42, -0.1), bevel=0.03).rotation_euler = (PI / 2, math.radians(-s * 18), 0)
    plate(circle(0.32), 0.18, "indigo", (0, -0.5, 0), bevel=0.06)
    plate(star(0.2, 0.09), 0.1, "yellow", (0, -0.62, 0), bevel=0.03)
    group((0, -28, 14))


def briefcase():
    tube([(-0.38, 0, 0.62), (-0.38, 0, 0.98), (0.38, 0, 0.98), (0.38, 0, 0.62)], 0.085, "navy", smooth=False)
    plate(rrect(2.1, 1.45, 0.28), 0.72, "orange", bevel=0.14)
    plate(rrect(2.16, 0.72, 0.26), 0.82, "indigo", (0, 0, 0.42), bevel=0.14)
    plate(rrect(0.42, 0.36, 0.1), 0.2, "yellow", (0, -0.42, 0.08), bevel=0.06)
    group((0, 0, 24))


def magnifier():
    ring(0.76, 0.15, "indigo", (0, 0, 0), (90, 0, 0))
    cyl(0.72, 0.06, "pale", (0, 0.02, 0), (90, 0, 0), rough=0.15, alpha=0.5, bevel=0.02)
    tube([(-0.42, -0.08, 0.16), (-0.3, -0.08, 0.36), (-0.1, -0.08, 0.46)], 0.05, "white")
    cyl(0.12, 0.36, "yellow", (0, 0, -1.02), bevel=0.04)
    cyl(0.18, 0.95, "orange", (0, 0, -1.62), bevel=0.09, r2=0.15)
    group((0, -42, 16))


def books():
    book(1.75, 1.2, 0.42, "indigo", (0, 0, -0.62), 6)
    book(1.6, 1.12, 0.38, "orange", (0.06, 0, -0.2), -8)
    book(1.45, 1.05, 0.36, "green", (-0.05, 0, 0.19), 10)
    group((0, 0, 24))


def capbooks():
    book(1.75, 1.2, 0.42, "orange", (0, 0, -0.95), 6)
    book(1.6, 1.12, 0.38, "green", (0.06, 0, -0.53), -8)
    cap(0.42, 0.92)
    group((4, 0, 20))


def medal():
    for s in (-1, 1):
        plate([(-0.2, 0), (0.2, 0), (0.2, 1.3), (-0.2, 1.3)], 0.1, "indigo" if s < 0 else "deep", (s * 0.08, 0.02 * s, 0.2), bevel=0.03).rotation_euler = (PI / 2, math.radians(s * 24), 0)
    cyl(0.72, 0.26, "yellow", (0, -0.12, -0.3), (90, 0, 0), bevel=0.09, metal=0.15, rough=0.3)
    ring(0.52, 0.04, "peach", (0, -0.26, -0.3), (90, 0, 0))
    plate(star(0.4, 0.18), 0.16, "orange", (0, -0.3, -0.3), bevel=0.05)
    group((0, 0, 18))


def plant0():
    pot()
    ball(0.17, "brown", (0, -0.12, 0.02), (1, 0.8, 0.75))
    leaf(0.02, 0.1, 0.2, 24, "mint")
    group()


def plant1():
    pot()
    tube([(0, 0, -0.1), (0.02, 0, 0.35)], 0.05, "green")
    leaf(0.02, 0.3, 0.36, 48)
    leaf(0.02, 0.3, 0.36, -48, "mint")
    group()


def plant2():
    pot()
    tube([(0, 0, -0.1), (0.05, 0, 0.4), (0, 0, 0.8)], 0.055, "green")
    leaf(0.04, 0.22, 0.42, 58)
    leaf(0.02, 0.36, 0.42, -56, "mint")
    leaf(0, 0.7, 0.42, 8)
    group()


def plant3():
    pot()
    tube([(0, 0, -0.1), (0.06, 0, 0.5), (0, 0, 1.15)], 0.065, "green")
    leaf(0.05, 0.12, 0.48, 64)
    leaf(0.02, 0.3, 0.48, -62, "mint")
    leaf(0.05, 0.58, 0.46, 48)
    leaf(0.02, 0.72, 0.42, -46)
    leaf(0, 1.05, 0.42, 4, "mint")
    group()


def plant4():
    pot()
    tube([(0, 0, -0.1), (0.04, 0, 0.6)], 0.11, "brown")
    for x, y, z, r, c in ((0, 0.1, 1.05, 0.62, "green"), (-0.52, 0, 0.65, 0.46, "green"), (0.54, 0, 0.68, 0.46, "mint"), (0.02, -0.25, 0.6, 0.46, "green")):
        ball(r, c, (x, y, z))
    for x, z, y in ((-0.6, 0.7, -0.46), (0.24, 1.22, -0.52), (0.56, 0.58, -0.46), (-0.04, 0.56, -0.72)):
        ball(0.13, "orange", (x, y, z))
    group()


def coins():
    for i in range(4):
        coin(-0.42 + 0.03 * (i % 2), 0.1, -0.6 + i * 0.19, 0.56)
    for i in range(2):
        coin(0.62 - 0.03 * i, -0.1, -0.6 + i * 0.19, 0.56)
    cyl(0.6, 0.2, "yellow", (0.42, -0.25, 0.55), (74, 0, 22), bevel=0.06, metal=0.15, rough=0.3)
    # ₹ on the standing coin
    w = math.radians(22)
    e = bpy.data.objects.new("rupee", None)
    bpy.context.collection.objects.link(e)
    for p in ([(-0.24, 0.3), (0.24, 0.3)], [(-0.24, 0.12), (0.24, 0.12)], [(-0.24, 0.3), (0.02, 0.28), (0.11, 0.12), (0.02, -0.04), (-0.22, -0.06)], [(-0.18, -0.06), (0.16, -0.36)]):
        t = tube([(x, 0, z) for x, z in p], 0.035, "orange", smooth=len(p) > 2)
        t.parent = e
    e.location = (0.42 + 0.115 * math.sin(w), -0.25 - 0.115 * math.cos(w), 0.55 + 0.03)
    e.rotation_euler = (math.radians(-16), 0, w)
    group((0, 0, 4))


def shield():
    s = [(0, 1.15), (0.5, 0.92), (0.98, 0.86), (0.94, 0.0), (0.6, -0.66), (0, -1.12), (-0.6, -0.66), (-0.94, 0.0), (-0.98, 0.86), (-0.5, 0.92)]
    plate(round_poly(s, 0.3), 0.42, "indigo", bevel=0.14)
    plate(round_poly([(x * 0.76, z * 0.76) for x, z in s], 0.24), 0.2, "lav", (0, -0.2, 0.0), bevel=0.08)
    tube([(-0.32, -0.36, 0.0), (-0.08, -0.36, -0.26), (0.36, -0.36, 0.28)], 0.1, "white", smooth=False)
    group((0, 0, 22))


def palette():
    p = [(-1.05, 0.05), (-0.82, 0.68), (-0.1, 0.92), (0.68, 0.74), (1.05, 0.12), (0.82, -0.3), (0.4, -0.3), (0.26, -0.56), (0.02, -0.86), (-0.6, -0.68)]
    plate(p, 0.24, "peach", bevel=0.09, smooth=True)
    for x, z, c in ((-0.6, 0.3, "indigo"), (-0.14, 0.58, "green"), (0.4, 0.5, "yellow"), (0.7, 0.1, "red"), (-0.56, -0.24, "white")):
        ball(0.18, c, (x, -0.14, z), (1, 0.55, 1), rough=0.2)
    b = [tube([(0, 0, -0.9), (0, 0, 0.5)], 0.065, "deep"), cyl(0.09, 0.24, "grey", (0, 0, 0.58), bevel=0.02, metal=0.4), ball(0.12, "orange", (0, 0, 0.82), (0.9, 0.9, 1.7))]
    e = bpy.data.objects.new("brush", None)
    bpy.context.collection.objects.link(e)
    for o in b:
        o.parent = e
    e.location, e.rotation_euler = (0.42, -0.42, -0.1), (0, math.radians(38), 0)
    group((0, 0, 16))


def heart():
    pts = []
    for i in range(80):
        if i == 40:  # the point itself, once
            pts.append((0.0, -1.1))
            continue
        t = 2 * PI * i / 80
        pts.append((0.066 * 16 * math.sin(t) ** 3, 0.066 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))))
    plate([(x * 0.8, z * (0.74 if z > 0 else 0.6)) for x, z in pts if abs(x) > 0.05 or (x == 0 and z < 0)], 0.8, "orange", bevel=0.28, grow=True)
    ball(0.13, "peach", (-0.55, -0.36, 0.5), (1.5, 0.4, 0.9), (0, -35, 0))
    group((0, 0, 20))


def house():
    box((1.6, 1.3, 1.1), "cream", (0, 0, -0.4), bevel=0.08)
    plate(round_poly([(-1.12, 0), (1.12, 0), (0, 0.92)], 0.14), 1.56, "indigo", (0, 0, 0.1), bevel=0.09)
    box((0.26, 0.26, 0.6), "orange", (0.55, 0.1, 0.72), bevel=0.05)
    plate(rrect(0.44, 0.74, 0.12), 0.1, "orange", (-0.34, -0.66, -0.56), bevel=0.04)
    ball(0.045, "yellow", (-0.2, -0.74, -0.56))
    plate(rrect(0.5, 0.44, 0.08), 0.1, "yellow", (0.38, -0.66, -0.34), bevel=0.03, glow=0.25)
    box((0.05, 0.14, 0.44), "cream", (0.38, -0.68, -0.34), bevel=0.02)
    cyl(1.3, 0.12, "green", (0, 0, -1.0), bevel=0.05)
    ball(0.26, "mint", (0.95, -0.4, -0.76))
    group((0, 0, 28))


def chart():
    box((2.2, 0.8, 0.16), "deep", (0, 0, -0.95), bevel=0.07)
    for x, h, c in ((-0.72, 0.6, "lav"), (-0.1, 1.0, "indigo"), (0.52, 1.45, "green")):
        box((0.44, 0.44, h), c, (x, 0, -0.87 + h / 2), bevel=0.09)
    tube([(-0.95, -0.3, 0.12), (-0.35, -0.3, 0.42), (-0.05, -0.3, 0.38), (0.72, -0.3, 1.02)], 0.08, "orange")
    plate(round_poly([(-0.28, -0.2), (0.28, -0.2), (0, 0.32)], 0.06), 0.18, "orange", (0.78, -0.3, 1.06), bevel=0.06).rotation_euler = (PI / 2, math.radians(48), 0)
    group((0, 0, 22))


def trophy():
    lathe([(0, 0.0), (0.16, 0.02), (0.4, 0.2), (0.62, 0.6), (0.68, 1.12), (0.6, 1.12), (0.54, 0.66), (0.3, 0.3), (0, 0.24)], "yellow", bevel=0.03, metal=0.15, rough=0.28)
    for s in (-1, 1):
        tube([(s * 0.62, 0, 0.98), (s * 1.0, 0, 0.92), (s * 0.94, 0, 0.5), (s * 0.5, 0, 0.36)], 0.075, "yellow", metal=0.15, rough=0.28)
    cyl(0.12, 0.42, "yellow", (0, 0, -0.16), bevel=0.03, metal=0.15, rough=0.28)
    cyl(0.36, 0.14, "yellow", (0, 0, -0.38), r2=0.2, bevel=0.04, metal=0.15, rough=0.28)
    box((0.95, 0.8, 0.46), "indigo", (0, 0, -0.68), bevel=0.09)
    box((0.5, 0.08, 0.2), "peach", (0, -0.4, -0.68), bevel=0.03)
    plate(star(0.28, 0.13), 0.12, "orange", (0, -0.62, 0.72), (-8, 0, 0), bevel=0.04)
    group((0, 0, 18))


def coffee():
    lathe([(0, -0.72), (0.5, -0.72), (0.62, -0.6), (0.7, 0.55), (0.6, 0.55), (0.55, 0.4), (0, 0.4)], "indigo", bevel=0.04)
    cyl(0.58, 0.06, "brown", (0, 0, 0.38), bevel=0.01, rough=0.2)
    tube([(0.62, 0, 0.32), (1.1, 0, 0.3), (1.08, 0, -0.3), (0.6, 0, -0.38)], 0.1, "indigo")
    cyl(0.98, 0.12, "orange", (0, 0, -0.8), r2=1.06, bevel=0.05)
    for x, d in ((-0.24, 0), (0.18, 0.12)):
        tube([(x, 0, 0.75 + d), (x + 0.12, 0, 0.95 + d), (x - 0.06, 0, 1.15 + d), (x + 0.06, 0, 1.36 + d)], 0.06, "white")
    group((0, 0, 12))


def bolt():
    plate(round_poly([(0.3, 1.25), (-0.78, -0.18), (-0.1, -0.18), (-0.36, -1.25), (0.8, 0.28), (0.1, 0.28)], 0.13), 0.6, "yellow", bevel=0.13, grow=True)
    group((0, 0, 24))


def rocket():
    body = smooth([(0, 1.5), (0.13, 1.42), (0.36, 1.05), (0.5, 0.6), (0.55, 0.1), (0.5, -0.4), (0.38, -0.78)])
    lathe([*body, (0, -0.78)], "white")
    lathe([(x * 1.04, z + 0.02) for x, z in body if z > 0.93] + [(0, 0.95)], "orange")
    ring(0.52, 0.045, "orange", (0, 0, -0.32))
    cyl(0.34, 0.2, "navy", (0, 0, -0.86), r2=0.28, bevel=0.05)
    fin = round_poly([(0, 0.35), (0.0, -0.4), (0.52, -0.82), (0.5, -0.28)], 0.12)
    for a in (0, 180):
        plate(fin, 0.18, "indigo", (0.45 * math.cos(math.radians(a)), 0.45 * math.sin(math.radians(a)), -0.2), (0, 0, a), bevel=0.07)
    plate([(-0.06, 0.3), (0.06, 0.3), (0.06, -0.75), (-0.06, -0.75)], 0.1, "indigo", (0, -0.52, -0.2), bevel=0.04)
    ring(0.25, 0.07, "indigo", (0, -0.46, 0.45), (90 - 6, 0, 0))
    ball(0.24, "lav", (0, -0.47, 0.45), (1, 0.4, 1), rough=0.12)
    ball(0.05, "white", (-0.08, -0.57, 0.54), (1, 0.4, 1))
    group((0, 0, 16))


def flame():
    lathe(smooth([(0, 0.0), (0.2, -0.02), (0.31, -0.24), (0.22, -0.66), (0, -1.15)]), "orange", glow=0.7)
    lathe(smooth([(0, -0.04), (0.13, -0.06), (0.19, -0.22), (0.13, -0.48), (0, -0.78)]), "yellow", (0, -0.2, 0.0), glow=0.9)
    group()


def cloud():
    for x, z, r in ((-0.85, -0.12, 0.42), (-0.28, 0.16, 0.6), (0.42, 0.06, 0.52), (0.95, -0.16, 0.36), (0.1, -0.2, 0.42)):
        ball(r, "white", (x, 0, z), (1, 0.8, 0.86), rough=0.7)
    group()


def document():
    paper()
    plate(circle(0.24), 0.1, "orange", (-0.4, -0.1, 0.55), bevel=0.04)
    lines(-0.09, [0.66, 0.46], "indigo", 0.62, 0.32)
    lines(-0.09, [0.1, -0.12, -0.34], "lav", 1.12)
    plate(circle(0.4), 0.26, "green", (0.62, -0.3, -0.74), bevel=0.09)
    tube([(0.46, -0.48, -0.74), (0.58, -0.48, -0.88), (0.8, -0.48, -0.6)], 0.06, "white", smooth=False)
    group((0, 0, 22))


def notes():
    box((1.35, 0.1, 1.35), "yellow", (-0.25, 0.1, 0.15), (0, -9, 0), bevel=0.04)
    box((1.35, 0.1, 1.35), "peach", (0.15, -0.12, -0.12), (0, 6, 0), bevel=0.04)
    for z, w in ((0.24, 0.9), (0.0, 0.9), (-0.24, 0.5)):
        tube([(-0.3, -0.2, z), (-0.3 + w * 0.33, -0.2, z + 0.05), (-0.3 + w * 0.66, -0.2, z - 0.04), (-0.3 + w, -0.2, z + 0.02)], 0.035, "orange")
    p = [cyl(0.13, 1.25, "indigo", (0, 0, 0.1), bevel=0.02), cyl(0.13, 0.12, "grey", (0, 0, 0.78), bevel=0.02, metal=0.4), cyl(0.13, 0.18, "orange", (0, 0, 0.92), bevel=0.06), cyl(0.02, 0.3, "cream", (0, 0, -0.67), r2=0.13, bevel=0.0), ball(0.045, "navy", (0, 0, -0.8), (1, 1, 1.6))]
    e = bpy.data.objects.new("pencil", None)
    bpy.context.collection.objects.link(e)
    for o in p:
        o.parent = e
    e.location, e.rotation_euler = (0.72, -0.42, 0.02), (0, math.radians(32), 0)
    group((0, 0, 16))


def chat():
    bubble(1.65, 1.15, "indigo", -0.25, 0.35, 0.1, -1)
    for x in (-0.68, -0.25, 0.18):
        ball(0.12, "white", (x, -0.14, 0.36), (1, 0.6, 1))
    bubble(1.2, 0.86, "orange", 0.58, -0.45, -0.45, 1)
    tube([(0.34, -0.68, -0.44), (0.52, -0.68, -0.58), (0.84, -0.68, -0.28)], 0.075, "white", smooth=False)
    group((0, 0, 16))


def clock():
    cyl(0.95, 0.42, "indigo", rot=(90, 0, 0), bevel=0.14)
    cyl(0.74, 0.1, "white", (0, -0.2, 0), (90, 0, 0), bevel=0.03)
    for a in range(0, 360, 90):
        ball(0.06, "lav", (0.58 * math.sin(math.radians(a)), -0.26, 0.58 * math.cos(math.radians(a))), (1, 0.5, 1))
    tube([(0, -0.3, 0), (0, -0.3, 0.42)], 0.05, "navy")
    tube([(0, -0.3, 0), (0.3, -0.3, -0.12)], 0.05, "orange")
    ball(0.08, "orange", (0, -0.3, 0))
    for s in (-1, 1):
        ball(0.26, "orange", (s * 0.62, 0, 0.88), (1.1, 1, 0.75), (0, s * 36, 0))
        tube([(s * 0.5, 0, -0.75), (s * 0.68, 0, -1.02)], 0.09, "deep")
    group((0, 0, 22))


def wrench():
    a = [plate(round_poly([(-0.17, -0.8), (0.17, -0.8), (0.17, 0.62), (-0.17, 0.62)], 0.1), 0.24, "indigo", bevel=0.08)]
    jaw = [(0.5 * math.sin(t), 0.5 * math.cos(t)) for t in (math.radians(d) for d in range(28, 333, 8))]
    a.append(plate(round_poly(jaw + [(-0.17, 0.0), (0.17, 0.0)], 0.03), 0.3, "indigo", (0, 0, 0.88), bevel=0.05, grow=True))
    a.append(cyl(0.34, 0.28, "indigo", (0, 0, -0.95), (90, 0, 0), bevel=0.08))
    a.append(cyl(0.15, 0.32, "peach", (0, 0, -0.95), (90, 0, 0), bevel=0.03))
    group((0, 38, 0))
    b = [cyl(0.22, 0.95, "orange", (0, 0, -0.75), bevel=0.1), cyl(0.09, 1.1, "grey", (0, 0, 0.2), bevel=0.02, metal=0.4), box((0.26, 0.09, 0.26), "grey", (0, 0, 0.78), bevel=0.03, metal=0.4)]
    e = bpy.data.objects.new("driver", None)
    bpy.context.collection.objects.link(e)
    for o in b:
        o.parent = e
    e.location, e.rotation_euler = (0, -0.4, 0), (0, math.radians(-40), 0)
    group((0, 0, 12))


def robot():
    plate(rrect(1.7, 1.25, 0.42), 1.1, "indigo", (0, 0, 0.32), bevel=0.24)
    plate(rrect(1.3, 0.78, 0.3), 0.14, "navy", (0, -0.55, 0.32), bevel=0.05, rough=0.15)
    for s in (-1, 1):
        ball(0.15, "mint", (s * 0.32, -0.63, 0.38), (1, 0.4, 1.15), glow=0.8)
        cyl(0.2, 0.22, "orange", (s * 0.92, 0, 0.32), (0, 90, 0), bevel=0.07)
    tube([(-0.16, -0.64, 0.13), (0, -0.64, 0.06), (0.16, -0.64, 0.13)], 0.035, "mint", glow=0.8)
    cyl(0.05, 0.3, "grey", (0, 0, 1.05), bevel=0.01)
    ball(0.15, "orange", (0, 0, 1.26))
    plate(rrect(1.05, 0.62, 0.24), 0.72, "lav", (0, 0, -0.66), bevel=0.18)
    plate(circle(0.13), 0.1, "yellow", (0, -0.38, -0.62), bevel=0.04)
    for s in (-1, 1):
        tube([(s * 0.52, 0, -0.52), (s * 0.82, -0.05, -0.62), (s * 0.86, -0.1, -0.86)], 0.1, "indigo")
    group((0, 0, 18))


def puzzle():
    def piece(color, x, z, y, rot):
        knob = [(0.2 * math.sin(math.radians(t)), -0.67 + 0.2 * math.cos(math.radians(t))) for t in range(-30, -331, -15)]
        notch = [(0.29 + 0.27 * math.cos(math.radians(t)), 0.27 * math.sin(math.radians(t))) for t in range(-38, -323, -15)]
        pts = [(-0.5, -0.5), *knob, (0.5, -0.5), *notch, (0.5, 0.5), (-0.5, 0.5)]
        o = plate(pts, 0.36, color, (x, y, z), bevel=0.05, grow=True)
        o.rotation_euler = (PI / 2, math.radians(rot), 0)
        o.scale = (1.25,) * 3

    piece("indigo", -0.5, 0.42, 0, -8)
    piece("orange", 0.55, -0.42, -0.35, 14)
    group((0, 0, 20))


def bulb():
    lathe([(0, 1.1), (0.3, 1.05), (0.6, 0.84), (0.76, 0.48), (0.74, 0.1), (0.54, -0.24), (0.36, -0.5), (0.34, -0.62), (0, -0.62)], "yellow", glow=0.25, rough=0.2)
    for i in range(3):
        ring(0.32 - i * 0.02, 0.075, "indigo", (0, 0, -0.7 - i * 0.14))
    cyl(0.3, 0.42, "deep", (0, 0, -0.84), bevel=0.05)
    ball(0.17, "navy", (0, 0, -1.08), (1, 1, 0.6))
    ball(0.12, "white", (-0.34, -0.56, 0.7), (0.8, 0.5, 1.5), (0, 24, 0))
    for a in (-62, -31, 31, 62):
        r = math.radians(a)
        tube([(1.05 * math.sin(r), 0, 0.4 + 1.05 * math.cos(r)), (1.26 * math.sin(r), 0, 0.4 + 1.26 * math.cos(r))], 0.06, "orange")
    group((0, 0, 14))


def megaphone():
    lathe([(0, -0.62), (0.3, -0.62), (0.3, -0.2), (0.42, 0.2), (0.88, 0.95), (0.76, 0.95), (0.3, 0.2), (0, 0.1)], "indigo", rot=(0, 90, 0), bevel=0.03)
    ring(0.83, 0.09, "orange", (0.95, 0, 0), (0, 90, 0))
    cyl(0.34, 0.3, "orange", (-0.72, 0, 0), (0, 90, 0), bevel=0.09)
    box((0.26, 0.26, 0.8), "deep", (-0.28, 0, -0.58), (0, 12, 0), bevel=0.1)
    for z, k in ((0.62, 0.3), (0, 0.38), (-0.62, 0.3)):
        tube([(1.35, 0, z * 1.05), (1.35 + k, 0, z * 1.5)], 0.075, "yellow")
    group((0, -16, 24))


def folder():
    plate(round_poly([(-1.05, -0.75), (1.05, -0.75), (1.05, 0.6), (0.0, 0.6), (-0.2, 0.86), (-0.95, 0.86), (-1.05, 0.7)], 0.14), 0.2, "deep", (0, 0.2, 0), bevel=0.07)
    box((1.75, 0.06, 1.2), "white", (0.02, 0.02, 0.12), (0, 2, 0), bevel=0.02)
    box((1.75, 0.06, 1.15), "peach", (0.0, -0.08, 0.02), (0, -2, 0), bevel=0.02)
    plate(rrect(2.15, 1.25, 0.18), 0.2, "indigo", (0, -0.26, -0.18), (-8, 0, 0), bevel=0.07)
    box((0.7, 0.06, 0.26), "white", (-0.45, -0.38, 0.08), (-8, 0, 0), bevel=0.02)
    group((0, 0, 20))


def calendar():
    plate(rrect(1.9, 1.75, 0.24), 0.34, "white", bevel=0.09)
    plate(rrect(1.94, 0.56, 0.22), 0.4, "orange", (0, 0, 0.64), bevel=0.09)
    for s in (-1, 1):
        tube([(s * 0.48, 0, 0.74), (s * 0.48, 0, 1.1)], 0.09, "deep")
    for r in range(3):
        for k in range(4):
            c = "indigo" if (r, k) == (1, 2) else "pale"
            plate(rrect(0.28, 0.28, 0.07), 0.08, c, (-0.6 + k * 0.4, -0.19, 0.14 - r * 0.38), bevel=0.025)
    plate(circle(0.36), 0.22, "green", (0.8, -0.35, -0.76), bevel=0.08)
    tube([(0.65, -0.5, -0.76), (0.76, -0.5, -0.88), (0.96, -0.5, -0.63)], 0.055, "white", smooth=False)
    group((0, 0, 22))


def laptop():
    plate(rrect(2.1, 1.4, 0.16), 0.12, "indigo", (0, 0.62, 0.28), (-12, 0, 0), bevel=0.05)
    plate(rrect(1.9, 1.2, 0.1), 0.06, "navy", (0, 0.54, 0.29), (-12, 0, 0), bevel=0.02, rough=0.2)
    box((2.2, 1.35, 0.14), "lav", (0, -0.12, -0.5), bevel=0.06)
    for r in range(3):
        for k in range(8):
            box((0.17, 0.15, 0.05), "white", (-0.72 + k * 0.205, 0.2 - r * 0.22, -0.42), bevel=0.02)
    box((0.62, 0.3, 0.04), "pale", (0, -0.55, -0.43), bevel=0.02)
    for p, c in (([(-0.28, 0.2), (-0.52, 0), (-0.28, -0.2)], "orange"), ([(0.28, 0.2), (0.52, 0), (0.28, -0.2)], "orange"), ([(0.1, 0.26), (-0.1, -0.26)], "mint")):
        tube([(x, 0.46 + z * 0.2, 0.3 + z) for x, z in p], 0.055, c, smooth=False, glow=0.4)
    group((0, 0, 24))


def idcard():
    tube([(-0.5, 0.1, 1.7), (-0.12, 0, 1.02)], 0.09, "orange")
    tube([(0.5, 0.1, 1.7), (0.12, 0, 1.02)], 0.09, "orange")
    box((0.3, 0.14, 0.3), "grey", (0, 0, 0.95), bevel=0.05, metal=0.4)
    plate(rrect(1.5, 1.9, 0.22), 0.2, "indigo", (0, 0, -0.1), bevel=0.08)
    plate(rrect(1.24, 1.42, 0.14), 0.1, "white", (0, -0.1, -0.24), bevel=0.03)
    ball(0.21, "peach", (0, -0.17, 0.1), (1, 0.5, 1))
    ball(0.36, "orange", (0, -0.15, -0.33), (1, 0.4, 0.55))
    lines(-0.17, [-0.62, -0.8], "lav", 0.8)
    group((0, 0, 20))


def parcel():
    box((1.5, 1.4, 1.2), "peach", (0, 0, -0.1), bevel=0.08, rough=0.6)
    box((0.34, 1.44, 1.24), "orange", (0, 0, -0.1), bevel=0.06)
    box((0.5, 0.06, 0.32), "white", (0.42, -0.71, -0.4), bevel=0.02)
    lines(-0.76, [-0.34, -0.46], "lav", 0.34, 0.42, 0.05)
    cyl(0.32, 0.24, "indigo", (-0.52, -0.62, -0.78), (0, 90, 0), bevel=0.07)
    cyl(0.32, 0.24, "indigo", (0.62, -0.62, -0.78), (0, 90, 0), bevel=0.07)
    box((1.8, 1.6, 0.12), "deep", (0, 0, -0.74), bevel=0.05)
    group((0, 0, 32))


def gear():
    def g(R, n, color, loc, off=0):
        p = []
        for i in range(n):
            for d, r in ((-0.30, R * 0.8), (-0.19, R), (0.19, R), (0.30, R * 0.8)):
                a = 2 * PI * (i + d + off) / n
                p.append((r * math.sin(a), r * math.cos(a)))
        plate(round_poly(p, 0.06, 4), 0.36, color, loc, bevel=0.07, grow=True, holes=[circle(R * 0.42)])

    g(0.88, 9, "indigo", (-0.32, 0, 0.22))
    g(0.56, 7, "orange", (0.86, -0.12, -0.68), 0.4)
    group((0, 0, 22))


def medkit():
    tube([(-0.36, 0, 0.62), (-0.34, 0, 0.98), (0.34, 0, 0.98), (0.36, 0, 0.62)], 0.09, "deep", smooth=False)
    plate(rrect(2.0, 1.5, 0.32), 0.8, "white", bevel=0.16)
    box((2.03, 0.83, 0.12), "lav", (0, 0, 0.36), bevel=0.04)
    plate(circle(0.46), 0.2, "red", (0, -0.4, -0.14), bevel=0.07)
    box((0.5, 0.1, 0.17), "white", (0, -0.52, -0.14), bevel=0.04)
    box((0.17, 0.1, 0.5), "white", (0, -0.52, -0.14), bevel=0.04)
    group((0, 0, 24))


def scales():
    cyl(0.62, 0.18, "indigo", (0, 0, -1.02), r2=0.5, bevel=0.06)
    cyl(0.09, 1.95, "yellow", (0, 0, 0.0), bevel=0.02, metal=0.15)
    ball(0.17, "orange", (0, 0, 1.02))
    tube([(-0.98, 0, 0.62), (0, 0, 0.82), (0.98, 0, 0.62)], 0.075, "yellow", metal=0.15)
    for s in (-1, 1):
        for k in (-0.36, 0.36):
            tube([(s * 0.98, 0, 0.6), (s * 0.98 + k, 0, -0.16)], 0.025, "navy")
        lathe([(0, -0.4), (0.28, -0.34), (0.46, -0.16), (0.4, -0.16), (0.22, -0.28), (0, -0.32)], "indigo", (s * 0.98, 0, 0), bevel=0.01)
    group((0, 0, 14))


def mic():
    lathe([(0, 1.25)] + [(0.46 * math.sin(math.radians(a)), 0.79 + 0.46 * math.cos(math.radians(a))) for a in range(10, 91, 10)] + [(0.46, 0.05)] + [(0.46 * math.cos(math.radians(a)), 0.05 - 0.46 * math.sin(math.radians(a))) for a in range(10, 91, 10)], "indigo")
    for z in (0.88, 0.68, 0.48):
        tube([(0.47 * math.sin(math.radians(a)), -0.47 * math.cos(math.radians(a)), z) for a in range(-48, 49, 16)], 0.035, "lav")
    ring(0.47, 0.05, "orange", (0, 0, 0.22))
    tube([(0.74 * math.cos(math.radians(a)), 0, 0.1 + 0.74 * math.sin(math.radians(a))) for a in range(180, 361, 20)], 0.08, "orange")
    cyl(0.08, 0.4, "orange", (0, 0, -0.8), bevel=0.02)
    cyl(0.5, 0.14, "deep", (0, 0, -1.04), r2=0.42, bevel=0.05)
    for s in (-1, 1):
        for R, c in ((1.05, "yellow"), (1.34, "peach")):
            tube([(s * R * math.cos(math.radians(a)), 0, 0.5 + R * 0.7 * math.sin(math.radians(a))) for a in (-26, 0, 26)], 0.055, c)
    group((0, 0, 12))


def compass():
    cyl(1.0, 0.36, "indigo", rot=(90, 0, 0), bevel=0.12)
    cyl(0.8, 0.1, "white", (0, -0.17, 0), (90, 0, 0), bevel=0.03)
    for a in range(0, 360, 45):
        ball(0.055 if a % 90 else 0.085, "lav" if a % 90 else "deep", (0.64 * math.sin(math.radians(a)), -0.24, 0.64 * math.cos(math.radians(a))), (1, 0.5, 1))
    for c, k in (("orange", 1), ("lav", -1)):
        plate([(-0.15, 0), (0.15, 0), (0, 0.56 * k)][:: k], 0.12, c, (0, -0.3, 0), bevel=0.03).rotation_euler = (PI / 2, math.radians(36), 0)
    ball(0.09, "navy", (0, -0.36, 0))
    ring(0.2, 0.06, "yellow", (0, 0, 1.18), (90, 0, 0))
    group((0, 0, 24))


def bell():
    lathe([(0, 0.95), (0.24, 0.9), (0.46, 0.7), (0.56, 0.3), (0.62, -0.2), (0.86, -0.52), (0.84, -0.62), (0, -0.62)], "yellow", bevel=0.03, rough=0.3)
    ring(0.6, 0.045, "orange", (0, 0, -0.1))
    ring(0.15, 0.06, "deep", (0, 0, 1.04), (90, 0, 0))
    ball(0.22, "indigo", (0, 0, -0.72))
    ball(0.28, "red", (0.58, -0.45, 0.62))
    for s in (-1, 1):
        tube([(s * 1.05, 0, 0.55), (s * 1.18, 0, 0.2), (s * 1.12, 0, -0.12)], 0.06, "lav")
    group((0, 14, 10))


def target():
    for r, c, y in ((1.05, "orange", 0), (0.78, "white", -0.07), (0.52, "orange", -0.14), (0.26, "white", -0.21)):
        cyl(r, 0.24, c, (0, y, 0), (90, 0, 0), bevel=0.05)
    a = [cyl(0.05, 1.5, "indigo", (0, 0, 0.75), bevel=0.01), cyl(0.01, 0.2, "navy", (0, 0, 0.0), r2=0.08, bevel=0)]
    for k in (0, 90):
        a.append(plate(round_poly([(-0.2, 0), (0.2, 0), (0.2, 0.34), (0, 0.2), (-0.2, 0.34)], 0.03), 0.06, "deep", (0, 0, 1.3), (0, 0, k), bevel=0.02))
    e = bpy.data.objects.new("arrow", None)
    bpy.context.collection.objects.link(e)
    for o in a:
        o.parent = e
    e.location, e.rotation_euler = (0, -0.3, 0), (math.radians(48), math.radians(38), 0)
    for s in (-1, 1):
        tube([(s * 0.5, 0.1, -0.8), (s * 0.72, 0.2, -1.25)], 0.09, "deep")
    group((0, 0, 14))


def phone():
    plate(rrect(1.2, 2.2, 0.26), 0.24, "navy", bevel=0.09)
    plate(rrect(1.02, 1.98, 0.18), 0.06, "white", (0, -0.12, 0), bevel=0.02)
    plate(rrect(0.8, 0.42, 0.1), 0.08, "pale", (0, -0.15, 0.62), bevel=0.02)
    lines(-0.16, [0.18, 0.0, -0.18], "lav", 0.78)
    plate(rrect(0.78, 0.26, 0.12), 0.1, "orange", (0, -0.16, -0.62), bevel=0.04)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * 0.98, 0.3 + sz * 0.72
            tube([(x - sx * 0.34, -0.42, z), (x, -0.42, z), (x, -0.42, z - sz * 0.34)], 0.065, "indigo", smooth=False)
    box((1.86, 0.05, 0.07), "green", (0, -0.42, 0.3), bevel=0.02, glow=0.8)
    group((0, 0, 20))


ART = {k: v for k, v in globals().items() if k in (
    "backpack gradcap diploma briefcase magnifier books capbooks medal plant0 plant1 plant2 plant3 plant4 coins shield palette heart house chart "
    "trophy coffee bolt rocket flame cloud document notes chat clock wrench robot puzzle bulb megaphone folder calendar laptop idcard parcel gear "
    "medkit scales mic compass bell target phone"
).split()}

# The plants share one scale, so they visibly grow from answer to answer.
FIXED = {f"plant{i}": (2.8, 0.3) for i in range(5)}
# Drawn straight on, to be turned and joined up by the app.
UPRIGHT = {"rocket", "flame", "cloud"}


def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples, s.cycles.use_denoising = 72, True
    s.cycles.max_bounces = 6
    s.render.film_transparent = True
    s.render.resolution_x = s.render.resolution_y = SIZE
    s.render.image_settings.file_format, s.render.image_settings.color_mode = "PNG", "RGBA"
    s.view_settings.view_transform, s.view_settings.look = "Standard", "None"
    w = bpy.data.worlds.new("w")
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = lin("#E9ECFF")
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.62

    def area(loc, power, size, color):
        l = bpy.data.lights.new("a", "AREA")
        l.energy, l.size, l.color = power, size, lin(color)[:3]
        o = bpy.data.objects.new("a", l)
        o.location = loc
        o.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        s.collection.objects.link(o)

    area((-4, -5, 6), 420, 4, "#FFF6EC")
    area((5, -4, 2), 110, 5, "#E4E6FF")
    area((2, 5, 5), 260, 3, "#FFFFFF")
    return s


def frame(s, name):
    """An orthographic camera, a little above, zoomed so the picture fills the square."""
    c = bpy.data.cameras.new("c")
    c.type, c.ortho_scale = "ORTHO", 4
    cam = bpy.data.objects.new("c", c)
    s.collection.objects.link(cam)
    d = Vector((0, -10, 0.0 if name in UPRIGHT else 3.2))
    cam.location = d
    cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    s.camera = cam
    bpy.context.view_layer.update()
    if name in FIXED:
        c.ortho_scale = FIXED[name][0]
        cam.location += cam.rotation_euler.to_matrix() @ Vector((0, FIXED[name][1], 0))
        return
    dg = bpy.context.evaluated_depsgraph_get()
    xs, ys = [], []
    for o in s.objects:
        if o.type not in ("MESH", "CURVE"):
            continue
        e = o.evaluated_get(dg)
        me = e.to_mesh()
        for v in me.vertices:
            p = world_to_camera_view(s, cam, e.matrix_world @ v.co)
            xs.append(p.x)
            ys.append(p.y)
        e.to_mesh_clear()
    k = max(max(xs) - min(xs), max(ys) - min(ys))
    off = Vector((((max(xs) + min(xs)) / 2 - 0.5) * 4, ((max(ys) + min(ys)) / 2 - 0.5) * 4, 0))
    cam.location += cam.rotation_euler.to_matrix() @ off
    c.ortho_scale = 4 * k * 1.04


def main():
    from PIL import Image

    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[2:] or ART:
        s = scene()
        ART[name]()
        frame(s, name)
        png = out / f"{name}.png"
        s.render.filepath = str(png)
        bpy.ops.render.render(write_still=True)
        Image.open(png).save(out / f"{name}.webp", quality=86, method=6)
        png.unlink()


main()

"""The acting: who stands where in each beat, what they feel and do, and mouths that follow the recorded voice.
    python act.py beats.json outdir jhooth [beat ...] [--at 1.2,2.4] [--size 720] [--part 0/2]
Writes outdir/<reel>/<beat>/0000.png and so on, 15 a second, with a see-through background."""
import json
import math
import os
import subprocess
import sys
import numpy as np
from rig import *
from cast import make

HERE = os.path.dirname(os.path.abspath(__file__))
FPS = 15
K = 1920 / 7.2  # pixels to a unit at the characters' distance


# ---------- the voice: how open, wide and round the mouth is, 60 times a second
def voice(reel):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', f'{HERE}/../voice/{reel}.mp3', '-ac', '1', '-ar', '24000', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, '<f4').astype(float)
    hop, n = 400, 1024
    x = np.pad(x, (n // 2, n))
    fr = np.stack([x[i : i + n] * np.hanning(n) for i in range(0, len(x) - n, hop)])
    sp = np.abs(np.fft.rfft(fr, axis=1)) ** 2
    f = np.fft.rfftfreq(n, 1 / 24000)
    band = lambda a, b: sp[:, (f >= a) & (f < b)].sum(1)
    lo, mid, hi, hiss = band(200, 500), band(500, 1100), band(1500, 3200), band(4500, 11000)
    e = np.sqrt(lo + mid + hi)
    e = np.clip(e / np.percentile(e, 95), 0, 1.2)
    tot = lo + mid + hi + 1e-9
    op = np.clip(0.25 + 1.5 * mid / tot, 0.2, 1) * ss(0.06, 0.75, e)
    wide = np.clip(2.6 * hi / tot - 0.35, -0.6, 1)
    rnd = np.clip(1.3 * lo / tot - 0.55, 0, 0.75) * ss(0.1, 0.5, e)
    op = np.where(hiss > 1.2 * tot, np.minimum(op, 0.16), op)
    k = np.array([0.25, 0.5, 0.25])
    return [np.convolve(a, k, 'same') for a in (op, wide, rnd)] + [e]


# ---------- moods and gestures
MOOD = {  # mouth: smile open round wide; brows: up sad angry; eyes: big squint; head: pitch
    'calm': (0.35, 0, 0, 0, 0.1, 0, 0, 0, 0, 0), 'smile': (0.85, 0, 0, 0.2, 0.25, 0, 0, 0.1, 0.1, 0), 'big': (1, 0.42, 0, 0.3, 0.6, 0, 0, 0.35, 0.1, -3),
    'sad': (-0.75, 0, 0, -0.2, 0.15, 1, 0, 0, 0.45, 7), 'worry': (-0.35, 0, 0, 0, 0.3, 0.8, 0, 0.2, 0, 2), 'shock': (-0.1, 0.55, 0.85, 0, 1.1, 0.3, 0, 1, 0, -4),
    'smug': (0.75, 0, 0, 0.1, 0.35, -0.2, 0.25, 0, 0.75, -3), 'deadpan': (-0.12, 0, 0, 0, -0.1, 0.1, 0, 0, 0.55, 0), 'bold': (0.5, 0, 0, 0.1, 0.0, -0.1, 0.55, 0.1, 0.15, -1),
    'joycry': (0.85, 0.12, 0, 0.1, 0.35, 0.95, 0, 0.1, 0.45, 2),
    'angry': (-0.45, 0.2, 0, 0.15, 0.1, 0, 1.0, 0.45, 0.1, 2),
    'plead': (0.15, 0.05, 0, 0, 0.7, 1.1, 0, 0.6, 0, 4), 'wow': (0.75, 0.4, 0.3, 0, 1, 0.1, 0, 0.8, 0, -5), 'sigh': (-0.4, 0.22, 0.7, 0, 0.3, 0.9, 0, -0.2, 0.9, 5),
}
ARM = {  # elbow, wrist, hand, turn of the hand (for the right side of the picture; mirrored for the left)
    'rest': ((1.34, 0.12, 0.45), (1.2, -0.24, -0.85), 'relax', (math.pi - 0.2, 0, 0.3)), 'wave': ((1.66, -0.3, 0.8), (1.42, -0.8, 1.95), 'open', (0, 0.2, 0)),
    'phone': ((1.3, -0.35, 0.3), (0.62, -1.35, 0.95), 'relax', (0.3, -0.1, math.pi)), 'point': ((1.62, -0.3, 0.85), (1.45, -0.75, 1.95), 'point', (0, -0.05, 0.3)),
    'present': ((1.5, -0.3, 0.5), (1.85, -0.9, 1.35), 'open', (0.15, 0.55, 0)), 'shrug': ((1.5, -0.1, 0.45), (2.0, -0.7, 1.05), 'open', (0.35, 1.0, 0)),
    'chin': ((1.2, -0.55, 0.25), (0.42, -1.15, 1.55), 'fist', (0.1, -0.3, 0.2)), 'hip': ((1.85, 0.15, 0.55), (1.08, -0.35, -0.4), 'fist', (2.4, 0.6, 0)),
    'fist': ((1.6, -0.3, 0.7), (1.5, -0.75, 1.85), 'fist', (0, 0, 0.2)), 'head': ((1.95, -0.25, 1.6), (1.42, -0.35, 2.75), 'open', (0, -0.5, 0)), 'type': ((1.35, -0.25, 0.3), (0.62, -1.3, 0.45), 'relax', (-1.3, 0, 0)),
    'offer': ((1.75, -0.35, 1.2), (1.5, -1.0, 3.15), 'fist', (0, 0, 0.2)), 'heart': ((1.25, -0.45, 0.35), (0.35, -1.15, 1.15), 'open', (0.1, -0.7, 0)), 'stop': ((1.45, -0.6, 0.6), (1.15, -1.4, 1.6), 'open', (-0.15, 0.1, 0)),
}


def track(keys, l, dur=0.26, over=1.5):
    """keys: [(time, name)]. Gives (from, to, how far) with a little overshoot."""
    i = max(k for k, (t, _) in enumerate(keys) if k == 0 or t <= l)
    if i == 0:
        return keys[0][1], keys[0][1], 1.0
    u = min(1, (l - keys[i][0]) / dur)
    return keys[i - 1][1], keys[i][1], 1 + (over + 1) * (u - 1) ** 3 + over * (u - 1) ** 2


class Actor:
    def __init__(self, who, px, py, size=0.62, turn=0, depth=0.0, mood='smile', left='rest', right='rest', look=(0, 0), talk=(), seed=0, phone=None, moves=(), cry=None, gear=(), **look_over):
        self.cry, self.gear, self.over = cry, gear, look_over
        self.who, self.size, self.turn, self.seed, self.talk, self.moves = who, size, turn, seed, talk, moves
        keyed = lambda v: v if isinstance(v, list) else [(0, v)]
        self.mood, self.arms, self.look = keyed(mood), {-1: keyed(left), 1: keyed(right)}, keyed(look)
        self.x, self.z, self.depth, self.phone = (px - 540) / K * (1 + depth / 17), (960 - py) / K * (1 + depth / 17), depth, phone

    def build(self):
        self.t = make(self.who, **self.over)
        self.t.root.scale = (self.size,) * 3
        if self.phone:
            h = self.t.arms[self.phone][3]
            box('phone', (0.5, 0.07, 0.95), mat('phone', '#14122B', 0.25, coat=0.8), h, (0, -0.17, 0.42), 0.06)
            box('glow', (0.44, 0.02, 0.86), mat('glow', '#9CC8FF', 0.3, emit=3), h, (0, -0.21, 0.42), 0.04)
            blob('lens', (0.13, -0.125, 0.75), (0.05, 0.02, 0.05), mat('lens', '#5B6BFF', 0.2), h, nu=16, nv=10)

        for g in self.gear:
            {'cap': lambda: grad_cap(self.t), 'helmet': lambda: helmet(self.t.head), 'key': lambda: key(self.t.arms[1][3]), 'hold': lambda: helmet(self.t.arms[1][3], 0.62, (0.22, -0.1, 0.75)), 'blanket': lambda: blanket(self.t)}[g]()
        if self.cry is not None:
            m = mat('tear', '#D9F1FF', 0.03, coat=1, emit=0.35)
            self.tears = [blob('tear', (0, 0, 0), (0.042, 0.03, 0.085), m, self.t.head, nu=16, nv=12) for _ in range(4)]

    def draw(self, l, v, at):
        if self.cry is not None:  # tears well up and run down the cheeks
            for k, o in enumerate(self.tears):
                s, u = (-1) ** k, ((l - self.cry) / 1.5 - 0.5 * (k // 2) - 0.13 * (k % 2))
                o.hide_render = u < 0
                u = u % 1
                z = -0.17 - 0.52 * u ** 1.6
                o.location = tuple(self.t.surf(s * (0.40 + 0.06 * math.sin(u * 2.5)), z, 0.02))
                o.scale = (min(1, u * 6) * (1 - 0.5 * u),) * 3
        t, sd = self.t, self.seed
        a, b, u = track(self.mood, l)
        m = np.array(MOOD[a]) * (1 - u) + np.array(MOOD[b]) * u
        smile, op, rnd, wide, up, sad, angry, big, squint, pitch = m
        e = 0
        if any(s <= l < f for s, f in self.talk):
            i = int(v['src'](l) * 60)
            if i < len(v['e']) and v['src'](l) >= 0:
                o, w, r, e = v['op'][i], v['wide'][i], v['rnd'][i], v['e'][i]
                op, wide, rnd = max(op * 0.25, o * 0.95), w * 0.8, r
                smile = smile * (0.75 if smile > 0 else 1)
                up += 0.35 * max(0, e - 0.5)
            else:
                op *= 0.3
        t.set_mouth(float(np.clip(op, 0, 1)), float(wide), float(np.clip(smile, -1, 1)), float(np.clip(rnd, 0, 1)))
        # blinks, and a blink on each change of mood
        per = 2.7 + 0.35 * (sd % 3)
        ph = (at + l + sd * 0.83) % per
        bl = max(0, 1 - abs(ph - 0.1) / 0.1)
        for k, (q, _) in enumerate(self.mood):
            if k:
                bl = max(bl, 1 - abs(l - q - 0.04) / 0.09)
        la, lb, lu = track(self.look, l, 0.12, 0)
        lk = np.array(la) * (1 - lu) + np.array(lb) * lu + np.array([0.05 * math.sin(l * 1.7 + sd), 0.03 * math.sin(l * 2.3 + sd)])
        t.set_eyes(float(np.clip(bl, 0, 1)), lk, float(np.clip(big, -0.5, 1)), float(np.clip(squint, 0, 1)))
        t.set_brows(float(up), float(sad), float(angry))
        w = at + l
        yaw = self.turn + lk[0] * 16 + 3.5 * math.sin(w * 1.5 + sd * 2)
        roll = 2.6 * math.sin(w * 1.9 + sd * 1.3) + 2.5 * e * math.sin(l * 6.5 + sd)
        pit = pitch - lk[1] * 12 + 1.5 * math.sin(w * 2.4 + sd) - 5 * max(0, e - 0.35) * (0.6 + 0.4 * math.sin(l * 9))
        lift = 0.02 * math.sin(w * 2.6 + sd)
        for kind, s0, s1 in self.moves:
            q = l - s0
            if not 0 <= q < s1 - s0:
                continue
            env = min(1, q * 6, (s1 - l) * 6)
            if kind == 'shake':
                yaw += 15 * env * math.sin(q * 13)
            elif kind == 'nod':
                pit += 8 * env * math.sin(q * 11)
            elif kind == 'hop':
                lift += 0.34 * abs(math.sin(q * 9)) * env
            elif kind == 'sigh':
                lift += 0.14 * math.sin(min(q / 0.55, 1) * math.pi / 2) if q < 0.55 else 0.14 - 0.32 * min(1, (q - 0.55) / 0.35)
            elif kind == 'shiver':
                roll += 1.8 * env * math.sin(q * 60)
        # squash and stretch when something hits
        sq = 0
        for q, _ in self.mood[1:]:
            if l >= q:
                sq += 0.075 * math.exp(-9 * (l - q)) * math.sin(26 * (l - q))
        t.pose(yaw, pit, roll, lean=-1 + 0.8 * math.sin(w * 1.3 + sd), turn=self.turn * 0.45, y=lift)
        t.root.scale = (self.size * (1 - sq * 0.6), self.size * (1 - sq * 0.6), self.size * (1 + sq))
        t.root.location = (self.x, self.depth, self.z - 0.13 * self.size)
        for s in (-1, 1):
            a, b, u = track(self.arms[s], l, 0.3, 1.1)
            A, B = ARM[a], ARM[b]
            f = lambda q: np.array(A[q]) * (1 - u) + np.array(B[q]) * u
            el, wr, rot, hand = f(0), f(1), f(3), (B if u > 0.45 else A)[2]
            beat = math.sin(l * 7 + sd + s)
            if b == 'wave':
                rot = rot + np.array([0, 0.38 * math.sin(l * 10 + sd), 0])
                wr = wr + np.array([0.14 * math.sin(l * 10 + sd), 0, 0])
            elif b == 'type':
                wr = wr + np.array([0, 0, 0.08 * math.sin(l * 26 + s)])
            elif b == 'phone':
                wr = wr + np.array([0, 0, 0.02 * math.sin(l * 3)])
            elif b != 'rest':
                wr = wr + np.array([0.03 * beat, 0, 0.05 * beat + 0.12 * max(0, e - 0.4)])
            t.set_arm(s, el * np.array([s, 1, 1]), wr * np.array([s, 1, 1]), hand, (rot[0], rot[1] * s, rot[2] * s))


def laptop():
    box('table', (6, 1.6, 0.16), mat('table', '#D9A066', 0.45, bump=('noise', 8, 0.1)), None, (0, -1.6, -2.62), 0.05)
    box('lid', (1.75, 0.07, 1.12), mat('lid', '#CBD5E1', 0.3, metal=0.6), None, (0, -2.0, -2.0), 0.06, (-0.22, 0, 0))
    blob('mark', (0, -2.06, -1.98), (0.11, 0.02, 0.11), mat('mark', '#FF7A45', 0.4, emit=0.6), None, nu=20, nv=12)
    l = area((0, -1.6, -1.6), (0, 0, 0.0), 1.2, 9, '#9CC8FF')


def dinner():
    box('table', (6, 1.9, 0.18), mat('table', '#8A5A34', 0.4, coat=0.4, bump=('noise', 8, 0.1)), None, (0, -1.6, -2.45), 0.05)
    st = mat('steel', '#D7DEE8', 0.2, metal=0.9)
    for x in (-1.0, 0.95):
        loft('thali', [(-2.36, 0.5, 0.42, -1.9), (-2.33, 0.62, 0.52, -1.9), (-2.27, 0.64, 0.54, -1.9)], st, None, squash=2, n=8)
        bpy.context.scene.collection.objects[-1].location.x = x
        blob('roti', (x - 0.12, -1.95, -2.24), (0.34, 0.3, 0.035), mat('roti', '#E3B778', 0.9, bump=('noise', 12, 0.5)), None)
        blob('dal', (x + 0.33, -1.85, -2.2), (0.17, 0.16, 0.08), mat('dal', '#F2A413', 0.35), None)


# ---------- things in the scooter story
def scooter(px, py, size=1.0, turn=24, garland=False, depth=0.0):
    """Papa's old scooter, seen from the front."""
    k = 1 + depth / 17
    o = empty('scooter', None, ((px - 540) / K * k, depth, (960 - py) / K * k))
    o.scale, o.rotation_euler = (size,) * 3, (0, 0, math.radians(turn))
    paint, dark, chrome = mat('paint', '#17A398', 0.22, coat=1), mat('rubber', '#1B1B22', 0.7), mat('chrome', '#DDE3EA', 0.12, metal=1)
    cream = mat('cream', '#FFF1D6', 0.3, coat=0.8)
    loft('shield', [(-1.55, 0.34, 0.12, 0.1), (-1.2, 0.62, 0.17, 0.05), (-0.4, 0.74, 0.2, 0.05), (0.35, 0.6, 0.2, 0.12), (0.8, 0.3, 0.17, 0.2), (1.0, 0.2, 0.15, 0.24)], paint, o, n=30)
    tube('beading', [(-0.36, 0.0, -1.5), (-0.68, 0.02, -1.0), (-0.77, 0.02, -0.4), (-0.63, 0.08, 0.35), (-0.3, 0.16, 0.86), (0, 0.18, 1.02), (0.3, 0.16, 0.86), (0.63, 0.08, 0.35), (0.77, 0.02, -0.4), (0.68, 0.02, -1.0), (0.36, 0.0, -1.5)], 0.045, chrome, o, n=70)
    loft('horn', [(-0.75, 0.05, 0.06, -0.12), (-0.5, 0.15, 0.1, -0.16), (0.2, 0.13, 0.1, -0.12), (0.62, 0.05, 0.06, -0.02)], cream, o, n=16)
    blob('cowl', (0, 0.1, 1.2), (0.46, 0.3, 0.3), paint, o)
    blob('lamp rim', (0, -0.14, 1.2), (0.27, 0.1, 0.27), chrome, o)
    blob('lamp', (0, -0.19, 1.2), (0.225, 0.08, 0.225), mat('glass', '#FFF4C9', 0.1, coat=1, emit=0.9), o)
    for s in (-1, 1):
        tube('bar', [(s * 0.3, 0.12, 1.24), (s * 0.75, 0.16, 1.3), (s * 0.95, 0.28, 1.26)], 0.055, chrome, o, n=12)
        tube('grip', [(s * 0.8, 0.18, 1.3), (s * 1.12, 0.36, 1.23)], 0.085, dark, o, n=5)
        tube('stem', [(s * 0.6, 0.15, 1.3), (s * 0.72, 0.15, 1.65), (s * 0.82, 0.12, 1.85)], 0.028, chrome, o, n=12)
        blob('mirror', (s * 0.88, 0.08, 1.98), (0.2, 0.05, 0.17), chrome, o)
        blob('blinker', (s * 0.52, -0.12, 0.42), (0.11, 0.08, 0.08), mat('amber', '#FF9A2E', 0.2, coat=1, emit=0.6), o, nu=20, nv=12)
        blob('side', (s * 0.62, 1.5, -0.75), (0.34, 0.75, 0.52), paint, o)
    blob('back', (0, 1.35, -0.55), (0.52, 0.95, 0.62), paint, o)
    box('foot', (0.9, 1.3, 0.14), paint, o, (0, 0.6, -1.3), 0.06)
    blob('seat', (0, 1.3, 0.12), (0.42, 0.85, 0.2), mat('seat', '#7A3B1E', 0.55), o)
    a = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    obj('tyre', *tube_vf(np.stack([0 * a, -0.1 + 0.55 * np.cos(a), -1.95 + 0.55 * np.sin(a)], 1), 0.17, 14, closed=True), dark, o)
    blob('guard', (0, -0.12, -1.62), (0.3, 0.66, 0.5), paint, o)
    box('plate', (0.62, 0.04, 0.2), cream, o, (0, -0.2, -0.95), 0.03)
    if garland:
        for q in range(23):
            u = q / 22 * 2 - 1
            blob('gold', (u * 0.62, -0.2 - 0.12 * (1 - u * u), 0.85 - 1.25 * (1 - u * u)), (0.115,) * 3, mat('mg', '#F97316' if q % 2 else '#FACC15', 0.8, bump=('noise', 9, 0.8)), o, nu=14, nv=10)
    return o


def grad_cap(t):
    m = mat('capm', '#1B1840', 0.7, sheen=0.3)
    loft('capb', [(0.62, 1.0, 1.0, 0), (0.85, 0.99, 0.99, 0), (1.2, 0.86, 0.86, 0)], m, t.head, squash=2, n=10)
    box('board', (1.75, 1.75, 0.08), m, t.head, (0, 0, 1.24), 0.03, (math.radians(6), 0, math.radians(45)))
    g = mat('tassel', '#FACC15', 0.6)
    tube('cordt', [(0, 0, 1.31), (0.6, -0.5, 1.27), (0.95, -0.72, 1.12), (0.97, -0.74, 0.62)], 0.03, g, t.head, n=20)
    tube('tassel', [(0.97, -0.74, 0.66), (0.98, -0.75, 0.3)], [0.05, 0.1], g, t.head, n=6)


def blanket(t):  # pulled over the head, with a hole for the face
    m = mat('blanket', '#DC2626', 0.9, sheen=0.8, bump=('noise', 9, 0.4))
    v, f = ball(180, 120)
    hole = lambda q: v[q][1] < -0.3 and (v[q][0] / 0.57) ** 2 + ((v[q][2] + 0.19) / 0.56) ** 2 < 1
    o = obj('hoodb', v * np.array([1.75, 1.7, 2.12]) + np.array([0, 0.12, 3.6]), [q for q in f if not all(hole(i) for i in q)], m, t.chest)
    o.modifiers.new('t', 'SOLIDIFY').thickness = 0.1
    a = np.linspace(0, 2 * np.pi, 60, endpoint=False)
    x, z = 0.57 * np.cos(a), -0.19 + 0.56 * np.sin(a)
    obj('hem', *tube_vf(np.stack([1.75 * x, 0.1 - 1.7 * np.sqrt(1 - x * x - z * z), 3.6 + 2.12 * z], 1), 0.13, 12, closed=True), m, t.chest)
    loft('wrap', [(-4, 2.1, 1.0, 0.1), (-1, 2.0, 1.0, 0.1), (1.0, 1.75, 0.95, 0.1), (2.2, 1.35, 0.95, 0.15), (2.7, 1.1, 0.9, 0.2)], m, t.chest, squash=2.2)


def perch(px, py, w=2.6):  # what the parrot stands on when it has the screen to itself
    x, z = (px - 540) / K, (960 - py) / K
    tube('perch', [(x - w / 2, 0, z), (x, -0.02, z - 0.02), (x + w / 2, 0, z)], 0.12, mat('wood', '#9A5B2C', 0.6, bump=('noise', 10, 0.3)), None, n=12)
    tube('post', [(x, 0.05, z), (x, 0.05, z - 5)], 0.14, mat('wood2', '#7C4520', 0.6), None, n=6)


class Tota:
    """Mama's parrot. Sits on a shoulder (host) or stands on its own; opens its beak on its own lines."""

    def __init__(self, host=None, px=0, py=0, size=0.62, side=-1, talk=(), flap=(), look=0, tilt=(), depth=0.0, night=False, seed=3):
        self.host, self.px, self.py, self.size, self.side, self.talk, self.flap, self.look, self.tilt, self.depth, self.night, self.seed = host, px, py, size, side, talk, flap, look, tilt, depth, night, seed

    def build(self):
        g, d = mat('pg', '#22B14C', 0.55, sheen=0.5, bump=('noise', 22, 0.35)), mat('pd', '#0E8A3C', 0.55, sheen=0.4, bump=('noise', 22, 0.35))
        red, dark, white = mat('beak', '#E11D2E', 0.25, coat=0.7), mat('pblack', '#120E1C', 0.12, coat=1), mat('pwhite', '#FFFFFF', 0.25, coat=0.6)
        yel = mat('pbelly', '#A3E635', 0.6, sheen=0.4, bump=('noise', 22, 0.3))
        k = 1 + self.depth / 17
        if self.host:
            t = self.host.t
            self.r = empty('tota', t.chest, (self.side * t.sh * 1.0, -0.05, 2.28))
        else:
            self.r = empty('tota', None, ((self.px - 540) / K * k, self.depth, (960 - self.py) / K * k))
        self.r.scale = (self.size,) * 3
        self.z0 = self.r.location.z
        self.b = empty('body', self.r)
        loft('pbody', [(0.0, 0.16, 0.16, 0.1), (0.3, 0.46, 0.44, 0.02), (0.8, 0.52, 0.48, 0), (1.25, 0.4, 0.38, 0), (1.5, 0.28, 0.28, 0)], g, self.b, squash=2, n=26)
        blob('belly', (0, -0.2, 0.72), (0.36, 0.32, 0.5), yel, self.b)
        tube('tail', [(0, 0.25, 0.4), (0, 0.5, -0.2), (0, 0.62, -1.1)], [0.2, 0.18, 0.05], d, self.b, flat=0.4)
        self.w = {}
        for s in (-1, 1):
            w = self.w[s] = empty('wing', self.b, (s * 0.44, 0.05, 1.12))
            blob('wing', (s * 0.05, 0.05, -0.42), (0.13, 0.33, 0.55), d, w)
            for j in range(3):
                blob('feather', (s * 0.07, 0.12 + 0.09 * j, -0.72 - 0.08 * j), (0.07, 0.13, 0.34), mat('blue', '#2563EB', 0.5, sheen=0.4), w, nu=20, nv=14)
            tube('foot', [(s * 0.17, -0.12, 0.08), (s * 0.18, -0.2, -0.04), (s * 0.18, -0.36, -0.05)], 0.06, mat('foot', '#F59E0B', 0.5), self.b, n=8)
        self.h = empty('phead', self.b, (0, -0.02, 1.62))
        blob('skull', (0, 0, 0.1), (0.47, 0.45, 0.47), g, self.h)
        a = np.linspace(0, 2 * np.pi, 40, endpoint=False)
        obj('collar', *tube_vf(np.stack([0.4 * np.cos(a), 0.38 * np.sin(a), -0.24 + 0 * a], 1), 0.05, 10, closed=True), red, self.h)
        for q, (x, z) in enumerate(((-0.08, 0.72), (0.02, 0.8), (0.12, 0.7))):
            tube('crest', [(x * 0.4, 0, 0.48), (x, 0.08, 0.6), (x * 1.5, 0.22, z)], [0.08, 0.07, 0.015], yel, self.h, n=10)
        self.lids = []
        for s in (-1, 1):
            blob('eye', (s * 0.2, -0.33, 0.2), (0.17, 0.13, 0.19), white, self.h)
            blob('pupil', (s * 0.18, -0.45, 0.19), (0.085, 0.05, 0.1), dark, self.h, nu=24, nv=16)
            blob('shine', (s * 0.18 + 0.03, -0.495, 0.235), (0.025, 0.012, 0.028), mat('shine', '#FFFFFF', 0.2, emit=3), self.h, nu=12, nv=8)
            self.lids.append(blob('lid', (s * 0.2, -0.345, 0.2), (0.182, 0.135, 0.2), d, self.h))
        self.up = empty('up', self.h, (0, -0.36, 0.04))
        tube('beaku', [(0, 0, 0.03), (0, -0.2, 0.04), (0, -0.33, -0.1), (0, -0.3, -0.26)], [0.17, 0.16, 0.09, 0.015], red, self.up, n=14)
        self.lo = empty('lo', self.h, (0, -0.34, -0.06))
        tube('beakl', [(0, 0, 0), (0, -0.12, -0.03), (0, -0.2, -0.02)], [0.12, 0.1, 0.03], red, self.lo, n=10)

    def draw(self, l, v, at):
        w, r = at + l, math.radians
        op = 0
        if any(s <= l < f for s, f in self.talk):
            i = int(v['src'](l) * 60)
            op = float(np.clip(v['op'][i] * 1.3, 0, 1)) if 0 <= i < len(v['e']) else 0
        fl = max([min(1, (l - s) * 8, (f - l) * 5) for s, f in self.flap if s <= l < f] + [0])
        bl = max(0, 1 - abs((w + self.seed) % 3.1 - 0.1) / 0.1)
        for o in self.lids:
            o.hide_render = bl < 0.45
        self.up.rotation_euler, self.lo.rotation_euler = (r(-14 * op), 0, 0), (r(30 * op), 0, 0)
        tl = 0
        for s, f, deg in self.tilt:
            if s <= l < f:
                tl = deg * min(1, (l - s) * 9, (f - l) * 9)
        self.h.rotation_euler = (r(4 * math.sin(w * 3.1) - 8 * op), r(tl + 5 * math.sin(w * 1.7)), r(self.look + 9 * math.copysign(abs(math.sin(w * 1.1)) ** 0.3, math.sin(w * 1.1))))
        for s, o in self.w.items():
            o.rotation_euler = (0, r(-s * (6 + 3 * math.sin(w * 2) + fl * (62 + 42 * math.sin(l * 34)))), 0)
        self.b.rotation_euler = (0, r(3 * math.sin(w * 2.1)), 0)
        self.r.location.z = self.z0 + (0.16 * fl + 0.03 * op) * (1 + 0.4 * math.sin(l * 17))


def helmet(parent, size=1.0, loc=(0, 0, 0)):
    h = empty('helmet', parent, loc)
    h.scale = (size,) * 3
    v, f = ball(64, 44)
    keep = [q for q in f if all(v[i][2] > (0.42 if v[i][1] < -0.35 else -0.3) for i in q)]
    o = obj('shell', v * np.array([1.24, 1.26, 1.34]), keep, mat('shell', '#EA580C', 0.18, coat=1), h)
    o.modifiers.new('t', 'SOLIDIFY').thickness = -0.07
    st = [q for q in f if all(v[i][2] > (0.45 if v[i][1] < -0.35 else -0.25) and abs(v[i][0]) < 0.17 for i in q)]
    obj('stripe', v * np.array([1.255, 1.275, 1.355]), st, mat('stripe', '#FFFFFF', 0.25, coat=1), h)


def key(h):  # on a ring, hanging from the fingers
    m, a = mat('keym', '#F2C230', 0.2, metal=0.8, emit=0.12), np.linspace(0, 2 * np.pi, 30, endpoint=False)
    k = empty('key', h, (0, -0.62, 0.3))
    k.rotation_euler, k.scale = (0, math.pi, 0), (1.6,) * 3
    obj('kring', *tube_vf(np.stack([0.13 * np.cos(a), 0 * a, 0.13 * np.sin(a)], 1), 0.022, 8, closed=True), m, k)
    obj('kbow', *tube_vf(np.stack([0.11 * np.cos(a), 0 * a, 0.3 + 0.11 * np.sin(a)], 1), 0.04, 10, closed=True), m, k)
    tube('kstem', [(0, 0, 0.4), (0, 0, 0.82)], 0.04, m, k, n=4)
    for z in (0.66, 0.78):
        box('tooth', (0.14, 0.05, 0.06), m, k, (0.08, 0, z), 0.01)


# ---------- the beats
def sharma(i):
    A = Actor
    P = lambda px, py, sz, turn=0, **k: A('papa', px, py, sz, turn, seed=8, **k)
    M = lambda px, py, sz, turn=0, **k: A('mummy', px, py, sz, turn, seed=7, **k)
    B = lambda px, py, sz, turn=0, **k: A('aman', px, py, sz, turn, seed=6, **k)
    F = lambda px, py, sz, turn=0, **k: A('priya', px, py, sz, turn, seed=5, **k)
    C = lambda px, py, sz, turn=0, **k: A('chintu', px, py, sz, turn, seed=9, **k)
    if i == 0:
        return [M(545, 1000, 0.5, 0, depth=1.6, mood='worry', look=[(0, (-0.6, 0)), (2.0, (0.7, 0))]), P(800, 1130, 0.58, -14, mood=[(0, 'bold')], left=[(0, 'point'), (1.7, 'stop')], look=(-0.6, 0), talk=[(0, 3.6)], moves=[('nod', 0.1, 1.4), ('nod', 1.8, 3.2)]),
                B(265, 1165, 0.55, 12, mood=[(0, 'deadpan'), (1.7, 'sad')], look=[(0, (0.7, 0.1)), (1.5, (0.1, -0.8))], left='rest', right='rest')]
    if i == 1:
        return [P(540, 1085, 0.84, -6, mood='bold', right=[(0, 'rest'), (0.05, 'point'), (1.0, 'stop')], left='hip', look=[(0, (-0.35, -0.1))], talk=[(0, 2.3)], moves=[('nod', 0.7, 2.0)])]
    if i == 2:
        return [P(830, 1100, 0.6, -10, depth=1.2, mood=[(0, 'bold'), (1.4, 'deadpan')], look=[(0, (-0.5, 0)), (1.2, (0.6, 0.2))], right='hip'), M(360, 1110, 0.68, 14, mood='plead', left='heart', right=[(0, 'rest'), (0.1, 'heart')], look=(0.8, 0.05), talk=[(0, 2.7)])]
    if i == 3:
        return [B(540, 1150, 0.64, 4, mood=[(0, 'worry'), (0.4, 'bold'), (2.4, 'plead')], left=[(0, 'rest'), (0.6, 'present'), (2.4, 'shrug')], right=[(0, 'rest'), (0.6, 'present'), (2.4, 'shrug')], look=[(0, (0.4, 0)), (2.3, (0, 0))], talk=[(0, 3.9)], moves=[('shake', 2.5, 3.6)])]
    if i == 4:
        return [P(540, 1085, 0.84, 4, mood=[(0, 'deadpan'), (1.6, 'worry')], left='hip', right='chin', look=[(0, (-0.3, 0)), (1.55, (0.5, -0.3))], talk=[(0, 1.8)])]
    if i == 5:
        return [B(540, 1130, 0.64, 0, mood=[(0, 'sad'), (0.25, 'sigh'), (0.75, 'sad')], right='phone', phone=1, look=[(0, (0.1, -0.7)), (1.7, (0, 0)), (2.7, (-0.5, 0.2))], talk=[(0.6, 2.8)], moves=[('sigh', 0.1, 1.1)])]
    if i == 6:
        return [B(270, 1165, 0.57, 12, mood=[(0, 'shock'), (0.9, 'worry'), (2.0, 'deadpan')], look=[(0, (0.8, 0))], left='rest', right='rest'), F(790, 1130, 0.58, -12, mood=[(0, 'big'), (1.4, 'smug')], left=[(0, 'wave'), (1.35, 'point')], right='hip', look=[(0, (-0.8, 0)), (2.6, (0, 0))], talk=[(0, 3.2)], moves=[('nod', 0.3, 1.2)])]
    if i == 7:
        return [F(540, 1160, 0.6, 0, mood=[(0, 'bold'), (1.2, 'smile'), (3.3, 'big')], right='phone', phone=1, left=[(0, 'stop'), (1.1, 'hip')], look=[(0, (0, 0)), (1.7, (0.1, -0.6)), (2.6, (0, 0)), (3.3, (0, 0.7))], talk=[(0, 4.2)])]
    if i == 8:
        return [B(540, 1160, 0.6, 0, mood=[(0, 'worry'), (1.2, 'smug'), (1.85, 'wow'), (2.9, 'big')], left=[(0, 'rest'), (1.15, 'stop'), (2.8, 'fist')], right='phone', phone=1, look=[(0, (0, 0.8)), (1.15, (0, 0)), (1.8, (0, 0.85)), (2.95, (0, 0))], talk=[(0, 3.6)], moves=[('shake', 1.15, 1.7), ('hop', 2.9, 3.3)])]
    if i == 9:
        return [F(540, 1160, 0.6, 0, mood=[(0, 'smile'), (2.6, 'calm'), (3.5, 'big')], left=[(0, 'hip'), (2.5, 'present')], right=[(0, 'point'), (2.5, 'hip'), (3.5, 'fist')], look=[(0, (0, 0)), (1.2, (0, 0.7)), (2.4, (0, 0)), (3.5, (0, 0.7)), (4.2, (0, 0))], talk=[(0, 4.6)])]
    if i == 10:
        return [B(540, 1140, 0.64, 0, mood='big', right=[(0, 'phone')], left=[(0, 'rest'), (0.3, 'fist')], phone=1, look=[(0, (0.1, -0.5)), (0.35, (0.4, 0)), (1.6, (0, 0))], talk=[(0.25, 2.4)], moves=[('hop', 0.3, 2.2)])]
    if i == 11:
        return [P(350, 1120, 0.62, 8, mood=[(0, 'plead'), (1.2, 'big'), (2.6, 'smug'), (3.4, 'deadpan')], left='hip', right=[(0, 'heart'), (1.2, 'fist'), (2.5, 'rest')], look=[(0, (0, 0)), (2.7, (0.8, 0)), (3.4, (0, 0))], talk=[(0, 2.4)]), M(790, 1140, 0.58, -10, mood=[(0, 'smile'), (2.35, 'smug'), (3.1, 'big')], left='hip', right=[(0, 'rest'), (2.4, 'present')], look=[(0, (-0.6, 0)), (3.2, (0, 0))], talk=[(2.4, 4.1)])]
    if i == 12:
        return [C(540, 1130, 0.64, 0, mood=[(0, 'smile'), (0.9, 'worry'), (3.7, 'plead')], left=[(0, 'wave'), (0.9, 'heart')], right=[(0, 'rest'), (0.9, 'heart')], look=[(0, (0, 0)), (1.1, (-0.6, -0.4)), (2.4, (0, 0)), (3.6, (0.5, -0.5)), (4.3, (0, 0))], talk=[(0.95, 4.9)], moves=[('shiver', 3.7, 4.6)])]
    if i == 13:
        return [M(815, 1090, 0.56, -8, depth=1.2, mood='shock', look=(0, 0), right='head'), P(440, 1060, 0.78, 2, mood=[(0, 'bold'), (0.02, 'shock')], left='head', right=[(0, 'rest'), (0.6, 'point')], look=[(0, (0, 0))], talk=[(0, 2.0)], moves=[('shiver', 0, 1.6)])]
    return [P(205, 1130, 0.5, 8, depth=1.2, mood='smile', left='hip', look=[(0, (0, 0)), (3.4, (0.7, 0))]), C(880, 1130, 0.5, -8, depth=1.2, mood='big', right='wave', look=[(0, (0, 0)), (3.4, (-0.7, 0))]), B(540, 1195, 0.56, 0, mood='big', left='hip', right=[(0, 'wave'), (2.1, 'point')], talk=[(0, 3.4)])]


def jhooth(i):
    A = Actor
    me = lambda px=540, py=1160, sz=0.6, turn=0, **k: A('aman', px, py, sz, turn, seed=6, **k)
    mum = lambda px, py, sz, turn=0, **k: A('mummy', px, py, sz, turn, seed=7, **k)
    pa = lambda px, py, sz, turn=0, **k: A('papa', px, py, sz, turn, seed=8, **k)
    if i == 0:
        return [me(540, 1150, 0.66, mood=[(0, 'big'), (1.2, 'bold'), (2.75, 'smug'), (4.1, 'smug')], left=[(0, 'hip'), (2.8, 'stop')], right=[(0, 'point'), (2.8, 'rest')], look=[(0, (0, 0)), (2.7, (0.9, 0.05)), (3.2, (-0.9, 0.05)), (3.75, (0, 0))], talk=[(0, 5)], moves=[('hop', 0.1, 0.5), ('nod', 1.2, 2.6)])]
    if i == 1:
        k = dict(mood='big', talk=[(0, 1.9)])
        return [A('hr4', 330, 985, 0.54, 6, 2.2, seed=1, **k), A('hr5', 760, 985, 0.54, -6, 2.2, seed=2, **k), A('hr1', 175, 1150, 0.56, 10, seed=3, left=[(0, 'rest'), (0.05, 'wave')], moves=[('nod', 0.1, 1.2)], **k),
                A('hr2', 545, 1130, 0.58, 0, -0.5, seed=4, moves=[('nod', 0.2, 1.3)], **k), A('hr3', 910, 1150, 0.56, -10, seed=5, right=[(0, 'rest'), (0.12, 'wave')], **k)]
    if i == 2:
        return [me(mood=[(0, 'deadpan'), (1.65, 'worry'), (2.4, 'plead')], right='phone', phone=1, left=[(0, 'rest'), (1.65, 'shrug')], look=[(0, (0.1, -0.7)), (0.4, (0, 0)), (1.65, (-0.8, 0.2)), (2.05, (0.8, 0.2)), (2.5, (0, 0))], talk=[(0, 3.3)], moves=[('shake', 0.5, 1.4)])]
    if i == 3:
        return [pa(400, 1100, 0.7, 6, mood=[(0, 'smile'), (1.0, 'big'), (2.1, 'smug')], left='hip', right=[(0, 'rest'), (0.1, 'present'), (2.05, 'fist')], look=[(0, (0.7, 0)), (1.0, (0, 0))], talk=[(0, 3)], moves=[('nod', 0.6, 2.0), ('hop', 2.2, 2.7)]),
                me(860, 1190, 0.5, -10, mood=[(0, 'worry'), (1.6, 'deadpan')], left='rest', right='rest', look=[(0, (-0.8, 0)), (2.0, (0, 0))])]
    if i == 4:
        return [me(540, 1140, 0.6, mood=[(0, 'sigh'), (0.85, 'worry'), (2.55, 'plead')], left='type', right='type', look=[(0, (0, -0.5)), (0.85, (0, 0))], talk=[(0, 3.4)], moves=[('sigh', 0.0, 0.8), ('nod', 0.9, 2.3), ('shiver', 2.6, 3.2)])]
    if i == 5:
        return [pa(540, 1085, 0.84, 0, mood=[(0, 'big'), (1.55, 'smug')], left=[(0, 'hip')], right=[(0, 'rest'), (0.05, 'point')], look=(0, 0), talk=[(0, 1.8)], moves=[('nod', 0.2, 1.4)])]
    if i == 6:
        return [me(540, 1150, 0.64, mood=[(0, 'worry'), (0.05, 'angry'), (0.7, 'bold'), (1.7, 'big')], left=[(0, 'rest'), (0.05, 'fist'), (0.75, 'hip')], right=[(0, 'rest'), (0.05, 'fist'), (0.75, 'point')], look=(0, 0), talk=[(0, 2.6)], moves=[('shiver', 0.05, 0.6), ('hop', 1.7, 2.1)])]
    if i == 7:
        return [me(mood=[(0, 'smile'), (1.9, 'calm'), (2.1, 'wow'), (2.9, 'big')], left=[(0, 'rest'), (2.1, 'head'), (2.9, 'fist')], right='phone', phone=1, look=[(0, (0.1, -0.5)), (0.5, (0, 0)), (1.6, (0, 0.85)), (2.7, (0, 0.1))], talk=[(0, 3.9)], moves=[('hop', 2.6, 3.2)])]
    if i == 8:
        return [me(mood=[(0, 'calm'), (0.85, 'big'), (2.1, 'calm'), (2.9, 'big')], left=[(0, 'chin'), (0.85, 'hip')], right=[(0, 'rest'), (0.85, 'point'), (2.95, 'fist')], look=[(0, (0, 0.7)), (0.85, (0, 0)), (1.6, (0, 0.7)), (2.1, (0, 0)), (3.3, (0, 0.7)), (3.8, (0, 0))], talk=[(0, 4.2)], moves=[('nod', 0.9, 1.9), ('hop', 2.9, 3.3)])]
    if i == 9:
        return [mum(540, 1090, 0.8, 0, mood=[(0, 'calm'), (0.05, 'deadpan'), (1.0, 'bold')], left='hip', right=[(0, 'hip')], look=[(0, (-0.8, 0)), (0.5, (0, 0))], talk=[(0, 1.9)], moves=[('nod', 0.5, 1.3)])]
    if i == 10:
        return [me(540, 1150, 0.64, mood=[(0, 'big'), (0.55, 'worry'), (1.6, 'big'), (3.3, 'worry')], left=[(0, 'head'), (1.6, 'present')], right=[(0, 'rest'), (1.6, 'shrug')], look=[(0, (0.8, 0.2)), (0.7, (-0.8, 0.3)), (1.5, (0, 0)), (2.6, (0.8, 0)), (3.2, (0, 0))], talk=[(0, 3.6)], moves=[('shiver', 0, 0.5), ('nod', 1.6, 3.0)])]
    if i == 11:
        return [mum(540, 1080, 0.84, 0, mood=[(0, 'deadpan'), (0.02, 'angry')], left='hip', right=[(0, 'point'), (0.62, 'head'), (0.86, 'stop')], look=(0, 0), talk=[(0, 1.9)], moves=[('shake', 0.05, 0.6), ('nod', 0.85, 1.4)])]
    return [me(285, 1185, 0.56, 10, mood=[(0, 'shock'), (1.05, 'big')], left=[(0, 'head'), (1.1, 'wave')], right=[(0, 'head'), (1.1, 'rest'), (3.1, 'point')], talk=[(0, 4.2)], look=[(0, (0.7, 0)), (0.9, (0, 0)), (4.3, (0.7, 0)), (5.1, (0, 0))], moves=[('shiver', 0, 0.9)]),
            mum(800, 1185, 0.56, -10, mood=[(0, 'angry'), (1.2, 'smile'), (4.2, 'big')], right=[(0, 'point'), (1.2, 'hip'), (4.2, 'wave')], left='hip', look=[(0, (-0.7, 0)), (1.4, (0, 0)), (4.2, (-0.6, 0)), (5.0, (0, 0))], talk=[(4.2, 5.5)])]


def dost(i):
    A = Actor
    R = lambda px=270, py=1150, sz=0.55, turn=6, **k: A('rohan', px, py, sz, turn, seed=1, **k)
    P = lambda px=812, py=1150, sz=0.55, turn=-6, **k: A('priya', px, py, sz, turn, seed=5, **k)
    if i == 0:
        return [R(mood=[(0, 'calm'), (0.6, 'wow'), (3.3, 'smug')], left=[(0, 'rest'), (3.4, 'hip')], look=[(0, (0, 0)), (0.5, (0.9, 0)), (3.3, (0, 0))]), P(mood=[(0, 'big'), (3.2, 'smug')], right=[(0, 'wave'), (1.1, 'present'), (3.2, 'hip')], left='hip', look=[(0, (-0.9, 0)), (1.2, (0, 0)), (3.2, (-0.8, 0))], talk=[(0, 4.2)], moves=[('hop', 0.05, 0.6)])]
    if i == 1:
        return [R(mood=[(0, 'big'), (0.9, 'smug'), (2.05, 'big')], left=[(0, 'fist'), (0.95, 'hip')], right=[(0, 'rest'), (0.95, 'point')], look=[(0, (0, 0)), (0.9, (0.9, 0)), (2.1, (0, 0))], talk=[(0, 3.8)], moves=[('hop', 0.05, 0.6), ('nod', 2.1, 3.3)]), P(mood=[(0, 'shock'), (0.9, 'bold'), (2.9, 'smug')], right=[(0, 'hip'), (2.9, 'fist')], look=[(0, (-0.9, 0)), (3.0, (0, 0))])]
    if i == 2:
        return [R(mood=[(0, 'bold'), (0.6, 'big'), (2.5, 'smug'), (4.3, 'shock')], right='phone', phone=1, left=[(0, 'rest'), (0.5, 'fist'), (2.4, 'rest')], look=[(0, (0.1, -0.7)), (0.5, (0, 0)), (2.5, (0.9, 0))], talk=[(0, 2.35)], moves=[('nod', 0.6, 2.0)]),
                P(mood=[(0, 'deadpan'), (2.4, 'smile'), (4.1, 'wow'), (4.8, 'big')], left=[(0, 'rest'), (2.35, 'present')], right=[(0, 'hip'), (4.2, 'fist')], look=[(0, (-0.9, 0)), (2.3, (0, 0)), (3.7, (0, 0.8)), (4.7, (0, 0))], talk=[(2.35, 5.8)], moves=[('hop', 4.4, 4.9)])]
    if i == 3:
        return [R(mood=[(0, 'sigh'), (0.75, 'deadpan'), (1.7, 'smug'), (4.2, 'deadpan')], left=[(0, 'head'), (0.8, 'chin'), (1.75, 'shrug'), (3.8, 'rest')], look=[(0, (0, 0.5)), (0.8, (0, 0)), (4.0, (0.9, 0))], talk=[(0, 3.95)], moves=[('sigh', 0, 0.9)]),
                P(mood=[(0, 'calm'), (1.7, 'deadpan'), (3.95, 'smile'), (5.5, 'big')], right=[(0, 'hip'), (3.95, 'point'), (5.5, 'fist')], left='rest', look=[(0, (-0.9, 0)), (3.95, (0, 0))], talk=[(3.95, 6.2)], moves=[('hop', 5.5, 5.95)])]
    if i == 4:
        return [R(mood=[(0, 'smile'), (1.0, 'smug'), (2.2, 'big'), (3.4, 'worry')], left=[(0, 'present'), (1.05, 'hip'), (3.4, 'rest')], right=[(0, 'rest'), (1.1, 'fist'), (3.4, 'rest')], look=[(0, (0, 0.6)), (0.6, (0, 0)), (3.4, (0.9, 0.2))], talk=[(0, 3.3)], moves=[('nod', 1.1, 3.1)]),
                P(mood=[(0, 'calm'), (1.2, 'worry'), (3.3, 'big'), (5.9, 'smug')], right=[(0, 'rest'), (3.7, 'present'), (6.0, 'point')], left=[(0, 'hip')], look=[(0, (-0.9, 0)), (3.8, (0, 0)), (4.8, (0, 0.6)), (5.5, (0, 0))], talk=[(3.3, 7)], moves=[('nod', 3.9, 5.4)])]
    if i == 5:
        return [R(540, 1130, 0.68, 0, mood=[(0, 'smile'), (1.0, 'shock'), (2.3, 'worry'), (5.6, 'plead')], left=[(0, 'rest'), (2.3, 'head'), (3.4, 'shrug'), (5.6, 'heart')], right=[(0, 'rest'), (3.4, 'shrug'), (5.6, 'heart')], look=[(0, (0, 0)), (2.3, (-0.8, 0.6)), (3.2, (0.7, 0.5)), (4.0, (0, 0)), (4.9, (0.6, -0.6)), (5.6, (0, 0))], talk=[(2.25, 6.45)], moves=[('shiver', 1.0, 5.5)])]
    if i == 6:
        return [P(540, 1130, 0.68, 0, mood=[(0, 'bold'), (1.6, 'big')], left='hip', right=[(0, 'rest'), (0.05, 'present'), (1.65, 'fist')], look=(0, 0), talk=[(0, 2.7)], moves=[('nod', 0.2, 1.5), ('hop', 1.75, 2.2)])]
    if i == 7:
        return [P(540, 1150, 0.62, 0, mood=[(0, 'wow'), (0.8, 'big')], right='phone', phone=1, left=[(0, 'head'), (0.7, 'fist')], look=[(0, (0, 0.7)), (0.6, (0, 0))], talk=[(0, 2)], moves=[('hop', 0.2, 1.9)])]
    if i == 8:
        return [R(mood=[(0, 'plead'), (3.3, 'shock'), (4.0, 'sad')], left='heart', right='heart', look=[(0, (0.9, 0.05)), (3.6, (0, 0))], talk=[(0, 2.8)], moves=[('shiver', 0.1, 2.6)]),
                P(mood=[(0, 'calm'), (2.8, 'smug'), (3.65, 'big')], right=[(0, 'hip'), (2.8, 'stop'), (3.6, 'fist')], left='hip', look=[(0, (-0.8, 0)), (3.5, (0, 0))], talk=[(2.8, 4.7)], moves=[('hop', 3.65, 4.3)])]
    return [R(mood=[(0, 'smile'), (3.1, 'big')], left=[(0, 'rest'), (3.15, 'wave')], right=[(0, 'rest'), (3.15, 'phone')], phone=1, look=[(0, (0.7, 0)), (1.2, (0, 0))], talk=[(3.2, 5)], moves=[('hop', 3.2, 4.2)]),
            P(mood='big', right='wave', left='hip', look=[(0, (0, 0)), (3.3, (-0.8, 0)), (4.4, (0, 0))], talk=[(0, 3.15)])]


def papa_scooter(i):
    A = Actor
    B = lambda px=540, py=1150, sz=0.62, turn=0, **k: A('aman', px, py, sz, turn, seed=6, **k)
    P = lambda px=540, py=1090, sz=0.7, turn=0, **k: A('papa', px, py, sz, turn, seed=8, **k)
    M = lambda px=540, py=1090, sz=0.7, turn=0, **k: A('mummy', px, py, sz, turn, seed=7, **k)
    F = lambda px=540, py=1160, sz=0.6, turn=0, **k: A('priya', px, py, sz, turn, seed=5, **k)
    if i == 0:  # one last look at the scooter
        return [P(300, 1100, 0.62, 10, mood=[(0, 'smile'), (1.3, 'plead'), (2.5, 'joycry')], left='rest', right=[(0, 'present'), (1.5, 'heart')], look=[(0, (0.9, -0.2)), (2.4, (0, 0)), (3.0, (0.9, -0.2))], moves=[('sigh', 1.2, 2.3)], cry=2.3)]
    if i == 1:
        return [P(760, 1110, 0.62, -8, mood='big', left=[(0, 'rest'), (0.05, 'present')], right=[(0, 'hip'), (0.9, 'fist')], look=[(0, (-0.7, 0)), (0.8, (0, 0))], talk=[(0, 2.2)], moves=[('hop', 0.15, 1.5)]),
                B(300, 1190, 0.55, 8, mood=[(0, 'smile'), (0.3, 'big')], left='fist', right='rest', look=[(0, (0.6, 0)), (0.9, (0, 0))], moves=[('hop', 0.4, 1.7)], gear=('cap',), hair='neat', outfit='kurta', top='#1B1840', trim='#FACC15')]
    if i == 2:
        return [B(540, 1150, 0.62, mood=[(0, 'deadpan'), (1.0, 'sigh'), (2.0, 'deadpan'), (3.45, 'sad')], left='type', right='type', look=[(0, (0, -0.6)), (2.6, (0, 0)), (3.4, (0.1, -0.6)), (4.6, (0, 0))], talk=[(1, 5.4)], moves=[('sigh', 0.9, 2.0), ('shake', 3.7, 4.8)])]
    if i == 3:
        return [P(540, 1080, 0.86, -5, mood='angry', left=[(0, 'hip')], right=[(0, 'rest'), (0.03, 'fist'), (1.5, 'point')], look=[(0, (0, 0)), (1.5, (-0.3, 0))], talk=[(0, 2.6)], moves=[('nod', 0.1, 1.3), ('shiver', 1.55, 2.4)])]
    if i == 4:
        return [B(540, 1130, 0.7, 4, mood=[(0, 'angry'), (1.95, 'plead')], left=[(0, 'rest'), (0.05, 'present'), (1.95, 'shrug')], right=[(0, 'rest'), (0.05, 'present'), (1.95, 'shrug')], look=[(0, (0.3, 0)), (1.9, (0, 0))], talk=[(0, 3)], moves=[('shiver', 0.1, 1.7), ('shake', 2.0, 2.8)], cry=1.2)]
    if i == 5:
        return [P(540, 1075, 0.9, 0, mood=[(0, 'angry'), (0.95, 'deadpan')], left=[(0, 'hip')], right=[(0, 'fist'), (1.0, 'point')], look=[(0, (0, 0)), (1.9, (0.8, -0.1))], talk=[(0, 2.7)], moves=[('shiver', 0, 0.7)])]
    if i == 6:
        return [P(815, 1090, 0.6, -22, depth=1.3, mood=[(0, 'angry'), (1.3, 'worry')], look=[(0, (0.9, 0.1)), (1.7, (0.8, -0.5))], left='rest', right='rest'),
                M(390, 1110, 0.7, 8, mood='plead', left='heart', right=[(0, 'heart'), (0.9, 'present')], look=[(0, (0.8, 0)), (1.1, (0, 0))], talk=[(0, 2.7)], cry=0.2)]
    if i == 7:
        return [B(540, 1130, 0.66, 0, mood=[(0, 'sad'), (0.5, 'plead')], right='phone', phone=1, left=[(0, 'rest'), (1.3, 'head')], look=[(0, (0.1, -0.7)), (0.8, (0, 0)), (2.7, (-0.3, -0.7))], talk=[(0.5, 3.3)], moves=[('shiver', 0, 3.5)], cry=0.1)]
    if i == 8:
        return [B(265, 1175, 0.56, 12, mood=[(0, 'sad'), (1.6, 'worry')], look=[(0, (0.1, -0.7)), (0.9, (0.8, 0))], cry=0.0), F(790, 1140, 0.58, -12, mood=[(0, 'plead'), (1.4, 'bold')], right=[(0, 'hip')], left=[(0, 'present'), (1.4, 'point')], look=[(0, (-0.8, 0)), (1.9, (0, 0))], talk=[(0, 2.6)], moves=[('nod', 1.5, 2.3)])]
    if i == 9:
        return [F(540, 1160, 0.6, 0, mood=[(0, 'smile'), (1.8, 'shock'), (3.45, 'bold')], right='phone', phone=1, left=[(0, 'hip'), (1.85, 'head'), (3.5, 'stop')], look=[(0, (0, 0)), (0.9, (0.1, -0.6)), (1.8, (0, 0.8)), (2.9, (0, 0)), (3.6, (-0.5, 0)), (4.3, (0, 0))], talk=[(0, 5)], moves=[('shake', 3.5, 4.5)])]
    if i == 10:
        return [B(540, 1190, 0.58, 0, mood=[(0, 'calm'), (0.95, 'wow'), (1.6, 'big')], right='phone', phone=1, left=[(0, 'chin'), (1.0, 'fist')], look=[(0, (0.1, -0.5)), (0.7, (0, 0.8)), (1.6, (0, 0))], talk=[(0, 2.3)], moves=[('hop', 1.05, 2.1)])]
    if i == 11:
        return [F(540, 1160, 0.6, 0, mood=[(0, 'calm'), (1.3, 'big'), (2.55, 'calm'), (3.15, 'big'), (3.85, 'smile'), (4.8, 'big')], left=[(0, 'chin'), (1.3, 'present'), (2.6, 'hip'), (4.8, 'fist')], right=[(0, 'hip'), (3.15, 'point'), (4.0, 'present')], look=[(0, (0, 0)), (0.5, (0, 0.7)), (1.3, (0, 0)), (2.6, (0, 0.7)), (3.2, (0, 0)), (4.0, (0, 0.7)), (4.8, (0, 0))], talk=[(0, 5.5)], moves=[('nod', 1.4, 2.3), ('hop', 4.85, 5.4)])]
    if i == 12:
        return [B(540, 1140, 0.66, 0, mood=[(0, 'shock'), (0.7, 'joycry'), (1.7, 'big')], right='phone', phone=1, left=[(0, 'head'), (1.5, 'fist')], look=[(0, (0.1, -0.6)), (0.5, (0, 0))], talk=[(0.3, 2.3)], moves=[('hop', 0.9, 2.4)], cry=0.6)]
    if i == 13:
        return [P(815, 1100, 0.58, -14, depth=0.8, mood=[(0, 'worry'), (1.5, 'shock')], look=[(0, (-0.8, 0)), (1.2, (-0.7, -0.4))], left='rest', right='rest'), B(330, 1165, 0.62, 10, mood=[(0, 'smile'), (1.1, 'joycry')], right=[(0, 'rest'), (0.15, 'offer')], left='rest', gear=('key',), look=[(0, (0.8, 0)), (1.5, (0.7, -0.2))], talk=[(0, 2.1)])]
    if i == 14:
        return [P(300, 1100, 0.64, 10, mood=[(0, 'shock'), (1.0, 'wow'), (1.75, 'joycry')], left=[(0, 'head')], right=[(0, 'rest'), (0.9, 'present')], look=[(0, (0.9, -0.2)), (1.8, (0, 0))], talk=[(0, 1.9)], moves=[('shiver', 0, 1.8)], cry=0.6)]
    if i == 15:  # the hug
        return [B(690, 1175, 0.6, -20, depth=0.7, mood='joycry', left='heart', right='rest', look=(-0.8, 0.1), cry=0.1), P(400, 1110, 0.68, 14, mood=[(0, 'plead'), (1.3, 'joycry')], left='heart', right=[(0, 'heart'), (0.05, 'present')], look=[(0, (0.8, -0.1)), (1.5, (0.4, -0.3))], talk=[(0, 1.6)], moves=[('nod', 0.4, 1.3)], cry=0.0)]
    if i == 16:
        return [M(450, 1100, 0.76, 0, mood='big', right=[(0, 'rest'), (0.1, 'offer')], left='hip', gear=('hold',), look=[(0, (0.5, 0)), (0.9, (0, 0))], talk=[(0, 2.6)], moves=[('hop', 0.1, 0.7), ('nod', 0.9, 2.3)])]
    return [P(215, 1140, 0.52, 8, depth=1.2, mood='big', left='hip', right='rest', gear=('helmet',), look=[(0, (0, 0)), (3.4, (0.6, 0)), (4.4, (0, 0))]), M(870, 1140, 0.52, -8, depth=1.2, mood='big', right='wave', look=[(0, (0, 0)), (3.4, (-0.6, 0)), (4.4, (0, 0))]),
            B(540, 1195, 0.56, 0, mood='big', left='hip', right=[(0, 'point'), (1.3, 'wave'), (3.35, 'point')], talk=[(0, 4.5)], moves=[('hop', 3.4, 3.9)])]


def mama_ka_tota(i):
    A = Actor
    M = lambda px=540, py=1090, sz=0.7, turn=0, **k: A('mama', px, py, sz, turn, seed=8, **k)
    G = lambda px=540, py=1160, sz=0.62, turn=0, **k: A('golu', px, py, sz, turn, seed=1, **k)
    P = lambda px=540, py=1150, sz=0.62, turn=0, **k: A('pintu', px, py, sz, turn, seed=5, right='phone', phone=1, **k)
    if i == 0:
        m = M(590, 1100, 0.74, 0, mood=[(0, 'bold'), (1.3, 'big'), (2.6, 'smug')], left='hip', right=[(0, 'point'), (1.35, 'present')], look=[(0, (0, 0)), (1.45, (-0.8, 0.1)), (2.2, (0, 0))], talk=[(0, 3.1)], moves=[('hop', 0.02, 0.5), ('nod', 1.4, 2.6)])
        return [m, Tota(m, size=1.0, flap=[(0.0, 0.6), (1.5, 2.3)], tilt=[(2.3, 3.1, 24)])]
    if i == 1:
        return [Tota(px=540, py=1410, size=1.34, talk=[(0, 1.6)], flap=[(0.05, 0.9)])]
    if i == 2:
        return [G(mood=[(0, 'shock'), (0.85, 'plead')], left=[(0, 'head'), (0.85, 'shrug')], right=[(0, 'head'), (0.85, 'shrug')], look=[(0, (0, 0)), (0.3, (0.5, 0)), (1.6, (0, 0))], talk=[(0, 2.3)], moves=[('shiver', 0, 0.7), ('shake', 0.95, 2.0)])]
    if i == 3:
        m = M(590, 1080, 0.84, 0, mood=[(0, 'big'), (1.45, 'smug')], left='hip', right=[(0, 'rest'), (0.05, 'fist')], talk=[(0, 1.8)], moves=[('nod', 0.2, 1.4)])
        return [m, Tota(m, size=0.95, tilt=[(0.8, 1.8, -20)])]
    if i == 4:
        return [G(230, 1200, 0.5, 14, depth=0.8, mood=[(0, 'worry'), (1.9, 'wow')], look=[(0, (0.8, 0)), (2.4, (0.7, -0.3))], left='rest', right=[(0, 'rest'), (2.0, 'chin')]),
                P(700, 1130, 0.68, -6, mood=[(0, 'deadpan'), (0.9, 'calm')], left=[(0, 'stop'), (0.95, 'point'), (2.2, 'hip')], look=[(0, (0.1, -0.6)), (0.25, (0, 0)), (1.0, (0.1, -0.5)), (1.9, (-0.7, 0)), (2.7, (0, 0))], talk=[(0, 3.5)])]
    if i == 5:
        return [G(mood=[(0, 'calm'), (0.95, 'big'), (1.7, 'worry'), (3.0, 'big'), (3.9, 'wow')], left=[(0, 'chin'), (0.95, 'fist'), (1.7, 'chin'), (3.0, 'fist'), (3.9, 'head'), (5.2, 'heart')], right='phone', phone=1, look=[(0, (0, 0.8)), (0.95, (0, 0)), (1.7, (-0.6, 0.7)), (2.2, (0.6, 0.7)), (3.0, (0, 0)), (4.0, (0, 0.8)), (4.8, (0, 0))], talk=[(0, 6.1)], moves=[('nod', 0.95, 1.6), ('hop', 3.0, 3.6)])]
    if i == 6:
        m = M(590, 1080, 0.84, 0, mood=[(0, 'smug'), (1.8, 'big')], left='hip', right=[(0, 'chin'), (1.7, 'point')], look=[(0, (0.5, 0)), (1.0, (0, 0))], talk=[(0, 2.7)], moves=[('nod', 0.3, 1.1), ('hop', 2.3, 2.7)])
        return [m, Tota(m, size=0.95, flap=[(1.8, 2.5)], tilt=[(0.2, 1.4, 22)])]
    if i == 7:
        return [G(540, 1200, 0.58, mood=[(0, 'worry'), (0.7, 'shock'), (1.7, 'wow'), (2.9, 'big')], left=[(0, 'chin'), (0.7, 'head'), (2.6, 'fist')], right='phone', phone=1, look=[(0, (0.1, -0.6)), (0.7, (0, 0.8)), (2.7, (0, 0))], talk=[(0.4, 3.8)], moves=[('hop', 1.2, 2.2), ('hop', 2.8, 3.8)])]
    if i == 8:
        m = M(560, 1090, 0.66, 0, depth=0.5, mood=[(0, 'plead'), (1.75, 'worry'), (2.9, 'sad')], left='heart', right=[(0, 'heart'), (1.7, 'rest')], look=[(0, (0, 0)), (1.55, (0.8, 0)), (2.9, (0, 0))], talk=[(0, 1.65)], moves=[('sigh', 2.75, 3.5)])
        return [m, Tota(m, size=0.95, tilt=[(1.7, 3.3, -26)]), G(205, 1210, 0.46, 12, mood=[(0, 'smile'), (1.0, 'deadpan'), (2.8, 'smile')], look=[(0, (0.7, 0)), (1.7, (0.9, 0)), (2.8, (0, 0))]),
                P(900, 1180, 0.5, -10, mood='deadpan', look=[(0, (0.1, -0.7)), (2.9, (0, 0))], talk=[(1.7, 3.0)])]
    if i == 9:
        return [P(540, 1190, 0.6, 0, mood=[(0, 'calm'), (0.95, 'smile'), (1.9, 'calm'), (3.4, 'smug')], left=[(0, 'point'), (0.95, 'present'), (1.9, 'point'), (3.3, 'hip')], look=[(0, (0, 0)), (0.5, (0, 0.8)), (0.95, (0, 0)), (1.9, (0, 0.7)), (3.0, (0, 0))], talk=[(0, 4.0)], moves=[('nod', 0.95, 1.5)])]
    if i == 10:
        k = dict(extras=('bigtache', 'tilak', 'specs'), outfit='blazer', top='#1E293B')
        return [M(735, 1080, 0.68, -12, mood=[(0, 'angry'), (0.6, 'bold'), (2.65, 'shock')], left=[(0, 'point'), (0.6, 'chin'), (2.65, 'heart')], right='hip', look=[(0, (-0.8, 0))], talk=[(0, 2.3)], moves=[('nod', 0.7, 2.0)], **k),
                G(250, 1200, 0.54, 12, mood=[(0, 'worry'), (2.2, 'deadpan')], look=[(0, (0.8, 0)), (2.25, (0, 0))], talk=[(2.2, 3.1)])]
    if i == 11:
        m = M(590, 1080, 0.84, 0, mood=[(0, 'smug'), (0.9, 'big'), (2.2, 'smug')], left=[(0, 'rest'), (0.05, 'point'), (1.2, 'present')], right=[(0, 'rest'), (1.2, 'present')], look=[(0, (0.7, 0)), (0.7, (0, 0))], talk=[(0, 2.6)], moves=[('nod', 0.2, 1.0), ('hop', 1.3, 2.3)])
        return [m, Tota(m, size=0.95, flap=[(1.3, 2.2)])]
    if i == 12:
        return [P(540, 1190, 0.6, 0, mood=[(0, 'sigh'), (0.55, 'deadpan'), (1.65, 'calm'), (3.4, 'smile')], left=[(0, 'rest'), (0.55, 'stop'), (1.65, 'present'), (3.4, 'point')], look=[(0, (0, -0.4)), (0.55, (0, 0)), (1.8, (0, 0.8)), (2.8, (0, 0)), (3.5, (0, 0.8)), (4.3, (0, 0))], talk=[(0, 4.8)], moves=[('sigh', 0, 0.6), ('shake', 0.6, 1.2)])]
    if i == 13:
        return [A('hr1', 770, 1110, 0.6, -10, seed=3, mood=[(0, 'calm'), (0.55, 'big')], left=[(0, 'hip'), (0.7, 'present')], look=[(0, (-0.8, 0)), (1.5, (0, 0))], talk=[(0, 1.95)], moves=[('nod', 0.8, 1.7)]),
                G(270, 1190, 0.54, 12, mood=[(0, 'worry'), (0.95, 'shock'), (1.7, 'joycry')], look=[(0, (0.8, 0)), (1.8, (0, 0))], left='heart', right=[(0, 'heart')], moves=[('shiver', 0, 1.0)], outfit='shirt', top='#93C5FD')]
    if i == 14:
        m = M(750, 1080, 0.62, -6, depth=0.3, mood=[(0, 'shock'), (0.7, 'big'), (2.15, 'smug')], left=[(0, 'fist'), (0.7, 'wave'), (2.1, 'hip')], right=[(0, 'fist'), (0.7, 'wave'), (2.15, 'present')], look=[(0, (-0.7, 0)), (2.0, (0, 0))], talk=[(2.05, 3.85)], moves=[('hop', 0.6, 2.0), ('nod', 2.3, 3.4)])
        return [m, Tota(m, side=1, size=0.95, flap=[(0.5, 2.0), (3.0, 3.9)]),
                G(290, 1190, 0.56, 6, mood=[(0, 'big'), (0.8, 'joycry'), (1.9, 'big'), (3.0, 'deadpan')], left=[(0, 'fist'), (2.4, 'rest')], right=[(0, 'offer'), (2.4, 'rest')], look=[(0, (0, 0)), (2.3, (0.8, 0)), (3.2, (0, 0))], talk=[(0, 2.0)], moves=[('hop', 0.05, 1.9)], outfit='shirt', top='#93C5FD')]
    if i == 15:
        m = M(400, 1130, 0.62, 4, mood=[(0, 'wow'), (1.05, 'shock'), (2.0, 'worry'), (3.4, 'plead')], left='rest', right='phone', phone=1, gear=('blanket',), look=[(0, (0.1, -0.7)), (1.05, (0.9, 0.1)), (2.3, (0, 0)), (3.3, (0.8, 0))], talk=[(1.9, 3.35)], moves=[('hop', 1.05, 1.3), ('shake', 2.0, 3.1)])
        return [m, Tota(px=150, py=1330, size=0.8, look=20, tilt=[(2.0, 3.8, 24)]), P(870, 1080, 0.5, -12, depth=1.2, mood='deadpan', look=[(0, (-0.8, 0)), (3.4, (0, 0))], talk=[(0, 1.8)])]
    m = M(560, 1155, 0.56, 0, depth=0.5, mood=[(0, 'big'), (3.6, 'shock')], left='wave', right=[(0, 'hip')], look=[(0, (0, 0)), (3.4, (-0.9, 0.2))], moves=[('hop', 0.1, 1.0)])
    return [m, Tota(m, size=1.05, talk=[(3.4, 5.2)], flap=[(3.35, 4.3)]), G(215, 1235, 0.46, 8, mood='big', left='rest', right=[(0, 'fist'), (1.9, 'point')], talk=[(0, 3.25)], look=[(0, (0, 0)), (3.7, (0.7, 0.3))], moves=[('hop', 0.05, 0.8), ('hop', 2.2, 3.0)], outfit='shirt', top='#93C5FD'),
            P(895, 1215, 0.46, -8, mood=[(0, 'calm'), (3.5, 'deadpan')], look=[(0, (0.1, -0.6)), (1.0, (0, 0)), (3.7, (-0.7, 0.2))])]


# Things standing in the picture with the people
PROPS = {
    ('jhooth', 4): laptop, ('sharma', 0): dinner, ('scooter', 2): laptop,
    ('scooter', 0): lambda: scooter(785, 1385, 0.86, 26, depth=-0.3),
    ('tota', 1): lambda: perch(540, 1415), ('tota', 15): lambda: (perch(150, 1335, 0.9), area((-0.5, -4, -1.4), (-0.5, 0, -0.3), 1.2, 70, '#A9CEFF')),
    ('scooter', 14): lambda: scooter(785, 1385, 0.86, 26, garland=True, depth=-0.3),
}


def cast_of(reel, i):
    return dict(tota=mama_ka_tota, scooter=papa_scooter, sharma=sharma, jhooth=jhooth, dost=dost)[reel](i)


NIGHT = {('jhooth', 2), ('sharma', 5), ('scooter', 2), ('scooter', 7), ('tota', 15)}


def lights(reel, i):
    if (reel, i) in NIGHT:
        studio('#FFC58A', '#5F7DFF', '#7F9BFF', '#4456A8', 0.95, 0.95)
    elif (reel, i) in {('jhooth', 12), ('dost', 9), ('sharma', 14), ('scooter', 17), ('tota', 14), ('tota', 16)}:
        studio('#FFE6CC', '#C3CCFF', '#FF9A62', '#8C8AE0', 0.9, 1.2)
    elif reel == 'scooter' and i in (3, 4, 5, 6):  # the fight: harder, warmer light from one side
        studio('#FFD0A0', '#8FA2FF', '#FF9A5A', '#7C7FB8', 0.42, 1.0)
    else:
        studio('#FFE8CE', '#C4D2FF', '#FFD0A0', '#A0ADE0', 0.65, 1.0)


def main():
    a = sys.argv[1:]
    opt = lambda k, d: a[a.index(k) + 1] if k in a else d
    size, part = int(opt('--size', 600)), [int(q) for q in opt('--part', '0/1').split('/')]
    times = [float(q) for q in opt('--at', '').split(',') if q]
    info, out, reel = json.load(open(a[0])), a[1], a[2]
    only = [int(q) for q in a[3:] if q.isdigit() and a[a.index(q) - 1] != '--size']
    op, wide, rnd, e = voice(reel)
    at = 0
    for i, b in enumerate(info[reel]):
        if not only or i in only:
            say = b['say']

            def src(l, say=say):
                for s0, d, q in say:
                    if q <= l < q + d:
                        return s0 + l - q
                return -1

            clear()
            cast = cast_of(reel, i)
            for c in cast:
                c.build()
            lights(reel, i)
            PROPS.get((reel, i), lambda: 0)()
            camera((0, -17, 0), (0, 0, 0), 85)
            engine(size, round(size * 16 / 9), 8)
            sc = bpy.context.scene
            sc.cycles.use_adaptive_sampling = False
            sc.render.use_border, sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y = True, 0, 1, 0, 0.74 if reel == 'tota' else 0.62
            os.makedirs(f'{out}/{reel}/{i}', exist_ok=True)
            fr = [round(q * FPS) for q in times] or range(part[0], math.ceil(b['d'] * FPS), part[1])
            for n in fr:
                f = f'{out}/{reel}/{i}/{n:04d}.png'
                if os.path.exists(f) and not times:
                    continue
                for c in cast:
                    c.draw(n / FPS, dict(op=op, wide=wide, rnd=rnd, e=e, src=src), at)
                shoot(f)
            print('DONE', reel, i, flush=True)
        at += b['d']


if __name__ == '__main__':
    main()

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
    'plead': (0.15, 0.05, 0, 0, 0.7, 1.1, 0, 0.6, 0, 4), 'wow': (0.75, 0.4, 0.3, 0, 1, 0.1, 0, 0.8, 0, -5), 'sigh': (-0.4, 0.22, 0.7, 0, 0.3, 0.9, 0, -0.2, 0.9, 5),
}
ARM = {  # elbow, wrist, hand, turn of the hand (for the right side of the picture; mirrored for the left)
    'rest': ((1.34, 0.12, 0.45), (1.2, -0.24, -0.85), 'relax', (math.pi - 0.2, 0, 0.3)), 'wave': ((1.66, -0.3, 0.8), (1.42, -0.8, 1.95), 'open', (0, 0.2, 0)),
    'phone': ((1.3, -0.35, 0.3), (0.62, -1.35, 0.95), 'relax', (0.3, -0.1, math.pi)), 'point': ((1.62, -0.3, 0.85), (1.45, -0.75, 1.95), 'point', (0, -0.05, 0.3)),
    'present': ((1.5, -0.3, 0.5), (1.85, -0.9, 1.35), 'open', (0.15, 0.55, 0)), 'shrug': ((1.5, -0.1, 0.45), (2.0, -0.7, 1.05), 'open', (0.35, 1.0, 0)),
    'chin': ((1.2, -0.55, 0.25), (0.42, -1.15, 1.55), 'fist', (0.1, -0.3, 0.2)), 'hip': ((1.85, 0.15, 0.55), (1.08, -0.35, -0.4), 'fist', (2.4, 0.6, 0)),
    'fist': ((1.6, -0.3, 0.7), (1.5, -0.75, 1.85), 'fist', (0, 0, 0.2)), 'head': ((1.95, -0.25, 1.6), (1.42, -0.35, 2.75), 'open', (0, -0.5, 0)), 'type': ((1.35, -0.25, 0.3), (0.62, -1.3, 0.45), 'relax', (-1.3, 0, 0)),
    'heart': ((1.25, -0.45, 0.35), (0.35, -1.15, 1.15), 'open', (0.1, -0.7, 0)), 'stop': ((1.45, -0.6, 0.6), (1.15, -1.4, 1.6), 'open', (-0.15, 0.1, 0)),
}


def track(keys, l, dur=0.26, over=1.5):
    """keys: [(time, name)]. Gives (from, to, how far) with a little overshoot."""
    i = max(k for k, (t, _) in enumerate(keys) if k == 0 or t <= l)
    if i == 0:
        return keys[0][1], keys[0][1], 1.0
    u = min(1, (l - keys[i][0]) / dur)
    return keys[i - 1][1], keys[i][1], 1 + (over + 1) * (u - 1) ** 3 + over * (u - 1) ** 2


class Actor:
    def __init__(self, who, px, py, size=0.62, turn=0, depth=0.0, mood='smile', left='rest', right='rest', look=(0, 0), talk=(), seed=0, phone=None, moves=()):
        self.who, self.size, self.turn, self.seed, self.talk, self.moves = who, size, turn, seed, talk, moves
        keyed = lambda v: v if isinstance(v, list) else [(0, v)]
        self.mood, self.arms, self.look = keyed(mood), {-1: keyed(left), 1: keyed(right)}, keyed(look)
        self.x, self.z, self.depth, self.phone = (px - 540) / K * (1 + depth / 17), (960 - py) / K * (1 + depth / 17), depth, phone

    def build(self):
        self.t = make(self.who)
        self.t.root.scale = (self.size,) * 3
        if self.phone:
            h = self.t.arms[self.phone][3]
            box('phone', (0.5, 0.07, 0.95), mat('phone', '#14122B', 0.25, coat=0.8), h, (0, -0.17, 0.42), 0.06)
            box('glow', (0.44, 0.02, 0.86), mat('glow', '#9CC8FF', 0.3, emit=3), h, (0, -0.21, 0.42), 0.04)
            blob('lens', (0.13, -0.125, 0.75), (0.05, 0.02, 0.05), mat('lens', '#5B6BFF', 0.2), h, nu=16, nv=10)

    def draw(self, l, v, at):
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


def cast_of(reel, i):
    A = Actor
    if reel == 'sharma':
        return sharma(i)
    if reel == 'jhooth':
        hr = lambda **k: [A('hr4', 330, 985, 0.54, 6, 2.2, seed=1, **k.get('b', {})), A('hr5', 760, 985, 0.54, -6, 2.2, seed=2, **k.get('c', {})),
                          A('hr1', 175, 1150, 0.56, 10, seed=3, **k.get('d', {})), A('hr2', 545, 1130, 0.58, 0, -0.5, seed=4, **k.get('e', {})), A('hr3', 910, 1150, 0.56, -10, seed=5, **k.get('f', {}))]
        me = lambda **k: [A('aman', 540, 1160, 0.6, seed=6, **k)]
        if i == 0:
            s = [(0, 'smile'), (1.45, 'smug')]
            L, R = [(0, (0, 0)), (1.5, (0.9, 0))], [(0, (0, 0)), (1.5, (-0.9, 0))]
            return hr(b=dict(mood=s, look=L), c=dict(mood=s, look=R), d=dict(mood=s, look=L, right='rest'), e=dict(mood=s, left='rest', right=[(0, 'rest'), (0.2, 'rest')], moves=[('nod', 1.5, 2.3)]), f=dict(mood=s, look=R))
        if i == 1:
            k = dict(mood='big', talk=[(0, 1.9)])
            return hr(b=k, c=k, d=dict(left=[(0, 'rest'), (0.05, 'wave')], moves=[('nod', 0.1, 1.2)], **k), e=dict(moves=[('nod', 0.2, 1.3)], **k), f=dict(right=[(0, 'rest'), (0.12, 'wave')], **k))
        if i == 2:
            return [A('aman', 540, 1140, 0.6, seed=6, mood=[(0, 'bold'), (1.35, 'worry'), (1.75, 'deadpan')], left='type', right='type', look=[(0, (0, -0.55)), (1.35, (0, 0.7)), (1.8, (0, 0))], talk=[(0, 3)], moves=[('nod', 0, 1.2)])]
        if i == 3:
            return me(mood=[(0, 'worry'), (1.35, 'sigh'), (2.05, 'sad'), (3.0, 'deadpan')], right='phone', phone=1, look=[(0, (0.1, -0.75)), (1.95, (0, 0.05)), (2.9, (0.5, 0)), (3.4, (0, 0))], talk=[(0, 1.3), (1.9, 3)], moves=[('sigh', 1.3, 2.3)])
        if i == 4:
            return [A('mummy', 290, 1130, 0.62, 16, seed=7, mood=[(0, 'calm'), (1.85, 'big'), (3.65, 'smug')], right=[(0, 'hip'), (1.8, 'present')], left='hip', look=[(0, (0.7, 0)), (3.2, (0.9, 0))], talk=[(1.85, 3.8)]),
                    A('aman', 800, 1165, 0.58, -10, seed=6, mood=[(0, 'deadpan'), (2.15, 'shock'), (3.3, 'worry')], look=[(0, (0, 0)), (1.5, (-0.9, 0.05)), (3.0, (0.3, 0.6)), (3.5, (0, 0))], left='rest', right=[(0, 'phone'), (2.15, 'head')], talk=[(0, 1.75)], moves=[('shiver', 2.15, 2.9)])]
        if i == 5:
            return me(mood=[(0, 'bold'), (2.15, 'big')], left='hip', right=[(0, 'rest'), (0.35, 'stop'), (1.75, 'point')], talk=[(0, 3)], moves=[('shake', 0.75, 1.55), ('hop', 2.2, 2.55)])
        if i == 6:
            return me(mood=[(0, 'smile'), (1.6, 'calm'), (2.35, 'wow'), (3.2, 'big')], left=[(0, 'rest'), (3.15, 'fist')], right='phone', phone=1, look=[(0, (0.1, -0.5)), (0.9, (0, 0)), (1.75, (0, 0.85)), (3.3, (0, 0.1))], talk=[(0, 3.4)], moves=[('hop', 3.2, 3.55)])
        if i == 7:
            return me(mood=[(0, 'calm'), (0.6, 'worry'), (1.4, 'smile'), (2.7, 'big')], left=[(0, 'chin'), (1.35, 'hip')], right=[(0, 'rest'), (1.4, 'point'), (2.65, 'fist')], look=[(0, (0, 0.7)), (1.45, (0, 0)), (2.5, (0, 0.6)), (2.95, (0, 0))], talk=[(0, 2.7)], moves=[('hop', 2.7, 3.05)])
        if i == 8:
            return me(mood=[(0, 'smile'), (1.4, 'smug'), (2.8, 'big')], left=[(0, 'present'), (1.3, 'hip')], right=[(0, 'hip'), (1.3, 'point'), (2.75, 'fist')], look=[(0, (0, 0.6)), (0.5, (0, 0)), (1.7, (0, 0.75)), (2.8, (0, 0))], talk=[(0, 2.2)], moves=[('nod', 2.8, 3.3)])
        if i == 9:
            return me(mood=[(0, 'calm'), (1.2, 'smile'), (2.5, 'big')], left=[(0, 'chin'), (1.15, 'present')], right=[(0, 'hip'), (1.15, 'present')], look=[(0, (0.3, 0.7)), (1.0, (0, 0)), (1.8, (0, 0.6)), (2.6, (0, 0))], talk=[(0, 2.2)])
        if i == 10:
            hs = [(0, 'big'), (1.7, 'shock')]
            return [A('hr4', 190, 1020, 0.5, 14, 1.6, seed=1, mood=hs, look=(0.5, -0.1), left=[(0, 'wave'), (1.7, 'head')]), A('hr1', 890, 1020, 0.5, -14, 1.6, seed=2, mood=hs, look=(-0.5, -0.1), right=[(0, 'wave'), (1.7, 'head')]),
                    A('aman', 540, 1165, 0.62, seed=6, mood=[(0, 'smug'), (1.3, 'bold'), (2.2, 'big')], left='hip', right=[(0, 'rest'), (0.15, 'present'), (1.55, 'stop'), (2.25, 'fist')], talk=[(0, 2.4)], moves=[('shake', 1.6, 2.2), ('hop', 2.3, 2.7)])]
        return [A('aman', 285, 1185, 0.56, 10, seed=6, mood='big', left='wave', right=[(0, 'rest'), (2.1, 'point')], talk=[(0, 3.3)], look=[(0, (0, 0)), (3.4, (0.6, 0))]),
                A('mummy', 800, 1185, 0.56, -10, seed=7, mood=[(0, 'smile'), (3.2, 'big')], right='wave', left='hip', look=[(0, (-0.5, 0)), (1.2, (0, 0))])]
    R = lambda **k: A('rohan', 270, 1150, 0.55, 6, seed=1, **k)
    P = lambda **k: A('priya', 812, 1150, 0.55, -6, seed=5, **k)
    if i == 0:
        return [R(mood=[(0, 'smile'), (1.15, 'big')], left=[(0, 'rest'), (1.1, 'wave')], look=[(0, (0.8, 0)), (0.7, (0, 0))]), P(mood=[(0, 'smile'), (2.15, 'big')], right=[(0, 'rest'), (2.1, 'wave')], look=[(0, (-0.8, 0)), (0.7, (0, 0))])]
    if i == 1:
        return [R(mood=[(0, 'calm'), (0.6, 'worry')], left=[(0, 'rest'), (0.55, 'shrug')], look=[(0, (0, 0)), (1.4, (0.9, 0))]), P(mood=[(0, 'calm'), (1.35, 'smug')], right=[(0, 'rest'), (1.3, 'hip')], look=[(0, (0, 0)), (0.6, (-0.8, 0)), (1.4, (0, 0))], moves=[('nod', 1.4, 2.0)])]
    if i == 2:
        return [R(mood=[(0, 'bold'), (1.9, 'worry'), (3.2, 'sad')], right='phone', phone=1, look=[(0, (0.1, -0.7)), (2.0, (0, 0)), (3.3, (0.9, 0))], moves=[('shiver', 0.3, 1.8)]), P(mood=[(0, 'calm'), (2.6, 'smile'), (3.6, 'big')], left=[(0, 'rest'), (2.55, 'chin'), (3.55, 'hip')], right=[(0, 'hip'), (3.55, 'point')], look=[(0, (-0.7, 0)), (2.5, (0, 0.75)), (3.7, (0, 0))])]
    if i == 3:
        return [R(mood=[(0, 'calm'), (0.4, 'worry'), (1.55, 'deadpan'), (3.4, 'calm')], left=[(0, 'chin'), (2.0, 'shrug'), (3.3, 'rest')], look=[(0, (0, 0.6)), (1.4, (0, 0)), (2.3, (-0.8, 0.4)), (3.3, (0.9, 0))], talk=[(1.6, 3.05)], moves=[('sigh', 1.55, 2.3)]), P(mood=[(0, 'calm'), (2.0, 'deadpan'), (3.05, 'smile'), (4.6, 'big')], right=[(0, 'hip'), (3.05, 'point'), (4.6, 'fist')], look=[(0, (0, 0)), (1.8, (-0.9, 0)), (3.05, (0, 0))], moves=[('hop', 4.6, 4.95)])]
    if i == 4:
        return [R(mood=[(0, 'calm'), (1.4, 'smug'), (3.6, 'worry')], left=[(0, 'present'), (1.35, 'shrug'), (2.6, 'rest')], look=[(0, (0, 0.6)), (0.7, (0, 0)), (3.4, (0.9, 0.3))], moves=[('nod', 1.4, 2.1)]), P(mood=[(0, 'calm'), (2.65, 'smile'), (4.1, 'big')], right=[(0, 'rest'), (2.65, 'present'), (4.0, 'fist')], left=[(0, 'hip')], look=[(0, (-0.8, 0)), (2.65, (0, 0.6)), (3.3, (0, 0))])]
    if i == 5:
        return [R(mood=[(0, 'calm'), (0.95, 'worry'), (2.4, 'plead'), (4.35, 'shock')], left=[(0, 'rest'), (1.1, 'head'), (2.5, 'shrug'), (4.4, 'rest')], look=[(0, (0, 0)), (1.2, (-0.7, 0.6)), (2.0, (0.4, 0.5)), (2.8, (0, 0)), (3.7, (-0.6, 0.6)), (4.5, (0.9, 0))], talk=[(1.2, 4.35)], moves=[('shiver', 1.0, 4.3)]), P(mood=[(0, 'calm'), (2.2, 'worry'), (4.4, 'smile'), (5.4, 'big')], right=[(0, 'rest'), (4.4, 'present'), (5.4, 'fist')], left='hip', look=[(0, (0, 0)), (1.6, (-0.9, 0)), (4.35, (0, 0))])]
    if i == 6:
        return [R(mood=[(0, 'plead'), (2.5, 'wow')], left='heart', right='heart', look=[(0, (0.9, 0.05))], talk=[(0, 2.1)], moves=[('shiver', 0.3, 1.8)]), P(mood=[(0, 'calm'), (2.15, 'smug')], right=[(0, 'hip'), (2.1, 'point')], look=[(0, (-0.8, 0)), (2.7, (0, 0.2))], talk=[(2.15, 3.6)])]
    return [R(mood='big', left='wave', look=[(0, (0, 0)), (3.6, (0.7, 0))]), P(mood='big', right='wave', left='hip', look=[(0, (0, 0)), (3.6, (-0.7, 0))])]


NIGHT = {('jhooth', 3), ('sharma', 5)}


def lights(reel, i):
    if (reel, i) in NIGHT:
        studio('#FFC58A', '#5F7DFF', '#7F9BFF', '#4456A8', 0.95, 0.95)
    elif (reel, i) in {('jhooth', 11), ('dost', 7), ('sharma', 14)}:
        studio('#FFE6CC', '#C3CCFF', '#FF9A62', '#8C8AE0', 0.9, 1.2)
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
            if (reel, i) == ('jhooth', 2):
                laptop()
            if (reel, i) == ('sharma', 0):
                dinner()
            camera((0, -17, 0), (0, 0, 0), 85)
            engine(size, round(size * 16 / 9), 8)
            sc = bpy.context.scene
            sc.cycles.use_adaptive_sampling = False
            sc.render.use_border, sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y = True, 0, 1, 0, 0.62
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

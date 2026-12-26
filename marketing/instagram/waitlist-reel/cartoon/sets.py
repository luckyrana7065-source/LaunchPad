"""The rooms behind the characters. Each is lit and blurred like a film set, and rendered once."""
import math
import numpy as np
from rig import *


def M(name, col, rough=0.6, **k):
    return mat(name, col, rough, **k)


def room(wall, floor, y=6.0, w=9.0):
    box('wall', (30, 0.2, 24), M('wall', wall, 0.9, bump=('noise', 6, 0.05)), None, (0, y, 0), 0)
    box('floor', (30, 30, 0.2), M('floor', floor, 0.5), None, (0, y - 14, -7.2), 0)
    box('skirt', (30, 0.15, 0.5), M('skirt', '#F1F5F9', 0.5), None, (0, y - 0.15, -6.85), 0.03)


def plant(x, y, z, s=1.0, seed=0, pot='#EA580C'):
    g = np.random.default_rng(seed)
    p = empty('plant', None, (x, y, z))
    p.scale = (s,) * 3
    loft('pot', [(0, 0.42, 0.42, 0), (0.5, 0.55, 0.55, 0), (0.9, 0.62, 0.62, 0), (0.95, 0.66, 0.66, 0)], M('pot', pot, 0.4), p, squash=2, n=12)
    lm = M('leaf', '#2F8F4E', 0.4, sheen=0.2)
    for i in range(16):
        a, h, r = i * 2.4, 1.2 + 1.6 * g.random(), 0.5 + 0.9 * g.random()
        e = np.array([math.cos(a) * r, math.sin(a) * r * 0.7, 0.9 + h])
        tube('leaf', [(0, 0, 0.8), e * np.array([0.4, 0.4, 0.8]), e, e + np.array([math.cos(a) * 0.5, math.sin(a) * 0.3, -0.25])], [0.02, 0.05, 0.24, 0.01], lm, p, flat=0.25, up=(0, 0, 1))


def shelf(x, y, z, w=3.0, seed=1, wood='#B7793F'):
    g = np.random.default_rng(seed)
    box('shelf', (w, 0.8, 0.12), M('wood', wood, 0.5, bump=('noise', 8, 0.1)), None, (x, y, z))
    c = ['#F97316', '#4338CA', '#0EA5A4', '#FACC15', '#E11D48', '#F1F5F9', '#7C3AED']
    q = -w / 2 + 0.25
    while q < w / 2 - 0.35:
        t, h = 0.13 + 0.12 * g.random(), 0.7 + 0.5 * g.random()
        box('book', (t, 0.55, h), M('book', c[g.integers(len(c))], 0.6), None, (x + q, y - 0.05, z + 0.06 + h / 2), 0.02, (0, 0.0 if g.random() < 0.85 else 0.16, 0))
        q += t + 0.02


def frame(x, z, w, h, col, art='#FFFFFF', y=5.8, kind=0):
    box('frame', (w, 0.12, h), M('fr', col, 0.4), None, (x, y, z), 0.04)
    box('mount', (w * 0.84, 0.05, h * 0.86), M('mount', art, 0.6), None, (x, y - 0.08, z), 0.01)
    if kind:
        blob('art', (x, y - 0.12, z + 0.1 * h), (w * 0.17, 0.02, w * 0.17), M('art', ['', '#F97316', '#4338CA', '#0EA5A4'][kind], 0.6), None)
        blob('art', (x, y - 0.115, z - 0.32 * h), (w * 0.33, 0.02, h * 0.17), M('art2', '#334155', 0.6), None)


def window(x, z, w, h, sky, glow, y=5.85, bars=True):
    box('pane', (w, 0.05, h), M('sky', sky, 0.5, emit=glow), None, (x, y, z), 0)
    m = M('wframe', '#F8FAFC', 0.4)
    for a, b, c, d in ((w + 0.3, 0.18, 0, h / 2), (w + 0.3, 0.18, 0, -h / 2), (0.18, h, w / 2, 0), (0.18, h, -w / 2, 0)) + (((0.1, h, 0, 0), (w, 0.1, 0, 0)) if bars else ()):
        box('bar', (a, 0.2, b), m, None, (x + c, y - 0.05, z + d), 0.02)


def lamp(x, y, z, col='#FFB454', power=120, shade='#F6C453', drop=0):
    if drop:
        tube('wire', [(x, y, z + drop), (x, y, z)], 0.02, M('wire', '#1E293B'), n=4)
    loft('shade', [(-0.5, 0.75, 0.75, 0), (0.0, 0.5, 0.5, 0), (0.45, 0.22, 0.22, 0)], M('shade', shade, 0.6, emit=0.6), empty('l', None, (x, y, z)), squash=2, n=10)
    blob('bulb', (x, y, z - 0.45), (0.26,) * 3, M('bulb', col, 0.5, emit=18), None)
    l = bpy.data.lights.new('p', 'POINT')
    l.energy, l.color, l.shadow_soft_size = power, rgb(col)[:3], 0.4
    o = bpy.data.objects.new('p', l)
    o.location = (x, y - 0.6, z - 0.7)
    bpy.context.scene.collection.objects.link(o)


def monitor(x, y, z, col, s=1.0):
    box('mon', (2.0 * s, 0.12, 1.2 * s), M('case', '#1E293B', 0.4), None, (x, y, z), 0.06)
    box('scr', (1.85 * s, 0.03, 1.05 * s), M('scr', col, 0.3, emit=1.6), None, (x, y - 0.07, z), 0.02)
    box('stand', (0.15, 0.1, 0.7), M('case2', '#334155', 0.4), None, (x, y, z - 0.9 * s), 0.03)


def desk(x, y, z, w=4.5, col='#C98A4B'):
    box('desk', (w, 1.8, 0.15), M('desk', col, 0.45, bump=('noise', 8, 0.1)), None, (x, y, z), 0.05)
    for s in (-1, 1):
        box('leg', (0.14, 1.5, 4.5), M('leg', '#E2E8F0', 0.4), None, (x + s * (w / 2 - 0.2), y, z - 2.3), 0.03)


def office():
    room('#5B5BD6', '#C9B79C')
    window(-3.6, 1.6, 4.2, 7.0, '#BFE3FF', 1.3)
    for i, (x, h, c) in enumerate(((-5.2, 2.6, '#7FA6D9'), (-4.3, 3.8, '#93B7E3'), (-3.2, 2.2, '#6E97CC'), (-2.3, 3.2, '#88AEDD'))):
        box('city', (0.8, 0.05, h), M('city', c, 0.7, emit=0.5), None, (x, 5.8, -1.9 + h / 2), 0)
    shelf(3.4, 5.2, 2.2, 3.6, 3)
    shelf(3.4, 5.2, 0.2, 3.6, 5)
    frame(3.4, 5.0, 2.2, 1.6, '#1E1B4B', '#FFEDD5', kind=1)
    desk(-3.2, 4, -2.4)
    monitor(-3.8, 4, -1.2, '#7DD3FC')
    monitor(-1.6, 4.2, -1.2, '#FDBA74')
    desk(3.4, 4, -2.4)
    monitor(3.6, 4, -1.2, '#A5B4FC')
    plant(1.0, 4.8, -4.2, 1.7, 2)
    for x in (-3, 0.2, 3.2):
        lamp(x, 2.5, 5.0, '#FFD9A0', 160, '#FF7A45', 6)
    studio('#FFF1DC', '#C7D2FE', '#FFD7A8', '#A9B4E8', 0.8)


def bedroom(night=False, messy=False, wall='#3E63B8'):
    room('#2C3E78' if night else wall, '#B98B5E')
    window(-2.9, 2.4, 3.6, 4.6, '#16255C' if night else '#CFEAFF', 0.7 if night else 2.0)
    if night:
        blob('moon', (-2.2, 5.7, 3.7), (0.5, 0.05, 0.5), M('moon', '#FFF7D6', 0.5, emit=7), None)
        g = np.random.default_rng(4)
        for _ in range(14):
            blob('star', (-2.9 + g.uniform(-1.6, 1.6), 5.75, 2.4 + g.uniform(-1.6, 2.1)), (0.035,) * 3, M('star', '#FFFFFF', 0.5, emit=8), None, nu=8, nv=6)
    for s in (-1, 1):  # curtains
        for k in range(5):
            tube('curtain', [(-2.9 + s * (2.0 + 0.2 * k), 5.4 - 0.12 * (k % 2), 5.2), (-2.9 + s * (2.0 + 0.2 * k), 5.4 - 0.12 * (k % 2), -1.2)], 0.17, M('cur', '#5464A8' if night else '#F59E5B', 0.8), n=4)
    frame(2.2, 3.6, 1.9, 2.5, '#111827', '#FDE68A', kind=1)
    frame(4.2, 3.0, 1.5, 2.0, '#F8FAFC', '#C7D2FE', kind=2)
    shelf(3.0, 5.2, 0.9, 3.4, 9)
    desk(2.8, 4.2, -2.2, 5)
    lamp(4.1, 3.8, -0.2, '#FFB454', 420 if night else 130)
    monitor(1.9, 4.1, -1.0, '#60A5FA' if night else '#93C5FD', 0.9)
    box('bed', (5, 4, 1.2), M('bed', '#8FA3E8' if not night else '#4A5CA8', 0.85, sheen=0.4), None, (-4.4, 3.4, -4.6), 0.4)
    blob('pillow', (-3.6, 3.2, -3.7), (1.3, 0.8, 0.5), M('pil', '#F8FAFC', 0.9, sheen=0.4), None)
    if messy:
        g = np.random.default_rng(6)
        for i in range(12):
            blob('cloth', (g.uniform(-4.5, 4.5), 3.2 + g.random(), -3.6 + g.uniform(-0.6, 0.6)), (0.8, 0.5, 0.32), M('cl', ['#E11D48', '#0EA5A4', '#F97316', '#64748B', '#FACC15'][i % 5], 0.9), None, (0, g.uniform(-0.6, 0.6), 0))
        for i in range(9):
            box('sheet', (0.7, 0.03, 0.9), M('sheet', '#F8FAFC', 0.8), None, (g.uniform(0.6, 4.5), 5.7, g.uniform(4.2, 6.5)), 0.01, (0, g.uniform(-0.5, 0.5), 0))
    else:
        plant(0.0, 5.0, -4.6, 1.5, 4, '#F97316')
    if night:
        studio('#FFC98F', '#6E8BFF', '#8FA8FF', '#33458F', 0.55, 0.6)
    else:
        studio('#FFE9CC', '#C7D7FF', '#FFD3A0', '#A6B8E8', 0.8)


def living():
    room('#17808A', '#A9744A')
    box('sofa', (7.4, 2, 2.0), M('sofa', '#F0A03C', 0.85, sheen=0.5, bump=('noise', 30, 0.15)), None, (0.4, 4.2, -2.6), 0.5)
    box('sofab', (7.4, 0.9, 3.2), M('sofab', '#E58F28', 0.85, sheen=0.5, bump=('noise', 30, 0.15)), None, (0.4, 5.0, -1.2), 0.42)
    for x, c, r in ((-2.2, '#E11D48', 0.2), (0.4, '#F8FAFC', -0.15), (2.8, '#4338CA', 0.15)):
        box('cush', (1.5, 0.5, 1.5), M('cush', c, 0.9, sheen=0.4), None, (x, 3.6, -0.7), 0.3, (0.2, r, 0))
    frame(-3.4, 3.4, 1.7, 2.2, '#8A5A2B', '#FEF3C7', kind=1)
    frame(-1.4, 4.2, 1.4, 1.4, '#8A5A2B', '#DBEAFE', kind=2)
    frame(0.4, 3.2, 1.6, 2.1, '#8A5A2B', '#FFE4E6', kind=3)
    blob('clock', (2.7, 5.7, 4.2), (0.95, 0.12, 0.95), M('ck', '#F8FAFC', 0.4), None)
    blob('clock', (2.7, 5.74, 4.2), (1.08, 0.12, 1.08), M('ckr', '#7C2D12', 0.4), None)
    for a, l in ((0.5, 0.6), (2.3, 0.45)):
        tube('hand', [(2.7, 5.5, 4.2), (2.7 + math.sin(a) * l, 5.5, 4.2 + math.cos(a) * l)], 0.05, M('h', '#1E293B'), n=3)
    plant(4.4, 4.6, -4.4, 2.0, 8, '#B45309')
    lamp(-4.6, 4.2, 1.4, '#FFC476', 380, '#FCD9A0')
    studio('#FFE2BC', '#BFE6FF', '#FFCB92', '#8FC4CC', 0.7)


def tidy():
    room('#7C5CE0', '#D9B98C')
    window(2.9, 2.4, 3.4, 4.8, '#FFF0C9', 2.4)
    shelf(-2.4, 5.2, 3.6, 3.6, 12)
    shelf(-2.4, 5.2, 1.5, 3.6, 15)
    box('board', (3.0, 0.12, 2.1), M('cork', '#D7A66A', 0.9, bump=('noise', 30, 0.3)), None, (-2.4, 5.7, -0.5), 0.05)
    for i, (x, z, c) in enumerate(((-3.3, -0.2, '#FACC15'), (-2.4, -0.1, '#7DD3FC'), (-1.5, -0.3, '#FDA4AF'), (-2.9, -1.0, '#86EFAC'), (-1.8, -1.0, '#FDBA74'))):
        box('note', (0.6, 0.03, 0.6), M('note', c, 0.8), None, (x, 5.6, z), 0.01, (0, 0.1 * (-1) ** i, 0))
    desk(0, 4, -2.6, 8, '#F1E3CE')
    monitor(-0.4, 4.1, -1.4, '#A7F3D0', 0.9)
    plant(2.6, 4.0, -2.5, 1.0, 21, '#FF7A45')
    lamp(-3.4, 3.9, -0.9, '#FFD9A0', 90, '#FACC15')
    studio('#FFF0D2', '#D9CCFF', '#FFDDA6', '#C3B3F5', 0.85)


def dining():
    room('#B4532A', '#8A5A34')
    window(3.3, 2.6, 2.8, 3.8, '#1C2A63', 0.6)
    shelf(-2.6, 5.2, 3.2, 3.8, 31, '#8A5A2B')
    box('counter', (9, 1.6, 0.2), M('counter', '#F1E3CE', 0.35), None, (0, 5.0, -1.6), 0.04)
    box('cab', (9, 1.4, 4.6), M('cab', '#0F766E', 0.6), None, (0, 5.1, -4.0), 0.05)
    for x, r, h, c in ((-3.4, 0.45, 0.9, '#CBD5E1'), (-2.3, 0.35, 1.2, '#F59E0B'), (-1.4, 0.4, 0.7, '#CBD5E1'), (2.4, 0.5, 0.8, '#E2E8F0'), (3.6, 0.35, 1.1, '#E11D48')):
        blob('pot', (x, 4.7, -1.5 + h / 2), (r, r, h / 2), M('steel', c, 0.25, metal=0.7 if c in ('#CBD5E1', '#E2E8F0') else 0), None)
    frame(0.4, 3.6, 1.7, 2.1, '#8A5A2B', '#FEF3C7', kind=1)
    lamp(-0.6, 2.6, 5.2, '#FFC476', 520, '#F6C453', 6)
    studio('#FFD9A8', '#AFC0FF', '#FFB878', '#B98A72', 0.65)


def door():
    room('#17808A', '#A9744A')
    box('hall', (4.6, 0.1, 13), M('hall', '#FFE7B8', 0.7, emit=0.9), None, (0, 5.7, -0.8), 0)
    for s in (-1, 1):
        box('jamb', (0.4, 0.6, 13), M('jamb', '#7C4A2D', 0.5), None, (s * 2.45, 5.4, -0.8), 0.05)
    box('head', (5.3, 0.6, 0.45), M('jamb2', '#7C4A2D', 0.5), None, (0, 5.4, 5.6), 0.05)
    box('leaf', (0.25, 3.4, 12.6), M('leafd', '#9A5B33', 0.5, bump=('noise', 8, 0.1)), None, (2.5, 3.6, -0.9), 0.05, (0, 0, 0.25))
    blob('toran', (0, 5.0, 5.2), (0.01, 0.01, 0.01), M('t', '#F97316'), None, nu=8, nv=6)
    for k in range(15):  # marigolds over the door
        x = -2.3 + 4.6 * k / 14
        blob('gold', (x, 5.0, 5.1 - 0.5 * math.sin(math.pi * ((k * 3 / 14) % 1))), (0.24,) * 3, M('mg', '#F97316' if k % 2 else '#FACC15', 0.8, bump=('noise', 9, 0.8)), None, nu=16, nv=10)
    plant(-3.6, 4.6, -4.4, 1.9, 8, '#B45309')
    studio('#FFE2BC', '#BFE6FF', '#FFDFA8', '#8FC4CC', 0.7)


def stage():
    room('#241E78', '#2B2491')
    g = np.random.default_rng(12)
    c = ['#FF7A45', '#FACC15', '#7C83F7', '#34D399', '#F472B6', '#FFFFFF']
    for i in range(70):
        r = g.uniform(0.08, 0.42)
        blob('orb', (g.uniform(-5, 5), g.uniform(3, 5.5), g.uniform(-6, 6.5)), (r,) * 3, M('orb', c[i % 6], 0.4, emit=g.uniform(0.6, 3.5)), None, nu=20, nv=14)
    studio('#FFE0C0', '#A5B4FC', '#FF9A62', '#5A55C8', 0.7)


def tree(x, y, z, s=1.0, seed=3, col='#3E9B52'):
    g = np.random.default_rng(seed)
    tube('trunk', [(x, y, z - 4), (x + 0.1, y, z - 1), (x, y, z + 0.4)], [0.3 * s, 0.2 * s], M('trunk', '#7C4A2D', 0.8), n=8)
    lm = M('crown', col, 0.8, bump=('noise', 5, 0.9))
    for _ in range(9):
        blob('crown', (x + g.uniform(-0.9, 0.9) * s, y + g.uniform(-0.3, 0.3), z + g.uniform(0.2, 1.8) * s), (g.uniform(0.6, 1.0) * s,) * 3, lm, None, nu=20, nv=14)


def gali():  # the lane outside home, in the morning
    box('sky', (30, 0.1, 20), M('sky', '#A9DCFF', 0.6, emit=1.1), None, (0, 9, 4), 0)
    box('road', (30, 30, 0.2), M('road', '#B9A58A', 0.8, bump=('noise', 20, 0.2)), None, (0, -8, -7.2), 0)
    for x, w, h, c in ((-4.4, 3.2, 15.5, '#E98A5B'), (4.6, 3.0, 14.2, '#7FB7A8')):
        box('nb', (w, 1, h), M('nb', c, 0.9, bump=('noise', 6, 0.1)), None, (x, 6.8, -7 + h / 2 - 1), 0.04)
    box('house', (6.2, 0.6, 10.4), M('house', '#F6CF7A', 0.9, bump=('noise', 6, 0.12)), None, (0.1, 6.2, -2.0), 0.05)
    box('ledge', (6.6, 1.0, 0.28), M('ledge', '#FFF3DC', 0.6), None, (0.1, 5.9, 3.25), 0.05)
    for k in range(9):
        box('rail', (0.12, 0.12, 0.9), M('rail', '#FFF3DC', 0.6), None, (-2.8 + k * 0.72, 5.7, 3.8), 0.03)
    box('rail2', (6.4, 0.18, 0.14), M('rail2', '#FFF3DC', 0.6), None, (0.1, 5.7, 4.3), 0.03)
    box('jamb', (2.3, 0.3, 7.6), M('jamb', '#FFF3DC', 0.6), None, (-1.5, 5.85, -3.2), 0.05)
    box('gate', (1.9, 0.2, 7.2), M('gate', '#2F6FB5', 0.5, bump=('noise', 8, 0.1)), None, (-1.5, 5.7, -3.4), 0.04)
    window(1.7, 0.2, 1.7, 2.0, '#FFE9B8', 0.7, 5.85)
    box('sill', (2.2, 0.6, 0.16), M('sill', '#FFF3DC', 0.6), None, (1.7, 5.5, -0.95), 0.03)
    for x, c in ((1.2, '#E11D48'), (2.2, '#F97316')):
        plant(x, 5.4, -0.9, 0.42, int(x * 9), c)
    for k in range(17):
        x = -2.6 + 5.2 * k / 16
        blob('gold', (x, 5.5, 3.0 - 0.45 * math.sin(math.pi * ((k * 3 / 16) % 1))), (0.2,) * 3, M('mg', '#F97316' if k % 2 else '#FACC15', 0.8, bump=('noise', 9, 0.8)), None, nu=14, nv=10)
    tree(-4.0, 5.2, 3.4, 1.0, 5)
    plant(3.2, 4.6, -4.6, 1.7, 8, '#B45309')
    studio('#FFE7BE', '#BFE0FF', '#FFE0A0', '#B9CDE0', 0.95, 1.1)


def campus():
    box('sky', (30, 0.1, 20), M('sky', '#8FD0FF', 0.6, emit=1.2), None, (0, 9, 4), 0)
    box('lawn', (30, 30, 0.2), M('lawn', '#6DBB55', 0.9, bump=('noise', 30, 0.5)), None, (0, -8, -6.2), 0)
    w = M('stone', '#F8E7CB', 0.8, bump=('noise', 8, 0.08))
    box('hall', (7.4, 1, 6.4), M('hall', '#E9A06B', 0.85), None, (0, 7.2, -1.6), 0.04)
    for k in range(5):
        tube('col', [(-2.8 + 1.4 * k, 6.2, -5), (-2.8 + 1.4 * k, 6.2, 1.5)], 0.26, w, n=4, sides=20)
    box('beam', (7.6, 1.4, 0.55), w, None, (0, 6.4, 1.75), 0.04)
    obj('roof', [(-3.9, 5.9, 2.0), (3.9, 5.9, 2.0), (0, 5.9, 3.9), (-3.9, 7, 2.0), (3.9, 7, 2.0), (0, 7, 3.9)], [(0, 1, 2), (3, 5, 4), (0, 2, 5, 3), (1, 4, 5, 2), (0, 3, 4, 1)], w, smooth=False)
    blob('clock', (0, 5.8, 2.75), (0.5, 0.06, 0.5), M('ck', '#4338CA', 0.4), None)
    tree(-3.4, 5.0, 0.6, 1.15, 5)
    tree(3.5, 5.0, 0.2, 1.1, 9, '#57A94A')
    c = ['#F97316', '#FACC15', '#4338CA', '#E11D48', '#FFFFFF']
    for k in range(19):
        x = -3.6 + 7.2 * k / 18
        box('flag', (0.3, 0.03, 0.42), M('fl', c[k % 5], 0.7), None, (x, 4.6, 4.6 - 0.8 * math.sin(math.pi * k / 18)), 0.01)
    studio('#FFF0CC', '#BFE0FF', '#FFE6AE', '#B9D4E8', 1.0, 1.15)


def barish():  # a wet street at night
    box('sky', (30, 0.1, 24), M('sky', '#141B47', 0.9, emit=0.35), None, (0, 9, 2), 0)
    box('road', (30, 30, 0.2), M('road', '#1B2350', 0.12), None, (0, -8, -5.6), 0)
    g = np.random.default_rng(5)
    for x, w, h, c in ((-3.6, 2.4, 9.5, '#26306E'), (-1.4, 1.9, 7.2, '#1F2860'), (0.7, 2.1, 8.6, '#2A2F70'), (3.2, 2.6, 7.8, '#222B66')):
        box('bld', (w, 1, h), M('bld', c, 0.9), None, (x, 7.4, -5.5 + h / 2), 0.03)
        for a in np.arange(-w / 2 + 0.4, w / 2 - 0.2, 0.62):
            for b in np.arange(1.2, h - 0.4, 0.95):
                on = g.random() < 0.38
                box('win', (0.34, 0.05, 0.5), M('win', '#FFC766' if on else '#1A2150', 0.5, emit=2.6 if on else 0), None, (x + a, 6.85, -5.5 + b), 0.01)
    tube('pole', [(2.3, 4.6, -6), (2.3, 4.6, 3.3), (1.9, 4.5, 4.0), (1.2, 4.4, 4.0)], 0.09, M('pole', '#0F1433', 0.4), n=30)
    lamp(1.1, 4.3, 3.7, '#FFC46B', 700, '#2B2F55')
    box('stop', (2.4, 0.9, 0.2), M('bench', '#5B4636', 0.6), None, (-2.2, 4.4, -3.4), 0.04)
    for i in range(12):
        blob('bokeh', (g.uniform(-3.5, 3.5), 5.4, g.uniform(-5.2, -4.2)), (0.16, 0.05, 0.1), M('bk', ['#FF7A45', '#FACC15', '#7C83F7'][i % 3], 0.4, emit=3), None, nu=12, nv=8)
    studio('#FFC98F', '#6E8BFF', '#8FA8FF', '#2C3A80', 0.55, 0.55)


def jyotish():  # Mama's fortune-telling corner: drapes, marigolds and far too many lights
    room('#7A1238', '#8A5A34')
    for k in range(26):
        x = -6.2 + 0.5 * k
        tube('drape', [(x, 5.4 - 0.2 * (k % 2), 8), (x, 5.4 - 0.2 * (k % 2), -7)], 0.3, M('drape', '#A21650' if k % 4 < 2 else '#B91C5C', 0.75, sheen=0.7), n=4)
    for s in (-1, 1):
        for k in range(5):
            tube('swag', [(s * (3.3 + 0.35 * k), 4.6, 8), (s * (3.6 + 0.3 * k), 4.5, 2.5), (s * (4.4 + 0.12 * k), 4.6, -1.0), (s * (4.1 + 0.2 * k), 4.6, -7)], 0.26, M('swag', '#F59E0B', 0.7, sheen=0.7), n=20)
    a = np.linspace(0, 2 * np.pi, 60, endpoint=False)
    gold = M('gold', '#F6C230', 0.3, metal=0.7, emit=0.25)
    for r in (2.1, 1.45):  # a chart of the stars
        obj('wheel', *tube_vf(np.stack([r * np.cos(a), 4.7 + 0 * a, 2.9 + r * np.sin(a)], 1), 0.07, 10, closed=True), gold)
    for k in range(12):
        t = k * math.pi / 6
        tube('ray', [(1.45 * math.cos(t), 4.7, 2.9 + 1.45 * math.sin(t)), (2.1 * math.cos(t), 4.7, 2.9 + 2.1 * math.sin(t))], 0.05, gold, n=3)
        blob('star', (1.78 * math.cos(t + 0.26), 4.6, 2.9 + 1.78 * math.sin(t + 0.26)), (0.13,) * 3, M('st', '#FFF3B0', 0.4, emit=3), None, nu=12, nv=8)
    blob('sun', (0, 4.7, 2.9), (0.75, 0.15, 0.75), M('sun', '#FB923C', 0.4, emit=1.2), None)
    for row, z in ((0, 6.2), (1, 5.4)):
        for k in range(27):
            u = k / 26
            blob('bulb', (-4.6 + 9.2 * u, 3.9, z - 0.7 * math.sin(math.pi * ((u * 3) % 1))), (0.12 if row else 0.2,) * 3, M('bl', ['#FACC15', '#F97316'][k % 2], 0.6, emit=5 if row else 0.3), None, nu=12, nv=8)
    desk(-3.4, 4.0, -2.6, 3.4, '#8A3B1E')
    blob('crystal', (-3.4, 3.7, -1.9), (0.62,) * 3, M('crystal', '#A78BFA', 0.05, coat=1, emit=0.9), None)
    shelf(3.7, 4.6, -1.0, 2.6, 44, '#8A3B1E')
    lamp(-3.4, 3.4, 1.0, '#FFB454', 260, '#F59E0B', 7)
    studio('#FFDDB0', '#FFB4D0', '#FFC58A', '#C77A98', 0.7, 0.9)


SETS = dict(jyotish=jyotish, office=office, night=lambda: bedroom(True), day=lambda: bedroom(False), living=living, messy=lambda: bedroom(False, True, '#5C6E8C'), tidy=tidy, stage=stage, dining=dining, door=door, gali=gali, campus=campus, barish=barish)


def plate(name, path, w=1200, h=2134, spp=48):
    clear()
    SETS[name]()
    c = camera((0, -17, -0.2), (0, 0, 0.0), 78)
    c.data.dof.use_dof = True
    c.data.dof.focus_distance, c.data.dof.aperture_fstop = 17, 0.065
    engine(w, h, spp, alpha=False)
    shoot(path)


if __name__ == '__main__':
    import sys
    out, scale = sys.argv[1], float(sys.argv[2])
    for n in sys.argv[3:]:
        plate(n, f'{out}/{n}.png', int(1200 * scale), int(2134 * scale), 48 if scale > 0.9 else 24)

"""Original soundtrack for reel.html: beat, bass, chords and effects, all synthesised here
(no samples, so nothing to license). 120 BPM: one beat is 0.5 s, and the cuts land on it.
Usage: python3 sound.py out.wav"""
import sys, wave
import numpy as np

SR, DUR = 48000, 34.0
N = int(SR * DUR)
rng = np.random.default_rng(7)
mix, music = np.zeros((N, 2)), np.zeros((N, 2))
tt = lambda d: np.arange(int(SR * d)) / SR


def put(bus, at, sig, gain=1.0, pan=0.0):
    i = int(at * SR)
    sig = sig[: max(0, N - i)]
    bus[i : i + len(sig), 0] += sig * gain * (1 - max(0, pan))
    bus[i : i + len(sig), 1] += sig * gain * (1 + min(0, pan))


def sweep(f0, f1, d, k=1.0):
    t = tt(d)
    return np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t * k)) / SR)


def band(sig, lo, hi):
    f = np.fft.rfft(sig)
    q = np.fft.rfftfreq(len(sig), 1 / SR)
    f *= 1 / (1 + (lo / np.maximum(q, 1)) ** 4) / (1 + (q / hi) ** 4)
    return np.fft.irfft(f, len(sig))


kick = sweep(170, 46, 0.32, 32) * np.exp(-tt(0.32) * 11)
clap = band(rng.normal(size=int(SR * 0.2)), 900, 6000) * np.exp(-tt(0.2) * 26)
hat = band(rng.normal(size=int(SR * 0.06)), 7000, 16000) * np.exp(-tt(0.06) * 80)
pop = sweep(420, 950, 0.09, 30) * np.exp(-tt(0.09) * 38)
click = band(rng.normal(size=int(SR * 0.03)), 1500, 7000) * np.exp(-tt(0.03) * 160)
boom = np.tanh(2.2 * sweep(120, 34, 0.9, 9) * np.exp(-tt(0.9) * 4.5)) + 0.25 * band(rng.normal(size=int(SR * 0.9)), 60, 1800) * np.exp(-tt(0.9) * 16)
buzz = np.sign(np.sin(2 * np.pi * 92 * tt(0.35))) * np.exp(-tt(0.35) * 7)


def whoosh(d=0.4):
    t = tt(d)
    return band(rng.normal(size=len(t)), 500, 5000) * np.sin(np.pi * t / d) ** 2


def riser(d):
    t = tt(d)
    return (band(rng.normal(size=len(t)), 1500, 9000) * 0.6 + 0.3 * np.sin(2 * np.pi * (200 * t + 260 * t**2 / d))) * (t / d) ** 2


def ding(f):
    t = tt(0.8)
    return sum(np.sin(2 * np.pi * f * m * t) * a for m, a in [(1, 1), (2, 0.4), (3, 0.15)]) * np.exp(-t * 6)


def saw(f, d, cut):
    t = tt(d)
    return band(sum(2 * ((f * x * t) % 1) - 1 for x in (0.995, 1, 1.006)) / 3, 40, cut)


# --- Music. Sparse for the problem (0-6 s), a held breath (6-8.5), then the full beat.
for b in np.arange(0, 6, 0.5):
    put(music, b, kick, 0.75)
    put(music, b + 0.25, hat, 0.12)
for b in np.arange(8.5, 33, 0.5):
    if 29 <= b < 30:
        continue
    put(music, b, kick, 0.85)
    put(music, b + 0.25, hat, 0.2, 0.2)
    put(music, b + 0.375, hat, 0.09, -0.3)
    if int(round((b - 8.5) * 2)) % 2:
        put(music, b, clap, 0.4)
CH = [(57, 60, 64, 67), (53, 57, 60, 64), (48, 55, 60, 64), (55, 59, 62, 67)]  # Am7 F C G
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
bar = 0
for a in np.arange(8.5, 33, 2.0):
    ch, d = CH[bar % 4], min(2.0, 33.5 - a)
    env = np.minimum(1, tt(d) / 0.03) * np.minimum(1, (d - tt(d)) / 0.05)
    duck = 0.35 + 0.65 * np.minimum(1, (tt(d) % 0.5) / 0.28)
    for i, m in enumerate(ch):
        put(music, a, saw(hz(m), d, 1900) * env * duck, 0.10, (i - 1.5) / 3)
    for s in range(int(d * 4)):
        if s % 2 or s in (0, 6):
            put(music, a + s * 0.25, saw(hz(ch[0] - 24 if ch[0] > 52 else ch[0] - 12), 0.22, 420) * np.exp(-tt(0.22) * 7), 0.55)
    for s in range(int(d * 4)):
        put(music, a + s * 0.25, ding(hz(ch[[0, 2, 1, 3][s % 4]] + 12))[: int(SR * 0.3)] * np.exp(-tt(0.3) * 9), 0.055, 0.5 if s % 2 else -0.5)
    bar += 1
drone = saw(hz(33), 6.0, 260) * np.minimum(1, (6 - tt(6.0)) / 0.1)
put(music, 0, drone, 0.22)

# --- Effects, timed to the picture (same clock as SCENES in reel.html).
fx = lambda at, sig, g=1.0, pan=0.0: put(mix, at, sig, g, pan)
fx(0, boom, 0.8)
for a in (0.75, 1.0, 1.25):
    fx(a, boom[: int(SR * 0.35)] * np.exp(-tt(0.35) * 6), 0.55)
for a in (1.5, 1.65, 1.8, 1.95, 2.1, 2.25):
    fx(a, click, 0.7); fx(a + 0.02, pop, 0.3)
for i in range(5):
    fx(2.62 + i * 0.32, ding(hz(76 - i * 2))[: int(SR * 0.4)] * np.exp(-tt(0.4) * 8), 0.2)
fx(4.5, boom, 1.0); fx(4.5, buzz, 0.22)
for a in (6, 6.25, 6.5, 7.25):
    fx(a, whoosh(0.28), 0.5)
fx(7.0, boom, 0.85)
fx(7.5, riser(1.0), 0.45)
for a in (8.5, 14, 18.5, 23):
    fx(a - 0.2, whoosh(0.42), 0.8)
fx(8.5, boom, 0.7)
fx(9.5, click, 1.0); fx(9.56, click, 0.8); fx(9.5, whoosh(0.2), 0.4)          # camera shutter
fx(9.8, sweep(300, 1300, 1.2, 1.5) * np.sin(np.pi * tt(1.2) / 1.2), 0.07)     # scan
for i in range(12):
    fx(11.3 + i * 0.075, pop, 0.10 + i * 0.012)                                # score counting up
fx(12.5, ding(hz(84)), 0.3); fx(12.5, ding(hz(88)), 0.2)
for i, a in enumerate((14.4, 14.6, 14.8)):
    fx(a, ding(hz(76 + i * 3))[: int(SR * 0.3)] * np.exp(-tt(0.3) * 6), 0.2)
fx(15.0, buzz, 0.2)
fx(16.0, whoosh(0.35), 0.5); fx(16.45, riser(0.8), 0.25)
for i, m in enumerate((79, 84, 88)):
    fx(17.3 + i * 0.07, ding(hz(m)), 0.24)
fx(19.45, whoosh(0.25), 0.4)
for i in range(14):
    fx(20.0 + i * 0.067, click, 0.28, (-0.3, 0.3)[i % 2])                      # typing
for i in range(11):
    fx(20.95 + i * 0.085, pop, 0.10 + i * 0.014)
fx(21.9, ding(hz(84)), 0.3); fx(21.9, boom, 0.45)
for i in range(18):
    fx(23.55 + i * 0.072, click, 0.24, (-0.3, 0.3)[i % 2])
fx(25.0, whoosh(0.35), 0.5); fx(26.1, ding(hz(83)), 0.25)
for a in (27, 27.5, 28, 28.5):
    fx(a, boom[: int(SR * 0.4)] * np.exp(-tt(0.4) * 4), 0.65); fx(a - 0.1, whoosh(0.2), 0.45)
fx(28.0, riser(1.0), 0.4)
fx(29, boom, 0.95)
for i, m in enumerate((72, 76, 79, 84)):
    fx(29 + i * 0.06, ding(hz(m)), 0.16)
fx(29.5, pop, 0.4); fx(30.0, boom, 0.6)
fx(31.5, click, 1.0); fx(31.52, ding(hz(88)), 0.3)
fx(31.7, whoosh(1.0), 0.7)
fx(33.0, riser(1.0), 0.5)

music[int(33.0 * SR) :] *= np.linspace(1, 0.15, N - int(33.0 * SR))[:, None]
y = np.tanh((music * 0.62 + mix * 0.8) * 1.1)
y *= 0.89 / np.abs(y).max()
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((y * 32767).astype('<i2').tobytes())

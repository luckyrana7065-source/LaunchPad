"""Instruments and effects for the reels, all synthesised here (no samples, so nothing to license)."""
import wave
import numpy as np

SR = 48000
rng = np.random.default_rng(7)
tt = lambda d: np.arange(int(SR * d)) / SR


def put(bus, at, sig, gain=1.0, pan=0.0):
    i = int(at * SR)
    sig = sig[: max(0, len(bus) - i)]
    bus[i : i + len(sig), 0] += sig * gain * (1 - max(0, pan))
    bus[i : i + len(sig), 1] += sig * gain * (1 + min(0, pan))


def sweep(f0, f1, d, k=1.0):
    t = tt(d)
    return np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t * k)) / SR)


def band(sig, lo, hi):
    n = 1 << (len(sig) - 1).bit_length()  # a power of two: other lengths can take minutes
    f = np.fft.rfft(sig, n)
    q = np.fft.rfftfreq(n, 1 / SR)
    f *= 1 / (1 + (lo / np.maximum(q, 1)) ** 4) / (1 + (q / hi) ** 4)
    return np.fft.irfft(f, n)[: len(sig)]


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


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


def save(path, y, peak=0.89):
    y = np.tanh(y * 1.1)
    y *= peak / np.abs(y).max()
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((y * 32767).astype('<i2').tobytes())

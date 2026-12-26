"""Soundtrack for hinglish.html: the voices up front, with a quiet, soothing bed under them (soft piano, warm pad,
a little kalimba, no drums) and a few gentle effects. Usage: python3 sound_hinglish.py events.json out.wav"""
import json, subprocess, sys
import numpy as np
from synth import *

ev = json.load(open(sys.argv[1]))
N = int(SR * ev['dur'])
fx, music = np.zeros((N, 2)), np.zeros((N, 2))
fade = lambda d, a, r: np.minimum(1, tt(d) / a) * np.minimum(1, (d - tt(d)) / r)


def piano(m, d=2.6):  # felt piano: few overtones, a soft hammer
    f, t = hz(m), tt(d)
    y = sum(a * np.sin(2 * np.pi * f * k * (1 + 0.0004 * k * k) * t) * np.exp(-t * (1.1 + 0.9 * k)) for k, a in ((1, 1), (2, 0.32), (3, 0.10), (4, 0.03)))
    return y * fade(d, 0.012, 0.4)


def kalimba(m, d=1.4):
    f, t = hz(m), tt(d)
    return (np.sin(2 * np.pi * f * t) * np.exp(-t * 4) + 0.18 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 22)) * fade(d, 0.004, 0.3)


def pad(m, d):
    t = tt(d)
    y = sum(np.sin(2 * np.pi * hz(m) * x * t + p) + 0.25 * np.sin(4 * np.pi * hz(m) * x * t + p) for x, p in ((0.998, 0), (1.002, 1.3)))
    return y * fade(d, 1.1, 1.3) * (0.9 + 0.1 * np.sin(2 * np.pi * 0.2 * t))


def room(bus, wet=0.35, d=2.2):  # a soft hall
    n = int(SR * d)
    size = 1 << (len(bus) + n).bit_length()  # a power of two keeps this fast
    out = np.zeros_like(bus)
    for c in (0, 1):
        ir = band(rng.normal(size=n), 150, 3200) * np.exp(-tt(d) * 3.2)
        ir /= np.sqrt((ir**2).sum())
        out[:, c] = np.fft.irfft(np.fft.rfft(bus[:, c], size) * np.fft.rfft(ir, size), size)[: len(bus)]
    return bus + wet * out


seq = lambda ns, gap, ins=kalimba: sum(np.pad(ins(m), (i * int(gap * SR), (len(ns) - 1 - i) * int(gap * SR))) for i, m in enumerate(ns))
FX = {
    'pop': sweep(300, 520, 0.12, 26) * np.exp(-tt(0.12) * 30) * 0.5,
    'click': band(click, 800, 4000) * 0.5,
    'whoosh': band(whoosh(0.5), 200, 1800) * 0.5,
    'chime': seq((79, 84), 0.09) * 0.42,
    'thud': sweep(150, 52, 0.4, 24) * np.exp(-tt(0.4) * 9) * 0.8,
    'tada': seq((72, 76, 79, 84), 0.075) * 0.38,
    'low': seq((60, 57), 0.24, piano) * 0.45,
    'bell': np.pad(kalimba(76, 1.4), (0, int(0.5 * SR))) * 0.8 + np.pad(kalimba(72, 1.4), (int(0.5 * SR), 0)) * 0.8,
    'rain': band(rng.normal(size=len(tt(4.6))), 500, 5200) * fade(4.6, 0.8, 1.2) * 0.12,
    'buzz': np.sin(2 * np.pi * 155 * tt(0.7)) * (np.sin(2 * np.pi * 2.9 * tt(0.7)) > 0) * fade(0.7, 0.02, 0.1) * 0.22,
}
for at, name, gain in ev['events']:
    put(fx, at, FX[name], gain)

# Music: 72 beats a minute. The low stretches move to minor chords.
BEAT = 60 / 72
WARM = [(48, 64, 67, 71), (45, 60, 64, 67), (41, 60, 64, 69), (43, 59, 62, 69)]
BLUE = [(45, 60, 64, 71), (41, 57, 60, 64), (38, 57, 60, 65), (40, 56, 59, 62)]
TUNE = [76, None, 79, 76, None, 74, 72, None, 74, None, 76, 72, None, 71, None, None]
quiet = [tuple(h) for h in ev['hush']]
blue = [tuple(h) for h in ev.get('blue', [])]
within = lambda at, zones: any(a <= at < b for a, b in zones)
for bar in range(int(ev['dur'] / (4 * BEAT)) + 1):
    t0 = bar * 4 * BEAT
    low = within(t0 + BEAT, blue)
    ch = (BLUE if low else WARM)[bar % 4]
    for m in ch:
        put(music, max(0, t0 - 0.4), pad(m, 4 * BEAT + 1.6), 0.05 if m > 50 else 0.09, 0.3 if m % 2 else -0.3)
    for k in range(8):
        at = t0 + k * BEAT / 2
        if within(at, quiet) or at > ev['dur'] - 0.4:
            continue
        put(music, at + rng.uniform(0, 0.012), piano(ch[[0, 2, 3, 1, 2, 3, 1, 2][k]] + (0 if k == 0 else 0)), 0.30 if k == 0 else 0.15, [0, 0.2, -0.2, 0.1][k % 4])
        n = TUNE[(bar * 8 + k) % 16]
        if n and bar % 4 != 3 and not low:
            put(music, at, kalimba(n), 0.11, -0.25)
music = room(music)
fx = room(fx, 0.18, 1.2)
for c in (0, 1):
    music[:, c] = band(music[:, c], 40, 3800)
a, z = int(0.3 * SR), int(1.2 * SR)
music[:a] *= np.linspace(0, 1, a)[:, None]
music[-z:] *= np.linspace(1, 0, z)[:, None]
music *= 0.05 / np.sqrt((music**2).mean())
for q, z in ev.get('stop', []):  # the music stops dead for a punchline, then comes back
    t = np.arange(N) / SR
    music *= (1 - np.clip((t - q) / 0.05, 0, 1) * np.clip((z - t) / 0.15, 0, 1))[:, None]

voice, duck = np.zeros(N), np.ones(N)
if ev.get('voice'):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', ev['voice'], '-af', 'highpass=f=80,acompressor=threshold=-20dB:ratio=3:attack=5:release=80', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    raw = np.frombuffer(raw, '<f4').astype(float)
    for src, d, at in ev['say']:
        early = min(0.05, src, at)  # a little air on both sides, so no word starts or ends cut off
        src, d, at = src - early, d + early + 0.12, at - early
        clip = raw[int(src * SR) : int((src + d) * SR)].copy()
        f, g = int(0.02 * SR), int(0.09 * SR)
        clip[:f] *= np.linspace(0, 1, f); clip[-g:] *= np.linspace(1, 0, g)
        loud = np.sqrt(np.convolve(clip**2, np.ones(2048) / 2048, 'same'))
        clip *= 0.26 / np.percentile(loud, 90)  # every speaker at the same level
        i = int(at * SR); clip = clip[: N - i]
        voice[i : i + len(clip)] += clip
        on = np.where(loud > 0.12 * loud.max())[0]
        duck[max(0, i + on[0] - int(0.1 * SR)) : min(N, i + on[-1])] = 0
    w = 168  # the bed sinks slowly while someone speaks, and rises slowly after (0.35 s, worked out 480 times a second)
    slow = np.convolve(np.pad(duck[::100], w, 'edge'), np.hanning(w) / np.hanning(w).sum(), 'same')[w:-w]
    duck = np.interp(np.arange(N), np.arange(len(slow)) * 100, slow)
under = lambda low: (low + (1 - low) * duck)[:, None]
bed = music * under(0.5) + fx * 0.55 * under(0.6)
save(sys.argv[2], (bed + voice[:, None]) * 0.8, ev.get('peak', 0.7)) if ev.get('voice') else save(sys.argv[2], bed)

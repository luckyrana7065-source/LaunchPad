"""Soundtrack for founder.html: the voice up front, a light 104-beats-a-minute groove under it, and an effect on every move.
Usage: python3 sound_founder.py info.json out.wav"""
import json, subprocess, sys
import numpy as np
from synth import *

ev = json.load(open(sys.argv[1]))
N = int(SR * ev['dur'])
fx, music = np.zeros((N, 2)), np.zeros((N, 2))
env = lambda d, a, r: np.minimum(1, tt(d) / a) * np.minimum(1, (d - tt(d)) / r)


def bell(m, d=0.9, k=6):
    t = tt(d)
    return sum(np.sin(2 * np.pi * hz(m) * h * t) * a * np.exp(-t * k * (0.7 + 0.4 * h)) for h, a in ((1, 1), (2, .35), (3, .12), (5.4, .06))) * env(d, .003, .2)


seq = lambda ns, gap, d=0.9: sum(np.pad(bell(m, d), (i * int(gap * SR), (len(ns) - 1 - i) * int(gap * SR))) for i, m in enumerate(ns))
FX = {
    'pop': pop * 0.7, 'click': click * 0.7, 'whoosh': whoosh(0.42) * 0.9, 'thud': boom[: int(.6 * SR)] * env(.6, .001, .3) * 0.8, 'boom': boom,
    'buzz': band(buzz, 80, 1800) * 0.55, 'chime': seq((79, 84, 88), 0.07) * 0.42, 'tada': seq((72, 76, 79, 84, 88), 0.065, 1.2) * 0.45, 'notif': seq((88, 93), 0.11) * 0.5,
    'riser': riser(0.62) * 0.5, 'stamp': (np.pad(kick, (0, 0)) * 0.7)[: len(kick)] + np.pad(click, (0, len(kick) - len(click))) * 0.5,
    'tapp': np.pad(click, (0, int(.09 * SR))) + np.pad(click, (int(.09 * SR), 0)) * 0.6, 'boing': sweep(240, 620, .28, 9) * np.exp(-tt(.28) * 9) * 0.6,
}
for at, name, gain in ev['events']:
    put(fx, at, FX[name], gain, float(rng.uniform(-.25, .25)) if name in ('pop', 'click', 'stamp') else 0)

BEAT = 60 / 104
CH = [(45, 57, 60, 64, 67), (41, 57, 60, 65, 69), (48, 55, 60, 64, 67), (43, 55, 59, 62, 67)]  # Am7 F C G
HOOK = [0, None, 2, None, 3, None, 2, 4, None, 3, None, 2, 1, None, 2, None]
start = ev['calm']  # before this the groove is only bass and plucks; after it, the drums join
for bar in range(int(ev['dur'] / (4 * BEAT)) + 1):
    t0, ch = bar * 4 * BEAT, CH[bar % 4]
    for m in ch[1:]:
        put(music, t0, saw(hz(m), 4 * BEAT + .3, 900) * env(4 * BEAT + .3, .25, .5), .05, .4 if m % 2 else -.4)
    for k in range(16):
        at = t0 + k * BEAT / 4
        if at > ev['dur'] - .3: continue
        if k in (0, 3, 6, 10, 12): put(music, at, sweep(hz(ch[0]) * 1.5, hz(ch[0]), .26, 40) * np.exp(-tt(.26) * 7) * env(.26, .004, .05), .5)
        if HOOK[k] is not None: put(music, at, bell(ch[1 + HOOK[k] % 4] + 12, .5, 9), .13, .3 if k % 4 else -.3)
        if at >= start:
            if k % 4 == 0: put(music, at, kick, .5)
            if k in (4, 12): put(music, at, clap, .16)
            if k % 2 == 0: put(music, at, hat, .07 if k % 4 else .035, .2)
t = np.arange(N) / SR
gate = np.ones(N)
for a, z in ev['drops']:
    gate *= 1 - np.clip((t - a) / .04, 0, 1) * np.clip((z - t) / .08, 0, 1)
music *= (gate * np.minimum(1, t / .15) * np.clip((ev['dur'] - t) / .7, 0, 1))[:, None]
music *= .075 / np.sqrt((music**2).mean())

raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', ev['voice'], '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
voice = np.zeros(N); raw = np.frombuffer(raw, '<f4').astype(float)[:N]; voice[: len(raw)] = raw
loud = np.sqrt(np.convolve(voice**2, np.ones(4800) / 4800, 'same')[::480])
on = np.convolve(np.pad((loud > .02).astype(float), 15, 'edge'), np.ones(31) / 31, 'same')[15:-15]  # the bed sinks during speech
on = np.interp(np.arange(N), np.arange(len(on)) * 480, np.clip(on * 1.6, 0, 1))[:, None]
voice *= .2 / np.sqrt((voice[np.abs(voice) > 1e-3] ** 2).mean())
# Music sits about 20 dB under the voice, effects about 10.
save(sys.argv[2], (music * (1 - .62 * on) + fx * .34 * (1 - .42 * on) + voice[:, None]) * .5, .63)  # about -14 LUFS, Instagram's own level

"""Soundtrack for hinglish.html: a light, bouncy plucked tune with hand-drum rhythm, and the
effects the page lists in window.EVENTS. Usage: python3 sound_hinglish.py events.json out.wav"""
import json, subprocess, sys
import numpy as np
from synth import *

ev = json.load(open(sys.argv[1]))
N = int(SR * ev['dur'])
mix, music = np.zeros((N, 2)), np.zeros((N, 2))


def pluck(f, d=0.5):  # a struck string (Karplus-Strong)
    n, k = int(SR * d), int(SR / f)
    y = np.empty(n)
    buf = band(rng.uniform(-1, 1, max(k, 8)), 80, 5000)
    for i in range(0, n, k):
        m = min(k, n - i)
        y[i : i + m] = buf[:m]
        buf = 0.496 * (buf + np.roll(buf, 1))
    return y * np.minimum(1, (n - np.arange(n)) / 600)


dha = sweep(190, 78, 0.3, 26) * np.exp(-tt(0.3) * 10)
na = sweep(620, 410, 0.12, 50) * np.exp(-tt(0.12) * 34) + 0.3 * band(rng.normal(size=int(SR * 0.12)), 1500, 6000) * np.exp(-tt(0.12) * 60)
boing = np.sin(2 * np.pi * np.cumsum(260 + 130 * np.sin(2 * np.pi * 13 * tt(0.45)) * np.exp(-tt(0.45) * 5)) / SR) * np.exp(-tt(0.45) * 6)
arp = lambda ms, gap, d=0.8: sum(np.pad(ding(hz(m)), (int(i * gap * SR), int((len(ms) - 1 - i) * gap * SR))) for i, m in enumerate(ms))
FX = {
    'boom': boom, 'pop': pop * 1.3, 'click': click, 'boing': boing * 0.6, 'whoosh': whoosh(0.38), 'swipe': whoosh(0.22) * 1.2,
    'shutter': np.concatenate([click, np.zeros(int(SR * 0.03)), click * 0.8]), 'scan': sweep(300, 1300, 1.1, 1.6) * np.sin(np.pi * tt(1.1) / 1.1) * 0.16,
    'ding': ding(hz(84)) * 0.4, 'win': arp((76, 79, 84, 88), 0.07) * 0.3, 'pluckup': arp((72, 76, 79), 0.06) * 0.3, 'wrong': np.concatenate([buzz[: int(SR * 0.12)], np.zeros(int(SR * 0.05)), buzz]) * 0.35,
    'sad': np.concatenate([saw(hz(m), d, 1100) * np.minimum(1, (d - tt(d)) / 0.06) for m, d in ((62, 0.26), (61, 0.26), (60, 0.6))]) * 0.4,
    'cricket': np.sin(2 * np.pi * 4300 * tt(0.36)) * (np.sin(2 * np.pi * 26 * tt(0.36)) > 0) * np.sin(np.pi * tt(0.36) / 0.36) * 0.35,
    'cheer': band(rng.normal(size=int(SR * 1.2)), 700, 3800) * np.sin(np.pi * tt(1.2) / 1.2),
}
for at, name, gain in ev['events']:
    put(mix, at, FX[name], gain)

BEAT = 60 / 116
CH = [(60, 64, 67, 72), (57, 60, 64, 69), (53, 57, 60, 65), (55, 59, 62, 67)]
TUNE = [2, None, 3, 2, None, 1, 2, None, 0, 1, None, 2, 1, None, 0, None]
hush = [tuple(h) for h in ev['hush']]  # the awkward silences: no music under them
for k in range(int(ev['dur'] / (BEAT / 2))):
    at = k * BEAT / 2
    if any(a <= at < b for a, b in hush):
        continue
    ch, s = CH[(k // 8) % 4], k % 8
    put(music, at, pluck(hz(ch[0] - 24), 0.45), 0.9 if s in (0, 3, 6) else 0)
    if s % 2:
        for m in ch[1:]:
            put(music, at + (m % 3) * 0.004, pluck(hz(m), 0.22), 0.3, 0.25)
    n = TUNE[k % 16]
    if n is not None:
        put(music, at, pluck(hz(ch[n] + 12), 0.5), 0.5, -0.2)
    put(music, at, dha, {0: 0.8, 3: 0.45, 4: 0.7}.get(s, 0))
    put(music, at, na, {2: 0.4, 5: 0.25, 6: 0.42, 7: 0.22}.get(s, 0))
    put(music, at, hat, 0.09, 0.3)
end = int(0.5 * SR)
music[-end:] *= np.linspace(1, 0, end)[:, None]

voice, duck = np.zeros(N), np.ones(N)
if ev.get('voice'):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', ev['voice'], '-af', 'highpass=f=80,acompressor=threshold=-20dB:ratio=3:attack=5:release=80', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    raw = np.frombuffer(raw, '<f4').astype(float)
    for src, d, at in ev['say']:
        clip = raw[int(src * SR) : int((src + d) * SR)].copy()
        f = min(int(0.012 * SR), len(clip) // 2)
        clip[:f] *= np.linspace(0, 1, f); clip[-f:] *= np.linspace(1, 0, f)
        loud = np.sqrt(np.convolve(clip**2, np.ones(2048) / 2048, 'same'))
        clip *= 0.26 / np.percentile(loud, 90)  # every speaker at the same level
        i = int(at * SR); clip = clip[: N - i]
        voice[i : i + len(clip)] += clip
        on = np.where(loud > 0.12 * loud.max())[0]
        duck[i + on[0] : min(N, i + on[-1])] = 0
    w = int(0.16 * SR)  # music and effects step back while someone speaks
    duck = np.convolve(np.pad(duck, w, 'edge'), np.hanning(w) / np.hanning(w).sum(), 'same')[w:-w]
under = lambda low: (low + (1 - low) * duck)[:, None]
bed = music * 0.5 * under(0.3) + mix * 0.75 * under(0.5)
if ev.get('voice'):
    save(sys.argv[2], (bed + voice[:, None]) * 0.8, 0.7)
else:
    save(sys.argv[2], bed)

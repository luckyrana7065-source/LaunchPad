"""Lens effects over the finished pictures of the founder reel: glow, vignette, and at the marked moments a shockwave that bends
the picture, colour split, glitch, whip blur and light leaks. Usage: founder_vfx.py frames_dir info.json i n   (part i of n)"""
import glob, json, os, sys
import cv2
import numpy as np

cv2.setNumThreads(1)
W, H, FPS = 1080, 1920, 30
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)
VIG = (1 - .11 * np.clip(((XX - 540) / 900) ** 2 + ((YY - 960) / 1350) ** 2, 0, 1))[..., None]


def shock(im, u, x, y, k):  # a ring runs outwards and bends what it passes
    dx, dy = XX - x, YY - y; d = np.sqrt(dx * dx + dy * dy) + 1e-3; rad = 90 + 2300 * u; wave = np.exp(-((d - rad) / 85) ** 2)
    m = 46 * k * (1 - u / .5) * wave / d; out = cv2.remap(im, XX - dx * m, YY - dy * m, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    return cv2.add(out, (np.repeat(wave[..., None], 3, 2) * 46 * k * (1 - u / .5)).astype(np.uint8))


def split(im, px):  # red and blue drift apart
    px = int(round(px)); out = im.copy()
    if px > 0: out[:, px:, 2] = im[:, :-px, 2]; out[:, :-px, 0] = im[:, px:, 0]
    return out


def glitch(im, f, k):
    rng = np.random.default_rng(f * 7 + 3); out = split(im, 16 * k)
    for _ in range(int(14 * k) + 2):
        y, h = rng.integers(0, H - 130), rng.integers(8, 120); out[y:y + h] = np.roll(out[y:y + h], int(rng.integers(-64, 64) * k), 1)
    out[::4] = (out[::4] * .82).astype(np.uint8)
    return out


def whip(im, n, across):  # motion blur
    n = int(n) | 1
    return im if n < 3 else cv2.blur(im, (n, 1) if across else (1, n))


def leak(im, u, k, seed):  # a warm band of light slides across
    x = -500 + 2200 * u; d = (XX + (YY - 960) * .45 - x) / 330; g = (np.exp(-d * d) * np.sin(np.pi * u) * k)[..., None]
    lit = g * np.array([[[40, 105, 255]]], np.float32) * .75 + (g ** 3) * 70
    return (255 - (255 - im.astype(np.float32)) * (1 - np.clip(lit, 0, 255) / 255)).astype(np.uint8)


def effects(im, f, events):
    t = f / FPS
    for a, kind, x, y, k in events:
        u = t - a + 1e-4
        if kind == 'whip':
            if -.07 <= u < .15: im = whip(im, 150 * k * (1 - abs(u - .0) / (.07 if u < 0 else .15)) ** 1.5, x == 1)
        elif u < 0: continue
        elif kind == 'shock' and u < .5: im = shock(im, u, x, y, k)
        elif kind == 'rgb' and u < .35: im = split(im, 20 * k * (1 - u / .35) ** 1.5)
        elif kind == 'glitch' and u < .27: im = glitch(im, f, k * (1 - u / .32))
        elif kind == 'leak' and u < .8: im = leak(im, u / .8, k, f)
    small = cv2.resize(im, (270, 480), interpolation=cv2.INTER_AREA).astype(np.float32); lum = small.max(2, keepdims=True); hot = small * np.clip((lum - 200) / 55, 0, 1)
    glow = cv2.resize(cv2.GaussianBlur(hot, (0, 0), 9), (W, H), interpolation=cv2.INTER_LINEAR)
    return np.clip((255 - (255 - im.astype(np.float32)) * (1 - glow * .16 / 255)) * VIG, 0, 255).astype(np.uint8)


if __name__ == '__main__':
    d, info, i, n = sys.argv[1], json.load(open(sys.argv[2])), int(sys.argv[3]), int(sys.argv[4])
    for p in sorted(glob.glob(d + '/*.jpg'))[i::n]:
        cv2.imwrite(p, effects(cv2.imread(p), int(os.path.basename(p)[:-4]), info['vfx']), [cv2.IMWRITE_JPEG_QUALITY, 96])

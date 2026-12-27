"""Turns the founder's talk and an app screen recording into the pieces founder.html plays (all in out/founder, never committed).
  founder_prep.py voice TALK              the talk without its pauses, in the reel's order: voice.wav + cut.json
  founder_prep.py me TALK MODEL i n       part i of n: every picture of the talk (me/00000.jpg) and the speaker cut out (me/00000.webp)
  founder_prep.py app SCREEN              the app moments (app/<name>/000.jpg), without the floating buttons of the test phone
MODEL is rvm_mobilenetv3_fp32.onnx from github.com/PeterL1n/RobustVideoMatting. Needs numpy, opencv, onnxruntime, ffmpeg."""
import json, os, subprocess, sys
import numpy as np

SR, FPS, SPEED = 48000, 30, 1.14
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'founder')
# Beat, from, to (seconds in the talk). None: no talk, just this many seconds.
CUTS = [('hook', 18.955, 20.50), ('hook', 20.72, 23.33), ('no', 26.27, 27.64),
        ('you', .08, 1.20), ('you', 1.36, 2.68), ('you', 2.92, 5.42), ('you', 5.66, 6.86),
        ('path', 9.24, 14.0), ('herd', 14.36, 18.54), ('right', 27.87, 29.12), ('right', 29.88, 33.98),
        ('score', 34.32, 35.74), ('score', 36.20, 37.49), ('score', 42.33, 44.46),
        ('ns', 47.82, 50.17), ('q14', 50.60, 51.60), ('q14', 51.70, 54.52), ('act', 54.82, 57.37),
        ('tailor', 60.17, 61.22), ('tailor', 61.52, 62.56), ('tailor', 62.74, 64.80), ('reveal', None, 1.6),
        ('ats', 68.52, 71.32), ('tap', 71.54, 73.79), ('calc', 74.16, 76.56), ('calc', 76.94, 77.98), ('sw', 78.13, 78.30), ('sw', 78.44, 81.46),
        ('jobs', 81.95, 83.52), ('each', 83.80, 86.76), ('cta', 90.95, 93.26), ('cta', 93.47, 94.38), ('cta', 94.90, 96.03), ('cta', 96.40, 97.0), ('end', None, 1.5)]
# App moments: name, from, to (seconds in the recording). The résumé preview and the file list are left out: they show private details.
CLIPS = [('study', 6.0, 7.6), ('plant', 10.6, 14.2), ('pay', 136.3, 137.6), ('feel', 138.4, 139.8), ('value', 103.2, 106.4), ('swipe', 84.0, 98.0),
         ('rocket', 147.3, 150.0), ('fit', 154.75, 158.0), ('start', 177.4, 179.0), ('read', 181.4, 186.4), ('ready', 234.3, 235.0), ('ring', 242.7, 244.0)]


def ff(*a, data=None):
    return subprocess.run(['ffmpeg', '-loglevel', 'error', *map(str, a)], input=data, capture_output=True, check=True).stdout


def plan():
    at, rows = 0, []
    for name, a, b in CUTS:
        k = round(b * FPS) if a is None else round((b - a) / SPEED * FPS)
        rows.append(dict(name=name, first=at, n=k, src=a, end=b)); at += k
    return rows, at


def voice(talk):
    raw = np.frombuffer(ff('-i', talk, '-ac', 1, '-ar', SR, '-af', 'highpass=f=85,afftdn=nr=10:nf=-45,equalizer=f=3200:t=q:w=1:g=2.5,equalizer=f=250:t=q:w=1:g=-1.5', '-f', 'f32le', '-'), np.float32)
    rows, total = plan(); y = np.zeros(total * SR // FPS, np.float32); f = int(.008 * SR)
    for r in rows:
        if r['src'] is None: continue
        w = raw[int(r['src'] * SR):int(r['end'] * SR)].copy(); w[:f] *= np.linspace(0, 1, f); w[-f:] *= np.linspace(1, 0, f)
        w = np.frombuffer(ff('-f', 'f32le', '-ar', SR, '-ac', 1, '-i', '-', '-af', f"rubberband=tempo={(r['end'] - r['src']) * FPS / r['n']}:formant=preserved", '-f', 'f32le', '-', data=w.tobytes()), np.float32)
        i = r['first'] * SR // FPS; w = w[:r['n'] * SR // FPS]; y[i:i + len(w)] = w
    ff('-y', '-f', 'f32le', '-ar', SR, '-ac', 1, '-i', '-', '-af', 'acompressor=threshold=-22dB:ratio=3:attack=6:release=120:makeup=3,loudnorm=I=-15:TP=-1.5:LRA=7', '-ar', SR, f'{OUT}/voice.wav', data=y.tobytes())
    json.dump([dict(name=r['name'], at=r['first'] / FPS, len=r['n'] / FPS) for r in rows], open(f'{OUT}/cut.json', 'w')); open(f'{OUT}/cut.js', 'w').write('window.CUT=' + open(f'{OUT}/cut.json').read()); print(total / FPS, 'seconds')


def sharp(cv2, im, size, k):
    im = cv2.resize(im, size, interpolation=cv2.INTER_LANCZOS4)
    return cv2.addWeighted(im, 1 + k, cv2.GaussianBlur(im, (0, 0), 1.6), -k, 0)


def me(talk, model, i, n):
    import cv2, onnxruntime as ort
    o = ort.SessionOptions(); o.intra_op_num_threads = 1; s = ort.InferenceSession(model, o, providers=['CPUExecutionProvider']); os.makedirs(f'{OUT}/me', exist_ok=True)
    for r in [r for r in plan()[0] if r['src'] is not None][int(i)::int(n)]:
        px = ff('-ss', r['src'], '-t', r['end'] - r['src'] + .2, '-i', talk, '-vf', f"setpts=(PTS-STARTPTS)*{r['n'] / FPS / (r['end'] - r['src'])},fps={FPS}", '-frames:v', r['n'], '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-')
        px = np.frombuffer(px, np.uint8).reshape(-1, 1280, 720, 3); rec = [np.zeros([1, 1, 1, 1], np.float32)] * 4
        for k in [0] * 6 + list(range(r['n'])):  # the first picture six times, so the cut-out settles before it counts
            im = px[min(k, len(px) - 1)]; x = (im[..., ::-1].astype(np.float32) / 255).transpose(2, 0, 1)[None]
            fg, al, *rec = s.run(None, dict(src=x, r1i=rec[0], r2i=rec[1], r3i=rec[2], r4i=rec[3], downsample_ratio=np.array([.4], np.float32)))
            fg = (np.clip(fg[0].transpose(1, 2, 0)[..., ::-1], 0, 1) * 255).astype(np.uint8); al = (np.clip(al[0, 0], 0, 1) * 255).astype(np.uint8)
            name = f"{OUT}/me/{r['first'] + k:05d}"; size = (1080, 1920)
            cv2.imwrite(name + '.jpg', sharp(cv2, im, size, .35), [cv2.IMWRITE_JPEG_QUALITY, 92])
            cv2.imwrite(name + '.webp', np.dstack([sharp(cv2, fg, size, .35), cv2.resize(al, size, interpolation=cv2.INTER_CUBIC)]), [cv2.IMWRITE_WEBP_QUALITY, 90])


def app(screen):
    import cv2
    spots = np.zeros((960, 440), np.uint8); cv2.circle(spots, (397, 157), 37, 255, -1); cv2.circle(spots, (400, 828), 38, 255, -1)
    for name, a, b in CLIPS:
        d = f'{OUT}/app/{name}'; os.makedirs(d, exist_ok=True)
        px = np.frombuffer(ff('-ss', a, '-t', b - a, '-i', screen, '-vf', f'fps={FPS}', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'), np.uint8).reshape(-1, 960, 440, 3)
        for k, im in enumerate(px):
            im = im.copy()
            for y in (110, 780): im[y:y + 95, 350:] = cv2.inpaint(im[y:y + 95, 350:], spots[y:y + 95, 350:], 5, cv2.INPAINT_TELEA)
            if name == 'ready': im[475:850] = im[300, 8]  # notes about a real résumé
            cv2.imwrite(f'{d}/{k:03d}.jpg', sharp(cv2, im, (880, 1920), .5), [cv2.IMWRITE_JPEG_QUALITY, 92])
        print(name, len(px))


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); {'voice': voice, 'me': me, 'app': app}[sys.argv[1]](*sys.argv[2:])

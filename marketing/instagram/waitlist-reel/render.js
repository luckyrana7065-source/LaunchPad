/* global __dirname */
// Renders the reels to Instagram-ready MP4s with sound, plus a cover image for each.
//   node render.js jhooth dost features     (needs Playwright, ffmpeg, python3 + numpy)
//   node render.js jhooth 1.2 4.9           only these moments, as out/jhooth-1.2.png, for a quick look
const { chromium } = require('playwright');
const { execFileSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const REELS = { features: ['reel.html', 1.48], jhooth: ['hinglish.html?reel=jhooth', 2.6], dost: ['hinglish.html?reel=dost', 3.8], sharma: ['hinglish.html?reel=sharma', 2.7], scooter: ['hinglish.html?reel=scooter', 2.2], tota: ['hinglish.html?reel=tota', 2.7], founder: ['founder.html', 39.4] };
const FPS = 30, WORKERS = 4, out = path.join(__dirname, 'out');
const args = process.argv.slice(2), times = args.map(Number).filter((n) => !Number.isNaN(n));
const names = args.filter((a) => REELS[a]);

// How loud the voiceover is, 30 times a second, from 0 to 1.
function loudness(file) {
  const pcm = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', file, '-ac', '1', '-ar', '24000', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }), n = 800, env = [];
  for (let i = 0; i + n * 4 <= pcm.length; i += n * 4) { let sum = 0; for (let k = 0; k < n; k++) sum += pcm.readFloatLE(i + k * 4) ** 2; env.push(Math.sqrt(sum / n)); }
  const top = [...env].sort((a, b) => a - b)[Math.floor(env.length * 0.97)];
  return env.map((v) => Math.round(Math.min(1, v / top) * 100) / 100);
}
async function render(browser, name) {
  const [file, cover] = REELS[name], voice = name === 'founder' ? path.join(out, 'founder', 'voice.wav') : path.join(__dirname, 'voice', `${name}.mp3`), env = fs.existsSync(voice) ? loudness(voice) : null;
  const open = async () => {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    page.on('pageerror', (e) => { throw e; });
    if (env) await page.addInitScript((e) => { window.ENV = e; }, env);
    await page.goto(`file://${__dirname}/${file}`, { waitUntil: 'networkidle' });
    // Hidden text never asks for its font, so ask for it here.
    if (!(await page.evaluate(async () => (await document.fonts.load('900 40px Inter', 'Aé✓')).length))) throw new Error('Inter did not load');
    return page;
  };
  const shot = async (page, t, opts) => {
    await page.evaluate(async (x) => { window.seek(x); await Promise.all([...document.images].filter((i) => i.getAttribute('src')).map((i) => i.decode())); }, t);
    return page.screenshot(opts);
  };
  if (times.length) {
    const page = await open();
    for (const t of times) await shot(page, t, { path: path.join(out, `${name}-${t}.png`) });
    return;
  }
  const pages = await Promise.all(Array.from({ length: WORKERS }, open));
  const info = await pages[0].evaluate(() => ({ dur: window.DUR, events: window.EVENTS, hush: window.HUSH, blue: window.BLUE, stop: window.STOP, peak: window.PEAK, say: window.SAY, drops: window.DROPS, vfx: window.VFX, calm: window.CALM }));
  if (env) info.voice = voice;
  const total = Math.round(info.dur * FPS), wav = path.join(out, `${name}.wav`), json = path.join(out, `${name}.json`);
  fs.writeFileSync(json, JSON.stringify(info));
  execFileSync('python3', info.drops ? [path.join(__dirname, 'sound_founder.py'), json, wav] : info.events ? [path.join(__dirname, 'sound_hinglish.py'), json, wav] : [path.join(__dirname, 'sound.py'), wav]);
  // A reel with lens effects goes to disk first, through founder_vfx.py, and then into the video (PYTHON: one with opencv).
  const dir = info.vfx && path.join(out, name, 'frames'), started = Date.now();
  if (dir) {
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    await Promise.all(pages.map(async (page, w) => { for (let i = w; i < total; i += WORKERS) await shot(page, i / FPS, { path: path.join(dir, `${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 96 }); }));
    console.log('drawn', Math.round((Date.now() - started) / 1000), 's');
    await Promise.all(pages.map((_, w) => new Promise((ok, no) => spawn(process.env.PYTHON || 'python3', [path.join(__dirname, 'founder_vfx.py'), dir, json, String(w), String(WORKERS)], { stdio: 'inherit' }).on('close', (e) => (e ? no(new Error('effects failed')) : ok())))));
    console.log('effects', Math.round((Date.now() - started) / 1000), 's');
  }
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', ...(dir ? ['-framerate', String(FPS), '-i', path.join(dir, '%05d.jpg')] : ['-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-']), '-i', wav,
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', dir ? '21' : '18', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', '-movflags', '+faststart', path.join(out, `naukriswitch-${name}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((ok, no) => ff.on('close', (code) => (code ? no(new Error(`ffmpeg ${code}`)) : ok())));
  for (let i = 0; i < (dir ? 0 : total); i += WORKERS) {
    const batch = await Promise.all(pages.map((page, w) => (i + w < total ? shot(page, (i + w) / FPS, { type: 'jpeg', quality: 95 }) : null)));
    for (const b of batch) if (b && !ff.stdin.write(b)) await new Promise((ok) => ff.stdin.once('drain', ok));
  }
  ff.stdin.end();
  await done;
  if (dir) fs.copyFileSync(path.join(dir, `${String(Math.round(cover * FPS)).padStart(5, '0')}.jpg`), path.join(out, `naukriswitch-${name}-cover.jpg`));
  else await shot(pages[0], cover, { path: path.join(out, `naukriswitch-${name}-cover.png`) });
  fs.rmSync(wav); fs.rmSync(json);
  await Promise.all(pages.map((p) => p.close()));
  console.log(name, total, 'frames');
}
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined;
  const browser = await chromium.launch({ proxy });
  for (const name of names) await render(browser, name);
  await browser.close();
})();

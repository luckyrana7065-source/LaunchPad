/* global __dirname */
// Renders the reels to Instagram-ready MP4s with sound, plus a cover image for each.
//   node render.js jhooth dost features     (needs Playwright, ffmpeg, python3 + numpy)
//   node render.js jhooth 1.2 4.9           only these moments, as out/jhooth-1.2.png, for a quick look
const { chromium } = require('playwright');
const { execFileSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const REELS = { features: ['reel.html', 1.48], jhooth: ['hinglish.html?reel=jhooth', 1], dost: ['hinglish.html?reel=dost', 2.3] };
const FPS = 30, WORKERS = 4, out = path.join(__dirname, 'out');
const args = process.argv.slice(2), times = args.map(Number).filter((n) => !Number.isNaN(n));
const names = args.filter((a) => REELS[a]);

async function render(browser, name) {
  const [file, cover] = REELS[name];
  const open = async () => {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    page.on('pageerror', (e) => { throw e; });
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
  const info = await pages[0].evaluate(() => ({ dur: window.DUR, events: window.EVENTS, hush: window.HUSH }));
  const total = Math.round(info.dur * FPS), wav = path.join(out, `${name}.wav`), json = path.join(out, `${name}.json`);
  fs.writeFileSync(json, JSON.stringify(info));
  execFileSync('python3', info.events ? [path.join(__dirname, 'sound_hinglish.py'), json, wav] : [path.join(__dirname, 'sound.py'), wav]);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-i', wav,
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', '-movflags', '+faststart', path.join(out, `naukriswitch-${name}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((ok, no) => ff.on('close', (code) => (code ? no(new Error(`ffmpeg ${code}`)) : ok())));
  for (let i = 0; i < total; i += WORKERS) {
    const batch = await Promise.all(pages.map((page, w) => (i + w < total ? shot(page, (i + w) / FPS, { type: 'jpeg', quality: 95 }) : null)));
    for (const b of batch) if (b && !ff.stdin.write(b)) await new Promise((ok) => ff.stdin.once('drain', ok));
  }
  ff.stdin.end();
  await done;
  await shot(pages[0], cover, { path: path.join(out, `naukriswitch-${name}-cover.png`) });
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

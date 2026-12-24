/* global __dirname */
// Renders reel.html + sound.py to an Instagram-ready MP4 and a cover image.
// Usage: node render.js          full render (needs Playwright, ffmpeg, python3 + numpy)
//        node render.js 1.2 4.9  only these moments, as out/t-*.png, for a quick look
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const FPS = 30, WORKERS = 4, out = path.join(__dirname, 'out');
const times = process.argv.slice(2).map(Number);

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined;
  const browser = await chromium.launch({ proxy });
  const open = async () => {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await page.goto('file://' + path.join(__dirname, 'reel.html'), { waitUntil: 'networkidle' });
    // Hidden text never asks for its font, so ask for it here (the tick and arrow glyphs included).
    const loaded = await page.evaluate(async () => (await document.fonts.load('900 40px Inter', 'Aé✓')).length);
    if (!loaded) throw new Error('Inter did not load');
    return page;
  };
  const shot = async (page, t, opts) => { await page.evaluate((x) => window.seek(x), t); return page.screenshot(opts); };
  if (times.length) {
    const page = await open();
    for (const t of times) await shot(page, t, { path: path.join(out, `t-${t}.png`) });
    return browser.close();
  }
  const pages = await Promise.all(Array.from({ length: WORKERS }, open));
  const total = Math.round((await pages[0].evaluate(() => window.DUR)) * FPS);
  const frames = path.join(out, 'frames');
  fs.rmSync(frames, { recursive: true, force: true }); fs.mkdirSync(frames);
  await Promise.all(pages.map(async (page, w) => {
    for (let i = w; i < total; i += WORKERS) await shot(page, i / FPS, { path: path.join(frames, `f${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 96 });
  }));
  await shot(pages[0], 1.48, { path: path.join(out, 'naukriswitch-reel-cover.png') });
  await browser.close();
  const wav = path.join(out, 'sound.wav');
  execFileSync('python3', [path.join(__dirname, 'sound.py'), wav]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(frames, 'f%05d.jpg'), '-i', wav,
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', '-movflags', '+faststart', path.join(out, 'naukriswitch-reel.mp4')]);
  fs.rmSync(frames, { recursive: true, force: true }); fs.rmSync(wav);
  console.log('done', total, 'frames');
})();

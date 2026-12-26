/* global __dirname */
// Renders poster.html to a still PNG and a seamless looping MP4 for Instagram.
// Usage: node render.js [still|video|all]   (needs Playwright + ffmpeg)
// Every animation in the poster loops on a 10 s cycle, so a 10 s video loops cleanly.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const W = 1080, H = 1350, FPS = 30, SECONDS = 10;
const here = __dirname;
const out = path.join(here, 'out');
const mode = process.argv[2] || 'all';

const seek = (page, ms, overrides = {}) =>
  page.evaluate(([t, o]) => {
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = o[a.animationName] ?? t;
    }
  }, [ms, overrides]);

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined;
  const browser = await chromium.launch({ proxy });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(here, 'poster.html'));
  await page.evaluate(() => document.fonts.ready);
  const fontOk = await page.evaluate(() => document.fonts.check('850 40px Inter'));
  if (!fontOk) console.warn('Warning: Inter did not load; output will use a fallback font.');
  const poster = page.locator('.ns');

  if (mode === 'still' || mode === 'all') {
    // Everything filled in, headline on "naukri.", swoosh drawn.
    await seek(page, 7000, { nsWords: 1000, nsSwoosh: 1500 });
    await poster.screenshot({ path: path.join(out, 'naukriswitch-waitlist.png') });
    const hi = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
    await hi.goto('file://' + path.join(here, 'poster.html'));
    await hi.evaluate(() => document.fonts.ready);
    await seek(hi, 7000, { nsWords: 1000, nsSwoosh: 1500 });
    await hi.locator('.ns').screenshot({ path: path.join(out, 'naukriswitch-waitlist@2x.png') });
    await hi.close();
    console.log('still done');
  }

  if (mode === 'video' || mode === 'all') {
    const frames = path.join(out, 'frames');
    fs.rmSync(frames, { recursive: true, force: true });
    fs.mkdirSync(frames);
    for (let i = 0; i < FPS * SECONDS; i++) {
      await seek(page, (i * 1000) / FPS);
      await poster.screenshot({ path: path.join(frames, `f${String(i).padStart(4, '0')}.png`) });
    }
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(frames, 'f%04d.png'),
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
      path.join(out, 'naukriswitch-waitlist.mp4')]);
    fs.rmSync(frames, { recursive: true, force: true });
    console.log('video done');
  }
  await browser.close();
})();

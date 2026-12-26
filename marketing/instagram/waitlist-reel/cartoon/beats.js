/* global __dirname */
// Writes the timing of each beat and line of speech, for act.py.   node beats.js out.json
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch(), all = {};
  for (const reel of ['jhooth', 'dost', 'sharma', 'scooter', 'tota']) {
    const p = await b.newPage();
    await p.goto(`file://${path.join(__dirname, '..', 'hinglish.html')}?reel=${reel}`, { waitUntil: 'commit' });
    await p.waitForFunction('window.BEATTIMES', null, { timeout: 60000 });
    all[reel] = await p.evaluate('window.BEATTIMES');
  }
  fs.writeFileSync(process.argv[2], JSON.stringify(all));
  await b.close();
})();

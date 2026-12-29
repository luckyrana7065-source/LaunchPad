import { expect, test, type Page } from '@playwright/test';

// Phones people use: a small Android, a common Android, an iPhone. And a laptop.
const WIDTHS = [320, 360, 390, 1280];
const LONG_TITLE = 'Sr. Site Reliability Engineer (Linux/Network Troubleshooting/Automation)';

/** How far the page reaches past the right edge of the screen (0 when nothing scrolls sideways). */
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** The job pages the board links to. */
async function jobLinks(page: Page): Promise<string[]> {
  await page.goto('/jobs/');
  const hrefs = await page.locator('main a[href^="/jobs/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
  return [...new Set(hrefs.filter((h) => /^\/jobs\/[0-9a-f-]{36}\/$/.test(h)))];
}

for (const width of [320, 360, 390]) {
  test(`a long title wraps inside a ${width}px screen, after its slash, with the company and facts in view`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto('/jobs/');
    await page.getByRole('link', { name: LONG_TITLE }).first().click();
    const title = page.getByRole('heading', { level: 1, name: LONG_TITLE });
    await expect(title).toBeVisible();

    const box = (await title.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    // Whole: no part of a word is cut off inside the heading.
    expect(await title.evaluate((h) => h.scrollWidth - h.clientWidth)).toBe(0);
    // It wraps onto more lines rather than running off the screen: after the slash, with
    // "Automation)" whole on its line rather than cut in two.
    expect(box.height).toBeGreaterThan(80);
    const automationLines = await title.evaluate((h) => {
      const walker = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const at = n.textContent!.indexOf('Automation)');
        if (at < 0) continue;
        const range = document.createRange();
        range.setStart(n, at);
        range.setEnd(n, at + 'Automation)'.length);
        return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
      }
      return -1;
    });
    expect(automationLines).toBe(1);

    for (const text of ['Zscaler', 'Found by NaukriSwitch', 'Bangalore, IND · Hybrid', 'Terraform']) {
      const b = (await page.getByText(text, { exact: true }).first().boundingBox())!;
      expect(b.x + b.width, `${text} inside the screen`).toBeLessThanOrEqual(width);
    }
    const apply = (await page.getByRole('link', { name: 'Apply on company site' }).boundingBox())!;
    expect(apply.x + apply.width, 'Apply inside the screen').toBeLessThanOrEqual(width);
    expect(await overflow(page)).toBe(0);
  });
}

for (const width of WIDTHS) {
  test(`nothing scrolls sideways at ${width}px: the board and every job on it`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const links = await jobLinks(page);
    expect(links.length, 'the board lists every job from the database').toBe(4);
    expect(await overflow(page), '/jobs/').toBe(0);
    for (const href of links) {
      await page.goto(href);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await overflow(page), href).toBe(0);
    }
  });
}

import { expect, test } from '@playwright/test';

// The site moved from naukriswitch.com to aspirole.com (owner, 2027-01-01; docs/domain-move.md).
// Everything search engines and people read from the built site names the new address: the canonical
// links, the sitemap and robots.txt, each job's page, the contact emails and the legal pages.
const SITE = 'https://aspirole.com';
const PAGES = ['/', '/jobs/', '/employers/', '/pro/', '/privacy/', '/terms/', '/refunds/', '/delete-account/', '/employer/', '/admin/'];

test('robots.txt and the sitemap point search engines at aspirole.com', async ({ request }) => {
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  expect(robots).toContain(`Host: ${SITE}`);

  const sitemap = await (await request.get('/sitemap.xml')).text();
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(locs).toContain(`${SITE}/`);
  expect(locs.filter((l) => /\/jobs\/[0-9a-f-]{36}\/$/.test(l)).length).toBeGreaterThan(0);
  for (const loc of locs) expect(loc.startsWith(`${SITE}/`), loc).toBe(true);
});

test('each page says it lives at aspirole.com, and none names the old address', async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path);
    const html = await page.content();
    expect(html, path).not.toMatch(/naukriswitch\.com/i);
    const canonical = await page.locator('link[rel="canonical"]').first().getAttribute('href').catch(() => null);
    if (canonical) expect(canonical.startsWith(SITE), `${path}: ${canonical}`).toBe(true);
  }
  await page.goto('/');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /^https:\/\/aspirole\.com\/?$/);
});

test('a job’s page gives search engines its aspirole.com address', async ({ page, request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const job = sitemap.match(/<loc>https:\/\/aspirole\.com(\/jobs\/[0-9a-f-]{36}\/)<\/loc>/)?.[1];
  expect(job).toBeTruthy();
  await page.goto(job!);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${SITE}${job}`);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', `${SITE}${job}`);
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  const posting = ld.map((t) => JSON.parse(t)).find((d) => d['@type'] === 'JobPosting');
  expect(posting?.url).toBe(`${SITE}${job}`);
});

test('people are told to write to @aspirole.com, and where to pay', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('a[href="mailto:admin@aspirole.com"]').first()).toBeAttached();
  await page.goto('/privacy/');
  await expect(page.getByText('luckyrana@aspirole.com').first()).toBeVisible();
  await page.goto('/refunds/');
  await expect(page.getByText('You pay once, on aspirole.com/pro', { exact: false })).toBeVisible();
});

test('the employer portal’s header links home as aspirole.com', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/employer/');
  await expect(page.getByRole('banner').getByRole('link', { name: 'aspirole.com', exact: true })).toBeVisible();
});

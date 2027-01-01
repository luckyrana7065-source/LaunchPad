import { expect, test } from '@playwright/test';

// A lawyer reviewed the privacy notice and the terms (owner, 2027-01-01). The built site shows them
// whole, with their date, and without the "Draft: not yet reviewed by a lawyer." note.
for (const [path, title] of [
  ['/privacy/', 'Privacy notice'],
  ['/terms/', 'Terms of use'],
] as const) {
  test(`${title} shows no draft note, on a phone and a desktop`, async ({ page }) => {
    for (const width of [360, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await expect(page.getByText(/^Last updated \d{1,2} \w+ \d{4}$/)).toBeVisible();
      await expect(page.getByText(/not yet reviewed by a lawyer/i)).toHaveCount(0);
      await expect(page.getByText(/^Draft\b/)).toHaveCount(0);
      expect(await page.getByRole('heading', { level: 2 }).count()).toBeGreaterThan(5);
    }
  });
}

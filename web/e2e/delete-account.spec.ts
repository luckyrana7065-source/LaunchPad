import { expect, test } from '@playwright/test';

// What the website tells someone about deleting their account: everything goes at once, except how
// many free uses they had that month, kept for 30 days. The page and the privacy notice agree.
test('the delete page lists the 30-day record under What is kept, readable on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/delete-account/');
  const kept = page.getByRole('region', { name: 'What is kept' });
  const item = kept.getByRole('listitem').filter({ hasText: 'For 30 days: how many free uses you had that month' });
  await expect(item).toBeVisible();
  await expect(item).toContainText('can’t be turned back into it');
  await expect(item).toContainText('doesn’t restart the month’s free uses');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
});

test('the privacy notice says the same, with its new date', async ({ page }) => {
  await page.goto('/privacy/');
  await expect(page.getByText('One thing is kept for 30 days after you delete your account', { exact: false })).toBeVisible();
  await expect(page.getByText('Last updated 30 December 2026')).toBeVisible();
});

test('the delete page and the privacy notice name the mobile number, and what it is for', async ({ page }) => {
  await page.goto('/delete-account/');
  await expect(page.getByRole('listitem').filter({ hasText: 'Your account: your name, email, mobile number and how you sign in.' })).toBeVisible();
  await page.goto('/privacy/');
  await expect(page.getByText('Mobile number, if you give it:', { exact: false })).toBeVisible();
  await expect(page.getByText('Never for marketing, and it is never shown to employers.', { exact: false })).toBeVisible();
});

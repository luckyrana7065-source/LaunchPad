import { expect, test } from '@playwright/test';

// The app's Open jobs feed, from the built website and the stand-in database (fake-db.mjs): the
// newest jobs with their posts, and how many are live in all, which the app shows on Open jobs.
test('the app\'s feed carries the live jobs, how many there are, and a fingerprint that matches its version', async ({ request }) => {
  const feed = await (await request.get('/api/open-jobs/')).json();
  expect(feed.version).toBe(1);
  expect(feed.total).toBe(4);
  expect(feed.jobs).toHaveLength(4);
  expect(feed.jobs.every((j: { description_text?: string }) => typeof j.description_text === 'string' && j.description_text.length > 0)).toBe(true);

  const version = await (await request.get('/api/open-jobs/version/')).json();
  expect(version).toEqual({ version: 1, etag: feed.etag });
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { biggestDrop, change, duration, GOALS, type Insights, pct, rate, STEPS, suggestions } from './insights.ts';
import { sampleInsights } from './insights-sample.ts';

const NOW = new Date('2027-01-20T06:00:00Z');
/** The dashboard before anyone signs up. */
const empty = (): Insights => ({
  ...sampleInsights(30, NOW),
  people: { total: 0, new: 0, new_before: 0, active: 0, active_before: 0, today: 0, dau: 0, wau: 0, mau: 0 },
  retention: { next_day: { of: 0, came: 0 }, week_1: { of: 0, came: 0 }, week_4: { of: 0, came: 0 } },
  journey: (Object.keys(STEPS) as (keyof typeof STEPS)[]).map((key) => ({ key, reached: 0, from: 0, continued: 0, median_hours: null })),
  features: [],
  finishing: { interview: { started: 0, finished: 0 }, sprints: { started: 0, finished: 0 }, skill_tests: { started: 0, finished: 0 } },
  fit: { low: 0, mid: 0, high: 0 },
  problems: [],
  ai: [],
  money: { pro: 0, checkouts: 0, buyers: 0, revenue_inr: 0, at_limit: 0, at_limit_by: [] },
});
const ids = (d: Insights) => suggestions(d).map((s) => s.id);

test('with nobody signed up, the only advice is to get people in', () => {
  assert.deepEqual(ids(empty()), ['start']);
  assert.equal(biggestDrop(empty()), null);
});

test('a handful of people gives no percentages as advice', () => {
  const d = empty();
  d.people = { ...d.people, total: 3, new: 3, active: 3 };
  d.journey[1] = { key: 'agreed', reached: 1, from: 3, continued: 1, median_hours: 1 };
  d.retention.next_day = { of: 3, came: 0 };
  assert.deepEqual(ids(d), ['more-people']);
});

test('the step losing most people comes first, with the numbers behind it', () => {
  const d = sampleInsights(30, NOW);
  const [first] = suggestions(d);
  assert.equal(first!.id, 'step-resume');
  assert.equal(first!.tone, 'fix');
  assert.match(first!.why, /made a résumé \(\d+%\)\. Our goal is 70%/);
  assert.equal(biggestDrop(d)!.key, 'resume');
});

test('a step that meets its goal is not a problem', () => {
  const d = sampleInsights(30, NOW);
  d.journey = d.journey.map((s) => ({ ...s, continued: s.from }));
  assert.ok(!ids(d).some((id) => id.startsWith('step-')));
});

test('coming back the next day: advice below the goal, praise at it', () => {
  const d = sampleInsights(30, NOW);
  d.retention.next_day = { of: 20, came: 2 };
  assert.equal(suggestions(d).find((s) => s.id === 'next-day')!.tone, 'fix');
  d.retention.next_day = { of: 20, came: 20 * GOALS.nextDay };
  assert.ok(ids(d).includes('next-day-good') && !ids(d).includes('next-day'));
});

test('failing AI, unfinished payments and limits are pointed out', () => {
  const d = sampleInsights(30, NOW);
  d.ai = [{ key: 'job_screenshot', calls: 40, failed: 10, p50_ms: 1000, p90_ms: 30_000, cost_inr: 1, up: 1, down: 9 }];
  d.money = { ...d.money, checkouts: 6, buyers: 1, at_limit: 3 };
  for (const id of ['ai-failed-job_screenshot', 'ai-slow-job_screenshot', 'ai-quality-job_screenshot', 'checkout', 'at-limit']) assert.ok(ids(d).includes(id), id);
});

test('every step after the first can say what to try', () => {
  for (const [key, step] of Object.entries(STEPS)) if (key !== 'signed_up') assert.ok(step.fixes.length >= 2 && step.title, key);
});

test('example numbers hold together for every period', () => {
  for (const days of [7, 30, 90, null]) {
    const d = sampleInsights(days, NOW);
    assert.equal(d.daily.at(-1)!.day, '2027-01-20');
    for (const s of d.journey) assert.ok(s.continued <= s.from || s.key === 'signed_up', s.key);
    for (const f of d.features) assert.ok(f.people <= d.people.active && f.repeat <= f.people, f.key);
    for (const c of d.cohorts) assert.ok(c.active.every((n) => n <= c.size));
  }
});

test('numbers in words', () => {
  assert.equal(pct(rate(0, 0)), '–');
  assert.equal(pct(rate(1, 3)), '33%');
  assert.equal(change(5, 0, true), null);
  assert.equal(change(15, 10, true), 0.5);
  assert.equal(change(15, 10, false), null);
  assert.equal(duration(0.2), 'within an hour');
  assert.equal(duration(1), 'about 1 hour');
  assert.equal(duration(72), 'about 3 days');
});

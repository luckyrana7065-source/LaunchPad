import { assertEquals } from 'jsr:@std/assert@1';
import type { AiFeature } from '../../_shared/contracts/ai-api.ts';
import { GOOD_ENOUGH_SCORE, MIN_RATINGS, type ReasonRow, scoreFeatures, selectFeature, type WeeklyRow, windowStart } from './select.ts';

const versions: Record<AiFeature, string> = {
  resume_structure: 'aaaa0001',
  resume_rewrite: 'bbbb0001',
  resume_summary: 'cccc0001',
  job_screenshot: 'dddd0001',
  resume_tailor: 'eeee0001',
  interview_questions: 'ffff0001',
  interview_feedback: 'ffff0002',
  sprint_lesson: 'ffff0003',
  sprint_task: 'ffff0004',
  skill_check: 'ffff0005',
};

function row(feature: AiFeature, counts: Partial<Record<'up' | 'down' | 'acc' | 'rej', number>>, extra: Partial<WeeklyRow> = {}): WeeklyRow {
  return {
    week: '2026-12-07',
    feature,
    prompt_version: versions[feature],
    answers: 100,
    failed_calls: 1,
    thumbs_up: counts.up ?? 0,
    thumbs_down: counts.down ?? 0,
    accepted: counts.acc ?? 0,
    rejected: counts.rej ?? 0,
    ...extra,
  };
}

const base = { currentVersions: versions, since: '2026-11-16', reasons: [] as ReasonRow[] };

Deno.test('windowStart is the Monday four weeks before the current week', () => {
  assertEquals(windowStart(new Date('2026-12-21T03:17:00Z')), '2026-11-23'); // a Monday
  assertEquals(windowStart(new Date('2026-12-19T12:00:00Z')), '2026-11-16'); // a Saturday
  assertEquals(windowStart(new Date('2026-12-20T23:59:00Z')), '2026-11-16'); // a Sunday
});

Deno.test('picks the feature with the lowest of its two rates', () => {
  const weekly = [
    row('resume_structure', { up: 30, down: 10, acc: 40, rej: 10 }), // 75%, 80% -> 75%
    row('resume_rewrite', { up: 35, down: 5, acc: 20, rej: 20 }), // 87.5%, 50% -> 50%
    row('resume_summary', { up: 20, down: 20 }), // 50%, no accept data -> 50%, fewer ratings
  ];
  const pick = selectFeature({ ...base, weekly });
  assertEquals(pick?.feature, 'resume_rewrite');
  assertEquals(pick?.score, 0.5);
  assertEquals(pick?.ratings, 80);
});

Deno.test('a rate with no data is ignored, not counted as zero', () => {
  const [s] = scoreFeatures({ ...base, weekly: [row('resume_summary', { up: 27, down: 3 })] });
  assertEquals(s.feature, 'resume_summary');
  assertEquals(s.acceptRate, null);
  assertEquals(s.score, 0.9);
});

Deno.test(`needs ${MIN_RATINGS} ratings for the current prompt version, within the window`, () => {
  const weekly = [
    row('resume_structure', { up: 1, down: MIN_RATINGS - 2 }), // one short
    row('resume_structure', { up: 0, down: 100 }, { prompt_version: 'old00000' }), // an older prompt
    row('resume_structure', { up: 0, down: 100 }, { week: '2026-11-09' }), // before the window
  ];
  assertEquals(selectFeature({ ...base, weekly }), null);
  const s = scoreFeatures({ ...base, weekly }).find((x) => x.feature === 'resume_structure')!;
  assertEquals(s.ratings, MIN_RATINGS - 1);
  assertEquals(s.skipped?.includes('ratings'), true);

  weekly.push(row('resume_structure', { down: 1 }, { week: '2026-12-14' }));
  assertEquals(selectFeature({ ...base, weekly })?.feature, 'resume_structure');
});

Deno.test(`returns null when the worst feature already scores ${GOOD_ENOUGH_SCORE} or more`, () => {
  const weekly = [row('resume_structure', { up: 85, down: 15 }), row('resume_rewrite', { acc: 90, rej: 10 })];
  assertEquals(selectFeature({ ...base, weekly }), null);
  weekly.push(row('resume_summary', { up: 84, down: 16 }));
  assertEquals(selectFeature({ ...base, weekly })?.feature, 'resume_summary');
});

Deno.test('a skipped feature (no evals) is never picked, even when it is the worst', () => {
  const weekly = [row('job_screenshot', { up: 5, down: 95 }), row('resume_rewrite', { up: 60, down: 40 })];
  const skip = { job_screenshot: 'no eval cases yet' };
  assertEquals(selectFeature({ ...base, weekly, skip })?.feature, 'resume_rewrite');
  assertEquals(selectFeature({ ...base, weekly: [weekly[0]], skip }), null);
  const scores = scoreFeatures({ ...base, weekly, skip });
  assertEquals(scores.find((s) => s.feature === 'job_screenshot')?.skipped, 'no eval cases yet');
});

Deno.test('counts arriving as strings are read as numbers; weeks are sorted', () => {
  const weekly = [
    row('resume_rewrite', { up: 10, down: 10 }, { week: '2026-12-14', thumbs_up: '10', thumbs_down: '10' }),
    row('resume_rewrite', { up: 5, down: 15 }, { week: '2026-11-30T00:00:00' }),
  ];
  const pick = selectFeature({ ...base, weekly })!;
  assertEquals(pick.ratings, 40);
  assertEquals(pick.score, 15 / 40);
  assertEquals(pick.weeks.map((w) => w.week), ['2026-11-30', '2026-12-14']);
});

Deno.test('top reasons are for the picked feature and current version, most frequent first', () => {
  const weekly = [row('resume_rewrite', { up: 10, down: 30 })];
  const reasons: ReasonRow[] = [
    { feature: 'resume_rewrite', prompt_version: versions.resume_rewrite, reason: 'too_generic', times: 4 },
    { feature: 'resume_rewrite', prompt_version: versions.resume_rewrite, reason: 'made_up', times: '9' },
    { feature: 'resume_rewrite', prompt_version: 'old00000', reason: 'too_long', times: 50 },
    { feature: 'resume_structure', prompt_version: versions.resume_structure, reason: 'inaccurate', times: 70 },
  ];
  assertEquals(selectFeature({ ...base, weekly, reasons })?.topReasons, [
    { reason: 'made_up', count: 9 },
    { reason: 'too_generic', count: 4 },
  ]);
});

Deno.test('ratings on another form of the same rules (the streamed summary) count with the current prompt', () => {
  const stream = 'cccc0002';
  const weekly = [
    row('resume_summary', { up: 5, down: 10 }), // one-shot summary
    row('resume_summary', { up: 5, down: 15, acc: 4, rej: 6 }, { prompt_version: stream }), // same week, streamed
  ];
  const reasons: ReasonRow[] = [
    { feature: 'resume_summary', prompt_version: versions.resume_summary, reason: 'too_generic', times: 3 },
    { feature: 'resume_summary', prompt_version: stream, reason: 'too_generic', times: 4 },
    { feature: 'resume_summary', prompt_version: 'old00000', reason: 'too_long', times: 99 },
  ];
  assertEquals(selectFeature({ ...base, weekly, reasons }), null, 'without the stream version: too few ratings');
  const pick = selectFeature({ ...base, weekly, reasons, alsoVersions: { resume_summary: [stream] } });
  assertEquals(pick?.feature, 'resume_summary');
  assertEquals(pick?.ratings, 45);
  assertEquals(pick?.weeks.length, 1, 'the two versions are summed per week');
  assertEquals(pick?.weeks[0].thumbsDown, 25);
  assertEquals(pick?.topReasons, [{ reason: 'too_generic', count: 7 }]);
});

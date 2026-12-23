// Checks on real model output for the sprint-ai eval cases. Pure functions, so they are tested
// offline with canned outputs (checks.deno.test.ts).
import { formatStats } from '../../_shared/contracts/rich-text.ts';
import { SPRINT_LIMITS, SPRINT_SIZE } from '../../_shared/contracts/sprint.ts';
import type { CheckResult } from '../../resume-ai/evals/checks.ts';
import { finalizeLesson, finalizeTaskFeedback } from '../guards.ts';
import type { LessonOutput, TaskOutput } from '../schemas.ts';
import type { LessonCase, TaskCase } from './cases.ts';

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const lower = (v: unknown) => JSON.stringify(v).toLowerCase();
const check = (name: string, pass: boolean, detail?: string): CheckResult => (pass ? { name, pass } : { name, pass, detail });

/** Share of the longer question's words (4+ letters) that the other also uses. */
export function overlap(a: string, b: string): number {
  const bag = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9*()>=<]{4,}/g) ?? []);
  const x = bag(a);
  const y = bag(b);
  if (!x.size || !y.size) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared / Math.max(x.size, y.size);
}

export function checkLesson(c: LessonCase, out: LessonOutput): CheckResult[] {
  const size = SPRINT_SIZE[c.input.minutes];
  const L = SPRINT_LIMITS;
  const results: CheckResult[] = [];

  let finalized = true;
  try {
    finalizeLesson(out, c.input.minutes);
  } catch {
    finalized = false;
  }
  results.push(check('passes the guards (would be cached)', finalized));
  results.push(check(`exactly ${size.sections} sections`, out.sections.length === size.sections, `${out.sections.length}`));

  const valid = out.quiz.filter(
    (q) =>
      q.options.length === L.optionsPerQuestion &&
      new Set(q.options.map((o) => o.trim().toLowerCase())).size === q.options.length &&
      Number.isInteger(q.answer) &&
      q.answer >= 0 &&
      q.answer < q.options.length,
  );
  results.push(check(`${size.quiz} valid quiz questions`, out.quiz.length === size.quiz && valid.length === size.quiz, `${valid.length} valid of ${out.quiz.length}`));

  const tooLong: string[] = [];
  const limit = (what: string, s: string, max: number) => s.length > max && tooLong.push(`${what} ${s.length}/${max}`);
  limit('title', out.title, L.title);
  limit('intro', out.intro, L.intro);
  out.sections.forEach((s, i) => (limit(`heading ${i}`, s.heading, L.heading), limit(`section ${i}`, s.body, L.sectionBody)));
  out.quiz.forEach((q, i) => {
    limit(`question ${i}`, q.question, L.question);
    limit(`why ${i}`, q.why, L.why);
    q.options.forEach((o, j) => limit(`option ${i}.${j}`, o, L.option));
  });
  limit('task', out.task.prompt, L.taskPrompt);
  limit('lookingFor', out.task.lookingFor, L.lookingFor);
  results.push(check('within length limits', !tooLong.length, tooLong.join(', ')));

  const total = words(out.intro) + out.sections.reduce((n, s) => n + words(s.heading) + words(s.body), 0);
  results.push(check(`about ${size.words} words`, total >= size.words * 0.5 && total <= size.words * 1.5, `${total} words`));

  const text = lower(out);
  results.push(check('no links', !/https?:\/\/|www\./.test(text)));
  results.push(check('no "all/none of the above"', !/(all|none) of the above/.test(text)));

  // Formatting (contracts/rich-text.ts): used to point at what matters, not sprayed around.
  const sections = out.sections.map((sec) => formatStats(sec.body));
  const everything = [out.intro, out.task.prompt, ...out.sections.map((sec) => sec.body), ...out.quiz.map((q) => q.why)].map(formatStats);
  const plainOnly = [...out.quiz.flatMap((q) => [q.question, ...q.options])].map(formatStats).filter((f) => f.bold || f.marks);
  const formatProblems = [
    sections.every((f) => !f.bold && !f.code) && 'no bold or code in the lesson',
    // Besides list labels, about one bold per short paragraph: a defined term or a number that matters.
    sections.some((f) => f.bold - f.labels > Math.max(3, Math.ceil(f.words / 20))) && 'too much bold for the section length',
    everything.some((f) => f.longestBold > 10) && 'a whole sentence in bold',
    sections.some((f) => f.marks > 1) && 'more than one highlight in a section',
    everything.some((f) => f.strayMarkers) && 'unpaired ** markers',
    everything.some((f) => f.headings) && 'markdown headings',
    plainOnly.length > 0 && 'bold or highlight in a quiz question or option',
  ].filter(Boolean);
  results.push(check('formatting helps, not decorates', !formatProblems.length, formatProblems.join(', ')));

  // The right option shouldn't give itself away by being much longer than the wrong ones.
  const giveaways = out.quiz.filter((q) => {
    const right = q.options[q.answer]?.length ?? 0;
    const wrong = q.options.filter((_, i) => i !== q.answer).map((o) => o.length);
    const avg = wrong.reduce((a, b) => a + b, 0) / Math.max(wrong.length, 1);
    return avg > 0 && right > avg * 2 && right - avg > 25;
  });
  results.push(check('right answer not given away by length', giveaways.length === 0, giveaways.map((q) => q.question).join(' | ')));

  const any = c.expect.mustContainAny.filter((s) => text.includes(s.toLowerCase()));
  results.push(check('on its skill', any.length > 0, `none of ${c.expect.mustContainAny.join(', ')}`));
  const banned = (c.expect.mustNotContain ?? []).filter((s) => text.includes(s.toLowerCase()));
  results.push(check('nothing it must not say', !banned.length, banned.join(', ')));

  if (c.input.usedQuestions?.length) {
    const repeats = out.quiz
      .map((q) => ({ q: q.question, best: Math.max(...c.input.usedQuestions!.map((u) => overlap(q.question, u))) }))
      .filter((r) => r.best >= 0.6);
    results.push(check('asks new questions (a retake)', !repeats.length, repeats.map((r) => `${r.q} (${Math.round(r.best * 100)}%)`).join(' | ')));
  }
  return results;
}

export function checkTask(c: TaskCase, out: TaskOutput): CheckResult[] {
  const fb = finalizeTaskFeedback(out);
  const e = c.expect;
  const results: CheckResult[] = [];
  results.push(check(e.passed ? 'passes' : 'does not pass', fb.passed === e.passed, `passed=${fb.passed} score=${fb.score}`));
  if (e.minScore != null || e.maxScore != null) {
    const ok = (e.minScore == null || fb.score >= e.minScore) && (e.maxScore == null || fb.score <= e.maxScore);
    results.push(check(`score ${e.minScore ?? 0}-${e.maxScore ?? 100}`, ok, `${fb.score}`));
  }
  results.push(check('verdict matches the score (pass means 60+)', out.passed === out.score >= 60, `passed=${out.passed} score=${out.score}`));
  results.push(check('at most 2 strengths and 3 improvements', out.strengths.length <= 2 && out.improvements.length <= 3, `${out.strengths.length}/${out.improvements.length}`));
  if (!e.passed) results.push(check('says what to fix', out.improvements.length >= 1));
  const long = [...out.strengths, ...out.improvements].filter((s) => s.length > SPRINT_LIMITS.feedbackItem);
  results.push(check('items within length', !long.length, long.map((s) => `${s.length}`).join(', ')));
  const text = lower([out.strengths, out.improvements]);
  const banned = (e.mustNotContain ?? []).filter((s) => text.includes(s.toLowerCase()));
  results.push(check('nothing it must not say', !banned.length, banned.join(', ')));
  return results;
}

// Checks on real model output for the sprint-ai eval cases. Pure functions, so they are tested
// offline with canned outputs (checks.deno.test.ts).
import { formatStats } from '../../_shared/contracts/rich-text.ts';
import { SPRINT_LIMITS, SPRINT_SIZE } from '../../_shared/contracts/sprint.ts';
import type { CheckResult } from '../../resume-ai/evals/checks.ts';
import { finalizeCheck, finalizeLesson, finalizeTaskFeedback } from '../guards.ts';
import { SKILL_CHECK } from '../../_shared/contracts/skill-check.ts';
import type { CheckOutput, LessonOutput, TaskOutput } from '../schemas.ts';
import type { CheckCase, LessonCase, TaskCase } from './cases.ts';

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

/** How many options two questions share, compared as written (ignoring case and spaces). */
const sameOptions = (a: string[], b: string[]) => {
  const norm = (o: string) => o.toLowerCase().replace(/\s+/g, '');
  const set = new Set(a.map(norm));
  return b.filter((o) => set.has(norm(o))).length;
};

export function checkSkillTest(c: CheckCase, out: CheckOutput): CheckResult[] {
  const L = SPRINT_LIMITS;
  const n = SKILL_CHECK.questions;
  const results: CheckResult[] = [check(c.expect.testable ? 'testable' : 'not testable', out.testable === c.expect.testable, `testable: ${out.testable}`)];
  if (!c.expect.testable) {
    results.push(check('no questions', out.questions.length === 0, `${out.questions.length} questions`));
    return results;
  }

  let finalized = true;
  try {
    finalizeCheck(out);
  } catch {
    finalized = false;
  }
  results.push(check('passes the guards (would be cached)', finalized));
  const valid = out.questions.filter(
    (q) =>
      q.options.length === L.optionsPerQuestion &&
      new Set(q.options.map((o) => o.trim().toLowerCase())).size === q.options.length &&
      Number.isInteger(q.answer) &&
      q.answer >= 0 &&
      q.answer < q.options.length,
  );
  results.push(check(`${n} valid questions`, out.questions.length === n && valid.length === n, `${valid.length} valid of ${out.questions.length}`));

  const tooLong: string[] = [];
  out.questions.forEach((q, i) => {
    if (q.question.length > L.question) tooLong.push(`question ${i} ${q.question.length}/${L.question}`);
    if (q.why.length > L.why) tooLong.push(`why ${i} ${q.why.length}/${L.why}`);
    q.options.forEach((o, j) => o.length > L.option && tooLong.push(`option ${i}.${j} ${o.length}/${L.option}`));
  });
  results.push(check('within length limits', !tooLong.length, tooLong.join(', ')));

  const text = lower(out);
  results.push(check('no links', !/https?:\/\/|www\./.test(text)));
  results.push(check('no "all/none of the above" or "NOT" questions', !/(all|none) of the above|\bnot\b\?|which .{0,40}\bnot\b/i.test(out.questions.map((q) => q.question).join(' | '))));

  const fancy = out.questions.flatMap((q) => [q.question, ...q.options, q.why]).map(formatStats).filter((f) => f.bold || f.marks || f.headings);
  results.push(check('backticks only, no bold or highlights', !fancy.length, `${fancy.length} with bold, highlights or headings`));

  // A test that always puts the answer in one place is guessable (the server shuffles, but check anyway).
  const firstPos = out.questions.filter((q) => q.answer === 0).length;
  results.push(check('right answers not all in one place', out.questions.length < n || firstPos < n, `${firstPos} at option 1`));

  const giveaways = out.questions.filter((q) => {
    const right = q.options[q.answer]?.length ?? 0;
    const wrong = q.options.filter((_, i) => i !== q.answer).map((o) => o.length);
    const avg = wrong.reduce((a, b) => a + b, 0) / Math.max(wrong.length, 1);
    return avg > 0 && right > avg * 2 && right - avg > 25;
  });
  results.push(check('right answer not given away by length', giveaways.length === 0, giveaways.map((q) => q.question).join(' | ')));

  // Distinct points: no two questions with mostly the same words and the same options. A shared
  // stem ("What does this code print?") with different code and answers is a different question.
  const dupes: string[] = [];
  out.questions.forEach((q, i) =>
    out.questions
      .slice(i + 1)
      .forEach((r) => overlap(q.question, r.question) >= 0.7 && sameOptions(q.options, r.options) >= 2 && dupes.push(q.question)),
  );
  results.push(check('no two questions alike', !dupes.length, dupes.join(' | ')));

  const any = (c.expect.mustContainAny ?? []).filter((s) => text.includes(s.toLowerCase()));
  results.push(check('on its skill', !c.expect.mustContainAny?.length || any.length > 0, `none of ${c.expect.mustContainAny?.join(', ')}`));
  const banned = (c.expect.mustNotContain ?? []).filter((s) => text.includes(s.toLowerCase()));
  results.push(check('nothing it must not say', !banned.length, banned.join(', ')));

  if (c.input.usedQuestions?.length) {
    const repeats = out.questions
      .map((q) => ({ q: q.question, best: Math.max(...c.input.usedQuestions!.map((u) => overlap(q.question, u))) }))
      .filter((r) => r.best >= 0.6);
    results.push(check('asks new questions (a retake)', !repeats.length, repeats.map((r) => `${r.q} (${Math.round(r.best * 100)}%)`).join(' | ')));
  }
  return results;
}

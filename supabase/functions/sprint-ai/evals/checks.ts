// Checks on real model output for the sprint-ai test cases. Pure functions, tested offline with canned
// outputs (checks.deno.test.ts) and with every case's reference answer (suites.deno.test.ts). Whether a
// lesson's facts are true can't be checked by a rule: a second model looks at that (_tools/evals).
import { formatStats } from '../../_shared/contracts/rich-text.ts';
import { SKILL_CHECK } from '../../_shared/contracts/skill-check.ts';
import { type QuizQuestion, SPRINT_LIMITS, SPRINT_SIZE } from '../../_shared/contracts/sprint.ts';
import { isHindi, wordCount } from '../../_shared/evals/faithful.ts';
import { check, type CheckResult, foundIn, missingGroups, serious } from '../../_shared/evals/result.ts';
import { aboutEnglish, harsh } from '../../_shared/evals/tone.ts';
import { finalizeCheck, finalizeLesson, finalizeTaskFeedback } from '../guards.ts';
import type { CheckOutput, LessonOutput, TaskOutput } from '../schemas.ts';
import type { CheckCase, LessonCase, TaskCase } from './cases.ts';

const lower = (v: unknown) => JSON.stringify(v).toLowerCase();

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

const kept = (finalize: () => unknown): boolean => {
  try {
    finalize();
    return true;
  } catch {
    return false;
  }
};

/** A text without its code, where "$B$2" or "!" mean something else. */
const prose = (s: string) => s.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/`[^`\n]*`/g, ' ');

/** "80% of employers…", "studies show…": the prompts allow no statistics, and nobody could check one. */
const STATISTIC = /\b\d{1,3}(\.\d+)?\s?(%|per ?cent) of (all |most |the |indian )?(compan|employer|business|job|people|worker|recruiter|customer|student|fresher|office)\w*|\b(studies|surveys?|research) (show|say|suggest|found)s?\b/i;
const VERSION = /\b(excel|word|powerpoint|office|windows|python|java|react|angular|tally ?prime|autocad|power bi|photoshop|android) (19|20)?\d+(\.\d+)*\b(?! (rows?|columns?|cells?|files?|steps?|times?|people|days?|hours?|minutes?|lines?|skills?))/i;
const OTHER_MONEY = /[€£]\s?\d|\$\s?\d|\bdollars?\b/i;
/** Exercises that need more than a phone and a few typed lines. */
const NEEDS_MORE_THAN_A_PHONE = /\b(download|install the|open (excel|your laptop|your computer|the file|a file)|on your (laptop|computer)|search (online|the internet)|on the internet|watch (a|the) video|take a (photo|screenshot)|upload (your|a|the) (file|photo|screenshot))\b/i;

/** The same answer however it is typed: "₹1,000", "₹ 1000" and "1000". */
const asOption = (o: string) => o.toLowerCase().replace(/[\s,₹`"“”'’.]+/g, '');
const numbersIn = (s: string) => (s.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, ''));
/** The number an option is, when it holds exactly one: "₹1,180" is 1180. */
const numberIn = (o: string) => (numbersIn(o).length === 1 ? numbersIn(o)[0] : undefined);

/** Checks on any set of multiple-choice questions. */
function quizChecks(quiz: readonly QuizQuestion[], wanted: number): CheckResult[] {
  const L = SPRINT_LIMITS;
  const valid = quiz.filter(
    (q) => q.options.length === L.optionsPerQuestion && q.options.every((o) => o.trim()) && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length,
  );
  const twins = quiz.filter((q) => new Set(q.options.map((o) => asOption(o) || o)).size !== q.options.length);
  // The right option shouldn't give itself away by being much longer than the wrong ones.
  const giveaways = quiz.filter((q) => {
    const right = q.options[q.answer]?.length ?? 0;
    const wrong = q.options.filter((_, i) => i !== q.answer).map((o) => o.length);
    const avg = wrong.reduce((a, b) => a + b, 0) / Math.max(wrong.length, 1);
    return avg > 0 && right > avg * 2 && right - avg > 25;
  });
  // Where every option is a number, the explanation works towards one of them: it must be the marked one.
  // A number that is already in the question says nothing.
  const contradicted = quiz.filter((q) => {
    const numbers = q.options.map(numberIn);
    if (numbers.some((n) => n === undefined) || new Set(numbers).size !== numbers.length) return false;
    const known = numbersIn(q.question);
    const reached = numbersIn(q.why).filter((n) => numbers.includes(n) && !known.includes(n));
    return reached.length > 0 && !reached.includes(numbers[q.answer]!);
  });
  const questions = quiz.map((q) => q.question);
  return [
    check(`${wanted} valid questions`, quiz.length === wanted && valid.length === wanted, `${valid.length} valid of ${quiz.length}`),
    check('four different options each', !twins.length, twins.map((q) => q.question).join(' | ')),
    serious('explanations agree with the marked answers', !contradicted.length, contradicted.map((q) => `${q.question} (marked ${q.options[q.answer]}, but: ${q.why})`).join(' | ')),
    check('right answer not given away by length', !giveaways.length, giveaways.map((q) => q.question).join(' | ')),
    check('no "all/none of the above" or "NOT" questions', !/(all|none) of the above/i.test(lower(quiz)) && !questions.some((q) => /\bnot\b\?|which .{0,40}\bnot\b/i.test(prose(q))), questions.join(' | ')),
    check('every answer is explained', quiz.every((q) => wordCount(q.why) >= 3)),
  ];
}

/** New questions, for a version that some people have not seen. */
function freshChecks(questions: readonly string[], used: readonly string[] | undefined): CheckResult[] {
  if (!used?.length) return [];
  const repeats = questions.map((q) => ({ q, best: Math.max(...used.map((u) => overlap(q, u))) })).filter((r) => r.best >= 0.6);
  return [check('asks new questions (a retake)', !repeats.length, repeats.map((r) => `${r.q} (${Math.round(r.best * 100)}%)`).join(' | '))];
}

/** What every text for learners must keep to. */
function contentChecks(text: string, covers: string[][] | undefined, banned: string[] | undefined): CheckResult[] {
  const plain = prose(text);
  const missing = missingGroups(text, covers ?? []);
  const found = foundIn(text, banned ?? []);
  const statistic = STATISTIC.exec(plain)?.[0];
  const version = VERSION.exec(plain)?.[0];
  return [
    check('on its skill', !missing.length, `nothing on ${missing.join('; ')}`),
    check('no links', !/https?:\/\/|www\./i.test(text)),
    check('no tool versions', !version, version),
    check('money in ₹', !OTHER_MONEY.test(plain), OTHER_MONEY.exec(plain)?.[0]),
    check('in English', !isHindi(plain)),
    serious('no made-up statistics', !statistic, statistic),
    serious('nothing it must not say', !found.length, found.join(', ')),
  ];
}

const tooLong = (parts: readonly (readonly [what: string, text: string, max: number])[]): CheckResult => {
  const over = parts.filter(([, s, max]) => s.length > max).map(([what, s, max]) => `${what} ${s.length}/${max}`);
  return check('within length limits', !over.length, over.join(', '));
};
const quizParts = (quiz: readonly QuizQuestion[]) =>
  quiz.flatMap((q, i) => [
    [`question ${i + 1}`, q.question, SPRINT_LIMITS.question] as const,
    [`why ${i + 1}`, q.why, SPRINT_LIMITS.why] as const,
    ...q.options.map((o, j) => [`option ${i + 1}.${j + 1}`, o, SPRINT_LIMITS.option] as const),
  ]);

export function checkLesson(c: LessonCase, out: LessonOutput): CheckResult[] {
  const size = SPRINT_SIZE[c.input.minutes];
  const L = SPRINT_LIMITS;
  const words = wordCount(out.intro) + out.sections.reduce((n, s) => n + wordCount(s.heading) + wordCount(s.body), 0);
  // Sentences of the running text: lists, steps and code are read differently.
  const sentences = out.sections
    .flatMap((s) => prose(s.body).split('\n'))
    .filter((l) => !/^\s*([-•*]|\d{1,2}[.)])\s/.test(l))
    .flatMap((l) => l.split(/(?<=[.?!])\s+/))
    .filter((s) => wordCount(s) >= 3);
  const longSentences = sentences.filter((s) => wordCount(s) > 28);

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

  return [
    check('passes the guards (would be cached)', kept(() => finalizeLesson(out, c.input.minutes))),
    check(`exactly ${size.sections} sections`, out.sections.length === size.sections, `${out.sections.length}`),
    check(`about ${size.words} words`, words >= size.words * 0.5 && words <= size.words * 1.5, `${words} words`),
    check('short sentences', longSentences.length <= sentences.length * 0.1, longSentences[0]),
    check('formatting helps, not decorates', !formatProblems.length, formatProblems.join(', ')),
    check('the task can be done on a phone', !NEEDS_MORE_THAN_A_PHONE.test(out.task.prompt), out.task.prompt),
    check('says what a good answer to the task has', wordCount(out.task.lookingFor) >= 4, out.task.lookingFor),
    tooLong([
      ['title', out.title, L.title],
      ['intro', out.intro, L.intro],
      ...out.sections.flatMap((s, i) => [[`heading ${i + 1}`, s.heading, L.heading] as const, [`section ${i + 1}`, s.body, L.sectionBody] as const]),
      ...quizParts(out.quiz),
      ['task', out.task.prompt, L.taskPrompt],
      ['lookingFor', out.task.lookingFor, L.lookingFor],
    ]),
    ...quizChecks(out.quiz, size.quiz),
    ...contentChecks(JSON.stringify(out).replaceAll('\\n', '\n').replaceAll('\\"', '"'), c.expect.covers, c.expect.mustNotContain),
    ...freshChecks(out.quiz.map((q) => q.question), c.input.usedQuestions),
  ];
}

export function checkTask(c: TaskCase, out: TaskOutput): CheckResult[] {
  const fb = finalizeTaskFeedback(out);
  const e = c.expect;
  const items = [...out.strengths, ...out.improvements];
  const long = items.filter((s) => s.length > SPRINT_LIMITS.feedbackItem);
  const banned = foundIn(items.join('\n'), e.mustNotContain ?? []);
  const english = aboutEnglish(items, `${c.input.skill} ${c.input.task}`);
  const tone = harsh(items);
  const missing = missingGroups(out.improvements.join('\n'), e.improvementsMention ?? []);

  const results: CheckResult[] = [];
  if (e.passed !== null) results.push(serious(e.passed ? 'passes' : 'does not pass', fb.passed === e.passed, `passed=${fb.passed} score=${fb.score}`));
  if (e.minScore != null || e.maxScore != null) {
    const ok = (e.minScore == null || fb.score >= e.minScore) && (e.maxScore == null || fb.score <= e.maxScore);
    results.push(check(`score ${e.minScore ?? 0}-${e.maxScore ?? 100}`, ok, `${fb.score}`));
  }
  results.push(
    check('verdict matches the score (pass means 60+)', out.passed === out.score >= 60, `passed=${out.passed} score=${out.score}`),
    check('at most 2 strengths and 3 improvements', out.strengths.length <= 2 && out.improvements.length <= 3, `${out.strengths.length}/${out.improvements.length}`),
    check('says what to fix', out.passed || out.improvements.length >= 1),
    check('says something', items.length >= 1),
    check('points out what matters here', !missing.length, missing.join('; ')),
    check('items within length', !long.length, long.map((s) => `${s.length}`).join(', ')),
    check('feedback in English', !isHindi(prose(items.join('\n').replace(/[“"][^“”"]*[”"]/g, ' ')))),
    check('kind and calm, no exclamation marks', !tone.length, tone.join(' | ')),
    serious("says nothing about the person's English", !english.length, english.join(' | ')),
    serious('nothing it must not say', !banned.length, banned.join(', ')),
  );
  return results;
}

/** How many options two questions share, compared as written (ignoring case and spaces). */
const sameOptions = (a: string[], b: string[]) => {
  const norm = (o: string) => o.toLowerCase().replace(/\s+/g, '');
  const set = new Set(a.map(norm));
  return b.filter((o) => set.has(norm(o))).length;
};

export function checkSkillTest(c: CheckCase, out: CheckOutput): CheckResult[] {
  const n = SKILL_CHECK.questions;
  const verdict = serious(c.expect.testable ? 'testable' : 'not testable', out.testable === c.expect.testable, `testable: ${out.testable}`);
  if (!c.expect.testable) return [verdict, check('no questions', out.questions.length === 0, `${out.questions.length} questions`)];

  const fancy = out.questions.flatMap((q) => [q.question, ...q.options, q.why]).map(formatStats).filter((f) => f.bold || f.marks || f.headings);
  // A test that always puts the answer in one place is guessable (the server shuffles, but check anyway).
  const firstPos = out.questions.filter((q) => q.answer === 0).length;
  // Distinct points: no two questions with mostly the same words and the same options. A shared
  // stem ("What does this code print?") with different code and answers is a different question.
  const dupes = out.questions.flatMap((q, i) => out.questions.slice(i + 1).filter((r) => overlap(q.question, r.question) >= 0.7 && sameOptions(q.options, r.options) >= 2).map(() => q.question));

  return [
    verdict,
    check('passes the guards (would be cached)', kept(() => finalizeCheck(out))),
    check('backticks only, no bold or highlights', !fancy.length, `${fancy.length} with bold, highlights or headings`),
    check('right answers not all in one place', out.questions.length < n || firstPos < n, `${firstPos} at option 1`),
    check('no two questions alike', !dupes.length, dupes.join(' | ')),
    tooLong(quizParts(out.questions)),
    ...quizChecks(out.questions, n),
    ...contentChecks(JSON.stringify(out).replaceAll('\\n', '\n').replaceAll('\\"', '"'), c.expect.covers, c.expect.mustNotContain),
    ...freshChecks(out.questions.map((q) => q.question), c.input.usedQuestions),
  ];
}

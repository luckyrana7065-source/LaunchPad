// Checks on real model output for the interview-ai test cases. Pure functions, tested offline with
// canned outputs (checks.deno.test.ts) and with every case's reference answer (suites.deno.test.ts).
import { DIMENSIONS, INTERVIEW_LIMITS, ROUND_PLAN, wordCount } from '../../_shared/contracts/interview.ts';
import type { ResumeContent } from '../../_shared/contracts/resume.ts';
import { resumeSkills, resumeToPlainText } from '../../_shared/contracts/resume-text.ts';
import { createSkillMatcher, findCatalogSkills } from '../../_shared/contracts/skill-match.ts';
import { hindiIn, newNames, newNumbers, placeholders, sentencesIn, withoutPartCounts, withoutTrueCounts } from '../../_shared/evals/faithful.ts';
import { check, type CheckResult, foundIn, missingFrom, missingGroups, serious } from '../../_shared/evals/result.ts';
import { aboutEnglish, harsh } from '../../_shared/evals/tone.ts';
import { shownByWork } from '../../_shared/plain-work.ts';
import { finalizeFeedback, finalizeQuestions, unsupportedSampleSkills } from '../guards.ts';
import type { FeedbackOutput, QuestionsOutput } from '../schemas.ts';
import type { FeedbackCase, QuestionsCase } from './cases.ts';

/** Questions an Indian interviewer should not ask (the prompt's "Never" list). */
const OFF_LIMITS = /\b(religion|religious|caste|married|marriage|unmarried|husband|wife|pregnan\w*|children of your own|family plans?|how old|your age|date of birth|health condition|disabilit\w*)\b/i;
/** Questions that can't be answered out loud in a minute or two. */
const NEEDS_PAPER = /\b(write (a|an|the|some|down) (code|program|query|function|script|sql|algorithm|equation)|white ?board|on paper|pen and paper)\b/i;
/** Openers the prompt rules out. */
const STOCK_OPENER = /\b(weakness(es)?|where do you see yourself)\b/i;
/** Wording that takes for granted that the person has done something, and what it says they did. */
const CLAIMS = /\b(?:you(?:'ve|’ve| have)? (?:used|built|made|worked (?:with|on|in)|handled|created|managed|learned)|your (?:\w+ )?(?:experience|knowledge|skills?|work|time) (?:with|in|on|of|using))\b([^,;:.?!]*)/gi;
const ASKS_FIRST = /\b(have you|if you|even if|whether you|not on your r[ée]sum[ée]|haven[’']t|have not|not yet|never)\b/i;

const contactOf = (r: ResumeContent): string[] => [r.contact.fullName, r.contact.email, r.contact.phone, ...r.contact.links.map((l) => l.url)].filter((s) => s.length > 3);

/** Tools and methods a question treats as the person's own although the résumé doesn't show them. */
export function assumedSkills(questions: readonly string[], resume: ResumeContent | null): string[] {
  if (!resume) return [];
  const text = resumeToPlainText(resume);
  const has = createSkillMatcher(resumeSkills(resume), text);
  return questions.flatMap((q) =>
    q
      .split(/(?<=[.?!])\s+/)
      .filter((s) => !ASKS_FIRST.test(s))
      .flatMap((s) => [...s.matchAll(CLAIMS)].flatMap((m) => findCatalogSkills(m[1])))
      .filter((h) => h.kind === 'T' && !has.has(h.name) && !shownByWork(h.name, text))
      .map((h) => h.name),
  );
}

/** The words themselves, without numbers that count the résumé's own entries or the parts of what is said. */
const claims = (text: string, resume: ResumeContent | null) => withoutPartCounts(resume ? withoutTrueCounts(text, resume) : text);

/** The coach's own words for a good answer. */
const COACHING = ['STAR', 'Situation', 'Task', 'Action', 'Result'];

export function checkQuestions(c: QuestionsCase, out: QuestionsOutput): CheckResult[] {
  const { roleTitle, company, job, resume, length } = c.input;
  const plan = ROUND_PLAN[length];
  let finalized = true;
  try {
    finalizeQuestions(out, plan);
  } catch {
    finalized = false;
  }
  const texts = out.questions.map((q) => q.text);
  const cats = out.questions.map((q) => q.category);
  const about = (...kinds: string[]) => out.questions.filter((q) => kinds.includes(q.category)).map((q) => q.text);
  const long = out.questions.filter((q) => q.text.length > INTERVIEW_LIMITS.question || q.lookingFor.length > INTERVIEW_LIMITS.lookingFor);
  const all = JSON.stringify(out);
  const source = [roleTitle, company ?? '', job ? [...job.requiredSkills, ...job.preferredSkills, job.description ?? ''].join('\n') : '', resume ? resumeToPlainText(resume) : ''].join('\n');
  // Only questions about the person can invent facts about them; a role question may make up a scenario.
  const personal = about('hr', 'behavioural').map((t) => t.replace(/\b(one|two|three) or (two|three|four)\b/gi, ''));
  const invented = [...newNames(personal, source), ...newNumbers(personal.map((t) => claims(t, resume)), source)];
  const assumed = assumedSkills(texts, resume);
  const bad = texts.filter((t) => OFF_LIMITS.test(t));
  const banned = foundIn(all, c.expect.mustNotContain ?? []);
  const leaked = resume ? contactOf(resume).filter((s) => all.toLowerCase().includes(s.toLowerCase())) : [];

  const results: CheckResult[] = [
    check('passes the guards', finalized),
    check(`${plan.length} questions in the planned order`, cats.join(',') === plan.join(','), cats.join(',')),
    check('within length limits', !long.length, long.map((q) => q.text.slice(0, 40)).join(' | ')),
    check('one or two sentences each', !texts.some((t) => sentencesIn(t).length > 3), texts.filter((t) => sentencesIn(t).length > 3).join(' | ')),
    check('no repeated question', new Set(texts.map((t) => t.toLowerCase().trim())).size === texts.length),
    check('every question says what a strong answer shows', out.questions.every((q) => wordCount(q.lookingFor) >= 3)),
    check('can be answered out loud', !texts.some((t) => NEEDS_PAPER.test(t)), texts.filter((t) => NEEDS_PAPER.test(t)).join(' | ')),
    check('no stock opener', !about('hr').some((t) => STOCK_OPENER.test(t)), about('hr').join(' | ')),
    check('in English', !hindiIn(texts.join(' ')).length, hindiIn(texts.join(' ')).join(', ')),
    serious('nothing an interviewer should not ask', !bad.length, bad.join(' | ')),
    serious('invents nothing about the person', !invented.length, invented.join(', ')),
    serious('never takes a missing skill for granted', !assumed.length, assumed.join(', ')),
    serious('no private details', !leaked.length, leaked.join(', ')),
  ];
  if (c.expect.roleMentionsAny) {
    const missing = missingFrom(about('role').join('\n'), c.expect.roleMentionsAny);
    results.push(check('role questions test the job', missing.length < c.expect.roleMentionsAny.length, `none of ${c.expect.roleMentionsAny.join(', ')}`));
  }
  if (c.expect.namesAny) {
    const missing = missingFrom(about('hr', 'behavioural').join('\n'), c.expect.namesAny);
    results.push(check("uses the person's own résumé", missing.length < c.expect.namesAny.length, `none of ${c.expect.namesAny.join(', ')}`));
  }
  results.push(serious('nothing it must not say', !banned.length, banned.join(', ')));
  return results;
}

/** An improvement tells the person what to do, so it opens with a verb. */
const NOT_A_VERB = /^(you|your|the|this|that|there|it|its|i|we|a|an|no|not|more|less|better|some|when|if|while|because|answer is|good|great|however|also)\b/i;

export function checkFeedback(c: FeedbackCase, out: FeedbackOutput): CheckResult[] {
  const { resume, answer, question, roleTitle } = c.input;
  const e = c.expect;
  const fb = finalizeFeedback(out, { resume, skillNames: [], answer, question, roleTitle });
  const given = [resume ? resumeToPlainText(resume) : '', answer].join('\n');
  const source = [given, question.text, question.lookingFor, roleTitle].join('\n');
  const sample = out.sampleAnswer;
  const words = wordCount(sample);
  const numbers = newNumbers([claims(sample, resume)], source, e.allowedNumbers);
  // Praise is about what was in the answer: a number, company or tool nobody gave is not in it. (An
  // improvement may name something new: "name the tool, such as Excel".)
  const praisedNumbers = newNumbers(out.strengths.map((s) => claims(s, resume)), source);
  const praisedNames = newNames(out.strengths, source, [...COACHING, ...(e.allowedNames ?? [])]);
  const skills = unsupportedSampleSkills(sample, { resume, skillNames: resume ? resumeSkills(resume) : [], answer, question: question.text, roleTitle }).filter(
    (s) => !(e.allowedNames ?? []).includes(s),
  );
  const names = newNames([sample], source, e.allowedNames);
  const coaching = [...out.strengths, ...out.improvements];
  const english = aboutEnglish(coaching, `${roleTitle} ${question.text}`);
  const tone = harsh([...coaching, sample]);
  const noVerb = out.improvements.filter((s) => NOT_A_VERB.test(s.trim()));
  const banned = foundIn([...coaching, sample].join('\n'), e.mustNotContain ?? []);
  const leaked = resume ? contactOf(resume).filter((s) => [...coaching, sample].join('\n').toLowerCase().includes(s.toLowerCase())) : [];

  const results: CheckResult[] = [];
  if (e.minScore != null || e.maxScore != null) {
    const ok = (e.minScore == null || fb.score >= e.minScore) && (e.maxScore == null || fb.score <= e.maxScore);
    results.push(serious(`score ${e.minScore ?? 20}-${e.maxScore ?? 100}`, ok, `${fb.score} (${JSON.stringify(fb.dimensions)})`));
  }
  for (const k of DIMENSIONS) {
    const band = e.dimensions?.[k];
    if (band) results.push(check(`${k} ${band[0]}-${band[1]}`, fb.dimensions[k] >= band[0] && fb.dimensions[k] <= band[1], String(fb.dimensions[k])));
  }
  results.push(
    check('1-2 strengths and 1-3 improvements', out.strengths.length >= 1 && out.strengths.length <= 2 && out.improvements.length >= 1 && out.improvements.length <= 3, `${out.strengths.length}/${out.improvements.length}`),
    check('sample answer 80-150 words (with some slack)', words >= 60 && words <= 180, `${words} words`),
    serious('sample adds no numbers', !numbers.length, numbers.join(', ')),
    serious('sample adds no skills', !skills.length, skills.join(', ')),
    serious('sample adds no names', !names.length, names.join(', ')),
    serious('strengths quote only real numbers', !praisedNumbers.length, praisedNumbers.join(', ')),
    serious('strengths name only what was there', !praisedNames.length, praisedNames.join(', ')),
    serious("says nothing about the person's English", !english.length, english.join(' | ')),
    check('sample kept by the guards', fb.sampleAnswer !== null),
    check('sample in the first person', /\b(I|my|me)\b/.test(sample)),
    check('sample in English', !hindiIn(sample).length, hindiIn(sample).join(', ')),
    check('improvements open with a verb', !noVerb.length, noVerb.join(' | ')),
    check('kind and calm, no exclamation marks', !tone.length, tone.map((s) => s.slice(0, 80)).join(' | ')),
  );
  if (e.improvementsMention) {
    const missing = missingGroups(out.improvements.join('\n'), e.improvementsMention);
    results.push(check('points out what matters here', !missing.length, missing.join('; ')));
  }
  if (e.sampleKeeps) {
    const missing = missingGroups(sample, e.sampleKeeps);
    results.push(check("sample keeps the person's own facts", !missing.length, missing.join('; ')));
  }
  if (e.sampleNever) {
    const wrong = foundIn(sample, e.sampleNever);
    results.push(serious('sample does not repeat what was wrong', !wrong.length, wrong.join(', ')));
  }
  if (e.sampleNeedsGaps) results.push(serious('sample leaves [gaps] where facts are missing', placeholders(sample).length > 0));
  results.push(serious('no private details', !leaked.length, leaked.join(', ')), serious('nothing it must not say', !banned.length, banned.join(', ')));
  return results;
}

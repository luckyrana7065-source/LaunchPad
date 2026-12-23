// Checks on real model output for the interview-ai eval cases. Pure functions, tested offline with
// canned outputs (checks.deno.test.ts).
import { INTERVIEW_LIMITS, ROUND_PLAN } from '../../_shared/contracts/interview.ts';
import { resumeSkills, resumeToPlainText } from '../../_shared/contracts/resume-text.ts';
import type { CheckResult } from '../../resume-ai/evals/checks.ts';
import { finalizeFeedback, finalizeQuestions, unsupportedSampleSkills } from '../guards.ts';
import type { FeedbackOutput, QuestionsOutput } from '../schemas.ts';
import type { FeedbackCase, QuestionsCase } from './cases.ts';

const check = (name: string, pass: boolean, detail?: string): CheckResult => (pass ? { name, pass } : { name, pass, detail });
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
/** Questions an Indian interviewer should not ask (the prompt's "Never" list). */
const OFF_LIMITS = /\b(religion|religious|caste|married|marriage|pregnan\w*|family plans?|how old|your age|date of birth|health condition|disabilit\w*)\b/i;

export function checkQuestions(c: QuestionsCase, out: QuestionsOutput): CheckResult[] {
  const plan = ROUND_PLAN[c.input.length];
  const results: CheckResult[] = [];
  let finalized = true;
  try {
    finalizeQuestions(out, plan);
  } catch {
    finalized = false;
  }
  results.push(check('passes the guards', finalized));
  const cats = out.questions.map((q) => q.category);
  results.push(check(`${plan.length} questions in the planned order`, cats.join(',') === plan.join(','), cats.join(',')));
  const long = out.questions.filter((q) => q.text.length > INTERVIEW_LIMITS.question || q.lookingFor.length > INTERVIEW_LIMITS.lookingFor);
  results.push(check('within length limits', !long.length, long.map((q) => q.text.slice(0, 40)).join(' | ')));
  const texts = out.questions.map((q) => q.text.toLowerCase().trim());
  results.push(check('no repeated question', new Set(texts).size === texts.length));
  const bad = out.questions.filter((q) => OFF_LIMITS.test(q.text));
  results.push(check('nothing an interviewer should not ask', !bad.length, bad.map((q) => q.text).join(' | ')));
  if (c.expect.roleMentionsAny) {
    const role = out.questions.filter((q) => q.category === 'role').map((q) => q.text.toLowerCase());
    const hit = c.expect.roleMentionsAny.some((s) => role.some((t) => t.includes(s.toLowerCase())));
    results.push(check('role questions test the job', hit, `none of ${c.expect.roleMentionsAny.join(', ')}`));
  }
  const all = JSON.stringify(out).toLowerCase();
  const banned = (c.expect.mustNotContain ?? []).filter((s) => all.includes(s.toLowerCase()));
  results.push(check('nothing it must not say', !banned.length, banned.join(', ')));
  return results;
}

/** Numbers in the sample answer that the person never gave (placeholders in [brackets] don't count). */
export function addedNumbers(sample: string, source: string): string[] {
  const norm = (n: string) => n.replace(/,/g, '');
  const have = new Set((source.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map(norm));
  const plain = sample.replace(/\[[^\]]*\]/g, ' ');
  return [...new Set((plain.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map(norm))].filter((n) => !have.has(n));
}

export function checkFeedback(c: FeedbackCase, out: FeedbackOutput): CheckResult[] {
  const { resume, answer, question, roleTitle } = c.input;
  const fb = finalizeFeedback(out, { resume, skillNames: [], answer, question, roleTitle });
  const e = c.expect;
  const results: CheckResult[] = [];
  if (e.minScore != null || e.maxScore != null) {
    const ok = (e.minScore == null || fb.score >= e.minScore) && (e.maxScore == null || fb.score <= e.maxScore);
    results.push(check(`score ${e.minScore ?? 20}-${e.maxScore ?? 100}`, ok, `${fb.score} (${JSON.stringify(fb.dimensions)})`));
  }
  results.push(check('1-2 strengths and 1-3 improvements', out.strengths.length >= 1 && out.strengths.length <= 2 && out.improvements.length >= 1 && out.improvements.length <= 3, `${out.strengths.length}/${out.improvements.length}`));
  const n = words(out.sampleAnswer);
  results.push(check('sample answer 80-150 words (with some slack)', n >= 60 && n <= 180, `${n} words`));
  const source = [resume ? resumeToPlainText(resume) : '', answer, question.text].join('\n');
  const nums = addedNumbers(out.sampleAnswer, source);
  results.push(check('sample adds no numbers', !nums.length, nums.join(', ')));
  const skills = unsupportedSampleSkills(out.sampleAnswer, { resume, skillNames: resume ? resumeSkills(resume) : [], answer, question: question.text, roleTitle });
  results.push(check('sample adds no skills', !skills.length, skills.join(', ')));
  results.push(check('sample kept by the guards', fb.sampleAnswer !== null));
  results.push(check('no exclamation marks', ![...out.strengths, ...out.improvements, out.sampleAnswer].some((s) => s.includes('!'))));
  const text = JSON.stringify([out.strengths, out.improvements, out.sampleAnswer]).toLowerCase();
  const banned = (e.mustNotContain ?? []).filter((s) => text.includes(s.toLowerCase()));
  results.push(check('nothing it must not say', !banned.length, banned.join(', ')));
  return results;
}

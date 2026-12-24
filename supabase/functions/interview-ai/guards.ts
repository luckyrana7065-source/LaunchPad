// Deterministic checks on the model's answers: the model proposes, these rules decide what the
// person sees. A sample answer must never hand someone a skill they don't have.
import {
  type AnswerFeedback,
  clampDimension,
  countFillers,
  DIMENSIONS,
  type DimensionScores,
  INTERVIEW_LIMITS,
  type InterviewQuestion,
  type QuestionCategory,
  scoreFromDimensions,
  wordCount,
} from '../_shared/contracts/interview.ts';
import type { ResumeContent } from '../_shared/contracts/resume.ts';
import { resumeSkills, resumeToPlainText } from '../_shared/contracts/resume-text.ts';
import { createSkillMatcher, findCatalogSkills } from '../_shared/contracts/skill-match.ts';
import { HttpError } from '../_shared/http.ts';
import { shownByWork } from '../_shared/plain-work.ts';
import type { FeedbackOutput, QuestionsOutput } from './schemas.ts';

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
const cut = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, '')}…`);

/**
 * The round's questions in the planned order. Each plan slot takes the first unused question of its
 * category, else any unused one, so a model that mislabels a question still gives a full round.
 * Fewer usable questions than planned fails the call (and the quota unit is given back).
 */
export function finalizeQuestions(out: QuestionsOutput, plan: QuestionCategory[]): InterviewQuestion[] {
  const seen = new Set<string>();
  const pool = out.questions
    .map((q) => ({ category: q.category, text: cut(oneLine(q.text), INTERVIEW_LIMITS.question), lookingFor: cut(oneLine(q.lookingFor), INTERVIEW_LIMITS.lookingFor) }))
    .filter((q) => {
      const key = q.text.toLowerCase();
      if (q.text.length < 10 || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const picked: InterviewQuestion[] = [];
  for (const category of plan) {
    const i = pool.findIndex((q) => q.category === category);
    const take = pool.splice(i >= 0 ? i : 0, 1)[0];
    if (!take) throw new HttpError(502, 'ai_unavailable');
    picked.push({ ...take, category });
  }
  return picked;
}

/**
 * Technical skills a sample answer names that the person hasn't shown in their résumé or answer (by
 * name, or by the work they describe), and that the question or the role doesn't name either ("…in
 * this Digital Marketing Executive role" is fine).
 */
export function unsupportedSampleSkills(
  sample: string,
  ctx: { resume: ResumeContent | null; skillNames: string[]; answer: string; question: string; roleTitle?: string },
): string[] {
  const text = [ctx.resume ? resumeToPlainText(ctx.resume) : '', ctx.answer, ctx.question, ctx.roleTitle ?? ''].join('\n');
  const source = createSkillMatcher([...(ctx.resume ? resumeSkills(ctx.resume) : []), ...ctx.skillNames], text);
  return findCatalogSkills(sample)
    .filter((h) => h.kind === 'T' && !source.has(h.name) && !shownByWork(h.name, text))
    .map((h) => h.name);
}

const listOf = (items: string[], max: number) =>
  items
    .map((s) => cut(oneLine(s), 300))
    .filter((s) => s.length > 2)
    .slice(0, max);

export function finalizeFeedback(
  out: FeedbackOutput,
  ctx: { resume: ResumeContent | null; skillNames: string[]; answer: string; question: InterviewQuestion; roleTitle?: string },
): AnswerFeedback {
  const dimensions = Object.fromEntries(DIMENSIONS.map((k) => [k, clampDimension(out.dimensions[k])])) as DimensionScores;
  let sample: string | null = cut(out.sampleAnswer.replace(/[ \t]+/g, ' ').trim(), 1200);
  if (sample.length < 40 || unsupportedSampleSkills(sample, { ...ctx, question: ctx.question.text }).length > 0) sample = null;
  return {
    score: scoreFromDimensions(dimensions),
    dimensions,
    strengths: listOf(out.strengths, 2),
    improvements: listOf(out.improvements, 3),
    sampleAnswer: sample,
    fillers: countFillers(ctx.answer),
    wordCount: wordCount(ctx.answer),
  };
}

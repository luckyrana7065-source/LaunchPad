// Checks on model output before it is saved or shown: lengths, counts, a valid answer key, and a
// shuffle so the right option isn't always in the same place.
import { SKILL_CHECK, type SkillCheck } from '../_shared/contracts/skill-check.ts';
import { type Lesson, type QuizQuestion, SPRINT_LIMITS, SPRINT_SIZE, type SprintMinutes, type TaskFeedback } from '../_shared/contracts/sprint.ts';
import { HttpError } from '../_shared/http.ts';
import type { CheckOutput, LessonOutput, TaskOutput } from './schemas.ts';

const clip = (s: string, max: number) => {
  const t = s.trim().replace(/[ \t]+\n/g, '\n');
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
};
const clean = (s: unknown) => (typeof s === 'string' ? s.trim() : '');

/** Fisher-Yates with an injectable random source, for tests. */
export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function finalizeLesson(out: LessonOutput, minutes: SprintMinutes, random: () => number = Math.random): Lesson {
  const size = SPRINT_SIZE[minutes];
  const sections = out.sections
    .map((s) => ({ heading: clip(clean(s.heading), SPRINT_LIMITS.heading), body: clip(clean(s.body), SPRINT_LIMITS.sectionBody) }))
    .filter((s) => s.heading && s.body)
    .slice(0, size.sections);

  const quiz = finalizeQuiz(out.quiz, size.quiz, random);

  const task = { prompt: clip(clean(out.task.prompt), SPRINT_LIMITS.taskPrompt), lookingFor: clip(clean(out.task.lookingFor), SPRINT_LIMITS.lookingFor) };
  const title = clip(clean(out.title), SPRINT_LIMITS.title);
  // A lesson missing a part, or with a quiz too short to judge, isn't worth caching: try again later.
  if (!title || !sections.length || quiz.length < Math.max(size.quiz - 1, 2) || !task.prompt || !task.lookingFor) {
    throw new HttpError(502, 'ai_unavailable');
  }
  return { title, intro: clip(clean(out.intro), SPRINT_LIMITS.intro), sections, quiz, task };
}

/** Valid questions only (4 distinct options, an answer in range, no repeats), at most `n`, options shuffled. */
export function finalizeQuiz(questions: QuizQuestion[], n: number, random: () => number = Math.random): QuizQuestion[] {
  const seen = new Set<string>();
  return questions
    .filter((q) => {
      const opts = q.options.map(clean);
      const key = clean(q.question).toLowerCase();
      const ok =
        key &&
        !seen.has(key) &&
        opts.length === SPRINT_LIMITS.optionsPerQuestion &&
        opts.every(Boolean) &&
        new Set(opts.map((o) => o.toLowerCase())).size === opts.length &&
        Number.isInteger(q.answer) &&
        q.answer >= 0 &&
        q.answer < opts.length;
      if (ok) seen.add(key);
      return ok;
    })
    .slice(0, n)
    .map((q) => {
      const right = clip(clean(q.options[q.answer]), SPRINT_LIMITS.option);
      const options = shuffle(
        q.options.map((o) => clip(clean(o), SPRINT_LIMITS.option)),
        random,
      );
      return { question: clip(clean(q.question), SPRINT_LIMITS.question), options, answer: options.indexOf(right), why: clip(clean(q.why), SPRINT_LIMITS.why) };
    });
}

/**
 * A skill test needs all its questions: with fewer, 75% would mean something else. A skill the model
 * calls untestable keeps no questions.
 */
export function finalizeCheck(out: CheckOutput, random: () => number = Math.random): SkillCheck {
  if (!out.testable) return { testable: false, questions: [] };
  const questions = finalizeQuiz(out.questions, SKILL_CHECK.questions, random);
  if (questions.length < SKILL_CHECK.questions) throw new HttpError(502, 'ai_unavailable');
  return { testable: true, questions };
}

export function finalizeTaskFeedback(out: TaskOutput): TaskFeedback {
  const score = Math.min(Math.max(Math.round(out.score), 0), 100);
  const list = (items: string[], n: number) => items.map((s) => clip(clean(s), SPRINT_LIMITS.feedbackItem)).filter(Boolean).slice(0, n);
  return {
    // The rubric says a passed answer scores 60+; a mismatch means the model wasn't sure, so it isn't a pass.
    passed: out.passed && score >= 60,
    score,
    strengths: list(out.strengths, 2),
    improvements: list(out.improvements, 3),
  };
}

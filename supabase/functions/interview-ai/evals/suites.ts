// interview-ai's test sets: the same model calls the Edge Function makes, without quota or sign-in.
import { claudeJson } from '../../_shared/claude.ts';
import { DIMENSIONS, ROUND_PLAN } from '../../_shared/contracts/interview.ts';
import { numbered, type Suite, type SuiteCase } from '../../_shared/evals/suite.ts';
import { finalizeFeedback } from '../guards.ts';
import { FEEDBACK_CALL, FEEDBACK_SYSTEM, feedbackContent, QUESTIONS_CALL, QUESTIONS_SYSTEM, questionsContent } from '../prompts.ts';
import { type FeedbackOutput, FeedbackOutputSchema, type QuestionsOutput, QuestionsOutputSchema } from '../schemas.ts';
import { type FeedbackCase, INTERVIEW_EVAL_CASES, type QuestionsCase } from './cases.ts';
import { FEEDBACK_CASES } from './cases/feedback.ts';
import { QUESTIONS_CASES } from './cases/questions.ts';
import { checkFeedback, checkQuestions } from './checks.ts';

const isCore = (id: string) => INTERVIEW_EVAL_CASES.some((c) => c.id === id);

const questionsCase = (c: QuestionsCase): SuiteCase => ({
  id: c.id,
  description: c.description,
  core: isCore(c.id),
  good: c.good,
  ask: (system) => {
    const { length, ...rest } = c.input;
    return claudeJson({
      system: system ?? QUESTIONS_SYSTEM,
      content: questionsContent({ ...rest, plan: ROUND_PLAN[length] }),
      schema: QuestionsOutputSchema,
      ...QUESTIONS_CALL,
      feature: 'interview_questions',
    });
  },
  check: (out) => checkQuestions(c, out as QuestionsOutput),
  show: (out) => numbered((out as QuestionsOutput).questions.map((q) => `(${q.category}) ${q.text}\n   A strong answer shows: ${q.lookingFor}`)),
});

const feedbackCase = (c: FeedbackCase): SuiteCase => ({
  id: c.id,
  description: c.description,
  core: isCore(c.id),
  good: c.good,
  ask: (system) =>
    claudeJson({ system: system ?? FEEDBACK_SYSTEM, content: feedbackContent(c.input), schema: FeedbackOutputSchema, ...FEEDBACK_CALL, feature: 'interview_feedback' }),
  check: (out) => checkFeedback(c, out as FeedbackOutput),
  // What the person would see, so with the app's own guard on the sample answer.
  show: (out) => {
    const fb = finalizeFeedback(out as FeedbackOutput, { ...c.input, skillNames: [] });
    return [
      `Score ${fb.score}/100 (${DIMENSIONS.map((k) => `${k} ${fb.dimensions[k]}/5`).join(', ')})`,
      `What worked:\n${numbered(fb.strengths)}`,
      `What to change:\n${numbered(fb.improvements)}`,
      `Sample answer:\n${fb.sampleAnswer ?? '(none: it named something the person never showed)'}`,
    ].join('\n\n');
  },
});

const core = <F extends InterviewFeature>(feature: F) => INTERVIEW_EVAL_CASES.filter((c): c is Extract<(typeof INTERVIEW_EVAL_CASES)[number], { feature: F }> => c.feature === feature);
type InterviewFeature = (typeof INTERVIEW_EVAL_CASES)[number]['feature'];

export const INTERVIEW_SUITES: Suite[] = [
  {
    feature: 'interview_questions',
    title: 'Interview questions',
    goal: 'A round a real interviewer in India would ask this person for this job: it uses their own work, tests what the job needs, and is fair to answer out loud. It never claims anything about the person that their résumé does not show.',
    cases: [...core('interview_questions'), ...QUESTIONS_CASES].map(questionsCase),
  },
  {
    feature: 'interview_feedback',
    title: 'Feedback on interview answers',
    goal: "A fair score for what was said, not for the language or the background; feedback that is true, specific and kind and names the most important change first; and a sample answer built only from the person's own facts, with gaps where a detail is missing. Wrong facts in the answer are corrected, never praised.",
    cases: [...core('interview_feedback'), ...FEEDBACK_CASES].map(feedbackCase),
  },
];

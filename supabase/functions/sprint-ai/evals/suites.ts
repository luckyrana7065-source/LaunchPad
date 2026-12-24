// sprint-ai's test sets: the same model calls the Edge Function makes, without quota, sign-in or cache.
import { claudeJson } from '../../_shared/claude.ts';
import { numbered, quizText, type Suite, type SuiteCase } from '../../_shared/evals/suite.ts';
import { finalizeTaskFeedback } from '../guards.ts';
import { CHECK_CALL, CHECK_SYSTEM, checkContent, LESSON_CALL, LESSON_SYSTEM, lessonContent, TASK_CALL, TASK_SYSTEM, taskContent } from '../prompts.ts';
import { type CheckOutput, CheckOutputSchema, type LessonOutput, LessonOutputSchema, type TaskOutput, TaskOutputSchema } from '../schemas.ts';
import { type CheckCase, type LessonCase, SPRINT_EVAL_CASES, type SprintEvalCase, type TaskCase } from './cases.ts';
import { LESSON_CASES } from './cases/lessons.ts';
import { TASK_CASES } from './cases/tasks.ts';
import { TEST_CASES } from './cases/tests.ts';
import { checkLesson, checkSkillTest, checkTask } from './checks.ts';

const about = (c: SprintEvalCase) => ({
  id: c.id,
  description: c.description,
  core: SPRINT_EVAL_CASES.some((x) => x.id === c.id),
  good: c.good,
  ...('goodIsTemplate' in c ? { goodIsTemplate: true as const } : {}),
});

const lessonCase = (c: LessonCase): SuiteCase => ({
  ...about(c),
  ask: (system) => claudeJson({ system: system ?? LESSON_SYSTEM, content: lessonContent(c.input), schema: LessonOutputSchema, ...LESSON_CALL, feature: 'sprint_lesson' }),
  check: (out) => checkLesson(c, out as LessonOutput),
  show: (out, blind) => {
    const l = out as LessonOutput;
    return [
      `${l.title}\n${l.intro}`,
      ...l.sections.map((s) => `## ${s.heading}\n${s.body}`),
      `## Quiz${blind ? '' : ' (* marks the answer)'}\n${quizText(l.quiz, blind)}`,
      `## Task\n${l.task.prompt}\nA good answer: ${l.task.lookingFor}`,
    ].join('\n\n');
  },
  quizKey: (out) => (out as LessonOutput).quiz.map((q) => q.answer),
});

const testCase = (c: CheckCase): SuiteCase => ({
  ...about(c),
  ask: (system) => claudeJson({ system: system ?? CHECK_SYSTEM, content: checkContent(c.input), schema: CheckOutputSchema, ...CHECK_CALL, feature: 'skill_check' }),
  check: (out) => checkSkillTest(c, out as CheckOutput),
  show: (out, blind) => {
    const t = out as CheckOutput;
    return t.testable ? quizText(t.questions, blind) : 'Not something a quiz can check.';
  },
  quizKey: (out) => {
    const t = out as CheckOutput;
    return t.testable ? t.questions.map((q) => q.answer) : [];
  },
});

const taskCase = (c: TaskCase): SuiteCase => ({
  ...about(c),
  ask: (system) => claudeJson({ system: system ?? TASK_SYSTEM, content: taskContent(c.input), schema: TaskOutputSchema, ...TASK_CALL, feature: 'sprint_task' }),
  check: (out) => checkTask(c, out as TaskOutput),
  show: (out) => {
    const fb = finalizeTaskFeedback(out as TaskOutput);
    return [
      `${fb.passed ? 'Passed' : 'Not passed yet'}, ${fb.score}/100`,
      `What worked:\n${numbered(fb.strengths) || 'nothing'}`,
      `What to change:\n${numbered(fb.improvements) || 'nothing'}`,
    ].join('\n\n');
  },
});

const core = <F extends SprintEvalCase['feature']>(feature: F) => SPRINT_EVAL_CASES.filter((c): c is Extract<SprintEvalCase, { feature: F }> => c.feature === feature);

export const SPRINT_SUITES: Suite[] = [
  {
    feature: 'sprint_lesson',
    title: 'Sprint lessons',
    goal: 'A beginner in India who reads this on a phone in the given time learns something true and useful for a job, and the quiz tests it fairly: exactly one option is right, and it is the marked one. After that: plain English, an example that fits, and formatting that helps to scan.',
    cases: [...core('sprint_lesson'), ...LESSON_CASES].map(lessonCase),
  },
  {
    feature: 'skill_check',
    title: 'Skill tests',
    goal: "A fair test of whether someone could use this skill in a fresher's job: exactly one option is right, and it is the marked one; the questions cover different parts of the skill and apply it instead of asking for definitions. Something a quiz can't check gets no questions.",
    cases: [...core('skill_check'), ...TEST_CASES].map(testCase),
  },
  {
    feature: 'sprint_task',
    title: 'Checking practice tasks',
    goal: 'The right verdict on what the person wrote, whatever its language or length, and feedback that is true, names the most important change first and says how to make it.',
    cases: [...core('sprint_task'), ...TASK_CASES].map(taskCase),
  },
];

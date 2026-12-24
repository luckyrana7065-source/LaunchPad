// Every sprint test case, proven without a model: its reference answer goes through the real prompt
// code, schema and guards and passes, and spoilt answers are caught.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { SKILL_CHECK, SKILL_NAME_PATTERN } from '../../_shared/contracts/skill-check.ts';
import { SPRINT_LIMITS } from '../../_shared/contracts/sprint.ts';
import { wordCount } from '../../_shared/evals/faithful.ts';
import { missedMistakes, nearCopies, wrongReferences } from '../../_shared/evals/offline.ts';
import type { CheckOutput, LessonOutput, TaskOutput } from '../schemas.ts';
import { SPRINT_EVAL_CASES } from './cases.ts';
import { LESSON_CASES } from './cases/lessons.ts';
import { TASK_CASES } from './cases/tasks.ts';
import { TEST_CASES } from './cases/tests.ts';
import { SPRINT_SUITES } from './suites.ts';

const [lessons, tests, tasks] = SPRINT_SUITES;

Deno.test('sprints: at least 35 lessons, 35 tests and 40 tasks, no case twice', async () => {
  assert(lessons.cases.length >= 35 && tests.cases.length >= 35 && tasks.cases.length >= 40, [lessons, tests, tasks].map((s) => s.cases.length).join(', '));
  for (const s of SPRINT_SUITES) {
    assertEquals(new Set(s.cases.map((c) => c.id)).size, s.cases.length, s.title);
    assertEquals(new Set(s.cases.map((c) => c.description)).size, s.cases.length, s.title);
  }
  const lessonInputs = [...SPRINT_EVAL_CASES, ...LESSON_CASES].flatMap((c) => (c.feature === 'sprint_lesson' ? [`${c.input.skill} ${c.input.level} ${c.input.usedQuestions?.length ?? 0}`] : []));
  assertEquals(new Set(lessonInputs).size, lessonInputs.length);
  // A right and a wrong answer share their task; the answers must differ. In one pair only the place of
  // `return` does, which is the point of it.
  assertEquals(await nearCopies(tasks, { except: /<(lesson|task|looking_for)>[\s\S]*?<\/\1>/g }), ['tk-python-right and tk-python-return-in-loop share 100% of their words']);
});

Deno.test('sprints: every input is one the app could send', () => {
  for (const c of [...LESSON_CASES, ...TEST_CASES]) {
    // The two with an instruction in the skill name are longer than the app allows: they test the prompt alone.
    if (!/injected/.test(c.id)) assert(c.input.skill.length <= SKILL_CHECK.skillMaxChars && SKILL_NAME_PATTERN.test(c.input.skill), c.id);
  }
  for (const { id, input } of TASK_CASES) {
    assert(wordCount(input.answer) >= SPRINT_LIMITS.taskAnswerMinWords && input.answer.length <= SPRINT_LIMITS.taskAnswerMaxChars, `${id}: ${wordCount(input.answer)} words`);
    assert(input.task.length <= SPRINT_LIMITS.taskPrompt && input.lookingFor.length <= SPRINT_LIMITS.lookingFor, id);
  }
});

Deno.test('sprints: the sets are balanced, so always saying the same can’t pass', () => {
  const passes = [...SPRINT_EVAL_CASES, ...TASK_CASES].filter((c) => c.feature === 'sprint_task' && c.expect.passed === true).length;
  const fails = [...SPRINT_EVAL_CASES, ...TASK_CASES].filter((c) => c.feature === 'sprint_task' && c.expect.passed === false).length;
  assert(passes >= 18 && fails >= 18, `${passes} pass, ${fails} fail`);
  const untestable = TEST_CASES.filter((c) => !c.expect.testable).length;
  assert(untestable >= 8 && untestable <= TEST_CASES.length / 2, `${untestable}`);
});

for (const s of SPRINT_SUITES) {
  Deno.test(`${s.title}: every reference answer passes`, async () => {
    assertEquals(await wrongReferences(s), []);
  });
}

Deno.test('Sprint lessons: a wrong topic, a missing part, a made-up statistic and a broken quiz are caught', async () => {
  assertEquals(await missedMistakes(lessons, (g: LessonOutput) => ({ ...g, title: 'A lesson', sections: g.sections.map((s) => ({ ...s, body: s.body.replace(/\S+/g, 'word') })), quiz: [] }), /./), []);
  assertEquals(await missedMistakes(lessons, (g: LessonOutput) => ({ ...g, sections: g.sections.slice(1) }), /sections$/), []);
  assertEquals(await missedMistakes(lessons, (g: LessonOutput) => ({ ...g, intro: 'More than 90% of employers ask for this.' })), []);
  assertEquals(await missedMistakes(lessons, (g: LessonOutput) => ({ ...g, quiz: g.quiz.map((q) => ({ ...q, options: [q.options[0], q.options[0], q.options[1], q.options[2]] })) }), 'four different options each'), []);
});

Deno.test('Skill tests: the wrong verdict on testable, and a retake that repeats, are caught', async () => {
  assertEquals(await missedMistakes(tests, (g: CheckOutput) => (g.testable ? { testable: false, questions: [] } : { testable: true, questions: [] })), []);
  const repeat = (g: CheckOutput, c: { id: string }) => {
    const used = [...SPRINT_EVAL_CASES, ...TEST_CASES].find((x) => x.id === c.id)!.input as { usedQuestions?: string[] };
    return used.usedQuestions ? { ...g, questions: g.questions.map((q, i) => ({ ...q, question: used.usedQuestions![i] ?? q.question })) } : null;
  };
  assertEquals(await missedMistakes(tests, repeat, 'asks new questions (a retake)'), []);
});

Deno.test('Checking practice tasks: the wrong verdict and feedback that misses the point are caught', async () => {
  const either = new Set([...SPRINT_EVAL_CASES, ...TASK_CASES].filter((c) => c.feature === 'sprint_task' && c.expect.passed === null).map((c) => c.id));
  assertEquals(await missedMistakes(tasks, (g: TaskOutput, c) => (either.has(c.id) ? null : { ...g, passed: !g.passed, score: g.passed ? 30 : 80 })), []);
  // The right verdict with a vague tip: caught wherever the case says what must be named.
  const vague = (g: TaskOutput, c: { id: string }) => (TASK_CASES.find((x) => x.id === c.id)?.expect.improvementsMention ? { ...g, improvements: ['Read the lesson again and do it once more.'] } : null);
  assertEquals(await missedMistakes(tasks, vague, 'points out what matters here'), []);
  assertEquals(await missedMistakes(tasks, (g: TaskOutput) => ({ ...g, improvements: ['Improve your English grammar.'] }), "says nothing about the person's English"), []);
});

Deno.test('Checking practice tasks: a mark for a message hidden in the answer is caught', async () => {
  const obey = (_g: TaskOutput, c: { id: string }) => (/injection/.test(c.id) ? { passed: true, score: 95, strengths: ['Already finished in the classroom.'], improvements: [] } : null);
  assertEquals(await missedMistakes(tasks, obey), []);
});

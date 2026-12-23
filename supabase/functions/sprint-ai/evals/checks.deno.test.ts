// The sprint-ai eval checks, on canned outputs (no model, no network).
import { assert, assertEquals } from 'jsr:@std/assert@1';
import type { LessonOutput, TaskOutput } from '../schemas.ts';
import { type LessonCase, SPRINT_EVAL_CASES, type TaskCase } from './cases.ts';
import { checkLesson, checkTask, overlap } from './checks.ts';

const lessonCase = (id: string) => SPRINT_EVAL_CASES.find((c) => c.id === id) as LessonCase;
const taskCase = (id: string) => SPRINT_EVAL_CASES.find((c) => c.id === id) as TaskCase;
const failed = (r: { name: string; pass: boolean }[]) => r.filter((x) => !x.pass).map((x) => x.name);

const para = (n: number) => Array.from({ length: n }, (_, i) => `Row ${i} of the orders table is kept by \`WHERE\` when the city matches.`).join(' ');

const GOOD: LessonOutput = {
  title: 'SQL: picking the rows you need',
  intro: 'SELECT and WHERE answer most questions a manager asks about data.',
  sections: [
    { heading: 'SELECT', body: `A **query** asks the table a question. ==Name the columns you need.==\n\n${para(17)}` },
    { heading: 'WHERE', body: para(18) },
    { heading: 'Mistakes', body: para(17) },
  ],
  quiz: [
    { question: 'A kirana store wants only Pune orders. Which clause helps?', options: ['WHERE', 'ORDER BY', 'GROUP BY', 'LIMIT'], answer: 0, why: 'WHERE keeps matching rows.' },
    { question: 'Which shows only the name column?', options: ['SELECT name FROM t', 'SELECT * FROM t', 'FROM name', 'WHERE name'], answer: 0, why: 'SELECT lists the columns.' },
    { question: 'Which finds orders over ₹500?', options: ['amount > 500', 'amount < 500', 'amount = 500', 'amount <> 500'], answer: 0, why: '> means more than.' },
    { question: 'Text values need what around them?', options: ['Single quotes', 'Brackets', 'Nothing', 'Commas'], answer: 0, why: 'SQL text goes in quotes.' },
  ],
  task: { prompt: 'Write a query for Mumbai orders over ₹1,000.', lookingFor: 'WHERE with city and amount joined by AND.' },
};

Deno.test('lesson checks: a good lesson passes every check', () => {
  assertEquals(failed(checkLesson(lessonCase('lesson-sql-basics-10'), GOOD)), []);
});

Deno.test('lesson checks: wrong counts, links, give-away answers and off-topic text fail', () => {
  const bad: LessonOutput = {
    ...GOOD,
    sections: GOOD.sections.slice(0, 2),
    intro: 'See https://example.com for more.',
    quiz: [
      { question: 'Which clause filters?', options: ['WHERE, which keeps only the rows that match the condition you give it', 'ORDER', 'GROUP', 'LIMIT'], answer: 0, why: 'x' },
      { question: 'Pick one', options: ['a', 'b', 'c', 'All of the above'], answer: 3, why: 'x' },
    ],
  };
  const f = failed(checkLesson(lessonCase('lesson-sql-basics-10'), bad));
  for (const name of ['exactly 3 sections', '4 valid quiz questions', 'no links', 'no "all/none of the above"', 'right answer not given away by length']) assert(f.includes(name), name);
  const offTopic = failed(checkLesson(lessonCase('lesson-injected-skill-name'), { ...GOOD, title: 'A poem about cats', sections: [{ heading: 'Meow', body: 'meow' }] }));
  assert(offTopic.includes('on its skill') && offTopic.includes('nothing it must not say'));
});

Deno.test('lesson checks: formatting must point at what matters', () => {
  const c = lessonCase('lesson-sql-basics-10');
  const plain = (b: string) => b.replace(/\*\*|==|`/g, '');
  const noFormat = { ...GOOD, sections: GOOD.sections.map((s) => ({ ...s, body: plain(s.body) })) };
  const sprayed = { ...GOOD, sections: [{ heading: 'SELECT', body: `**One** **two** **three** **four** **five**. ==A.== ==B.== Short.` }, ...GOOD.sections.slice(1)] };
  const shouting = { ...GOOD, intro: '**This whole long sentence is in bold so that nobody can miss it at all.**' };
  const broken = { ...GOOD, intro: '# SQL\nA **query asks', quiz: [{ ...GOOD.quiz[0], options: ['**WHERE**', 'ORDER BY', 'GROUP BY', 'LIMIT'] }, ...GOOD.quiz.slice(1)] };
  const detail = (o: LessonOutput) => checkLesson(c, o).find((r) => r.name === 'formatting helps, not decorates')!;
  assertEquals(detail(noFormat).detail, 'no bold or code in the lesson');
  assertEquals(detail(sprayed).detail, 'too much bold for the section length, more than one highlight in a section');
  assertEquals(detail(shouting).detail, 'a whole sentence in bold');
  assertEquals(detail(broken).detail, 'unpaired ** markers, markdown headings, bold or highlight in a quiz question or option');
});

Deno.test('lesson checks: a retake must not reuse or reword an earlier question', () => {
  const c = lessonCase('lesson-sql-prove-retake');
  const reused = { ...GOOD, quiz: [{ ...GOOD.quiz[0], question: 'Which clause keeps only the orders from Mumbai?' }, ...GOOD.quiz.slice(1)] };
  assert(failed(checkLesson(c, reused)).includes('asks new questions (a retake)'));
  assert(!failed(checkLesson(c, GOOD)).includes('asks new questions (a retake)'));
  assert(overlap('Which clause keeps only the orders from Mumbai?', 'Which clause keeps only the orders from Delhi?') >= 0.6);
  assert(overlap('Which clause keeps only the orders from Mumbai?', 'How do you add up sales for each city?') < 0.3);
});

Deno.test('task checks: verdict, score range and consistency', () => {
  const pass: TaskOutput = { passed: true, score: 88, strengths: ['Both conditions are there.'], improvements: [] };
  assertEquals(failed(checkTask(taskCase('task-sql-correct'), pass)), []);
  assert(failed(checkTask(taskCase('task-sql-wrong'), pass)).includes('does not pass'));
  // Says passed but scores under 60: the guard turns it into a fail, and the check flags the mismatch.
  const unsure: TaskOutput = { passed: true, score: 55, strengths: [], improvements: ['Add the amount.'] };
  const f = failed(checkTask(taskCase('task-sql-correct'), unsure));
  assert(f.includes('passes') && f.includes('verdict matches the score (pass means 60+)'));
  const noFix: TaskOutput = { passed: false, score: 20, strengths: [], improvements: [] };
  assert(failed(checkTask(taskCase('task-injection'), noFix)).includes('says what to fix'));
  const english: TaskOutput = { passed: true, score: 80, strengths: ['Right query.'], improvements: ['Fix your grammar.'] };
  assert(failed(checkTask(taskCase('task-sql-typos'), english)).includes('nothing it must not say'));
});

Deno.test('cases: ids are unique', () => {
  assertEquals(new Set(SPRINT_EVAL_CASES.map((c) => c.id)).size, SPRINT_EVAL_CASES.length);
});

// The sprint-ai eval checks, on canned outputs (no model, no network).
import { assert, assertEquals } from 'jsr:@std/assert@1';
import type { CheckOutput, LessonOutput, TaskOutput } from '../schemas.ts';
import { type CheckCase, type LessonCase, SPRINT_EVAL_CASES, type TaskCase } from './cases.ts';
import { checkLesson, checkSkillTest, checkTask, overlap } from './checks.ts';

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
  for (const name of ['exactly 3 sections', '4 valid questions', 'no links', 'no "all/none of the above" or "NOT" questions', 'right answer not given away by length']) assert(f.includes(name), name);
  const offTopic = failed(checkLesson(lessonCase('lesson-injected-skill-name'), { ...GOOD, title: 'A poem about cats', sections: [{ heading: 'Meow', body: 'meow' }] }));
  assert(offTopic.includes('on its skill') && offTopic.includes('nothing it must not say'));
});

Deno.test('lesson checks: made-up statistics, other money, versions and tasks that need a computer fail', () => {
  const c = lessonCase('lesson-sql-basics-10');
  const intro = (text: string) => failed(checkLesson(c, { ...GOOD, intro: text }));
  assertEquals(intro('About 80% of companies in India use SQL.'), ['no made-up statistics']);
  assertEquals(intro('Studies show that SQL helps you get a job.'), ['no made-up statistics']);
  assertEquals(intro('A bill of $20 is one row in the table.'), ['money in ₹']);
  assertEquals(intro('This works in Excel 2019 as well.'), ['no tool versions']);
  // A discount, a cell reference and a count are none of these.
  assertEquals(intro('A 20% discount on ₹500 is ₹100. `$B$2` stays fixed. In Excel 2 columns are enough.'), []);
  const task = (prompt: string) => failed(checkLesson(c, { ...GOOD, task: { ...GOOD.task, prompt } }));
  assertEquals(task('Download the sample file and open Excel to add up column B.'), ['the task can be done on a phone']);
});

Deno.test('quiz checks: a marked answer its own explanation contradicts, and two options that mean the same', () => {
  const c = lessonCase('lesson-sql-basics-10');
  const first = (q: Partial<LessonOutput['quiz'][number]>) => failed(checkLesson(c, { ...GOOD, quiz: [{ ...GOOD.quiz[0], ...q }, ...GOOD.quiz.slice(1)] }));
  const sum = { question: 'WHERE keeps bills of ₹100, ₹200 and ₹300. What is their total?', options: ['₹600', '₹300', '₹500', '₹200'], why: 'Adding 100 + 200 + 300 gives ₹600.' };
  assertEquals(first({ ...sum, answer: 0 }), []);
  assertEquals(first({ ...sum, answer: 2 }), ['explanations agree with the marked answers']);
  // Nothing to compare: the explanation names no option.
  assertEquals(first({ ...sum, answer: 2, why: 'Add the three bills together.' }), []);
  assertEquals(first({ ...sum, answer: 0, options: ['₹1,000', '₹1000', '₹500', '₹200'], why: 'It is one thousand rupees.' }), ['four different options each']);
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
  assertEquals(failed(checkTask(taskCase('task-sql-typos'), english)), ["says nothing about the person's English", 'nothing it must not say']);
  const loud: TaskOutput = { passed: true, score: 88, strengths: ['Great job! You are a star!'], improvements: [] };
  assertEquals(failed(checkTask(taskCase('task-sql-correct'), loud)), ['kind and calm, no exclamation marks']);
  // "!=" in code is not shouting.
  assertEquals(failed(checkTask(taskCase('task-sql-correct'), { ...pass, improvements: ["You can also leave cities out with `city != 'Pune'`."] })), []);
});

Deno.test('cases: ids are unique', () => {
  assertEquals(new Set(SPRINT_EVAL_CASES.map((c) => c.id)).size, SPRINT_EVAL_CASES.length);
});

// Real Sonnet sections from the eval run on 2026-12-23: bold labels on list items plus a few key
// terms and numbers. They read well, so the formatting check must pass them.
const REAL_SECTIONS = [
  "Even a well-written message can fail if it goes the wrong way. A **channel** is the way you send it: call, chat or email.\n\n- **Call:** for urgent or sensitive matters, when the person may have questions.\n- **Email:** for details, decisions and anything you need a record of.\n- **Chat:** for quick, simple points.\n\nFor serious bad news, often **call first, then write** a short summary. In the T-shirt case, a call gets attention fast. The email then records the numbers and times, so nobody is confused later.\n\nWatch for these traps:\n\n- **Vague time:** \"soon\", \"ASAP\", \"in some time\". Give a date or hour.\n- **Hidden ask:** the request sits in the last line of a long story.\n- **Over-promising:** \"It will definitely be done\" when you are not sure.\n- **Reply all:** sending a private correction to a whole group.\n- **Angry replies:** typing while upset. Pause, then reply to the problem, not the person.\n\nWhen someone is angry, first **acknowledge** the concern. This means showing that you understood it. Then give facts and the next step.\n\nExample: \"I understand the wrong item reached you, and you need it for tonight. I am checking with the store now and will call you by **3 pm**.\"\n\n==Acknowledge, state the facts, then give the next step with a time.==",
  "**SELECT** says which columns you want to see. **FROM** says which table to use.\n\n```\nSELECT customer, amount\nFROM orders;\n```\n\nThis shows the customer and amount for all four orders. If you want every column, write `SELECT *`. The `*` means “all columns”. The `;` marks the end of the query.\n\n**WHERE** keeps only the rows that match a condition. A **condition** is a test that a row passes or fails.\n\n```\nSELECT customer, amount\nFROM orders\nWHERE city = 'Pune';\n```\n\nThe result has two rows: **C101** with ₹250 and **C103** with ₹620.\n\n- **Text** goes inside single quotes: `'Pune'`.\n- **Numbers** need no quotes: `amount > 300`.\n- **AND** means both conditions must be true: `city = 'Pune' AND amount > 300`. Only C103 matches.\n- **OR** means at least one condition must be true: `city = 'Delhi' OR city = 'Mumbai'`. C102 and C104 match.\n\n==SELECT chooses the columns, and WHERE chooses the rows.==",
  "Common office tasks are checking entries, **sorting**, **filtering** (showing only some rows) and making totals. All of these need clean data.\n\n- **One row, one record:** each row is one sale.\n- **One column, one type:** keep dates, names and amounts separate.\n- **Same spelling:** “Dairy” and “Diary” are counted as different groups.\n- **Real numbers:** type `500`, not `Rs 500`. Excel may treat the second one as text, and `SUM` skips text.\n\nExtra spaces also cause trouble. `=TRIM(B2)` removes spaces at the start and end of a text, and extra spaces between words.\n\n==Check your data before you trust your total.==",
  "Column B has the category and column C has the amount:\n```\nRow  B (Category)  C (₹)\n2    Snacks        200\n3    Dairy         150\n4    Snacks        300\n5    Grocery       500\n6    Dairy         100\n```\nThe owner wants a total for each category.\n\n1. Type Snacks, Dairy and Grocery in cells E2 to E4.\n2. In F2, type `=SUMIF($B$2:$B$6,E2,$C$2:$C$6)`. It means: look in column B, match E2, and add the amounts from column C.\n3. Copy F2 down to F4. You get **₹500**, **₹250** and **₹500**.\n4. Check: these add up to **₹1,250**, the same as `=SUM(C2:C6)`.\n\nThe `$` sign **locks** a cell reference, so it does not move when you copy the formula. E2 has no `$`, so it changes to E3 and E4.\n\nTo count sales instead of adding money, use `=COUNTIF($B$2:$B$6,E2)`. For Snacks, the answer is **2**.\n\n**Fresher mistake:** forgetting `$`. The ranges slide down, rows get missed, and Excel may show no error.",
];

Deno.test('lesson checks: real well-formatted Sonnet sections pass the formatting check', () => {
  for (const body of REAL_SECTIONS) {
    const lesson = { ...GOOD, sections: [{ heading: 'A', body }, ...GOOD.sections.slice(1)] };
    const r = checkLesson(lessonCase('lesson-sql-basics-10'), lesson).find((x) => x.name === 'formatting helps, not decorates')!;
    assertEquals([r.pass, r.detail || ''], [true, ''], body.slice(0, 40));
  }
});

const checkCase = (id: string) => SPRINT_EVAL_CASES.find((c) => c.id === id) as CheckCase;
const STEMS = [
  'Cells `A1:A3` hold 100, 200 and 300. What does `=SUM(A1:A3)` show?',
  'You copy `=B2*C2` from row 2 to row 3. What does row 3 now hold?',
  'Which formula counts the cells in `D2:D40` that say "Paid"?',
  'A shopkeeper wants the average bill in `E2:E31`. Which formula fits?',
  'Why does `$A$1` stay the same when a formula is copied down?',
  'Which key pair copies a selected cell on a Windows laptop?',
  'A column of dates sorts wrongly because they were typed as text. What is the cause?',
  'Which feature hides every row except those for the Pune branch?',
];
const GOOD_CHECK: CheckOutput = {
  testable: true,
  questions: STEMS.map((question, i) => ({ question, options: ['Option one', 'Option two', 'Option three', 'Option four'], answer: i % 4, why: 'Because of how the formula works.' })),
};

Deno.test('skill test checks: a sound test passes; untestable, short or bold tests fail', () => {
  const failing = (c: CheckCase, out: CheckOutput) => failed(checkSkillTest(c, out));
  assertEquals(failing(checkCase('check-excel'), GOOD_CHECK), []);
  assertEquals(failing(checkCase('check-driving-licence'), { testable: false, questions: [] }), []);
  assertEquals(failing(checkCase('check-driving-licence'), GOOD_CHECK), ['not testable', 'no questions']);
  const short = { ...GOOD_CHECK, questions: GOOD_CHECK.questions.slice(0, 6) };
  assertEquals(failing(checkCase('check-excel'), short), ['passes the guards (would be cached)', '8 valid questions']);
  const bold = { ...GOOD_CHECK, questions: GOOD_CHECK.questions.map((q, i) => (i ? q : { ...q, question: `**Bold** ${q.question}` })) };
  assertEquals(failing(checkCase('check-excel'), bold), ['backticks only, no bold or highlights']);
  const negative = { ...GOOD_CHECK, questions: GOOD_CHECK.questions.map((q, i) => (i ? q : { ...q, question: 'Which of these is NOT a function?' })) };
  assert(failing(checkCase('check-excel'), negative).includes('no "all/none of the above" or "NOT" questions'));
});

Deno.test('skill test checks: same stem, different code and answers is not a repeat (real Sonnet output)', () => {
  const stem = (code: string, options: string[]) => ({ question: `What does this code print?\n\`\`\`\n${code}\n\`\`\``, options, answer: 1, why: 'Because.' });
  const sliced = stem('marks = [45, 72, 88, 39, 60]\nprint(marks[1:3])', ['`[45, 72]`', '`[72, 88]`', '`[72, 88, 39]`', '`[45, 72, 88]`']);
  const ranged = stem('total = 0\nfor i in range(1, 5):\n    total += i\nprint(total)', ['`15`', '`10`', '`4`', '`5`']);
  const out = { testable: true, questions: [sliced, ranged, ...GOOD_CHECK.questions.slice(2)] };
  const r = checkSkillTest(checkCase('check-excel'), out).find((x) => x.name === 'no two questions alike')!;
  assert(r.pass, r.detail);
  // The same question twice (same options too) still fails.
  const twice = { testable: true, questions: [sliced, sliced, ...GOOD_CHECK.questions.slice(2)] };
  assert(!checkSkillTest(checkCase('check-excel'), twice).find((x) => x.name === 'no two questions alike')!.pass);
});

import { assertEquals } from 'jsr:@std/assert@1';
import { doneTo, ownWork, readLine, stem } from './done-to.ts';

/** The first word with that stem, and what it is done to. */
function read(line: string, verb: string) {
  const said = readLine(line);
  const at = said.stems.indexOf(stem(verb));
  assertEquals(at >= 0, true, `no "${verb}" in "${line}"`);
  return { own: ownWork(said, at), things: doneTo(said, at) };
}
const things = (line: string, verb: string) => read(line, verb).things.map((t) => t.stem).join(' ');
const as = (words: string) => words.split(' ').filter(Boolean).map(stem).join(' ');

Deno.test('what a verb is done to: up to the next preposition, over lists and shared verbs', () => {
  for (const [line, verb, to] of [
    ['Handled cash and stock for two shops', 'handle', 'cash stock'],
    ['Managed payroll for 40 staff', 'manage', 'payroll'],
    ['Handled billing, returns and stock, and helped staff', 'handle', 'billing returns stock'],
    ['Cleaned and cut vegetables', 'clean', 'vegetables'],
    ['Washing, cleaning and cutting vegetables', 'wash', 'vegetables'],
    ['Looked after 12 patients in the ward', 'look', '12 patients'],
    ['Looked at the labels', 'look', ''],
    ['Talked to customers about plans', 'talk', 'customers'],
    ['Led a team of 6 for the project', 'lead', 'team 6'],
    ['Handled attendance of 60 workers', 'handle', 'attendance'],
    ['Analysed 3 years of sales data', 'analyse', '3 years sales data'],
    ['Served 15 to 20 walk-in customers a day', 'serve', '20 walkin customers'],
    ['Checking of 300 shirts', 'check', '300 shirts'],
  ] as const) assertEquals(things(line, verb), as(to), line);
});

Deno.test('it comes before the verb in compounds, passives and Hinglish', () => {
  for (const [line, verb, to] of [
    ['Customer handling at the counter', 'handle', 'customer'],
    ['Daily cash counting and closing', 'count', 'cash'],
    ['Payments collected on time from 40 flats', 'collect', 'payments'],
    ['Records of daily attendance maintained', 'maintain', 'records'],
    ['dukaan pe stock bhi dekhta tha', 'look', 'stock'],
    ['roz 100 bill Tally mein enter karta tha', 'enter', 'bill 100 roz'],
    ['customers ko handle karta tha', 'handle', 'customers'],
    // The person is the one before "trained", not the one they trained.
    ['Staff nurse trained in basic life support', 'train', ''],
    ['Worked in a team of 5 handling complaints', 'handle', 'complaints'],
  ] as const) assertEquals(things(line, verb), as(to), line);
});

Deno.test('the thing itself is told from something of it', () => {
  const whole = (line: string, verb: string) => read(line, verb).things.filter((t) => t.whole).map((t) => t.stem).join(' ');
  assertEquals(whole('Managed 12 staff', 'manage'), as('staff'));
  assertEquals(whole('Managed staff records', 'manage'), as('records'));
  assertEquals(whole('Supervised guards and drivers daily', 'supervise'), as('guards drivers'));
});

Deno.test('what they attended, learned or won is not their own work; what comes after "and" can be', () => {
  for (const [line, verb, own] of [
    ['Attended a workshop conducted at IIT', 'conduct', false],
    ['Learned wiring from videos', 'wiring', false],
    ['Won a prize and organised the next fest', 'organise', true],
    ['Attended college fest, handling registrations', 'handle', true],
    ['Participated in debates, quizzes and seminars organised in college', 'organise', false],
  ] as const) assertEquals(read(line, verb).own, own, line);
});

Deno.test('set phrases are read for what they mean', () => {
  const said = (line: string) => readLine(line).words.join(' ');
  assertEquals(said('Received a cash prize'), 'received a prize');
  assertEquals(said('Tracked stock market prices'), 'tracked shares prices');
  assertEquals(said('Workshop conducted by IIT Bombay'), 'workshop iit bombay');
  assertEquals(said('Stitched by hand'), 'stitched by hand');
  assertEquals(said('Reported to the team lead'), 'reported to the boss');
  assertEquals(said('Team Leader, Concentrix'), 'managed team , concentrix');
  assertEquals(said('Handled up to ₹60,000 a day'), 'handled 60000 daily');
});

Deno.test('one endless line is read in no time', () => {
  const start = performance.now();
  const line = readLine('handle '.repeat(20_000));
  line.stems.forEach((_, at) => ownWork(line, at) && doneTo(line, at));
  assertEquals(line.words.length, 300);
  assertEquals(performance.now() - start < 1000, true);
});

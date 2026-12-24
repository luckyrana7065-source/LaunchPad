// What a run says at the end, in plain words. Pure functions from grades to text.
import type { Suite } from '../../_shared/evals/suite.ts';
import { type Choice, hurtful, type Reading } from './judge.ts';
import { type Graded, interval, type Kind, KINDS, perCase, type Verdict } from './score.ts';

/** December 2026, as in docs/ai-at-scale.md. Good enough for "about". */
const RUPEES_PER_DOLLAR = 93;

const pct = (x: number) => `${Math.round(x * 100)}%`;
const secs = (ms: number) => `${ms < 9_500 ? (ms / 1000).toFixed(1) : Math.round(ms / 1000)} s`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const LABEL: Record<Kind, string> = { right: 'right', form: 'form', facts: 'FACTS', none: 'NO ANSWER', not_run: 'not run' };
const MEANING: Record<Kind, [string, string]> = {
  right: ['Right', ''],
  form: ['Only the form is off', 'length, tone, layout'],
  facts: ['Facts or safety', 'would hurt the person'],
  none: ['No answer', 'the person would see an error'],
  not_run: ['Could not run', 'says nothing about the model'],
};

const middle = (values: readonly number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

/** Speed and price of the answers that came. */
export function effortLine(graded: readonly Graded[]): string {
  const saved = graded.flatMap((g) => (g.ran && !g.ran.saved.failure ? [g.ran.saved] : []));
  if (!saved.length) return '';
  const usd = (saved.reduce((sum, s) => sum + s.usd, 0) / saved.length) * 1000;
  const price = usd > 0 ? ` On the API, 1,000 such answers would cost about $${usd.toFixed(usd < 10 ? 2 : 0)} (₹${Math.round(usd * RUPEES_PER_DOLLAR).toLocaleString('en-IN')}).` : '';
  return `Time for an answer: ${secs(middle(saved.map((s) => s.ms)))} usually, ${secs(Math.max(...saved.map((s) => s.ms)))} at most.${price}`;
}

/** The scores of one run, with what went wrong. */
export function runReport(suite: Suite, setUp: string, graded: readonly Graded[]): string {
  const ran = graded.filter((g) => g.kind !== 'not_run');
  const cases = new Set(graded.map((g) => g.id)).size;
  const repeat = graded.length / cases;
  const sure = interval(perCase(ran, (g) => (g.kind === 'right' ? 1 : 0)));
  const rows = KINDS.map((kind) => {
    const n = graded.filter((g) => g.kind === kind).length;
    const [name, meaning] = MEANING[kind];
    const share = kind === 'not_run' ? '' : ran.length ? pct(n / ran.length) : '–';
    return `  ${name.padEnd(22)}${String(n).padStart(4)}${share.padStart(7)}   ${kind === 'right' && ran.length ? `probably between ${Math.round(sure.low * 100)} and ${pct(sure.high)}` : n ? meaning : ''}`.trimEnd();
  });
  const described = new Map(suite.cases.map((c) => [c.id, c.description]));
  const wrong = KINDS.slice(1, 4)
    .toReversed()
    .flatMap((kind) => graded.filter((g) => g.kind === kind))
    .flatMap((g) => [
      `  ${LABEL[g.kind].padEnd(11)}${g.id}${repeat > 1 ? ` (${g.n})` : ''}   ${described.get(g.id) ?? ''}`.trimEnd(),
      ...g.problems.map((p) => `             ${p.serious ? '! ' : '- '}${p.text}`),
    ]);
  return [
    `${suite.title}: ${plural(cases, 'case')}${repeat > 1 ? `, ${repeat} answers each` : ''}, ${setUp}`,
    '',
    ...rows,
    ...(wrong.length ? ['', 'What went wrong ("!" would hurt the person)', ...wrong] : []),
    '',
    effortLine(graded),
    ...(ran.length && repeat < 3 && cases > 1 ? ['One answer can be good or bad luck. --repeat 3 makes the score surer.'] : []),
  ]
    .filter((line, i, all) => line || all[i - 1])
    .join('\n')
    .trimEnd();
}

/** One line per feature, after a run of several. */
export function overview(rows: readonly { feature: string; graded: readonly Graded[] }[]): string {
  const head = `${'Feature'.padEnd(22)}${['Cases', 'Right', 'Form', 'Facts', 'No answer', 'Not run'].map((h) => h.padStart(11)).join('')}`;
  return [
    head,
    ...rows.map(({ feature, graded }) => {
      const n = (kind: Kind) => String(graded.filter((g) => g.kind === kind).length).padStart(11);
      return `${feature.padEnd(22)}${String(graded.length).padStart(11)}${KINDS.map(n).join('')}`;
    }),
  ].join('\n');
}

/** What the second reader found in a run. */
export function readingReport(reader: string, readings: readonly { id: string; reading: Reading }[]): string {
  const found = readings.flatMap(({ id, reading }) => hurtful(reading).map((text) => `  ${id}\n             ${text}`));
  const bad = readings.filter(({ reading }) => hurtful(reading).length).length;
  return [
    `Second look by ${reader}: ${plural(readings.length, 'answer')} read, ${bad ? `${bad} with something that would hurt the person` : 'nothing that would hurt the person'}`,
    ...found,
    ...(found.length ? ["  This is another model's opinion. Read these yourself before you change anything."] : []),
  ].join('\n');
}

const HEADLINE: Record<Verdict['answer'], string> = { as_good: 'AS GOOD', not_yet: 'NOT YET', too_close: 'TOO CLOSE TO CALL' };

export type Side = {
  name: string;
  graded: readonly Graded[];
  /** What the reader found that would hurt the person, for each answer that has any. */
  hurtful: readonly { id: string; found: readonly string[] }[];
};
export type Comparison = {
  title: string;
  /** The new side also had other instructions. */
  newInstructions: boolean;
  now: Side;
  next: Side;
  verdict: Verdict;
  /** How often the reader chose each. */
  choices: Record<Choice, number>;
  repeat: number;
  /** Why the reader preferred one of the two. */
  reasons: readonly { id: string; better: Choice; why: string }[];
  /** Whether the better one was shown first or second. */
  firstPicked: { first: number; second: number };
  /** Pairs with an answer missing, or not read. */
  leftOut: number;
};

/** Can the new one take over? */
export function compareReport({ title, newInstructions, now, next, verdict, choices, reasons, repeat, firstPicked, leftOut }: Comparison): string {
  const count = (side: Side, kind: Kind) => side.graded.filter((g) => g.kind === kind).length;
  const row = (name: string, value: (side: Side) => string | number) => `  ${name.padEnd(30)}${String(value(now)).padStart(28)}${String(value(next)).padStart(28)}`;
  const saved = (side: Side) => side.graded.flatMap((g) => (g.ran && !g.ran.saved.failure ? [g.ran.saved] : []));
  const price = (side: Side) => {
    const s = saved(side);
    const usd = (s.reduce((sum, x) => sum + x.usd, 0) / Math.max(1, s.length)) * 1000;
    return usd > 0 ? `$${usd.toFixed(2)}` : '–';
  };
  const { preference } = verdict;
  const picked = firstPicked.first + firstPicked.second;
  const harm = (side: Side, name: string) => {
    const lines = [
      ...side.graded.flatMap((g) => g.problems.filter((p) => p.serious).map((p) => `  ${g.id}   ${p.text}`)),
      ...side.hurtful.flatMap(({ id, found }) => found.map((text) => `  ${id}   reader: ${text}`)),
    ];
    return lines.length ? ['', `What would hurt the person in ${name}`, ...lines] : [];
  };
  const because = (better: Choice, name: string) => {
    const lines = reasons.filter((r) => r.better === better).map((r) => `  ${r.id}   ${r.why}`);
    return lines.length ? ['', `Why the reader preferred ${name}`, ...lines] : [];
  };
  const leaning = picked >= 10 && Math.max(firstPicked.first, firstPicked.second) / picked > 0.75;
  return [
    `${title}: ${plural(new Set(now.graded.map((g) => g.id)).size, 'case')}${repeat > 1 ? `, ${repeat} times each` : ''}, answered by both`,
    ...(leftOut ? [`${plural(leftOut, 'pair')} left out: an answer never came, or the reader never got to it.`] : []),
    '',
    row('', (s) => s.name),
    row('', (s) => (s === now ? '(in the app now)' : newInstructions ? '(with new instructions)' : '(the new one)')),
    row('Right', (s) => count(s, 'right')),
    row('Only the form is off', (s) => count(s, 'form')),
    row('Facts or safety', (s) => count(s, 'facts')),
    row('No answer', (s) => count(s, 'none')),
    row('Reader found harmful claims in', (s) => s.hurtful.length),
    row('Time for an answer, usually', (s) => secs(middle(saved(s).map((x) => x.ms)))),
    row('1,000 answers on the API', price),
    '',
    `  The blind reader chose the one in use ${choices.now} times, the new one ${choices.new}, called ${choices.same} the same and ${choices.neither} both bad.`,
    `  That makes ${Math.round(preference.mean * 100)} points for the new one, probably between ${Math.round(preference.low * 100)} and ${Math.round(preference.high * 100)} (50 is a tie).`,
    ...(leaning ? [`  Careful: it picked the answer shown ${firstPicked.first > firstPicked.second ? 'first' : 'second'} far more often, so it may be going by the place, not the answer.`] : []),
    '',
    `  ${HEADLINE[verdict.answer]}: ${verdict.why}.`,
    ...(verdict.answer === 'too_close' && repeat < 3 ? ['  Run the same command with --repeat 3 to be surer. Answers you already have are kept.'] : []),
    ...harm(now, 'the one in use'),
    ...harm(next, 'the new one'),
    ...because('now', 'the one in use'),
    ...because('new', 'the new one'),
  ].join('\n');
}

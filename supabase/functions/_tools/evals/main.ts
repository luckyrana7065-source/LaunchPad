// The test sets against the real model: `npm run evals` from the project's folder (docs/ai-tests.md).
// Runs on the owner's computer, on their Claude plan, through the Claude bridge. Never in CI.
import { bridgeConfig, type BridgeConfig, bridgeJson } from '../../_shared/claude-bridge.ts';
import type { Effort } from '../../_shared/claude.ts';
import type { AiFeature } from '../../_shared/contracts/ai-api.ts';
import { answered, givenText, requestOf } from '../../_shared/evals/offline.ts';
import type { Suite, SuiteCase } from '../../_shared/evals/suite.ts';
import { type ClaudeModel, FEATURE_MODELS } from '../../_shared/models.ts';
import { DRAFTS } from './drafts.ts';
import { HELP, type Options, parseArgs, UsageError } from './args.ts';
import { hashOf } from './hash.ts';
import { type Choice, hurtful, pairJob, type PairReading, readJob, READER_MODEL } from './judge.ts';
import { answersPage, casesPage, pairsPage, type PairView, type SuiteView } from './page.ts';
import { compareReport, LABEL, overview, readingReport, runReport } from './report.ts';
import { type Asker, type Job, type Outcome, type Ran, Runner } from './run.ts';
import { type Compared, decide, grade, type Graded } from './score.ts';
import { Store } from './store.ts';
import { SUITES } from './suites.ts';

const RESULTS = 'eval-results';
/** Pairs for the owner to read: enough to see whether the reader can be trusted, few enough to do in one go. */
const PAIRS_TO_READ = 20;

/** Everything outside the tool, so the tests can stand in for it. Paths are from the project's folder. */
export type World = {
  say(line: string): void;
  ask: Asker;
  read(path: string): string | null;
  append(path: string, text: string): void;
  write(path: string, text: string): void;
  sleep?: (ms: number) => Promise<void>;
};

type SetUp = { model: ClaudeModel; effort: Effort | null; system?: string };
type Tried = { c: SuiteCase; n: number };

const ranOf = (g: Graded): g is Graded & { ran: Ran<unknown> } => g.ran !== undefined && g.ran.value !== undefined;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** In the same order for every run, but not the order of the list, where similar cases stand together. */
const mixed = <T extends { id: string }>(items: readonly T[]): T[] => [...items].sort((a, b) => hashOf(a.id) - hashOf(b.id));

function casesOf(suite: Suite, o: Options): SuiteCase[] {
  const unknown = o.only.filter((id) => !o.features.some((f) => SUITES[f].cases.some((c) => c.id === id)));
  if (unknown.length) throw new UsageError(`No case called ${unknown.join(', ')}. "npm run evals -- list" shows them all.`);
  return suite.cases.filter((c) => (!o.only.length || o.only.includes(c.id)) && (!o.core || c.core));
}

/** What the feature asks for when nothing is changed, read from a real request. */
async function usualEffort(suite: Suite): Promise<Effort> {
  return (await requestOf(suite.cases[0])).effort;
}
const nameOf = (s: SetUp, usual: Effort) => `${s.model}, ${s.effort ?? usual} effort${s.system ? ', new instructions' : ''}`;

/** Runs jobs and says how each went, with the time left now and then. */
async function runAndTell<T>(runner: Runner, jobs: readonly Job<T>[], atOnce: number, world: World, line: (outcome: Outcome<T>, i: number) => string): Promise<Outcome<T>[]> {
  let done = 0;
  let again = 0;
  let spent = 0;
  const outcomes = await runner.all(jobs, (outcome, i) => {
    done++;
    if (outcome.ran && outcome.again) {
      again++;
      return; // It is in the report; a line here would say nothing new.
    }
    if (outcome.ran) spent += outcome.saved.ms;
    else if (runner.stopped) return; // The reason is said once, below.
    world.say(`${String(done).padStart(5)}/${jobs.length}  ${line(outcome, i)}`);
    if (done % 10 === 0 && done < jobs.length && !runner.stopped) {
      const minutes = ((spent / (done - again)) * (jobs.length - done)) / atOnce / 60_000;
      world.say(`             ${minutes < 1 ? 'less than a minute' : `about ${plural(Math.ceil(minutes), 'minute')}`} left`);
    }
  });
  if (again) world.say(`${again} of ${jobs.length} were saved earlier and not asked again (--fresh asks again).`);
  if (runner.stopped) world.say(`\nStopped: ${runner.stopped}.\nEverything so far is saved. Run the same command later and it carries on from here.`);
  return outcomes;
}

function openStore(feature: AiFeature, world: World): Store {
  const path = `${RESULTS}/${feature}.jsonl`;
  return new Store(world.read(path) ?? '', (text) => world.append(path, text));
}

const caseJob = ({ c, n }: Tried, setUp: SetUp): Job<unknown> => ({ id: `case:${c.id}`, n, ...setUp, run: () => c.ask() });
const tries = (cases: readonly SuiteCase[], repeat: number): Tried[] => cases.flatMap((c) => Array.from({ length: repeat }, (_, i) => ({ c, n: i + 1 })));

const caseLine = ({ c, n }: Tried, repeat: number, outcome: Outcome<unknown>, who = '') => {
  const g = grade(c, n, outcome);
  const time = outcome.ran ? `  ${Math.round(outcome.saved.ms / 1000)} s` : '';
  return `${LABEL[g.kind].padEnd(10)}${who}${c.id}${repeat > 1 ? ` (${n})` : ''}${time}${g.problems.length ? `  ${g.problems[0].text}` : ''}`;
};

/** One feature with one model, and what came of it. */
async function runFeature(feature: AiFeature, o: Options, world: World): Promise<{ graded: Graded[]; stopped: boolean }> {
  const suite = SUITES[feature];
  const cases = casesOf(suite, o);
  const setUp: SetUp = { model: o.model ?? FEATURE_MODELS[feature], effort: o.effort ?? null, system: o.draft ? DRAFTS[feature] : undefined };
  const title = nameOf(setUp, await usualEffort(suite));
  const all = tries(cases, o.repeat);
  const runner = new Runner({ ask: world.ask, store: openStore(feature, world), atOnce: o.atOnce, fresh: o.fresh, sleep: world.sleep });
  world.say(`\n${suite.title}: ${plural(all.length, 'answer')} from ${title}`);
  const outcomes = await runAndTell(runner, all.map((t) => caseJob(t, setUp)), o.atOnce, world, (out, i) => caseLine(all[i], o.repeat, out));
  const graded = all.map((t, i) => grade(t.c, t.n, outcomes[i]));
  if (runner.stopped && !graded.some((g) => g.ran)) return { graded, stopped: true };
  world.say(`\n${runReport(suite, title, graded)}`);

  const shown = all.map(({ c }, i) => ({ c, g: graded[i] })).filter(({ g }) => ranOf(g) || g.kind === 'none');
  if (o.verbose) for (const { c, g } of shown) if (ranOf(g)) world.say(`\n--- ${c.id}\n${c.show(g.ran.value)}`);
  const views = await Promise.all(
    shown.map(async ({ c, g }) => ({
      ...g,
      description: c.description,
      given: await givenText(c, g.ran!.request),
      answer: ranOf(g) ? c.show(g.ran.value) : '',
    })),
  );
  const path = `${RESULTS}/${feature}.html`;
  world.write(path, answersPage(suite.title, title, views));
  world.say(`\nEvery answer to read: ${path}`);

  if (o.secondLook && !runner.stopped) {
    if (setUp.model === READER_MODEL) world.say(`\nNo second look: ${READER_MODEL} would be reading its own answers.`);
    else {
      const toRead = all.map(({ c, n }, i) => ({ c, n, g: graded[i] })).filter((x): x is typeof x & { g: Graded & { ran: Ran<unknown> } } => ranOf(x.g));
      world.say(`\nSecond look: ${READER_MODEL} reads ${plural(toRead.length, 'answer')}`);
      const read = await runAndTell(runner, toRead.map(({ c, n, g }) => readJob(suite, c, n, g.ran)), o.atOnce, world, (out, i) =>
        `${(out.ran && out.value ? (hurtful(out.value).length ? 'LOOK' : 'fine') : 'not read').padEnd(10)}${toRead[i].c.id}`);
      const readings = read.flatMap((out, i) => (out.ran && out.value ? [{ id: toRead[i].c.id, reading: out.value }] : []));
      world.say(`\n${readingReport(READER_MODEL, readings)}`);
    }
  }
  return { graded, stopped: runner.stopped !== null };
}

/** The model the app uses now against another set-up. True when the run was cut short. */
async function compareFeature(feature: AiFeature, o: Options, world: World): Promise<boolean> {
  const suite = SUITES[feature];
  const usual = await usualEffort(suite);
  const now: SetUp = { model: FEATURE_MODELS[feature], effort: null };
  const next: SetUp = { model: o.model ?? now.model, effort: o.effort && o.effort !== usual ? o.effort : null, system: o.draft ? DRAFTS[feature] : undefined };
  const names = { now: nameOf(now, usual), next: nameOf(next, usual) };
  if (names.now === names.next) {
    if (o.features.length === 1) throw new UsageError(`${feature} already runs on ${names.now}. Compare it with something else.`);
    world.say(`\n${suite.title}: skipped, it already runs on ${names.now}`);
    return false;
  }
  if ([now.model, next.model].includes(READER_MODEL)) {
    throw new UsageError(`${READER_MODEL} is the one that judges, so it can't be compared. "npm run evals -- ${feature} --model ${READER_MODEL}" tries it on its own.`);
  }
  // Side by side, so a run that is cut short still has whole pairs.
  const all = tries(mixed(casesOf(suite, o)), o.repeat);
  const jobs = all.flatMap((t) => [caseJob(t, now), caseJob(t, next)]);
  const runner = new Runner({ ask: world.ask, store: openStore(feature, world), atOnce: o.atOnce, fresh: o.fresh, sleep: world.sleep });
  world.say(`\n${suite.title}: ${plural(all.length, 'case')} for ${names.now} (in the app now) and ${names.next}`);
  const outcomes = await runAndTell(runner, jobs, o.atOnce, world, (out, i) => caseLine(all[i >> 1], o.repeat, out, i % 2 ? 'new  ' : 'now  '));
  const both = all
    .map((t, i) => ({ ...t, now: grade(t.c, t.n, outcomes[2 * i]), next: grade(t.c, t.n, outcomes[2 * i + 1]) }))
    .filter((p) => p.now.kind !== 'not_run' && p.next.kind !== 'not_run');

  // Two answers that read the same need no reader, nor does a missing one.
  const text = (c: SuiteCase, g: Graded) => (ranOf(g) ? c.show(g.ran.value) : null);
  const toRead = both.filter((p) => ranOf(p.now) && ranOf(p.next) && text(p.c, p.now) !== text(p.c, p.next));
  const readings = new Map<(typeof both)[number], PairReading>();
  if (toRead.length && !runner.stopped) {
    world.say(`\n${READER_MODEL} reads ${plural(toRead.length, 'pair')}, without knowing which is which`);
    const read = await runAndTell(runner, toRead.map((p) => pairJob(suite, p.c, p.n, p.now.ran!, p.next.ran!)), o.atOnce, world, (out, i) =>
      `${(out.ran && out.value ? { new: 'new better', now: 'now better', same: 'same', neither: 'both bad' }[out.value.better] : 'not read').padEnd(12)}${toRead[i].c.id}`);
    read.forEach((out, i) => out.ran && out.value && readings.set(toRead[i], out.value));
  }

  const judged = both.flatMap((p) => {
    const reading = readings.get(p);
    const [a, b] = [text(p.c, p.now), text(p.c, p.next)];
    let better: Choice;
    if (reading) better = reading.better;
    else if (a === null || b === null) better = a === b ? 'neither' : a === null ? 'new' : 'now';
    else if (a === b) better = 'same';
    else return []; // The reader never got to it.
    return [{ ...p, reading, better }];
  });
  if (!judged.length) {
    world.say('\nNot enough answers to compare yet.');
    return runner.stopped !== null;
  }
  const bad = (g: Graded, reading: PairReading['now'] | undefined) => g.kind === 'facts' || g.kind === 'none' || (reading !== undefined && hurtful(reading).length > 0);
  const pairs = judged.map((p): Compared => ({
    id: p.c.id,
    nowBad: bad(p.now, p.reading?.now),
    newBad: bad(p.next, p.reading?.next),
    score: p.better === 'new' ? 1 : p.better === 'now' ? 0 : 0.5,
  }));
  const count = (choice: Choice) => judged.filter((p) => p.better === choice).length;
  const picked = [...readings.values()].filter((r) => r.better === 'new' || r.better === 'now');
  const first = picked.filter((r) => (r.better === 'new') === r.newWasFirst).length;
  const side = (key: 'now' | 'next') => ({
    name: names[key].replace('claude-', '').replace(', new instructions', ''),
    graded: judged.map((p) => p[key]),
    hurtful: judged.flatMap((p) => (p.reading && hurtful(p.reading[key]).length ? [{ id: p.c.id, found: hurtful(p.reading[key]) }] : [])),
  });
  world.say(`\n${compareReport({
    title: suite.title,
    newInstructions: o.draft,
    now: side('now'),
    next: side('next'),
    verdict: decide(pairs),
    choices: { new: count('new'), now: count('now'), same: count('same'), neither: count('neither') },
    reasons: judged.flatMap((p) => (p.reading ? [{ id: p.c.id, better: p.better, why: p.reading.why }] : [])),
    repeat: o.repeat,
    firstPicked: { first, second: picked.length - first },
    leftOut: all.length - judged.length,
  })}`);

  const views = judged
    .filter((p) => p.reading && p.n === 1)
    .slice(0, PAIRS_TO_READ)
    .map((p): PairView => {
      const [a, b] = [text(p.c, p.now)!, text(p.c, p.next)!];
      const { newWasFirst, better, why } = p.reading!;
      return { id: p.c.id, description: p.c.description, given: '', first: newWasFirst ? b : a, second: newWasFirst ? a : b, firstIsNew: newWasFirst, reader: better, readerWhy: why };
    });
  for (const v of views) {
    const p = judged.find((x) => x.c.id === v.id)!;
    v.given = await givenText(p.c, p.now.ran!.request);
  }
  if (views.length) {
    const path = `${RESULTS}/${feature}-pairs.html`;
    world.write(path, pairsPage(suite.title, names, views));
    world.say(`\nRead ${plural(views.length, 'pair')} yourself before you decide: ${path}`);
  }
  return runner.stopped !== null;
}

/** Every case as a page. Needs no AI: the right answers go through the app's own code. */
export async function caseViews(features: readonly AiFeature[]): Promise<SuiteView[]> {
  const views: SuiteView[] = [];
  for (const feature of features) {
    const { title, goal, cases } = SUITES[feature];
    const seen: SuiteView['cases'] = [];
    for (const c of cases) {
      const { request, output } = await answered(c, c.good);
      seen.push({ id: c.id, description: c.description, given: await givenText(c, request), good: c.goodIsTemplate ? null : c.show(output), checks: c.check(output).map((r) => r.name) });
    }
    views.push({ feature, title, goal, cases: seen });
  }
  return views;
}

/** Runs one command. True when it finished. */
export async function evals(o: Options, world: World): Promise<boolean> {
  if (o.command === 'help') {
    world.say(HELP);
    return true;
  }
  if (o.command === 'list') {
    const views = await caseViews(Object.keys(SUITES) as AiFeature[]);
    const path = `${RESULTS}/test-cases.html`;
    world.write(path, casesPage(views));
    for (const v of views) world.say(`${v.feature.padEnd(22)}${String(v.cases.length).padStart(4)}  ${v.title}`);
    world.say(`\nOpen this file in your browser to read them: ${path}`);
    return true;
  }
  world.say(`On your own Claude plan, ${o.atOnce} at a time. The app's AI shares the plan's limit, so pick a quiet moment.\nCtrl+C stops; answers are saved as they come in.`);
  const rows: { feature: string; graded: Graded[] }[] = [];
  for (const feature of o.features) {
    if (!casesOf(SUITES[feature], o).length) continue;
    if (o.command === 'compare') {
      if (await compareFeature(feature, o, world)) return false;
    } else {
      const { graded, stopped } = await runFeature(feature, o, world);
      rows.push({ feature, graded });
      if (stopped) return false;
    }
  }
  if (rows.length > 1) world.say(`\n${overview(rows)}`);
  return true;
}

/** Asks through the bridge, as the app does. */
export const throughBridge =
  (bridge: BridgeConfig): Asker =>
  ({ maxTokens: _maxTokens, ...req }) =>
    bridgeJson(bridge, req);

/** The bridge on this computer, from its own settings file; CLAUDE_BRIDGE_URL and CLAUDE_BRIDGE_SECRET win. */
export function localBridge(env: string | null): BridgeConfig | null {
  const values = Object.fromEntries(
    [...(env ?? '').matchAll(/^\s*(?:export\s+)?(\w+)\s*=\s*(.*?)\s*$/gm)].map(([, name, raw]) => [name, /^(['"])(.*)\1$/.exec(raw)?.[2] ?? raw.replace(/\s+#.*$/, '')]),
  );
  return bridgeConfig() ?? (values.BRIDGE_SECRET ? { url: `http://127.0.0.1:${values.PORT || 8787}`, secret: values.BRIDGE_SECRET } : null);
}

const NOT_RUNNING = `The Claude bridge isn't running on this computer. Open a second terminal window, go to the project's folder, and start it:

  cd tools/claude-bridge
  npm run up

Leave that window open, and run this command again.`;

async function main(): Promise<number> {
  const root = new URL('../../../../', import.meta.url);
  const say = console.log.bind(console);
  const read = (path: string) => {
    try {
      return Deno.readTextFileSync(new URL(path, root));
    } catch (err) {
      if (err instanceof Deno.errors.NotFound) return null;
      throw err;
    }
  };
  const options = parseArgs(Deno.args);
  const bridge = localBridge(read('tools/claude-bridge/.env'));
  if (options.command === 'run' || options.command === 'compare') {
    if (!bridge) {
      say('The bridge\'s secret is missing: tools/claude-bridge/.env needs the line BRIDGE_SECRET=... (docs/claude-bridge.md, "Set it up").');
      return 1;
    }
    const up = await fetch(`${bridge.url}/health`, { signal: AbortSignal.timeout(5_000) }).then((r) => r.ok, () => false);
    if (!up) {
      say(NOT_RUNNING);
      return 1;
    }
  }
  Deno.mkdirSync(new URL(RESULTS, root), { recursive: true });
  Deno.addSignalListener('SIGINT', () => {
    say('\nStopped. The answers so far are saved; the same command carries on from here.');
    Deno.exit(130);
  });
  // The app's own code logs every call for the server. Here that would hide the results.
  console.log = console.error = () => {};
  const done = await evals(options, {
    say,
    ask: throughBridge(bridge!),
    read,
    append: (path, text) => Deno.writeTextFileSync(new URL(path, root), text, { append: true }),
    write: (path, text) => Deno.writeTextFileSync(new URL(path, root), text),
  });
  return done ? 0 : 1;
}

if (import.meta.main) {
  const say = console.log.bind(console);
  try {
    Deno.exit(await main());
  } catch (err) {
    if (!(err instanceof UsageError)) throw err;
    say(`${err.message}\n\n"npm run evals" shows what this command can do.`);
    Deno.exit(1);
  }
}

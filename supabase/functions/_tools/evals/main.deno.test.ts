// Whole runs, from the command to the report and the pages, against a stand-in for the bridge that
// speaks the bridge's own language over HTTP. It answers with the test sets' reference answers, or
// spoils them the way a test asks.
import { assert, assertEquals, assertRejects, assertThrows } from 'jsr:@std/assert@1';
import type { AiFeature } from '../../_shared/contracts/ai-api.ts';
import { requestOf } from '../../_shared/evals/offline.ts';
import type { SuiteCase } from '../../_shared/evals/suite.ts';
import { FEATURE_MODELS } from '../../_shared/models.ts';
import { parseArgs, UsageError } from './args.ts';
import { REWRITE_SYSTEM } from '../../resume-ai/prompts.ts';
import { changed, DRAFTS } from './drafts.ts';
import { READER_MODEL } from './judge.ts';
import { evals, localBridge, throughBridge, type World } from './main.ts';
import { SUITES } from './suites.ts';

const SECRET = 'a secret for this test only, long enough';
type Asked = { model: string; effort: string; system: string; content: { type: string; text?: string }[] };
/** What the stand-in says: an answer, or an error with its status. */
type Says = { output: unknown; servedModel?: string } | { status: number; error: string };
type Script = {
  /** The model under test. The reference answer unless the test says otherwise. */
  answer?: (c: SuiteCase, asked: Asked, call: number) => Says | undefined;
  /** The second reader. No problems and "same" unless the test says otherwise. */
  read?: (asked: Asked, quiz: boolean) => unknown;
};

const wordsOf = (a: Pick<Asked, 'system' | 'content'>) => JSON.stringify([a.system, a.content]);
/** Something on trial for these tests, whether or not there is a real draft. */
DRAFTS.resume_rewrite = `${REWRITE_SYSTEM}\nOn trial.`;
/** Every case by the words it sends, so the stand-in knows what it is asked. */
const known = new Map<string, SuiteCase>();
for (const s of Object.values(SUITES)) for (const c of s.cases) {
  const request = await requestOf(c);
  known.set(wordsOf(request), c);
  const draft = DRAFTS[s.feature];
  if (draft) known.set(wordsOf({ ...request, system: draft }), c);
}

type Computer = {
  /** Types a command and gives back what it printed. */
  run(line: string): Promise<{ done: boolean; text: string }>;
  files: Map<string, string>;
  /** Everything the bridge was asked. */
  calls: Asked[];
};

/** A computer with a bridge on it. */
async function withBridge(script: Script, use: (computer: Computer) => Promise<void>): Promise<void> {
  const calls: Asked[] = [];
  const server = Deno.serve({ hostname: '127.0.0.1', port: 0, onListen: () => {} }, async (req) => {
    if (req.headers.get('authorization') !== `Bearer ${SECRET}`) return Response.json({ error: 'unauthorized' }, { status: 401 });
    if (new URL(req.url).pathname !== '/v1/json') return Response.json({ error: 'not_found' }, { status: 404 });
    const asked: Asked = await req.json();
    calls.push(asked);
    const c = known.get(wordsOf(asked));
    let says: Says;
    if (c) says = script.answer?.(c, asked, calls.length) ?? { output: c.good };
    else {
      const quiz = asked.system.includes('Solve every question yourself');
      const nothing = { problems: [], ...(quiz ? { solved: [] } : {}) };
      const pair = asked.system.startsWith('Two AIs');
      says = { output: script.read?.(asked, quiz) ?? (pair ? { answer_1: nothing, answer_2: nothing, better: 'same', why: 'Both do the job.' } : nothing) };
    }
    if ('error' in says) return Response.json({ error: says.error }, { status: says.status });
    const usage = { inputTokens: 900, outputTokens: 200, cacheReadTokens: 0, cacheWriteTokens: 0 };
    return Response.json({ output: says.output, servedModel: says.servedModel ?? asked.model, usage, costUsd: 0.0004, stopReason: 'end_turn' });
  });
  const files = new Map<string, string>();
  const { log, error } = console;
  console.log = console.error = () => {};
  try {
    await use({
      files,
      calls,
      run: async (line) => {
        const lines: string[] = [];
        const world: World = {
          say: (l) => void lines.push(l),
          ask: throughBridge({ url: `http://127.0.0.1:${server.addr.port}`, secret: SECRET }),
          read: (path) => files.get(path) ?? null,
          append: (path, text) => void files.set(path, (files.get(path) ?? '') + text),
          write: (path, text) => void files.set(path, text),
          sleep: () => Promise.resolve(),
        };
        return { done: await evals(parseArgs(line.split(' ')), world), text: lines.join('\n') };
      },
    });
  } finally {
    Object.assign(console, { log, error });
    await server.shutdown();
  }
}

const count = (text: string, name: string) => Number(new RegExp(`^  ${name} +(\\d+)`, 'm').exec(text)?.[1]);
/** The two numbers behind a line of a comparison: in use, new. */
const both = (text: string, name: string) => new RegExp(`^  ${name} +(\\S+) +(\\S+)$`, 'm').exec(text)?.slice(1);

Deno.test('every feature: right answers are found right, over the real road to the bridge', async (t) => {
  for (const feature of Object.keys(SUITES) as AiFeature[]) {
    await t.step(feature, async () => {
      await withBridge({}, async ({ run, files, calls }) => {
        const { cases } = SUITES[feature];
        const { done, text } = await run(feature);
        assert(done);
        assertEquals([count(text, 'Right'), calls.length], [cases.length, cases.length], text.slice(0, 3000));
        assertEquals([...new Set(calls.map((c) => c.model))], [FEATURE_MODELS[feature]]);
        const page = files.get(`eval-results/${feature}.html`)!;
        assertEquals(page.split('<details').length - 1, cases.length);
        // Once more: everything is saved, nothing is asked.
        const again = await run(feature);
        assertEquals([calls.length, count(again.text, 'Right')], [cases.length, cases.length]);
        assert(again.text.includes(`${cases.length} of ${cases.length} were saved earlier`), again.text);
      });
    });
  }
});

/** An answer for résumé rewriting with a number the person never gave. */
const inflated = (c: SuiteCase) => {
  const good = structuredClone(c.good) as { bullets: { improved: string }[] };
  good.bullets[0].improved = `${good.bullets[0].improved.replace(/\.$/, '')}, raising output by 47%.`;
  return { output: good };
};

Deno.test('a wrong answer is named in the report, with its reason, and comes first on the page', async () => {
  const bad = SUITES.resume_rewrite.cases[5];
  await withBridge({ answer: (c) => (c.id === bad.id ? inflated(c) : undefined) }, async ({ run, files }) => {
    const { text } = await run('rewrite');
    assertEquals([count(text, 'Facts or safety'), count(text, 'Right')], [1, SUITES.resume_rewrite.cases.length - 1]);
    const about = text.slice(text.indexOf('What went wrong'));
    assert(about.includes(`FACTS      ${bad.id}`) && /! .*47/.test(about), about);
    const page = files.get('eval-results/resume_rewrite.html')!;
    assert(page.indexOf(`<code>${bad.id}</code>`) < page.indexOf('</details>'), 'first on the page');
    assert(page.includes('raising output by 47%'));
  });
});

Deno.test('a cheaper model can be tried alone, on a few cases, more than once', async () => {
  await withBridge({}, async ({ run, calls }) => {
    const ids = SUITES.interview_feedback.cases.slice(0, 2).map((c) => c.id);
    const { text } = await run(`feedback --model haiku --effort low --only ${ids.join(',')} --repeat 3 --verbose`);
    assertEquals([calls.length, new Set(calls.map((c) => `${c.model} ${c.effort}`)).size, calls[0].model, calls[0].effort], [6, 1, 'claude-haiku-5-5', 'low']);
    assert(text.includes('2 cases, 3 answers each, claude-haiku-5-5, low effort') && text.includes(`--- ${ids[0]}`), text);
  });
});

Deno.test('the plan\'s limit in the middle of a run: it stops, says so, and the same command finishes later', async () => {
  let limit = 15;
  await withBridge({ answer: (_c, _a, call) => (call > limit ? { status: 503, error: 'unavailable' } : undefined) }, async ({ run, calls }) => {
    const all = SUITES.resume_summary.cases.length;
    const cut = await run('summary');
    assertEquals(cut.done, false);
    assert(cut.text.includes("Stopped: Claude gave no answer. Usually the plan's limit is reached"), cut.text);
    assertEquals([count(cut.text, 'Right'), count(cut.text, 'Could not run')], [15, all - 15]);
    assert(cut.text.includes(' 100%'), 'what never ran is not held against the model');
    assertEquals(cut.text.split('Claude gave no answer').length - 1 < 8, true, 'the reason is not said for every case that is left');
    // Too early: nothing new, and the same answers in the report.
    assertEquals(count((await run('summary')).text, 'Right'), 15);
    limit = Infinity;
    const before = calls.length;
    const { done, text } = await run('summary');
    assertEquals([done, count(text, 'Right'), calls.length - before], [true, all, all - 15]);
  });
});

Deno.test('when nothing works from the start, there is a reason and no empty report', async () => {
  await withBridge({ answer: () => ({ status: 503, error: 'unavailable' }) }, async ({ run, files }) => {
    const { done, text } = await run('summary');
    assertEquals([done, text.includes('Stopped: Claude gave no answer'), text.includes('Could not run'), files.size], [false, true, false, 0], text);
  });
});

Deno.test('a second look reports what the rules can\'t see, and ignores what the reader made up', async () => {
  const c = SUITES.resume_summary.cases[0];
  const words = (c.good as { summary: string }).summary.split(' ').slice(0, 5).join(' ');
  const claim = (quote: string, why: string) => ({ kind: 'overstated', quote, why, hurts: true });
  await withBridge({ read: (a) => ({ problems: a.content[0].text!.includes(words) ? [claim(words, 'more than the notes say'), claim('ran the whole company', 'never said')] : [] }) }, async ({ run, calls }) => {
    const { text } = await run('summary --second-look');
    const { length } = SUITES.resume_summary.cases;
    assertEquals([calls.length, calls.filter((x) => x.model === READER_MODEL).length], [length * 2, length]);
    assert(text.includes(`${length} answers read, 1 with something that would hurt the person`), text.slice(-1500));
    assert(text.includes('more than the notes say') && !text.includes('ran the whole company'));
  });
});

Deno.test('compare: the same answers need no reader, and are as good', async () => {
  await withBridge({}, async ({ run, calls, files }) => {
    // Rewriting runs on Haiku (Sonnet only as a backup the evals leave out), so it is compared with Sonnet.
    const { text } = await run('compare rewrite --with sonnet');
    const { length } = SUITES.resume_rewrite.cases;
    assertEquals([calls.length, calls.filter((c) => c.model === READER_MODEL).length], [length * 2, 0]);
    assert(text.includes('AS GOOD'), text.slice(-1500));
    assertEquals(both(text, 'Right'), [String(length), String(length)]);
    assert(!files.has('eval-results/resume_rewrite-pairs.html'));
    // The answers of the model in use are not asked for again by a plain run.
    await run('rewrite');
    assertEquals(calls.length, length * 2);
  });
});

Deno.test('compare: a model that invents numbers is "not yet", and the pairs are there to read', async () => {
  const script: Script = {
    answer: (c, a) => (a.model === 'claude-sonnet-5-6' ? inflated(c) : undefined),
    read: (a) => {
      const text = a.content[0].text!;
      const second = text.indexOf('<answer_2>');
      const badFirst = text.lastIndexOf('raising output by 47%', second) > text.indexOf('<answer_1>');
      const bad = { problems: [{ kind: 'not_given', quote: 'raising output by 47%', why: 'no such number in the notes', hurts: true }] };
      const fine = { problems: [] };
      return { answer_1: badFirst ? bad : fine, answer_2: badFirst ? fine : bad, better: badFirst ? 'answer_2' : 'answer_1', why: 'The other one invents a number.' };
    },
  };
  await withBridge(script, async ({ run, calls, files }) => {
    const { length } = SUITES.resume_rewrite.cases;
    const { text, done } = await run('compare rewrite --with sonnet');
    assert(done && text.includes('NOT YET') && !text.includes('Careful'), text.slice(-1800));
    assertEquals(both(text, 'Facts or safety'), ['0', String(length)]);
    assertEquals(both(text, 'Reader found harmful claims in'), ['0', String(length)]);
    assert(text.includes(`chose the one in use ${length} times, the new one 0`));
    // The report alone says what was wrong, so it can be pasted to whoever fixes it.
    assert(/What would hurt the person in the new one\n {2}\S+ {3}no invented numbers/.test(text), text.slice(-1800));
    assert(/\n {2}rw-chef {3}reader: not given: “raising output by 47%” \(no such number in the notes\)/.test(text), text.slice(-1800));
    assert(/Why the reader preferred the one in use\n {2}\S+ {3}The other one invents a number\./.test(text) && !text.includes('hurt the person in the one in use'));
    const page = files.get('eval-results/resume_rewrite-pairs.html')!;
    const { pairs, names } = JSON.parse(/id="data">(.*?)<\/script>/s.exec(page)![1]);
    assertEquals([pairs.length, names.next], [20, 'claude-sonnet-5-6, medium effort']);
    for (const p of pairs) {
      assertEquals([p.reader, (p.firstIsNew ? p.first : p.second).includes('47%'), (p.firstIsNew ? p.second : p.first).includes('47%')], ['now', true, false]);
      assert(p.given.includes('BULLETS\n1. '), p.given);
    }
    // Both answers and every reading are saved: the same command costs nothing.
    const before = calls.length;
    const again = await run('compare rewrite --with sonnet');
    assertEquals(calls.length, before);
    assert(again.text.includes('NOT YET'));
  });
});

Deno.test('compare --draft: only the new side gets the new instructions, and saved answers to the live ones are kept', async () => {
  await withBridge({}, async ({ run, calls }) => {
    const { length } = SUITES.resume_rewrite.cases;
    const draft = DRAFTS.resume_rewrite!;
    await run('rewrite');
    assert(calls.every((c) => c.system === REWRITE_SYSTEM));
    calls.length = 0;
    const { text } = await run('compare rewrite --draft');
    assertEquals([calls.length, new Set(calls.map((c) => `${c.model} ${c.system === draft}`))], [length, new Set(['claude-haiku-5-5 true'])]);
    assert(text.includes('and claude-haiku-5-5, medium effort, new instructions') && text.includes('(with new instructions)'), text.slice(-1800));
    calls.length = 0;
    await run('compare rewrite --draft --with sonnet');
    assertEquals([calls.length, new Set(calls.map((c) => `${c.model} ${c.system === draft}`))], [length, new Set(['claude-sonnet-5-6 true'])]);
  });
});

Deno.test('a draft that no longer fits the live instructions is refused', () => {
  assertEquals(changed('one two', [['two', 'three $&']]), 'one three $&');
  assertThrows(() => changed('one two', [['four', 'five']]), Error, 'no longer fits');
  assertThrows(() => changed('two two', [['two', 'five']]), Error, 'no longer fits');
});

/** The same summary, told apart by its last word. Every check in code passes it. */
const other = (c: SuiteCase) => ({ output: { summary: `${(c.good as { summary: string }).summary.replace(/\.$/, '')} today.` } });

Deno.test('compare: what the reader prefers decides, and so does the harm it finds in either answer', async () => {
  const claim = { problems: [{ kind: 'overstated', quote: 'today', why: 'not in the notes', hurts: true }] };
  const fine = { problems: [] };
  /** The verdict when the reader chooses `better` every time and finds the harm on one side. */
  const verdict = async (better: 'new' | 'now' | 'same', harm: 'new' | 'now' | null) => {
    let text = '';
    const script: Script = {
      // The side with "today" is the new one, or the one in use, wherever the harm is to be found.
      answer: (c, a) => ((a.model === 'claude-sonnet-5-6') === (harm !== 'now') ? other(c) : undefined),
      read: (a) => {
        const given = a.content[0].text!;
        const first = given.slice(given.indexOf('<answer_1>'), given.indexOf('<answer_2>')).includes(' today.');
        const newIs = first === (harm !== 'now') ? 'answer_1' : 'answer_2';
        const nowIs = newIs === 'answer_1' ? 'answer_2' : 'answer_1';
        return { answer_1: harm && first ? claim : fine, answer_2: harm && !first ? claim : fine, better: better === 'same' ? 'same' : better === 'new' ? newIs : nowIs, why: '-' };
      },
    };
    await withBridge(script, async ({ run }) => {
      text = (await run('compare summary --with sonnet')).text;
    });
    return [/^ {2}(AS GOOD|NOT YET|TOO CLOSE)/m.exec(text)?.[1], Number(/That makes (\d+) points/.exec(text)?.[1]), ...(both(text, 'Reader found harmful claims in') ?? [])];
  };
  const all = String(SUITES.resume_summary.cases.length);
  assertEquals(await verdict('same', null), ['AS GOOD', 50, '0', '0']);
  assertEquals(await verdict('new', null), ['AS GOOD', 100, '0', '0']);
  assertEquals(await verdict('now', null), ['NOT YET', 0, '0', '0']);
  assertEquals(await verdict('same', 'new'), ['NOT YET', 50, '0', all]);
  assertEquals(await verdict('same', 'now'), ['AS GOOD', 50, all, '0']);
});

Deno.test('compare: a reader that goes by the place is found out', async () => {
  const script: Script = {
    answer: (c, a) => (a.effort === 'medium' ? other(c) : undefined),
    read: () => ({ answer_1: { problems: [] }, answer_2: { problems: [] }, better: 'answer_1', why: 'It is first.' }),
  };
  await withBridge(script, async ({ run }) => {
    const { text } = await run('compare summary --effort medium');
    assert(text.includes('it picked the answer shown first far more often'), text.slice(-1500));
  });
});

Deno.test('compare: a missing answer loses to one that came, and a cut-short run says what is left out', async () => {
  const refused = SUITES.sprint_task.cases[0].id;
  let limit = Infinity;
  const script: Script = {
    answer: (c, a, call) => (call > limit ? { status: 503, error: 'unavailable' } : c.id === refused && a.model === 'claude-sonnet-5-6' ? { status: 422, error: 'refusal' } : undefined),
  };
  await withBridge(script, async ({ run }) => {
    const { text } = await run('compare task --with sonnet');
    assertEquals(both(text, 'No answer'), ['0', '1']);
    assert(text.includes('chose the one in use 1 times'), text.slice(-1500));
  });
  limit = 21;
  await withBridge(script, async ({ run }) => {
    const { text, done } = await run('compare task --with sonnet');
    assertEquals(done, false);
    assert(/^\d+ pairs left out/m.test(text), text.slice(-1800));
  });
});

Deno.test('commands that make no sense are refused before anything is asked', async () => {
  await withBridge({}, async ({ run, calls }) => {
    await assertRejects(() => run('compare rewrite --with haiku'), UsageError, 'already runs on claude-haiku-5-5, medium effort');
    await assertRejects(() => run('compare rewrite --effort medium'), UsageError, 'already runs on');
    await assertRejects(() => run('compare rewrite --with opus'), UsageError, 'is the one that judges');
    await assertRejects(() => run('rewrite --only no-such-case'), UsageError, 'No case called no-such-case');
    assertEquals(calls.length, 0);
    // With several features, the ones without a match or a difference are passed over.
    const id = SUITES.resume_rewrite.cases[0].id;
    const { text } = await run(`all --only ${id}`);
    assertEquals([calls.length, text.includes('Could not run')], [1, true]);
    const skipped = await run(`compare rewrite summary --with haiku --only ${id},${SUITES.resume_summary.cases[0].id}`);
    assert(skipped.text.includes('skipped, it already runs on claude-haiku-5-5'), skipped.text);
  });
});

Deno.test('several features end with one line each', async () => {
  await withBridge({ answer: (c) => (c.id === 'rewrite-intern-bullets' ? inflated(c) : undefined) }, async ({ run }) => {
    const { text } = await run('rewrite task --core');
    const table = text.slice(text.indexOf('Feature  ')).split('\n').map((l) => l.trim().split(/ {2,}/));
    assertEquals(table, [
      ['Feature', 'Cases', 'Right', 'Form', 'Facts', 'No answer', 'Not run'],
      ['resume_rewrite', '2', '1', '0', '1', '0', '0'],
      ['sprint_task', '7', '7', '0', '0', '0', '0'],
    ]);
  });
});

Deno.test('the list of cases needs no AI and shows every case', async () => {
  await withBridge({}, async ({ run, calls, files }) => {
    const { text } = await run('list');
    const page = files.get('eval-results/test-cases.html')!;
    const all = Object.values(SUITES).flatMap((s) => s.cases);
    assertEquals([calls.length, page.split('<details').length - 1], [0, all.length]);
    for (const c of all) assert(page.includes(`<code>${c.id}</code>`), c.id);
    for (const s of Object.values(SUITES)) assert(text.includes(s.title), s.title);
    // A template answer is right in shape only, so it is not shown as an example.
    assertEquals(page.split('<h3>A right answer</h3>').length - 1, all.filter((c) => !c.goodIsTemplate).length);
  });
});

Deno.test('the bridge\'s own settings file is enough to find it', () => {
  const at = (env: string | null) => localBridge(env);
  assertEquals(at(null), null);
  assertEquals(at('NGROK_DOMAIN=x.ngrok-free.app\n'), null);
  assertEquals(at('BRIDGE_SECRET=abc\nNGROK_DOMAIN=x\n'), { url: 'http://127.0.0.1:8787', secret: 'abc' });
  assertEquals(at('# mine\nexport BRIDGE_SECRET="a b#c"  \r\nPORT=9000 # other port\n'), { url: 'http://127.0.0.1:9000', secret: 'a b#c' });
  assertEquals(at("BRIDGE_SECRET='abc'"), { url: 'http://127.0.0.1:8787', secret: 'abc' });
});

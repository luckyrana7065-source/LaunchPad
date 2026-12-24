// claude.ts over HTTP to a fake bridge: what is sent, answers, checks, errors and ai_calls rows,
// and that every real output schema converts for the Agent SDK.
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { z } from 'zod';
import { type AiCallRecord, setAiCallRecorder } from './ai-calls.ts';
import { AiCallCancelled, claudeJson, claudeStream, setClaudeTransportForTests } from './claude.ts';
import { jsonSchemaOf, setBridgeConfigForTests } from './claude-bridge.ts';
import { ExtractedJobSchema } from './contracts/job.ts';
import { HttpError } from './http.ts';
import { FeedbackOutputSchema, QuestionsOutputSchema } from '../interview-ai/schemas.ts';
import { RewriteOutputSchema, StructureOutputSchema, SummaryOutputSchema, TailorOutputSchema } from '../resume-ai/schemas.ts';
import { CheckOutputSchema, LessonOutputSchema, TaskOutputSchema } from '../sprint-ai/schemas.ts';

const SECRET = 's'.repeat(40);
const Out = z.object({ title: z.string().min(1), skills: z.array(z.string()).max(3) });
const DONE = { servedModel: 'claude-haiku-5-5', usage: { inputTokens: 100, outputTokens: 20, cacheReadTokens: 0, cacheWriteTokens: 0 }, costUsd: 0.0004, stopReason: 'tool_use' };

type Seen = { path: string; auth: string | null; body: Record<string, unknown> };

/** A fake bridge on a random port; reply decides what it answers. */
async function withBridge(reply: (seen: Seen) => Response | Promise<Response>, run: (seen: Seen[]) => Promise<void>) {
  const seen: Seen[] = [];
  const server = Deno.serve({ port: 0, hostname: '127.0.0.1', onListen: () => {} }, async (req) => {
    const s = { path: new URL(req.url).pathname, auth: req.headers.get('authorization'), body: await req.json() };
    seen.push(s);
    return reply(s);
  });
  setBridgeConfigForTests({ url: `http://127.0.0.1:${server.addr.port}`, secret: SECRET });
  setClaudeTransportForTests(null); // a bridge that was down in one test isn't in the next
  const rows: AiCallRecord[] = [];
  setAiCallRecorder((r) => {
    rows.push(r);
    return Promise.resolve();
  });
  try {
    await run(seen);
  } finally {
    setBridgeConfigForTests(undefined);
    setAiCallRecorder(null);
    await server.shutdown();
  }
  return rows;
}

const ask = () => claudeJson({ system: 'You read posts.', content: [{ type: 'text', text: 'Post' }], schema: Out, feature: 'job_screenshot', userId: 'u1', effort: 'low' });
const json = (body: unknown, status = 200) => Response.json(body, { status });

Deno.test('bridge json: sends the model, prompt and schema, checks the answer, records tokens at no cost', async () => {
  const rows = await withBridge(
    () => json({ output: { title: 'Analyst', skills: ['SQL'] }, ...DONE }),
    async (seen) => {
      assertEquals(await ask(), { title: 'Analyst', skills: ['SQL'] });
      assertEquals(seen[0].path, '/v1/json');
      assertEquals(seen[0].auth, `Bearer ${SECRET}`);
      assertEquals(seen[0].body.model, 'claude-haiku-5-5');
      assertEquals(seen[0].body.system, 'You read posts.');
      assertEquals(seen[0].body.effort, 'low');
      assertEquals((seen[0].body.schema as { type: string }).type, 'object');
      assert(!JSON.stringify(seen[0].body).includes('u1'), 'who the call is for stays on Supabase');
    },
  );
  assertEquals(rows.length, 1);
  assertEquals([rows[0].outcome, rows[0].servedModel, rows[0].inputTokens, rows[0].outputTokens, rows[0].costMicros], ['ok', 'claude-haiku-5-5', 100, 20, 0]);
});

Deno.test('bridge json: an answer that breaks the schema is rejected', async () => {
  const rows = await withBridge(
    () => json({ output: { title: '', skills: ['a', 'b', 'c', 'd'] }, ...DONE }),
    async () => {
      const err = await assertRejects(ask, HttpError);
      assertEquals([err.status, err.code], [502, 'ai_unavailable']);
    },
  );
  assertEquals(rows[0].outcome, 'invalid_output');
});

Deno.test('bridge json: its errors become the codes the app knows', async () => {
  const cases: [Response, number, string, string][] = [
    [json({ error: 'refusal' }, 422), 422, 'ai_unavailable', 'refusal'],
    [json({ error: 'truncated' }, 422), 422, 'unreadable', 'truncated'],
    [json({ error: 'bad_input' }, 400), 422, 'unreadable', 'bad_input'],
    [json({ error: 'invalid_output' }, 502), 502, 'ai_unavailable', 'invalid_output'],
    [json({ error: 'unavailable' }, 503), 503, 'ai_unavailable', 'provider_error'],
    [json({ error: 'unauthorized' }, 401), 503, 'ai_unavailable', 'provider_error'],
    [new Response('<html>tunnel error</html>', { status: 502 }), 503, 'ai_unavailable', 'provider_error'],
  ];
  for (const [res, status, code, outcome] of cases) {
    const rows = await withBridge(
      () => res,
      async () => {
        const err = await assertRejects(ask, HttpError);
        assertEquals([err.status, err.code], [status, code], outcome);
      },
    );
    assertEquals(rows[0].outcome, outcome);
  }
});

Deno.test('bridge json: not reachable (computer asleep, tunnel down) is ai_unavailable', async () => {
  setBridgeConfigForTests({ url: 'http://127.0.0.1:9', secret: SECRET });
  setAiCallRecorder(() => Promise.resolve());
  try {
    const err = await assertRejects(ask, HttpError);
    assertEquals([err.status, err.code], [503, 'ai_unavailable']);
  } finally {
    setBridgeConfigForTests(undefined);
    setAiCallRecorder(null);
  }
});

const stream = (lines: unknown[]) =>
  new Response(lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n', { headers: { 'content-type': 'application/x-ndjson' } });
const write = (onText: (t: string) => void, signal?: AbortSignal) =>
  claudeStream({ system: 'You write summaries.', content: [{ type: 'text', text: 'Facts' }], feature: 'resume_summary', onText, signal });

Deno.test('bridge stream: text arrives piece by piece, and the whole is returned', async () => {
  const pieces: string[] = [];
  const rows = await withBridge(
    () => stream([{ text: 'Data ' }, { text: 'analyst.' }, { done: true, ...DONE }]),
    async (seen) => {
      assertEquals(await write((t) => pieces.push(t)), 'Data analyst.');
      assertEquals(seen[0].path, '/v1/stream');
      assertEquals(seen[0].body.schema, undefined);
    },
  );
  assertEquals(pieces, ['Data ', 'analyst.']);
  assertEquals(rows[0].outcome, 'ok');
});

Deno.test('bridge stream: an error line, a dropped stream, or a cancel', async () => {
  await withBridge(
    () => stream([{ text: 'Data ' }, { error: 'refusal' }]),
    async () => {
      const err = await assertRejects(() => write(() => {}), HttpError);
      assertEquals(err.code, 'ai_unavailable');
    },
  );
  await withBridge(
    () => stream([{ text: 'Data ' }]),
    async () => {
      const err = await assertRejects(() => write(() => {}), HttpError);
      assertEquals([err.status, err.code], [503, 'ai_unavailable'], 'ended without done');
    },
  );
  const ac = new AbortController();
  ac.abort();
  await withBridge(
    () => stream([{ done: true, ...DONE }]),
    async () => {
      await assertRejects(() => write(() => {}, ac.signal), AiCallCancelled);
    },
  );
});

Deno.test('every AI output schema converts to JSON Schema for the Agent SDK', () => {
  const schemas = {
    ExtractedJobSchema,
    QuestionsOutputSchema,
    FeedbackOutputSchema,
    StructureOutputSchema,
    RewriteOutputSchema,
    SummaryOutputSchema,
    TailorOutputSchema,
    LessonOutputSchema,
    TaskOutputSchema,
    CheckOutputSchema,
  };
  for (const [name, schema] of Object.entries(schemas)) {
    const js = jsonSchemaOf(schema as z.ZodType);
    assertEquals(js.type, 'object', name);
    // Claude Code refuses a schema that names a dialect other than draft-07 (2020-12 was the bug).
    assertEquals('$schema' in js, false, name);
    assert(!JSON.stringify(js).includes('2020-12'), name);
    assert(js.properties && Object.keys(js.properties as object).length > 0, name);
  }
});

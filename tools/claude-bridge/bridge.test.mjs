// node --test: the bridge's handling of Agent SDK messages, with a fake query().
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BridgeError, jsonFromText, limiter, queryOptions, readRequest, runJson, runStream, usageOf } from './bridge.mjs';

const REQ = { model: 'claude-haiku-5-5', system: 'You read job posts.', content: [{ type: 'text', text: 'Post text' }], schema: { type: 'object' }, effort: 'low' };
const ctx = () => ({ cwd: '/tmp/empty', abortController: new AbortController() });
const usage = { 'claude-haiku-5-5': { inputTokens: 120, outputTokens: 40, cacheReadInputTokens: 10, cacheCreationInputTokens: 5 } };
const ok = (extra = {}) => ({ type: 'result', subtype: 'success', is_error: false, result: '', stop_reason: 'end_turn', total_cost_usd: 0.001, modelUsage: usage, ...extra });

/** A fake query() that records what it was given and yields these messages. */
function fakeQuery(messages) {
  const seen = { closed: false };
  const fn = ({ prompt, options }) => {
    seen.options = options;
    seen.prompt = prompt;
    const it = (async function* () {
      for (const m of messages) yield m;
    })();
    it.close = () => {
      seen.closed = true;
    };
    return it;
  };
  return { fn, seen };
}

test('a request is checked before anything runs', () => {
  assert.deepEqual(readRequest(REQ), REQ);
  for (const bad of [null, { ...REQ, model: 'gpt-4' }, { ...REQ, system: '' }, { ...REQ, content: [] }, { ...REQ, schema: undefined }, { ...REQ, effort: 'max' }]) {
    assert.throws(() => readRequest(bad), BridgeError);
  }
  assert.equal(readRequest({ ...REQ, schema: undefined }, { stream: true }).schema, undefined);
});

test('the schema loses its "$schema" line, which Claude Code refuses for 2020-12', () => {
  const req = readRequest({ ...REQ, schema: { $schema: 'https://json-schema.org/draft/2020-12/schema', type: 'object', properties: { a: { type: 'string' } } } });
  assert.deepEqual(req.schema, { type: 'object', properties: { a: { type: 'string' } } });
});

test('the query has no tools, no settings, no MCP, no saved session, and never sees an API key', async () => {
  process.env.ANTHROPIC_API_KEY = 'sk-should-not-pass';
  const o = queryOptions(REQ, ctx());
  delete process.env.ANTHROPIC_API_KEY;
  assert.deepEqual([o.tools, o.allowedTools, o.settingSources, o.skills, o.plugins], [[], [], [], [], []]);
  assert.deepEqual(o.mcpServers, {});
  assert.equal(o.persistSession, false);
  assert.equal(o.verbatimPrompts, true);
  assert.ok(o.title, 'without a title Claude Code asks a second model for one, every time');
  assert.equal(o.systemPrompt, 'You read job posts.');
  assert.equal(o.model, 'claude-haiku-5-5');
  assert.equal(o.effort, 'low');
  assert.deepEqual(o.outputFormat, { type: 'json_schema', schema: { type: 'object' } });
  assert.equal(o.env.ANTHROPIC_API_KEY, undefined);
  assert.equal(o.cwd, '/tmp/empty');
  assert.deepEqual(await o.canUseTool('Bash', { command: 'ls' }), { behavior: 'deny', message: 'No tools are available for this request.' });
  assert.equal((await o.canUseTool('StructuredOutput', { a: 1 })).behavior, 'allow');
});

test('json: the structured output, the model that answered and its tokens', async () => {
  const { fn, seen } = fakeQuery([{ type: 'system', subtype: 'init' }, ok({ structured_output: { title: 'Analyst' } })]);
  const out = await runJson(fn, REQ, ctx());
  assert.deepEqual(out.output, { title: 'Analyst' });
  assert.equal(out.servedModel, 'claude-haiku-5-5');
  assert.deepEqual(out.usage, { inputTokens: 120, outputTokens: 40, cacheReadTokens: 10, cacheWriteTokens: 5 });
  assert.equal(seen.closed, true);
  const first = await seen.prompt.next();
  assert.deepEqual(first.value, { type: 'user', message: { role: 'user', content: REQ.content }, parent_tool_use_id: null });
  assert.equal((await seen.prompt.next()).done, true, 'one message, then the input ends');
});

test('the model that answered is the one on the answer, not a helper that wrote more', async () => {
  const said = (model, extra = {}) => ({ type: 'assistant', parent_tool_use_id: null, message: { model, content: [] }, ...extra });
  const modelUsage = { 'claude-haiku-5-5': { inputTokens: 50, outputTokens: 120 }, 'claude-sonnet-5-6': { inputTokens: 50, outputTokens: 40 } };
  const served = async (...messages) => (await runJson(fakeQuery([...messages, ok({ structured_output: {}, modelUsage })]).fn, REQ, ctx())).servedModel;
  assert.equal(await served(said('claude-sonnet-5-6')), 'claude-sonnet-5-6');
  assert.equal(await served(said('claude-sonnet-5-6'), said('claude-opus-5-5')), 'claude-opus-5-5', 'a real change of model still shows');
  assert.equal(await served(said('claude-sonnet-5-6'), said('<synthetic>'), said('claude-haiku-5-5', { parent_tool_use_id: 'x' })), 'claude-sonnet-5-6');
  const stream = await runStream(fakeQuery([said('claude-sonnet-5-6'), ok({ result: 'Hello', modelUsage })]).fn, REQ, ctx(), () => {});
  assert.equal(stream.servedModel, 'claude-sonnet-5-6');
});

test('json: falls back to JSON in the final text', async () => {
  const { fn } = fakeQuery([ok({ result: '```json\n{"title":"Analyst"}\n```' })]);
  assert.deepEqual((await runJson(fn, REQ, ctx())).output, { title: 'Analyst' });
  assert.equal(jsonFromText('no json here'), undefined);
});

test('json: refusals, truncation, bad output and errors become codes the app knows', async () => {
  const cases = [
    [ok({ stop_reason: 'refusal' }), 'refusal'],
    [ok({ stop_reason: 'max_tokens' }), 'truncated'],
    [ok({ result: 'Sorry, I cannot.' }), 'invalid_output'],
    [{ type: 'result', subtype: 'error_max_structured_output_retries', is_error: true }, 'invalid_output'],
    [{ type: 'result', subtype: 'error_max_turns', is_error: true }, 'invalid_output'],
    [{ type: 'result', subtype: 'error_during_execution', is_error: true, api_error_status: 400 }, 'bad_input'],
    [{ type: 'result', subtype: 'error_during_execution', is_error: true, api_error_status: 529 }, 'unavailable'],
  ];
  for (const [result, code] of cases) {
    await assert.rejects(runJson(fakeQuery([result]).fn, REQ, ctx()), (e) => e instanceof BridgeError && e.code === code, code);
  }
  await assert.rejects(runJson(fakeQuery([]).fn, REQ, ctx()), (e) => e.code === 'unavailable');
});

test('stream: text deltas as they come, ignoring subagents and other events', async () => {
  const delta = (text, parent = null) => ({ type: 'stream_event', parent_tool_use_id: parent, event: { type: 'content_block_delta', delta: { type: 'text_delta', text } } });
  const { fn, seen } = fakeQuery([delta('Data '), { type: 'stream_event', parent_tool_use_id: null, event: { type: 'message_start' } }, delta('x', 'tool-1'), delta('analyst.'), ok({ result: 'Data analyst.' })]);
  const pieces = [];
  const out = await runStream(fn, { ...REQ, schema: undefined }, ctx(), (t) => pieces.push(t));
  assert.deepEqual(pieces, ['Data ', 'analyst.']);
  assert.equal(out.text, 'Data analyst.');
  assert.equal(seen.options.includePartialMessages, true);
  assert.equal(seen.options.outputFormat, undefined);
  // No deltas at all: the final text is sent whole.
  const whole = [];
  await runStream(fakeQuery([ok({ result: 'All at once.' })]).fn, { ...REQ, schema: undefined }, ctx(), (t) => whole.push(t));
  assert.deepEqual(whole, ['All at once.']);
});

test('usage adds up every model; the one with the most output answered', () => {
  const r = usageOf({ modelUsage: { a: { inputTokens: 1, outputTokens: 2 }, b: { inputTokens: 3, outputTokens: 9, cacheReadInputTokens: 4 } } });
  assert.deepEqual(r, { usage: { inputTokens: 4, outputTokens: 11, cacheReadTokens: 4, cacheWriteTokens: 0 }, servedModel: 'b' });
});

test('at most N queries run at once', async () => {
  const run = limiter(2);
  let active = 0;
  let peak = 0;
  const job = () =>
    run(async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
    });
  await Promise.all([job(), job(), job(), job(), job()]);
  assert.equal(peak, 2);
});

test('a call that arrives just as another ends waits its turn', async () => {
  const run = limiter(1);
  let active = 0;
  let peak = 0;
  let release;
  const gate = new Promise((r) => (release = r));
  const job = async () => {
    peak = Math.max(peak, ++active);
    await new Promise((r) => setTimeout(r, 5));
    active--;
  };
  const first = run(() => gate);
  const queued = run(job);
  const late = gate.then(() => run(job));
  release();
  await Promise.all([first, queued, late]);
  assert.equal(peak, 1);
});

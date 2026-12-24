// The Agent SDK side of LaunchPad's AI calls. server.mjs wraps these in HTTP; tests pass a fake query().
//
// Each request is one single-turn query with no tools, no settings files, no MCP servers, no skills and
// no saved session: the model gets LaunchPad's own system prompt and content. Claude Code adds a few lines
// of its own (the date, the operating system, the name of an empty temporary folder), and no files.

/** @typedef {{ model: string, system: string, content: unknown[], schema?: Record<string, unknown>, effort?: 'low' | 'medium' | 'high' }} BridgeRequest */
/** @typedef {{ inputTokens: number, outputTokens: number, cacheReadTokens: number, cacheWriteTokens: number }} BridgeUsage */

/** Errors the Edge Functions map to the codes the app already knows. */
export class BridgeError extends Error {
  /** @param {'bad_input' | 'refusal' | 'truncated' | 'invalid_output' | 'unavailable'} code */
  constructor(code, detail = '') {
    super(detail || code);
    this.code = code;
  }
}

const EFFORTS = new Set(['low', 'medium', 'high']);
const MODEL = /^claude-[a-z0-9.-]{3,60}$/;

/** Checks a request body; throws BridgeError('bad_input'). */
export function readRequest(body, { stream = false } = {}) {
  if (!body || typeof body !== 'object') throw new BridgeError('bad_input', 'body');
  const { model, system, content, schema, effort } = body;
  if (typeof model !== 'string' || !MODEL.test(model)) throw new BridgeError('bad_input', 'model');
  if (typeof system !== 'string' || !system.trim()) throw new BridgeError('bad_input', 'system');
  if (!Array.isArray(content) || content.length === 0) throw new BridgeError('bad_input', 'content');
  if (!stream && (!schema || typeof schema !== 'object')) throw new BridgeError('bad_input', 'schema');
  if (effort !== undefined && !EFFORTS.has(effort)) throw new BridgeError('bad_input', 'effort');
  return /** @type {BridgeRequest} */ ({ model, system, content, schema: stream ? undefined : forClaudeCode(schema), effort });
}

/**
 * Claude Code checks the schema as draft-07 and refuses one that names another dialect in "$schema"
 * (e.g. zod's default, 2020-12), so the line is dropped. LaunchPad's schemas use nothing that
 * differs between the two.
 */
export function forClaudeCode(schema) {
  const { $schema: _dialect, ...rest } = schema;
  return rest;
}

/** One user turn, then the input ends, so the session ends after its answer. */
async function* oneMessage(content) {
  yield { type: 'user', message: { role: 'user', content }, parent_tool_use_id: null };
}

/** Allows only the SDK's own structured-output step; every other tool is refused. */
async function noTools(toolName, input) {
  return toolName === 'StructuredOutput'
    ? { behavior: 'allow', updatedInput: input }
    : { behavior: 'deny', message: 'No tools are available for this request.' };
}

/**
 * Options for query(). Exported for tests.
 * @param {BridgeRequest} req
 * @param {{ cwd: string, abortController: AbortController, stream?: boolean }} ctx
 */
export function queryOptions(req, ctx) {
  // The subscription sign-in is used only when no API key is in the environment.
  const env = { ...process.env, ANTHROPIC_API_KEY: undefined, CLAUDE_AGENT_SDK_CLIENT_APP: 'launchpad-bridge/1.0.0' };
  return {
    model: req.model,
    systemPrompt: req.system,
    ...(req.effort ? { effort: req.effort } : {}),
    ...(req.schema ? { outputFormat: { type: 'json_schema', schema: req.schema } } : {}),
    tools: [],
    allowedTools: [],
    canUseTool: noTools,
    mcpServers: {},
    skills: [],
    plugins: [],
    settingSources: [],
    persistSession: false,
    // Without a title, Claude Code makes a second call for each request, to Haiku, just to name the session.
    title: 'LaunchPad',
    // Résumé text goes to the model as written: no @file expansion or slash commands.
    verbatimPrompts: true,
    // Structured output takes a round trip, and more when an answer doesn't fit the schema and is
    // retried; nothing else needs one.
    maxTurns: req.schema ? 8 : 1,
    includePartialMessages: !!ctx.stream,
    cwd: ctx.cwd,
    abortController: ctx.abortController,
    env,
  };
}

/**
 * Totals across models, and the model that answered: the one that signed the answer. Claude Code may
 * use a small model beside it, so only without a signature is it the one with the most output.
 */
export function usageOf(result, signedBy = null) {
  const entries = Object.entries(result?.modelUsage ?? {});
  /** @type {BridgeUsage} */
  const usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
  let served = null;
  let most = -1;
  for (const [model, u] of entries) {
    usage.inputTokens += u.inputTokens ?? 0;
    usage.outputTokens += u.outputTokens ?? 0;
    usage.cacheReadTokens += u.cacheReadInputTokens ?? 0;
    usage.cacheWriteTokens += u.cacheCreationInputTokens ?? 0;
    if ((u.outputTokens ?? 0) > most) {
      most = u.outputTokens ?? 0;
      served = model;
    }
  }
  return { usage, servedModel: signedBy ?? served };
}

/** A JSON object from the final text, in case the answer came as text (```json fences allowed). */
export function jsonFromText(text) {
  if (typeof text !== 'string') return undefined;
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start < 0 || end <= start) return undefined;
  try {
    return JSON.parse(t.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

/** Turns a failed or odd result into a BridgeError, or returns nothing for a usable one. */
function checkResult(result) {
  if (!result) throw new BridgeError('unavailable', 'no_result');
  if (result.stop_reason === 'refusal') throw new BridgeError('refusal');
  if (result.stop_reason === 'max_tokens') throw new BridgeError('truncated');
  if (result.subtype === 'error_max_structured_output_retries' || result.subtype === 'error_max_turns') {
    throw new BridgeError('invalid_output', result.subtype);
  }
  if (result.subtype !== 'success' || result.is_error) {
    if (result.api_error_status === 400) throw new BridgeError('bad_input', 'api_400');
    // The reason goes to the bridge's log line (never the prompt or the answer).
    const why = [result.subtype, result.api_error_status, ...(Array.isArray(result.errors) ? result.errors : [])].filter(Boolean).join(' | ');
    throw new BridgeError('unavailable', why.slice(0, 300) || 'error');
  }
}

/** The result, and the model named on the last message of the answer. */
async function finalResult(q, onEvent) {
  let result = null;
  let signedBy = null;
  try {
    for await (const msg of q) {
      if (msg.type === 'result') {
        result = msg;
        break;
      }
      // Claude Code signs its own error messages "<synthetic>".
      if (msg.type === 'assistant' && !msg.parent_tool_use_id && MODEL.test(msg.message?.model ?? '')) signedBy = msg.message.model;
      onEvent?.(msg);
    }
  } finally {
    q.close?.();
  }
  return { result, signedBy };
}

/**
 * A structured answer. queryFn is the SDK's query().
 * @returns {Promise<{ output: unknown, servedModel: string | null, usage: BridgeUsage, costUsd: number, stopReason: string | null }>}
 */
export async function runJson(queryFn, req, ctx) {
  const q = queryFn({ prompt: oneMessage(req.content), options: queryOptions(req, ctx) });
  const { result, signedBy } = await finalResult(q);
  checkResult(result);
  const output = result.structured_output ?? jsonFromText(result.result);
  if (output === undefined || output === null || typeof output !== 'object') throw new BridgeError('invalid_output', 'no_json');
  return { output, ...usageOf(result, signedBy), costUsd: result.total_cost_usd ?? 0, stopReason: result.stop_reason ?? null };
}

/**
 * A text answer, streamed: onText gets each piece as the model writes it.
 * @returns {Promise<{ text: string, servedModel: string | null, usage: BridgeUsage, costUsd: number, stopReason: string | null }>}
 */
export async function runStream(queryFn, req, ctx, onText) {
  const q = queryFn({ prompt: oneMessage(req.content), options: queryOptions(req, { ...ctx, stream: true }) });
  let streamed = '';
  const { result, signedBy } = await finalResult(q, (msg) => {
    if (msg.type !== 'stream_event' || msg.parent_tool_use_id) return;
    const e = msg.event;
    if (e?.type === 'content_block_delta' && e.delta?.type === 'text_delta' && e.delta.text) {
      streamed += e.delta.text;
      onText(e.delta.text);
    }
  });
  checkResult(result);
  // The final text is what was streamed; if no deltas came, send it whole.
  const text = streamed || (typeof result.result === 'string' ? result.result : '');
  if (!streamed && text) onText(text);
  if (!text.trim()) throw new BridgeError('invalid_output', 'empty');
  return { text, ...usageOf(result, signedBy), costUsd: result.total_cost_usd ?? 0, stopReason: result.stop_reason ?? null };
}

/** At most `limit` queries at once: each one runs its own Claude Code process. */
export function limiter(limit) {
  let active = 0;
  const waiting = [];
  return async (fn) => {
    // A finished call hands its place straight to the next in line, so a call arriving in between can't take it too.
    if (active >= limit) await new Promise((r) => waiting.push(r));
    else active++;
    try {
      return await fn();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  };
}

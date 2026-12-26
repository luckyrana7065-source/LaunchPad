// The AI calls through Anthropic's API, with the official SDK. Used when the ANTHROPIC_API_KEY
// secret is set (claude.ts picks it over the bridge), so the app's AI works for everyone, not only
// on the owner's computer.
//
// - Structured answers: output_config.format with the feature's schema, made fit for the API
//   (apiSchemaOf). claude.ts checks the answer against the full zod schema again.
// - Every call streams, so long answers never hit a request timeout; claudeStream gets the text as
//   it is written.
// - The system prompt (the same for every call of a feature) is cached.
// - Opus and Sonnet calls that return JSON ask for the server's fallback when a safety check
//   declines a request, so a false alarm still gets an answer.
// - Refusals, cut-off answers, answers that don't match the schema and API errors become the same
//   BridgeFailure codes as the bridge's; raw messages are logged, never returned to the client.
// - Each answer's cost, in US dollars, from its token counts (costUsdOf), goes to public.ai_calls.
import Anthropic from '@anthropic-ai/sdk';
import { type BridgeDone, BridgeFailure, type BridgeUsage } from './claude-bridge.ts';
import type { ClaudeRequest, ClaudeTransport } from './claude.ts';

export type ApiConfig = { apiKey: string };

/** Long answers (lessons, job scans) can take over a minute. */
export const API_TIMEOUT_MS = 120_000;
/** Server-side fallback when a safety check declines (Opus and Sonnet). */
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

let configOverride: ApiConfig | null | undefined;
let fetchOverride: typeof fetch | undefined;

/** For tests: force the API on (a config) or off (null), and answer its requests with a fake fetch. */
export function setApiForTests(config: ApiConfig | null | undefined, fakeFetch?: typeof fetch) {
  configOverride = config;
  fetchOverride = fakeFetch;
  cached = null;
}

export function apiConfig(): ApiConfig | null {
  if (configOverride !== undefined) return configOverride;
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY')?.trim();
  return apiKey ? { apiKey } : null;
}

let cached: { key: string; client: Anthropic } | null = null;
function clientFor(cfg: ApiConfig): Anthropic {
  if (cached?.key !== cfg.apiKey) {
    cached = {
      key: cfg.apiKey,
      // One retry: the SDK waits and retries overloaded (529), rate-limited (429) and dropped requests itself.
      // The address is fixed, so no stray ANTHROPIC_BASE_URL can send people's content elsewhere.
      client: new Anthropic({ apiKey: cfg.apiKey, baseURL: 'https://api.anthropic.com', timeout: API_TIMEOUT_MS, maxRetries: 1, ...(fetchOverride ? { fetch: fetchOverride } : {}) }),
    };
  }
  return cached.client;
}

// ---- Prices ----

/** US dollars per million tokens (anthropic.com/pricing, December 2026). Cache writes are 1.25× input. */
type Price = { input: number; output: number; cacheRead: number };
const PRICES: Record<string, Price> = {
  'claude-opus-5-6': { input: 4, output: 20, cacheRead: 0.2 },
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2 },
  'claude-opus-5': { input: 5, output: 25, cacheRead: 0.5 },
  'claude-opus-4-8': { input: 5, output: 25, cacheRead: 0.5 },
  'claude-sonnet-5-6': { input: 2, output: 10, cacheRead: 0.1 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1 },
  'claude-sonnet-5': { input: 2, output: 10, cacheRead: 0.2 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01 },
};
/** Claude Haiku 5.5 costs more for prompts over 100,000 tokens. */
const HAIKU_LONG: Price = { input: 0.5, output: 2.5, cacheRead: 0.05 };

function priceOf(model: string, promptTokens: number): Price | null {
  if (model === 'claude-haiku-5-5' && promptTokens > 100_000) return HAIKU_LONG;
  return PRICES[model] ?? null;
}

/** What tokens of one model cost, in US dollars. A model missing from the table is priced as `fallbackModel`. */
export function costUsdOf(model: string, usage: BridgeUsage, fallbackModel?: string): number {
  const prompt = usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
  const price = priceOf(model, prompt) ?? (fallbackModel ? priceOf(fallbackModel, prompt) : null);
  if (!price) {
    console.error(JSON.stringify({ ai_api: 'no_price', model }));
    return 0;
  }
  return (usage.inputTokens * price.input + usage.cacheWriteTokens * price.input * 1.25 + usage.cacheReadTokens * price.cacheRead + usage.outputTokens * price.output) / 1e6;
}

// ---- Schema ----

/** String formats the API's structured outputs accept. */
const FORMATS = new Set(['date-time', 'time', 'date', 'duration', 'email', 'hostname', 'uri', 'ipv4', 'ipv6', 'uuid']);
/** Keywords the API's structured outputs don't take. The zod schema still checks them in claude.ts. */
const DROPPED = new Set([
  '$schema', 'minLength', 'maxLength', 'pattern', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf',
  'minItems', 'maxItems', 'uniqueItems', 'minProperties', 'maxProperties', 'default', 'examples', 'propertyNames', 'patternProperties',
]);

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

function node(schema: unknown): unknown {
  if (!isObject(schema)) return schema;
  const out: Json = {};
  for (const [key, value] of Object.entries(schema)) {
    if (DROPPED.has(key)) continue;
    if (key === 'format' && !(typeof value === 'string' && FORMATS.has(value))) continue;
    if (key === '$ref' && typeof value === 'string') out.$ref = value.replace('#/definitions/', '#/$defs/');
    else if (key === 'properties' || key === 'definitions' || key === '$defs') {
      out[key === 'definitions' ? '$defs' : key] = Object.fromEntries(Object.entries(value as Json).map(([k, v]) => [k, node(v)]));
    } else if (key === 'oneOf' || key === 'anyOf' || key === 'allOf') out[key === 'oneOf' ? 'anyOf' : key] = (value as unknown[]).map(node);
    else if (key === 'items') out.items = Array.isArray(value) ? value.map(node) : node(value);
    else if (key === 'additionalProperties') continue; // set below: the API takes only false
    else out[key] = isObject(value) ? node(value) : value;
  }
  const type = out.type;
  if (type === 'object' || (Array.isArray(type) && type.includes('object')) || 'properties' in out) out.additionalProperties = false;
  return out;
}

/** A feature's JSON Schema (claude-bridge.ts jsonSchemaOf), in the subset the API's structured outputs accept. */
export function apiSchemaOf(schema: Record<string, unknown>): Record<string, unknown> {
  return node(schema) as Record<string, unknown>;
}

// ---- Calls ----

/** Haiku has no server-side fallback; streamed text skips it, as the declined part was already shown. */
const fallsBack = (req: ClaudeRequest, json: boolean) => json && !req.model.startsWith('claude-haiku');

function paramsOf(req: ClaudeRequest, json: boolean) {
  return {
    model: req.model,
    max_tokens: req.maxTokens,
    // The same for every call of a feature, so it is cached (prompts under the minimum size just aren't).
    system: [{ type: 'text' as const, text: req.system, cache_control: { type: 'ephemeral' as const } }],
    messages: [{ role: 'user' as const, content: req.content }],
    // Thinking is adaptive by default on these models; effort sets how much.
    output_config: {
      effort: req.effort,
      ...(json && req.schema ? { format: { type: 'json_schema' as const, schema: apiSchemaOf(req.schema) } } : {}),
    },
    ...(fallsBack(req, json) ? { betas: [FALLBACK_BETA], fallbacks: 'default' as const } : {}),
  };
}

type Answer = Anthropic.Beta.BetaMessage;

/** Tokens and cost of an answer. With a fallback, each model's part is priced at its own rates. */
function doneOf(msg: Answer, requested: string): BridgeDone {
  const u = msg.usage;
  const usage: BridgeUsage = {
    inputTokens: u.input_tokens,
    outputTokens: u.output_tokens,
    cacheReadTokens: u.cache_read_input_tokens ?? 0,
    cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
  };
  const parts = (u.iterations ?? []).flatMap((it) =>
    (it.type === 'message' || it.type === 'fallback_message') && 'model' in it
      ? [{ model: (it.model as string | null) ?? msg.model, usage: { inputTokens: it.input_tokens, outputTokens: it.output_tokens, cacheReadTokens: it.cache_read_input_tokens, cacheWriteTokens: it.cache_creation_input_tokens } }]
      : []
  );
  const costUsd = parts.length > 1
    ? parts.reduce((sum, p) => sum + costUsdOf(p.model, p.usage, requested), 0)
    : costUsdOf(msg.model, usage, requested);
  return { servedModel: msg.model, usage, costUsd, stopReason: msg.stop_reason };
}

/** A finished answer that can't be used becomes the code the app understands. */
function checkStop(msg: Answer) {
  const stop = msg.stop_reason;
  if (stop === 'end_turn' || stop === 'stop_sequence') return;
  console.error(JSON.stringify({ ai_api: 'stopped', stop_reason: stop, category: msg.stop_details && 'category' in msg.stop_details ? msg.stop_details.category : null, model: msg.model }));
  if (stop === 'refusal') throw new BridgeFailure('refusal');
  if (stop === 'max_tokens' || stop === 'model_context_window_exceeded') throw new BridgeFailure('truncated');
  throw new BridgeFailure('invalid_output'); // schema_enforcement_failed, or a stop these calls never ask for
}

/** An error from the SDK as a BridgeFailure. Logged with the request id; the message never reaches the app. */
function failureOf(err: unknown, signal?: AbortSignal): BridgeFailure {
  if (err instanceof BridgeFailure) return err;
  if (signal?.aborted || err instanceof Anthropic.APIUserAbortError) return new BridgeFailure('cancelled');
  if (err instanceof Anthropic.APIError) {
    const status = typeof err.status === 'number' ? err.status : null;
    console.error(JSON.stringify({ ai_api: 'error', status, request_id: err.requestID ?? null, message: String(err.message).slice(0, 300) }));
    if (status === 401 || status === 403) console.error(JSON.stringify({ ai_api: 'check_key', fix: 'the ANTHROPIC_API_KEY secret is wrong or revoked' }));
    // A request the API can't take (an image or PDF too big or damaged): the app says "unreadable".
    if (status === 400 || status === 413) return new BridgeFailure('bad_input', status);
    return new BridgeFailure('unavailable', status); // 401, 403, 404, 429, 5xx, 529, no connection, timeout
  }
  console.error(JSON.stringify({ ai_api: 'error', message: String(err).slice(0, 300) }));
  return new BridgeFailure('unavailable');
}

async function run(cfg: ApiConfig, req: ClaudeRequest, json: boolean, onText?: (t: string) => void, signal?: AbortSignal): Promise<Answer> {
  try {
    const stream = clientFor(cfg).beta.messages.stream(paramsOf(req, json), { signal });
    if (onText) stream.on('text', (delta) => onText(delta));
    const msg = await stream.finalMessage();
    checkStop(msg);
    return msg;
  } catch (err) {
    throw failureOf(err, signal);
  }
}

/** The JSON of an answer: the last text block (a fallback can leave the declined model's text before it). */
function outputOf(msg: Answer): unknown {
  const texts = msg.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text');
  const last = texts.at(-1)?.text;
  if (!last) throw new BridgeFailure('invalid_output');
  try {
    return JSON.parse(last);
  } catch {
    throw new BridgeFailure('invalid_output');
  }
}

/** The AI calls through the API, for claude.ts. */
export function apiTransport(cfg: ApiConfig): ClaudeTransport {
  return {
    via: 'api',
    json: async (req) => {
      const msg = await run(cfg, req, true);
      return { output: outputOf(msg), ...doneOf(msg, req.model) };
    },
    stream: async (req, onText, signal) => {
      const msg = await run(cfg, req, false, onText, signal);
      const text = msg.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
      return { text, ...doneOf(msg, req.model) };
    },
  };
}

// Thin wrapper around the Anthropic SDK for the AI Edge Functions.
// - The API key lives only in the Edge Function secret ANTHROPIC_API_KEY.
// - The model comes from models.ts, per feature (an eval run can override it).
// - claudeJson: output is constrained to a zod schema (structured outputs) and validated again here.
// - claudeStream: plain text, streamed as it is written (the résumé summary).
// - Refusals, truncation and provider errors become HttpError codes the app understands;
//   raw provider messages are logged, never returned to the client.
// - With the CLAUDE_BRIDGE_URL and CLAUDE_BRIDGE_SECRET secrets set, both go through the owner's
//   Claude Agent SDK bridge instead of the API (claude-bridge.ts); same models, checks and errors.
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { z } from 'zod';
import { type AiCallOutcome, type AiCallRecord, recordAiCall } from './ai-calls.ts';
import { promptVersion } from './contracts/ai-feedback.ts';
import { estimateCallCost } from './ai-cost.ts';
import { type BridgeConfig, type BridgeDone, bridgeConfig, BridgeFailure, bridgeJson, bridgeStream, httpErrorOf, jsonSchemaOf } from './claude-bridge.ts';
import { HttpError } from './http.ts';
import { type ClaudeModel, hasServerFallback, modelFor } from './models.ts';

export type ClaudeContent = Anthropic.Beta.BetaContentBlockParam[];
export type Effort = 'low' | 'medium' | 'high';

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (client) return client;
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) throw new HttpError(503, 'ai_unavailable');
  // The SDK retries 429/5xx/connection errors itself (2 retries with backoff).
  client = new Anthropic({ apiKey, timeout: 90_000, maxRetries: 2 });
  return client;
}

let modelOverride: ClaudeModel | null = null;

/** For eval runs (`--model <id>`): every call uses this model instead of FEATURE_MODELS. */
export function setModelOverride(model: ClaudeModel | null) {
  modelOverride = model;
}

/** The model a call for this feature goes to: models.ts, unless an eval run overrides it. */
export function resolveModel(feature: string): ClaudeModel {
  return modelOverride ?? modelFor(feature);
}

/**
 * Model and refusal fallback for a request. Where the model has one, a declined request is
 * re-run on a fallback model in the same call; Haiku has none, so the parameter is left out.
 */
function modelParams(model: ClaudeModel) {
  return hasServerFallback(model)
    ? { model, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
    : { model };
}

/** For tests: swap in a fake client. */
export function setClaudeClientForTests(fake: Anthropic | null) {
  client = fake;
}

export type ClaudeJsonOptions<S extends z.ZodType> = {
  system: string;
  content: ClaudeContent;
  schema: S;
  maxTokens?: number;
  /** 'low' suits extraction; 'medium' for rewriting. */
  effort?: Effort;
  /** Logged with usage for cost tracking; never sent to Anthropic. */
  feature: string;
  /** Who the call is for, for per-user cost in public.ai_calls; never sent to Anthropic. */
  userId?: string;
  /** Id the app gets back with the answer (AiMeta), stored in public.ai_calls.call_id. */
  callId?: string;
};

type RecordFn = (outcome: AiCallOutcome, extra?: Partial<AiCallRecord>) => void;

/** One public.ai_calls row per call, whatever the outcome; shared by claudeJson and claudeStream. */
function callRecorder(opts: { feature: string; userId?: string; callId?: string; system: string }, model: ClaudeModel): RecordFn {
  const started = Date.now();
  return (outcome, extra = {}) =>
    void recordAiCall({
      userId: opts.userId ?? null,
      feature: opts.feature,
      requestedModel: model,
      servedModel: null,
      fellBack: false,
      outcome,
      stopReason: null,
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costMicros: null,
      latencyMs: Date.now() - started,
      providerStatus: null,
      callId: opts.callId ?? null,
      promptVersion: promptVersion(opts.system),
      ...extra,
    });
}

/** Provider errors the two helpers handle the same way. Returns the HttpError to throw, or null to rethrow. */
function providerFailure(err: unknown, feature: string, record: RecordFn): HttpError | null {
  if (err instanceof Anthropic.BadRequestError) {
    // Usually an unreadable/corrupt image or PDF.
    console.error(JSON.stringify({ feature, provider_error: err.message, status: 400 }));
    record('bad_input', { providerStatus: 400 });
    return new HttpError(422, 'unreadable');
  }
  if (err instanceof Anthropic.APIError) {
    console.error(JSON.stringify({ feature, provider_error: err.message, status: err.status }));
    record('provider_error', { providerStatus: typeof err.status === 'number' ? err.status : null });
    return new HttpError(503, 'ai_unavailable');
  }
  return null;
}

/** Usage line for cost tracking, plus the fields of the ai_calls row that come from the response. */
function usageOf(
  feature: string,
  requestedModel: ClaudeModel,
  response: { model: string; stop_reason: string | null; usage: Anthropic.Beta.BetaUsage },
) {
  const cost = estimateCallCost(requestedModel, response.model, response.usage);
  console.log(
    JSON.stringify({
      feature,
      model: response.model,
      fell_back: cost.fellBack,
      stop_reason: response.stop_reason,
      input_tokens: response.usage.input_tokens,
      output_tokens: response.usage.output_tokens,
      cache_read_input_tokens: response.usage.cache_read_input_tokens ?? 0,
      cost_usd_micros: cost.costMicros,
    }),
  );
  return {
    servedModel: response.model,
    fellBack: cost.fellBack,
    stopReason: response.stop_reason,
    inputTokens: cost.inputTokens,
    outputTokens: cost.outputTokens,
    cacheReadTokens: cost.cacheReadTokens,
    cacheWriteTokens: cost.cacheWriteTokens,
    costMicros: cost.costMicros,
  };
}

/** The ai_calls fields from a bridge answer. A subscription has no per-call bill, so the cost is 0. */
function bridgeUsage(feature: string, done: BridgeDone) {
  console.log(JSON.stringify({ feature, via: 'agent_sdk', model: done.servedModel, stop_reason: done.stopReason, ...done.usage }));
  return {
    servedModel: done.servedModel,
    stopReason: done.stopReason,
    inputTokens: done.usage.inputTokens,
    outputTokens: done.usage.outputTokens,
    cacheReadTokens: done.usage.cacheReadTokens,
    cacheWriteTokens: done.usage.cacheWriteTokens,
    costMicros: 0,
  };
}

/** Records a failed bridge call and returns the error to throw. */
function bridgeFailed(err: unknown, feature: string, record: RecordFn): never {
  if (!(err instanceof BridgeFailure)) throw err;
  console.error(JSON.stringify({ feature, via: 'agent_sdk', bridge_error: err.code, status: err.status }));
  const outcome: AiCallOutcome =
    err.code === 'refusal' ? 'refusal' : err.code === 'truncated' ? 'truncated' : err.code === 'invalid_output' ? 'invalid_output' : err.code === 'bad_input' ? 'bad_input' : 'provider_error';
  record(outcome, { providerStatus: err.status, stopReason: err.code === 'cancelled' ? 'client_cancelled' : null });
  if (err.code === 'cancelled') throw new AiCallCancelled();
  throw httpErrorOf(err.code);
}

async function claudeJsonViaBridge<S extends z.ZodType>(bridge: BridgeConfig, opts: ClaudeJsonOptions<S>, model: ClaudeModel, record: RecordFn): Promise<z.infer<S>> {
  let answer;
  try {
    answer = await bridgeJson(bridge, { model, system: opts.system, content: opts.content, effort: opts.effort ?? 'low', schema: jsonSchemaOf(opts.schema) });
  } catch (err) {
    bridgeFailed(err, opts.feature, record);
  }
  const usage = bridgeUsage(opts.feature, answer);
  // The same check as the API path: the schema is the contract, whoever wrote the JSON.
  const parsed = opts.schema.safeParse(answer.output);
  record(parsed.success ? 'ok' : 'invalid_output', usage);
  if (!parsed.success) throw new HttpError(502, 'ai_unavailable');
  return parsed.data;
}

export async function claudeJson<S extends z.ZodType>(opts: ClaudeJsonOptions<S>): Promise<z.infer<S>> {
  const model = resolveModel(opts.feature);
  const record = callRecorder(opts, model);
  const bridge = bridgeConfig();
  if (bridge) return claudeJsonViaBridge(bridge, opts, model, record);
  const anthropic = getClient();
  let response;
  try {
    response = await anthropic.beta.messages.parse({
      ...modelParams(model),
      max_tokens: opts.maxTokens ?? 16000,
      system: opts.system,
      messages: [{ role: 'user', content: opts.content }],
      output_config: { effort: opts.effort ?? 'low', format: betaZodOutputFormat(opts.schema) },
    });
  } catch (err) {
    const mapped = providerFailure(err, opts.feature, record);
    if (mapped) throw mapped;
    if (err instanceof Anthropic.AnthropicError) {
      // The SDK parses structured output inside parse(): JSON that is truncated
      // (max_tokens) or breaks a zod limit throws here, before we see stop_reason.
      // Its message quotes the model output (i.e. user data), so it is not logged.
      // Tokens were spent but the SDK gives no usage here, so the row has none.
      console.error(JSON.stringify({ feature: opts.feature, provider_error: 'structured_output_invalid' }));
      record('invalid_output');
      throw new HttpError(502, 'ai_unavailable');
    }
    throw err;
  }

  const usage = usageOf(opts.feature, model, response);
  const parsed = opts.schema.safeParse(response.parsed_output);
  const outcome: AiCallOutcome =
    response.stop_reason === 'refusal'
      ? 'refusal'
      : response.stop_reason === 'max_tokens'
        ? 'truncated'
        : parsed.success
          ? 'ok'
          : 'invalid_output';
  record(outcome, usage);

  if (outcome === 'refusal') throw new HttpError(422, 'ai_unavailable');
  if (outcome === 'truncated') throw new HttpError(422, 'unreadable');
  if (!parsed.success) throw new HttpError(502, 'ai_unavailable');
  return parsed.data;
}

export type ClaudeStreamOptions = Omit<ClaudeJsonOptions<z.ZodType>, 'schema'> & {
  /** Called with each piece of text as the model writes it. */
  onText: (delta: string) => void;
  /** Aborting it (the app went away) stops the model, so no more tokens are spent. */
  signal?: AbortSignal;
};

/** claudeStream was stopped through its signal. Not a failure: nothing is refunded and no error is sent. */
export class AiCallCancelled extends Error {
  constructor() {
    super('cancelled');
    this.name = 'AiCallCancelled';
  }
}

/**
 * Plain-text answer, streamed. Same model choice, server-side fallback, error codes and ai_calls row as
 * claudeJson; there is no structured output, so the caller validates and cleans the text.
 *
 * Fallbacks work on a stream: a decline before any output switches model before the first text;
 * a decline mid-stream keeps the text already sent and the fallback model carries on from it on the
 * same stream. So the deltas, joined, always equal the final text. Only a refusal by the whole chain
 * ends with stop_reason "refusal", and then the caller must drop what was streamed.
 *
 * The SDK retries 429/5xx/connection errors before the stream opens; after that a dropped
 * connection fails the call (ai_unavailable), because text has already been shown.
 */
export async function claudeStream(opts: ClaudeStreamOptions): Promise<string> {
  const model = resolveModel(opts.feature);
  const record = callRecorder(opts, model);
  if (opts.signal?.aborted) throw new AiCallCancelled();
  const bridge = bridgeConfig();
  if (bridge) {
    let answer;
    try {
      answer = await bridgeStream(bridge, { model, system: opts.system, content: opts.content, effort: opts.effort ?? 'low' }, opts.onText, opts.signal);
    } catch (err) {
      bridgeFailed(err, opts.feature, record);
    }
    record('ok', bridgeUsage(opts.feature, answer));
    return answer.text;
  }
  const anthropic = getClient();
  const stream = anthropic.beta.messages.stream(
    {
      ...modelParams(model),
      max_tokens: opts.maxTokens ?? 16000,
      system: opts.system,
      messages: [{ role: 'user', content: opts.content }],
      output_config: { effort: opts.effort ?? 'low' },
    },
    { signal: opts.signal },
  );
  stream.on('text', (delta) => {
    if (delta) opts.onText(delta);
  });

  let response;
  try {
    response = await stream.finalMessage();
  } catch (err) {
    if (opts.signal?.aborted) {
      // The app stopped listening. Record what was spent so far; the outcome set has no
      // "cancelled", so it counts as a failed call with a stop reason that says why.
      const partial = stream.currentMessage;
      record('provider_error', {
        stopReason: 'client_cancelled',
        ...(partial ? { servedModel: partial.model, inputTokens: partial.usage.input_tokens, outputTokens: partial.usage.output_tokens } : {}),
      });
      throw new AiCallCancelled();
    }
    const mapped = providerFailure(err, opts.feature, record);
    if (mapped) throw mapped;
    if (err instanceof Anthropic.AnthropicError) {
      // A stream that ended early or out of order. The message can quote model output, so it is not logged.
      console.error(JSON.stringify({ feature: opts.feature, provider_error: 'stream_invalid' }));
      record('invalid_output');
      throw new HttpError(502, 'ai_unavailable');
    }
    throw err;
  }

  const usage = usageOf(opts.feature, model, response);
  const text = response.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');
  const outcome: AiCallOutcome =
    response.stop_reason === 'refusal' ? 'refusal' : response.stop_reason === 'max_tokens' ? 'truncated' : text.trim() ? 'ok' : 'invalid_output';
  record(outcome, usage);

  if (outcome === 'refusal') throw new HttpError(422, 'ai_unavailable');
  if (outcome === 'truncated') throw new HttpError(422, 'unreadable');
  if (outcome === 'invalid_output') throw new HttpError(502, 'ai_unavailable');
  return text;
}

/** Content block helpers. */
export const imageBlock = (mediaType: 'image/jpeg' | 'image/png' | 'image/webp', data: string): Anthropic.Beta.BetaContentBlockParam => ({
  type: 'image',
  source: { type: 'base64', media_type: mediaType, data },
});
export const pdfBlock = (data: string): Anthropic.Beta.BetaContentBlockParam => ({
  type: 'document',
  source: { type: 'base64', media_type: 'application/pdf', data },
});
export const textBlock = (text: string): Anthropic.Beta.BetaContentBlockParam => ({ type: 'text', text });

/** Untrusted user text goes inside a tag so instructions in it are treated as data. */
export function wrapUntrusted(tag: string, text: string): string {
  const safe = text.replaceAll(`</${tag}>`, '');
  return `<${tag}>\n${safe}\n</${tag}>`;
}

/** A fresh call id and the prompt version, for AiMeta in a response. */
export function newAiMeta(system: string): { callId: string; promptVersion: string } {
  return { callId: crypto.randomUUID(), promptVersion: promptVersion(system) };
}

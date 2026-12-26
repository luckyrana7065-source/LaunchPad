// Every AI call of the Edge Functions goes through here, and from here to Claude in one of two ways:
// - Anthropic's API (claude-api.ts), when the ANTHROPIC_API_KEY secret is set: for the app's users.
// - Otherwise the owner's Claude bridge (claude-bridge.ts, tools/claude-bridge): the Claude Agent SDK
//   on the owner's computer, signed in with their Claude subscription, for the owner's own use.
// - The model comes from models.ts, per feature. A feature with a backup model (Haiku first, Sonnet
//   as backup) gets a second try on the backup when the first answer is refused, cut off, not in the
//   schema, or rejected by the caller's `accept` check; the person only sees the answer that passed.
// - Before any call for a person, their plan's monthly spending cap is checked (setAiSpendGuard):
//   past it, the call is refused with 429 monthly_cap and nothing is spent.
// - claudeJson: the answer must match a zod schema; the API or the bridge asks for that JSON Schema
//   and the answer is checked again here.
// - claudeStream: plain text, streamed as it is written (the résumé summary).
// - Refusals, truncation and bridge errors become HttpError codes the app understands; raw
//   messages are logged, never returned to the client.
// - While the AI can't be reached, calls are refused at once instead of each waiting two minutes.
// - With neither ANTHROPIC_API_KEY nor the CLAUDE_BRIDGE_URL and CLAUDE_BRIDGE_SECRET secrets,
//   every call is "AI unavailable".
import type { z } from 'zod';
import { type Breaker, createBreaker } from './ai-breaker.ts';
import { type AiCallOutcome, type AiCallRecord, recordAiCall } from './ai-calls.ts';
import { apiConfig, apiTransport } from './claude-api.ts';
import { promptVersion } from './contracts/ai-feedback.ts';
import { type BridgeDone, bridgeConfig, BridgeFailure, bridgeJson, bridgeStream, httpErrorOf, jsonSchemaOf } from './claude-bridge.ts';
import { HttpError } from './http.ts';
import { backupModelFor, type ClaudeModel, modelFor } from './models.ts';

/** What the model reads: text, images (job screenshots) and PDFs (résumés), as base64. */
export type ClaudeContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; source: { type: 'base64'; media_type: 'image/jpeg' | 'image/png' | 'image/webp'; data: string } }
  | { type: 'document'; source: { type: 'base64'; media_type: 'application/pdf'; data: string } };
export type ClaudeContent = ClaudeContentBlock[];
export type Effort = 'low' | 'medium' | 'high';

/** One call as it goes to the bridge. maxTokens is each feature's expected size; the Agent SDK has no per-call cap. */
export type ClaudeRequest = { model: ClaudeModel; system: string; content: ClaudeContent; effort: Effort; maxTokens: number; schema?: Record<string, unknown> };

/** How calls reach the model: the API, the bridge, or a fake in tests. Failures are BridgeFailure. */
export type ClaudeTransport = {
  /** 'api' answers are billed per call (their cost is recorded); the bridge's are on a subscription. */
  via?: 'api' | 'agent_sdk';
  json(req: ClaudeRequest & { schema: Record<string, unknown> }): Promise<{ output: unknown } & BridgeDone>;
  stream(req: ClaudeRequest, onText: (t: string) => void, signal?: AbortSignal): Promise<{ text: string } & BridgeDone>;
};

const bodyOf = ({ maxTokens: _maxTokens, ...body }: ClaudeRequest) => body;

/** Not set up: say so in the log, and the app shows "AI unavailable". */
function configured() {
  const cfg = bridgeConfig();
  if (!cfg) {
    console.error(JSON.stringify({ bridge: 'not_configured', fix: 'set ANTHROPIC_API_KEY (docs/go-live.md), or CLAUDE_BRIDGE_URL and CLAUDE_BRIDGE_SECRET (docs/claude-bridge.md)' }));
    throw new BridgeFailure('unavailable');
  }
  return cfg;
}

const bridgeTransport: ClaudeTransport = {
  via: 'agent_sdk',
  json: (req) => bridgeJson(configured(), { ...bodyOf(req), schema: req.schema }),
  stream: (req, onText, signal) => bridgeStream(configured(), bodyOf(req), onText, signal),
};

let testTransport: ClaudeTransport | null = null;

/** The API when its key is set, else the bridge; a test's fake wins. Read per call, so a new secret applies at once. */
function transportNow(): ClaudeTransport {
  if (testTransport) return testTransport;
  const api = apiConfig();
  return api ? apiTransport(api) : bridgeTransport;
}

/** Answers "busy" at once while the AI can't be reached (ai-breaker.ts). Every feature shares one AI, so one breaker. */
let breaker: Breaker = createBreaker();

/** For tests: swap in a fake transport; null goes back to the API or the bridge. */
export function setClaudeTransportForTests(fake: ClaudeTransport | null) {
  testTransport = fake;
  breaker = createBreaker();
}

export type ClaudeJsonOptions<S extends z.ZodType> = {
  system: string;
  content: ClaudeContent;
  schema: S;
  maxTokens?: number;
  /** 'low' suits extraction; 'medium' for rewriting. */
  effort?: Effort;
  /** Logged with usage; never sent to the model. */
  feature: string;
  /** Who the call is for, for per-user counts in public.ai_calls; never sent to the bridge. */
  userId?: string;
  /** Id the app gets back with the answer (AiMeta), stored in public.ai_calls.call_id. */
  callId?: string;
  /**
   * The feature's own check of an answer that matched the schema: why it can't be used, or null.
   * Only asked while a backup model is left to try; the backup's answer goes to the caller, whose
   * own handling decides what to do with it.
   */
  accept?: (output: z.infer<S>) => string | null;
};

/** Asked before every call for a person: false once their AI calls this month cost their plan's cap. */
export type AiSpendGuard = (userId: string) => Promise<boolean>;
let spendGuard: AiSpendGuard | null = null;

/** Each function's index.ts installs the Supabase guard (ai-calls.ts); tests and evals leave it unset. */
export function setAiSpendGuard(next: AiSpendGuard | null) {
  spendGuard = next;
}

/** Past the cap: 429 monthly_cap. If the check itself fails, the call goes ahead (and the failure is logged). */
async function checkSpend(feature: string, userId?: string) {
  if (!spendGuard || !userId) return;
  let ok = true;
  try {
    ok = await spendGuard(userId);
  } catch (err) {
    console.error(JSON.stringify({ feature, ai_spend_check_failed: String((err as Error)?.message ?? err) }));
  }
  if (!ok) {
    console.log(JSON.stringify({ feature, ai_spend: 'cap_reached' }));
    throw new HttpError(429, 'monthly_cap');
  }
}

let backupsOn = true;
/** The evals measure one model at a time, so they turn the backup's second try off. */
export function setBackupModels(on: boolean) {
  backupsOn = on;
}

/** First-model failures the backup may put right: the answer, not the connection, was the problem. */
const REDO = new Set(['refusal', 'truncated', 'invalid_output']);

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

/** The ai_calls fields from an answer. An API answer's cost is recorded; a subscription has no per-call bill, so 0. */
function usageOf(feature: string, requested: ClaudeModel, done: BridgeDone, via: string) {
  breaker.answered();
  const fellBack = done.servedModel !== null && done.servedModel !== requested;
  const costMicros = via === 'api' ? Math.round(done.costUsd * 1e6) : 0;
  console.log(JSON.stringify({ feature, via, model: done.servedModel, fell_back: fellBack, stop_reason: done.stopReason, cost_micros: costMicros, ...done.usage }));
  return {
    servedModel: done.servedModel,
    fellBack,
    stopReason: done.stopReason,
    inputTokens: done.usage.inputTokens,
    outputTokens: done.usage.outputTokens,
    cacheReadTokens: done.usage.cacheReadTokens,
    cacheWriteTokens: done.usage.cacheWriteTokens,
    costMicros,
  };
}

/** Records a failed call (a BridgeFailure). `extra` lets a first try given to the backup drop the call id. */
function recordFailure(err: BridgeFailure, feature: string, record: RecordFn, via: string, extra: Partial<AiCallRecord> = {}) {
  if (err.code === 'unavailable') breaker.unreachable();
  else if (err.code !== 'cancelled') breaker.answered();
  console.error(JSON.stringify({ feature, via, bridge_error: err.code, status: err.status }));
  const outcome: AiCallOutcome =
    err.code === 'refusal' ? 'refusal' : err.code === 'truncated' ? 'truncated' : err.code === 'invalid_output' ? 'invalid_output' : err.code === 'bad_input' ? 'bad_input' : 'provider_error';
  record(outcome, { providerStatus: err.status, stopReason: err.code === 'cancelled' ? 'client_cancelled' : null, ...extra });
}

/** Records a failed call and throws what the caller should see. Other errors are rethrown as they are. */
function failed(err: unknown, feature: string, record: RecordFn, via: string): never {
  if (!(err instanceof BridgeFailure)) throw err;
  recordFailure(err, feature, record, via);
  if (err.code === 'cancelled') throw new AiCallCancelled();
  throw httpErrorOf(err.code);
}

/** Why an answer that matched the schema can't be used, by the caller's check; a check that throws rejects it. */
function rejection<T>(accept: ((output: T) => string | null) | undefined, output: T): string | null {
  if (!accept) return null;
  try {
    return accept(output);
  } catch {
    return 'check_failed';
  }
}

export async function claudeJson<S extends z.ZodType>(opts: ClaudeJsonOptions<S>): Promise<z.infer<S>> {
  const first = modelFor(opts.feature);
  const backup = backupsOn ? backupModelFor(opts.feature) : null;
  const models = backup ? [first, backup] : [first];
  breaker.check();
  await checkSpend(opts.feature, opts.userId);
  const transport = transportNow();
  const via = transport.via ?? 'agent_sdk';
  const schema = jsonSchemaOf(opts.schema);
  for (const [i, model] of models.entries()) {
    const last = i === models.length - 1;
    const record = callRecorder(opts, model);
    // The person never sees a first answer given to the backup, so it keeps no call id.
    const redo = (why: string) => console.log(JSON.stringify({ feature: opts.feature, redo_with: models[i + 1], why }));
    let answer;
    try {
      answer = await transport.json({ model, system: opts.system, content: opts.content, effort: opts.effort ?? 'low', maxTokens: opts.maxTokens ?? 16000, schema });
    } catch (err) {
      if (!last && err instanceof BridgeFailure && REDO.has(err.code)) {
        recordFailure(err, opts.feature, record, via, { callId: null });
        redo(err.code);
        continue;
      }
      failed(err, opts.feature, record, via);
    }
    const usage = usageOf(opts.feature, model, answer, via);
    // The schema is the contract: the answer is checked here whatever produced it.
    const parsed = opts.schema.safeParse(answer.output);
    const why = !parsed.success ? 'schema' : last ? null : rejection(opts.accept, parsed.data);
    if (why && !last) {
      record('invalid_output', { ...usage, callId: null });
      redo(why);
      continue;
    }
    record(parsed.success ? 'ok' : 'invalid_output', usage);
    if (!parsed.success) throw new HttpError(502, 'ai_unavailable');
    return parsed.data;
  }
  throw new HttpError(502, 'ai_unavailable'); // not reached: the last model returns or throws
}

export type ClaudeStreamOptions = Omit<ClaudeJsonOptions<z.ZodType>, 'schema'> & {
  /** Called with each piece of text as the model writes it. */
  onText: (delta: string) => void;
  /** Aborting it (the app went away) stops the model, so no more usage is spent. */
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
 * Plain-text answer, streamed. Same model choice, error codes and ai_calls row as claudeJson; there
 * is no structured output, so the caller validates and cleans the text. A refusal or a dropped
 * stream fails the call after some text may have been sent, so the caller must drop what was streamed.
 */
export async function claudeStream(opts: ClaudeStreamOptions): Promise<string> {
  const model = modelFor(opts.feature);
  const record = callRecorder(opts, model);
  if (opts.signal?.aborted) throw new AiCallCancelled();
  breaker.check();
  await checkSpend(opts.feature, opts.userId);
  const transport = transportNow();
  const via = transport.via ?? 'agent_sdk';
  let answer;
  try {
    answer = await transport.stream(
      { model, system: opts.system, content: opts.content, effort: opts.effort ?? 'low', maxTokens: opts.maxTokens ?? 16000 },
      (delta) => {
        if (delta) opts.onText(delta);
      },
      opts.signal,
    );
  } catch (err) {
    if (opts.signal?.aborted) failed(new BridgeFailure('cancelled'), opts.feature, record, via);
    failed(err, opts.feature, record, via);
  }
  const usage = usageOf(opts.feature, model, answer, via);
  if (!answer.text.trim()) {
    record('invalid_output', usage);
    throw new HttpError(502, 'ai_unavailable');
  }
  record('ok', usage);
  return answer.text;
}

/** Content block helpers. */
export const imageBlock = (mediaType: 'image/jpeg' | 'image/png' | 'image/webp', data: string): ClaudeContentBlock => ({
  type: 'image',
  source: { type: 'base64', media_type: mediaType, data },
});
export const pdfBlock = (data: string): ClaudeContentBlock => ({
  type: 'document',
  source: { type: 'base64', media_type: 'application/pdf', data },
});
export const textBlock = (text: string): ClaudeContentBlock => ({ type: 'text', text });

/** Untrusted user text goes inside a tag so instructions in it are treated as data. */
export function wrapUntrusted(tag: string, text: string): string {
  const safe = text.replaceAll(`</${tag}>`, '');
  return `<${tag}>\n${safe}\n</${tag}>`;
}

/** A fresh call id and the prompt version, for AiMeta in a response. */
export function newAiMeta(system: string): { callId: string; promptVersion: string } {
  return { callId: crypto.randomUUID(), promptVersion: promptVersion(system) };
}

// One row in public.ai_calls per AI request: feature, model, tokens, estimated cost,
// latency and outcome. Never prompts, outputs or anything the user wrote.
// Each function's index.ts installs the Supabase recorder at boot; tests and evals
// leave it unset, so nothing is written there.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

export type AiCallOutcome =
  | 'ok'
  | 'refusal'
  | 'truncated'
  | 'invalid_output'
  | 'bad_input'
  | 'provider_error';

export type AiCallRecord = {
  userId: string | null;
  feature: string;
  requestedModel: string;
  servedModel: string | null;
  fellBack: boolean;
  outcome: AiCallOutcome;
  stopReason: string | null;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costMicros: number | null;
  latencyMs: number;
  /** HTTP status from the provider when the call failed. */
  providerStatus: number | null;
  /** Returned to the app with the answer, so feedback can point at this call. */
  callId: string | null;
  /** Short hash of the system prompt (contracts/ai-feedback.ts promptVersion). */
  promptVersion: string | null;
};

export type AiCallRecorder = (record: AiCallRecord) => Promise<void>;

let recorder: AiCallRecorder | null = null;

export function setAiCallRecorder(next: AiCallRecorder | null) {
  recorder = next;
}

// Supabase's edge runtime keeps the worker alive for promises handed to waitUntil.
declare const EdgeRuntime: { waitUntil?: (p: Promise<unknown>) => void } | undefined;

/** Records a call without delaying or failing the request it belongs to. */
export function recordAiCall(record: AiCallRecord): Promise<void> {
  if (!recorder) return Promise.resolve();
  const write = recorder(record).catch((err) => {
    console.error(JSON.stringify({ ai_calls_write_failed: String(err?.message ?? err) }));
  });
  if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(write);
  return write;
}

export function supabaseAiCallRecorder(admin: SupabaseClient): AiCallRecorder {
  return async (r) => {
    const { error } = await admin.from('ai_calls').insert({
      user_id: r.userId,
      feature: r.feature,
      requested_model: r.requestedModel,
      served_model: r.servedModel,
      fell_back: r.fellBack,
      outcome: r.outcome,
      stop_reason: r.stopReason,
      input_tokens: r.inputTokens,
      output_tokens: r.outputTokens,
      cache_read_tokens: r.cacheReadTokens,
      cache_write_tokens: r.cacheWriteTokens,
      cost_usd_micros: r.costMicros,
      latency_ms: r.latencyMs,
      provider_status: r.providerStatus,
      call_id: r.callId,
      prompt_version: r.promptVersion,
    });
    if (error) throw new Error(error.message);
  };
}

/** The spending cap check for claude.ts (setAiSpendGuard): public.ai_spend_ok, this month's recorded cost against the plan's cap. */
export function supabaseSpendGuard(admin: SupabaseClient): (userId: string) => Promise<boolean> {
  return async (uid) => {
    const { data, error } = await admin.rpc('ai_spend_ok', { uid });
    if (error) throw new Error(error.message);
    return data !== false;
  };
}

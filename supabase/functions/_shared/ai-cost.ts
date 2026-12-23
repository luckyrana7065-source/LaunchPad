// Estimated cost of one AI call, from the token counts the API returns.
// Pure (no Deno or SDK imports) so it is tested from both Deno and Jest.
//
// Prices are USD per million tokens from Anthropic's public pricing page, checked
// 2026-12-23. They are estimates for our own dashboards, not a bill: refused attempts
// can be re-priced by the API, and prices change. Update PRICES when they do; a model
// missing here is logged with a null cost instead of a guessed one.

export type ModelPrice = {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
  /** Some models charge more for long prompts. */
  longPrompt?: { aboveInputTokens: number; input: number; output: number };
};

// Cache writes are 1.25x input (5-minute) and 2x input (1-hour).
const price = (input: number, output: number, cacheRead: number, longPrompt?: ModelPrice['longPrompt']): ModelPrice => ({
  input,
  output,
  cacheRead,
  cacheWrite5m: input * 1.25,
  cacheWrite1h: input * 2,
  longPrompt,
});

export const PRICES: Readonly<Record<string, ModelPrice>> = {
  // The models a feature can be set to (models.ts). Every one of them needs a price here.
  'claude-opus-5-5': price(4, 20, 0.2),
  'claude-sonnet-5-6': price(2, 10, 0.1),
  'claude-haiku-5-5': price(0.1, 0.5, 0.01, { aboveInputTokens: 100_000, input: 0.5, output: 2.5 }),
  // Where the API may send a declined request (server-side fallback): Opus calls go to an
  // earlier Opus, Sonnet calls to an earlier Sonnet. Haiku has no fallback.
  'claude-opus-5': price(5, 25, 0.5),
  'claude-opus-4-8': price(5, 25, 0.5),
  'claude-sonnet-5-5': price(2, 10, 0.1),
  'claude-sonnet-5': price(2, 10, 0.2),
};

/** The usage fields we read. Structurally matches the SDK's usage objects. */
export type UsageLike = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_creation?: { ephemeral_5m_input_tokens?: number | null; ephemeral_1h_input_tokens?: number | null } | null;
  iterations?: ReadonlyArray<IterationLike> | null;
};

type IterationLike = {
  type: string;
  model?: string | null;
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_creation?: UsageLike['cache_creation'];
};

export type CallCost = {
  /** Model that produced the returned message (a fallback model if one served it). */
  servedModel: string;
  /** True when the requested model declined and another model ran. */
  fellBack: boolean;
  /** Tokens summed over every attempt in the call. */
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  /** Millionths of a US dollar, or null when a model in the call has no price. */
  costMicros: number | null;
};

/** Strips a trailing date snapshot (-YYYYMMDD) so dated ids find their price. */
export function priceFor(model: string): ModelPrice | undefined {
  return PRICES[model] ?? PRICES[model.replace(/-\d{8}$/, '')];
}

function attemptMicros(p: ModelPrice, a: IterationLike): number {
  const totalInput = a.input_tokens + (a.cache_read_input_tokens ?? 0) + (a.cache_creation_input_tokens ?? 0);
  const long = p.longPrompt && totalInput > p.longPrompt.aboveInputTokens ? p.longPrompt : undefined;
  const inputRate = long?.input ?? p.input;
  const scale = inputRate / p.input; // long-prompt pricing scales the cache rates too
  const write = a.cache_creation_input_tokens ?? 0;
  const write1h = Math.min(a.cache_creation?.ephemeral_1h_input_tokens ?? 0, write);
  const write5m = write - write1h;
  // Tokens x (USD per million tokens) = micro-dollars.
  return (
    a.input_tokens * inputRate +
    a.output_tokens * (long?.output ?? p.output) +
    (a.cache_read_input_tokens ?? 0) * p.cacheRead * scale +
    write5m * p.cacheWrite5m * scale +
    write1h * p.cacheWrite1h * scale
  );
}

/**
 * Cost of a call. With server-side fallback the API reports every attempt in
 * usage.iterations (the top-level usage covers only the attempt that answered),
 * so attempts are summed when present.
 */
export function estimateCallCost(requestedModel: string, servedModel: string, usage: UsageLike): CallCost {
  const attempts: IterationLike[] =
    usage.iterations && usage.iterations.length > 0
      ? usage.iterations.filter((it) => it.type === 'message' || it.type === 'fallback_message')
      : [{ type: 'message', model: servedModel, ...usage }];

  let micros: number | null = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let cacheReadTokens = 0;
  let cacheWriteTokens = 0;
  for (const a of attempts) {
    inputTokens += a.input_tokens;
    outputTokens += a.output_tokens;
    cacheReadTokens += a.cache_read_input_tokens ?? 0;
    cacheWriteTokens += a.cache_creation_input_tokens ?? 0;
    const model = a.model ?? (a.type === 'message' ? requestedModel : servedModel);
    const p = priceFor(model);
    micros = p && micros !== null ? micros + attemptMicros(p, a) : null;
  }

  return {
    servedModel,
    fellBack: attempts.some((a) => a.type === 'fallback_message'),
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    costMicros: micros === null ? null : Math.round(micros),
  };
}

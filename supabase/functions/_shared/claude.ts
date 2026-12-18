// Thin wrapper around the Anthropic SDK for the AI Edge Functions.
// - The API key lives only in the Edge Function secret ANTHROPIC_API_KEY.
// - Output is constrained to a zod schema (structured outputs) and validated again here.
// - Refusals, truncation and provider errors become HttpError codes the app understands;
//   raw provider messages are logged, never returned to the client.
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { z } from 'zod';
import { HttpError } from './http.ts';

export const CLAUDE_MODEL = 'claude-opus-5-5';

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
};

export async function claudeJson<S extends z.ZodType>(opts: ClaudeJsonOptions<S>): Promise<z.infer<S>> {
  const anthropic = getClient();
  let response;
  try {
    response = await anthropic.beta.messages.parse({
      model: CLAUDE_MODEL,
      max_tokens: opts.maxTokens ?? 16000,
      // If the model declines, the API retries on a fallback model in the same call.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: opts.system,
      messages: [{ role: 'user', content: opts.content }],
      output_config: { effort: opts.effort ?? 'low', format: betaZodOutputFormat(opts.schema) },
    });
  } catch (err) {
    if (err instanceof Anthropic.BadRequestError) {
      // Usually an unreadable/corrupt image or PDF.
      console.error(JSON.stringify({ feature: opts.feature, provider_error: err.message, status: 400 }));
      throw new HttpError(422, 'unreadable');
    }
    if (err instanceof Anthropic.APIError) {
      console.error(JSON.stringify({ feature: opts.feature, provider_error: err.message, status: err.status }));
      throw new HttpError(503, 'ai_unavailable');
    }
    if (err instanceof Anthropic.AnthropicError) {
      // The SDK parses structured output inside parse(): JSON that is truncated
      // (max_tokens) or breaks a zod limit throws here, before we see stop_reason.
      // Its message quotes the model output (i.e. user data), so it is not logged.
      console.error(JSON.stringify({ feature: opts.feature, provider_error: 'structured_output_invalid' }));
      throw new HttpError(502, 'ai_unavailable');
    }
    throw err;
  }

  console.log(
    JSON.stringify({
      feature: opts.feature,
      model: response.model,
      stop_reason: response.stop_reason,
      input_tokens: response.usage.input_tokens,
      output_tokens: response.usage.output_tokens,
      cache_read_input_tokens: response.usage.cache_read_input_tokens ?? 0,
    }),
  );

  if (response.stop_reason === 'refusal') throw new HttpError(422, 'ai_unavailable');
  if (response.stop_reason === 'max_tokens') throw new HttpError(422, 'unreadable');
  const parsed = opts.schema.safeParse(response.parsed_output);
  if (!parsed.success) throw new HttpError(502, 'ai_unavailable');
  return parsed.data;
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

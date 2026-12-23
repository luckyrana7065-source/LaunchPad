// The per-feature model table and the eval command line built on it.
import { assertEquals } from 'jsr:@std/assert@1';
import type { AiCallRecord } from './ai-calls.ts';
import { priceFor } from './ai-cost.ts';
import { AI_FEATURES } from './contracts/ai-api.ts';
import { formatCost, parseEvalArgs, sumCost } from './eval-cli.ts';
import { CLAUDE_MODELS, DEFAULT_MODEL, FEATURE_MODELS, hasServerFallback, isClaudeModel, modelFor } from './models.ts';

Deno.test('every feature has a model, and every model a price', () => {
  assertEquals(Object.keys(FEATURE_MODELS).sort(), [...AI_FEATURES].sort());
  for (const model of CLAUDE_MODELS) assertEquals(priceFor(model) !== undefined, true, model);
});

Deno.test('labels that are not features (the prompt improver) use the default model', () => {
  assertEquals(modelFor('prompt_improver'), DEFAULT_MODEL);
  assertEquals(modelFor('resume_structure'), FEATURE_MODELS.resume_structure);
});

Deno.test('only Haiku runs without a server-side refusal fallback', () => {
  assertEquals(
    CLAUDE_MODELS.filter((m) => !hasServerFallback(m)),
    ['claude-haiku-5-5'],
  );
  assertEquals([isClaudeModel('claude-haiku-5-5'), isClaudeModel('gpt-4'), isClaudeModel('')], [true, false, false]);
});

Deno.test('eval flags', () => {
  assertEquals(parseEvalArgs(['--group', 'structure', '--model', 'claude-haiku-5-5', '--verbose']), {
    only: undefined,
    group: 'structure',
    model: 'claude-haiku-5-5',
    verbose: true,
  });
  assertEquals(parseEvalArgs([]), { only: undefined, group: undefined, model: undefined, verbose: false });
});

const rec = (over: Partial<AiCallRecord>): AiCallRecord => ({
  userId: null,
  feature: 'resume_structure',
  requestedModel: 'claude-haiku-5-5',
  servedModel: 'claude-haiku-5-5',
  fellBack: false,
  outcome: 'ok',
  stopReason: 'end_turn',
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  costMicros: 0,
  latencyMs: 1,
  providerStatus: null,
  callId: null,
  promptVersion: null,
  ...over,
});

Deno.test('a case prints the tokens and cost of the calls it made', () => {
  const cost = sumCost([rec({ inputTokens: 10_000, outputTokens: 2_000, costMicros: 2_000 }), rec({ inputTokens: 500, outputTokens: 100, costMicros: 100 })]);
  assertEquals(cost, { calls: 2, inputTokens: 10_500, outputTokens: 2_100, usd: 0.0021, models: ['claude-haiku-5-5'] });
  assertEquals(formatCost(cost), '$0.0021, 10500 in / 2100 out, claude-haiku-5-5');
  // One unpriced call makes the case's cost unknown rather than too low.
  assertEquals(sumCost([rec({ costMicros: 5 }), rec({ costMicros: null })]).usd, null);
  assertEquals(formatCost(sumCost([])), '$0.0000, 0 in / 0 out, no call');
});

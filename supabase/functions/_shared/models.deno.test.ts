// The per-feature model table.
import { assertEquals } from 'jsr:@std/assert@1';
import { AI_FEATURES } from './contracts/ai-api.ts';
import { CLAUDE_MODELS, DEFAULT_MODEL, FEATURE_MODELS, isClaudeModel, modelFor } from './models.ts';

Deno.test('every feature has a model from the list', () => {
  assertEquals(Object.keys(FEATURE_MODELS).sort(), [...AI_FEATURES].sort());
  for (const model of Object.values(FEATURE_MODELS)) assertEquals(CLAUDE_MODELS.includes(model), true, model);
});

Deno.test('labels that are not features (the prompt improver) use the default model', () => {
  assertEquals(modelFor('prompt_improver'), DEFAULT_MODEL);
  assertEquals(modelFor('resume_structure'), FEATURE_MODELS.resume_structure);
});

Deno.test('model names are checked', () => {
  assertEquals([isClaudeModel('claude-haiku-5-5'), isClaudeModel('gpt-4'), isClaudeModel('')], [true, false, false]);
});

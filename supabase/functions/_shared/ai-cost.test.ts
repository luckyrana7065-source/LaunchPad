// Jest test (server project). The reference lets `deno check` type the globals too.
/// <reference types="npm:@types/jest@30" />
import { estimateCallCost, PRICES, priceFor } from './ai-cost.ts';

// claude.ts's model is checked against PRICES in claude.deno.test.ts (Jest can't load claude.ts).
const MODEL = Object.keys(PRICES)[0];

describe('AI call cost', () => {
  it('charges input and output at the per-million rates', () => {
    const p = PRICES[MODEL];
    const cost = estimateCallCost(MODEL, MODEL, {
      input_tokens: 1_000_000,
      output_tokens: 1_000_000,
    });
    expect(cost.costMicros).toBe(Math.round((p.input + p.output) * 1_000_000));
    expect(cost.fellBack).toBe(false);
    expect(cost.inputTokens).toBe(1_000_000);
  });

  it('a typical screenshot scan costs a few US cents', () => {
    const cost = estimateCallCost(MODEL, MODEL, {
      input_tokens: 3_000,
      output_tokens: 800,
    });
    expect(cost.costMicros).toBeGreaterThan(10_000); // > $0.01
    expect(cost.costMicros).toBeLessThan(100_000); // < $0.10
  });

  it('charges cache reads and 5-minute / 1-hour writes at their own rates', () => {
    const p = PRICES[MODEL];
    const cost = estimateCallCost(MODEL, MODEL, {
      input_tokens: 0,
      output_tokens: 0,
      cache_read_input_tokens: 1_000_000,
      cache_creation_input_tokens: 3_000_000,
      cache_creation: { ephemeral_5m_input_tokens: 2_000_000, ephemeral_1h_input_tokens: 1_000_000 },
    });
    const expected = (p.cacheRead + 2 * p.cacheWrite5m + p.cacheWrite1h) * 1_000_000;
    expect(cost.costMicros).toBe(Math.round(expected));
    expect(cost.cacheReadTokens).toBe(1_000_000);
    expect(cost.cacheWriteTokens).toBe(3_000_000);
  });

  it('treats cache writes without a TTL breakdown as 5-minute writes', () => {
    const p = PRICES[MODEL];
    const cost = estimateCallCost(MODEL, MODEL, {
      input_tokens: 0,
      output_tokens: 0,
      cache_creation_input_tokens: 1_000_000,
    });
    expect(cost.costMicros).toBe(Math.round(p.cacheWrite5m * 1_000_000));
  });

  it('sums every attempt when the request fell back to another model', () => {
    const [requested, fallback] = Object.keys(PRICES);
    const cost = estimateCallCost(requested, fallback, {
      // Top-level usage covers only the attempt that answered.
      input_tokens: 500,
      output_tokens: 200,
      iterations: [
        { type: 'message', model: requested, input_tokens: 500, output_tokens: 50 },
        { type: 'fallback_message', model: fallback, input_tokens: 500, output_tokens: 200 },
      ],
    });
    const pr = PRICES[requested];
    const pf = PRICES[fallback];
    expect(cost.fellBack).toBe(true);
    expect(cost.servedModel).toBe(fallback);
    expect(cost.inputTokens).toBe(1_000);
    expect(cost.outputTokens).toBe(250);
    expect(cost.costMicros).toBe(Math.round(500 * pr.input + 50 * pr.output + 500 * pf.input + 200 * pf.output));
  });

  it('prices an attempt with no model name as the requested model', () => {
    const cost = estimateCallCost(MODEL, MODEL, {
      input_tokens: 10,
      output_tokens: 10,
      iterations: [{ type: 'message', model: null, input_tokens: 10, output_tokens: 10 }],
    });
    expect(cost.costMicros).not.toBeNull();
  });

  it('ignores non-sampling iterations such as compaction', () => {
    const p = PRICES[MODEL];
    const cost = estimateCallCost(MODEL, MODEL, {
      input_tokens: 100,
      output_tokens: 0,
      iterations: [
        { type: 'compaction', input_tokens: 9_999, output_tokens: 9_999 },
        { type: 'message', model: MODEL, input_tokens: 100, output_tokens: 0 },
      ],
    });
    expect(cost.costMicros).toBe(Math.round(100 * p.input));
  });

  it('logs a null cost rather than guessing for an unknown model', () => {
    const cost = estimateCallCost('some-new-model', 'some-new-model', { input_tokens: 10, output_tokens: 10 });
    expect(cost.costMicros).toBeNull();
    expect(cost.inputTokens).toBe(10);
  });

  it('finds the price of a dated snapshot id', () => {
    expect(priceFor(`${MODEL}-20270101`)).toBe(PRICES[MODEL]);
  });

  it('uses the long-prompt rate where a model has one', () => {
    const entry = Object.entries(PRICES).find(([, p]) => p.longPrompt);
    expect(entry).toBeDefined();
    const [model, p] = entry!;
    const lp = p.longPrompt!;
    const short = estimateCallCost(model, model, { input_tokens: lp.aboveInputTokens, output_tokens: 0 });
    const long = estimateCallCost(model, model, { input_tokens: lp.aboveInputTokens + 1, output_tokens: 0 });
    expect(short.costMicros).toBe(Math.round(lp.aboveInputTokens * p.input));
    expect(long.costMicros).toBe(Math.round((lp.aboveInputTokens + 1) * lp.input));
  });
});

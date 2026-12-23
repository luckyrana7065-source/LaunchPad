// The command line shared by the eval runners: refuses to start without the Claude bridge (evals call
// the real model, on the owner's subscription), runs every case or some of them, prints each check
// with the tokens the case used, and exits 1 when any case fails.
//
//   --only <id>        one case
//   --group <name>     the cases of one action or feature (the label printed after the case id)
//   --model <id>       run on this model instead of the one models.ts sets, to try a cheaper model
//                      before switching a feature to it
//   --verbose          print every output, not only the failing ones
import { bridgeConfig } from './claude-bridge.ts';
import { type AiCallRecord, setAiCallRecorder } from './ai-calls.ts';
import { setModelOverride } from './claude.ts';
import { CLAUDE_MODELS, isClaudeModel } from './models.ts';

export type EvalRun = { results: { name: string; pass: boolean; detail?: string }[]; output: unknown; ok: boolean; ms: number };

export type EvalArgs = { only?: string; group?: string; model?: string; verbose: boolean };

/** Reads the flags above. Unknown flags are ignored. */
export function parseEvalArgs(argv: readonly string[]): EvalArgs {
  const value = (flag: string) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
  return { only: value('--only'), group: value('--group'), model: value('--model'), verbose: argv.includes('--verbose') };
}

/** Tokens and estimated cost of the AI calls one case made. */
export type CaseCost = { calls: number; inputTokens: number; outputTokens: number; usd: number | null; models: string[] };

export function sumCost(records: readonly AiCallRecord[]): CaseCost {
  const models = [...new Set(records.map((r) => r.servedModel ?? r.requestedModel))];
  const priced = records.every((r) => r.costMicros !== null);
  return {
    calls: records.length,
    inputTokens: records.reduce((n, r) => n + r.inputTokens, 0),
    outputTokens: records.reduce((n, r) => n + r.outputTokens, 0),
    usd: priced ? records.reduce((n, r) => n + (r.costMicros ?? 0), 0) / 1e6 : null,
    models,
  };
}

export function formatCost(c: CaseCost): string {
  const usd = c.usd === null ? 'cost unknown' : `$${c.usd.toFixed(4)}`;
  return `${usd}, ${c.inputTokens} in / ${c.outputTokens} out, ${c.models.join(' + ') || 'no call'}`;
}

export async function runCli<C extends { id: string; description: string }>(cases: C[], run: (c: C) => Promise<EvalRun>, label: (c: C) => string) {
  if (!bridgeConfig()) {
    console.error('Refusing to run: start the Claude bridge and set CLAUDE_BRIDGE_URL and CLAUDE_BRIDGE_SECRET (docs/claude-bridge.md). Each case uses your Claude subscription.');
    Deno.exit(2);
  }
  const args = parseEvalArgs(Deno.args);
  if (args.model !== undefined) {
    if (!isClaudeModel(args.model)) {
      console.error(`Unknown model "${args.model}". Models: ${CLAUDE_MODELS.join(', ')}`);
      Deno.exit(2);
    }
    setModelOverride(args.model);
    console.log(`Every call runs on ${args.model} (--model).`);
  }
  const picked = cases.filter((c) => (!args.only || c.id === args.only) && (!args.group || label(c) === args.group));
  if (!picked.length) {
    const groups = [...new Set(cases.map(label))];
    console.error(`No eval case matches. Ids: ${cases.map((c) => c.id).join(', ')}. Groups: ${groups.join(', ')}`);
    Deno.exit(2);
  }

  // The calls each case makes, for its cost line. Nothing is written to the database.
  let records: AiCallRecord[] = [];
  setAiCallRecorder((r) => {
    records.push(r);
    return Promise.resolve();
  });

  let failed = 0;
  let totalUsd: number | null = 0;
  for (const c of picked) {
    records = [];
    const { results, output, ok, ms } = await run(c);
    const cost = sumCost(records);
    totalUsd = totalUsd === null || cost.usd === null ? null : totalUsd + cost.usd;
    if (!ok) failed++;
    console.log(`\n${ok ? 'PASS' : 'FAIL'}  ${c.id}  (${label(c)}, ${(ms / 1000).toFixed(1)}s, ${formatCost(cost)})`);
    console.log(`      ${c.description}`);
    for (const r of results) console.log(`      ${r.pass ? 'ok  ' : 'FAIL'} ${r.name}${r.detail ? `: ${r.detail}` : ''}`);
    if (args.verbose || !ok) console.log(JSON.stringify(output, null, 2));
  }
  console.log(`\n${picked.length - failed}/${picked.length} cases passed, ${totalUsd === null ? 'cost unknown' : `$${totalUsd.toFixed(4)} in all`}`);
  Deno.exit(failed ? 1 : 0);
}

// Runs the resume-ai eval cases against the real model and checks faithfulness.
// It spends real API credit (roughly $0.70-$1.20 for all twelve cases), so it never runs in CI.
//
//   cd supabase/functions
//   ANTHROPIC_API_KEY=... deno run --allow-env --allow-net resume-ai/evals/run-evals.ts [--only <id>] [--verbose]
//
// Quota and auth are skipped: it calls the same prepare/run code the Edge Function uses.
// runEvalCase is also used by the weekly prompt improver (_tools/prompt-improver) to compare prompts.
import type { RewriteBulletsResponse, StructureResponse, TailorResponse, WriteSummaryResponse } from '../../_shared/contracts/ai-api.ts';
import { prepareResumeAi } from '../actions.ts';
import type { ResumeAiAction } from '../schemas.ts';
import { type CheckResult, checkRewrite, checkStructure, checkSummary, checkTailor } from './checks.ts';
import { type EvalCase, EVAL_CASES } from './fixtures/index.ts';
import { makeTextPdf, toBase64 } from './pdf-fixture.ts';

/** Fills in the generated PDF for cases that have pdfLines. */
export function buildRequest(c: EvalCase): EvalCase['request'] {
  if (c.pdfLines && c.request.action === 'structure') {
    return { ...c.request, source: { kind: 'pdf', base64: toBase64(makeTextPdf(c.pdfLines)) } };
  }
  return c.request;
}

export type EvalCaseRun = { results: CheckResult[]; output: unknown; ok: boolean; ms: number };

/** Runs one case against the real model. `systems` swaps in a different system prompt per action. */
export async function runEvalCase(c: EvalCase, systems: Partial<Record<ResumeAiAction, string>> = {}): Promise<EvalCaseRun> {
  const started = Date.now();
  const request = { ...c, request: buildRequest(c) };
  let results: CheckResult[];
  let output: unknown;
  try {
    output = await prepareResumeAi(request.request, { system: systems[c.request.action] }).run();
    results =
      c.request.action === 'structure'
        ? checkStructure(request, output as StructureResponse)
        : c.request.action === 'rewrite_bullets'
          ? checkRewrite(request, output as RewriteBulletsResponse)
          : c.request.action === 'tailor'
            ? checkTailor(request, output as TailorResponse)
            : checkSummary(request, output as WriteSummaryResponse);
  } catch (err) {
    results = [{ name: 'call succeeded', pass: false, detail: err instanceof Error ? err.message : String(err) }];
  }
  return { results, output, ok: results.every((r) => r.pass), ms: Date.now() - started };
}

async function main() {
  if (!Deno.env.get('ANTHROPIC_API_KEY')) {
    console.error('Refusing to run: set ANTHROPIC_API_KEY (this calls the real API and costs money).');
    Deno.exit(2);
  }
  const args = [...Deno.args];
  const verbose = args.includes('--verbose');
  const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : undefined;
  const cases = EVAL_CASES.filter((c) => !only || c.id === only);
  if (!cases.length) {
    console.error(`No eval case with id "${only}". Ids: ${EVAL_CASES.map((c) => c.id).join(', ')}`);
    Deno.exit(2);
  }

  let failed = 0;
  for (const c of cases) {
    const { results, output, ok, ms } = await runEvalCase(c);
    if (!ok) failed++;
    console.log(`\n${ok ? 'PASS' : 'FAIL'}  ${c.id}  (${c.request.action}, ${(ms / 1000).toFixed(1)}s)`);
    console.log(`      ${c.description}`);
    for (const r of results) console.log(`      ${r.pass ? 'ok  ' : 'FAIL'} ${r.name}${r.detail ? `: ${r.detail}` : ''}`);
    if (verbose || !ok) console.log(JSON.stringify(output, null, 2));
  }
  console.log(`\n${cases.length - failed}/${cases.length} cases passed`);
  Deno.exit(failed ? 1 : 0);
}

if (import.meta.main) await main();

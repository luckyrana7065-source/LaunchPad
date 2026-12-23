// Runs the resume-ai eval cases against the real model and checks faithfulness.
// It spends real API credit (roughly $0.70-$1.20 for all twelve cases), so it never runs in CI.
//
//   cd supabase/functions
//   CLAUDE_BRIDGE_URL=http://127.0.0.1:8787 CLAUDE_BRIDGE_SECRET=... deno run --allow-env --allow-net resume-ai/evals/run-evals.ts [--only <id>] [--group <action>] [--model <id>] [--verbose]
//
// --group structure runs only the structure cases; --model claude-haiku-5-5 tries a cheaper model
// without changing _shared/models.ts. Each case prints what it cost.
//
// Quota and auth are skipped: it calls the same prepare/run code the Edge Function uses.
// runEvalCase is also used by the weekly prompt improver (_tools/prompt-improver) to compare prompts.
import type { RewriteBulletsResponse, StructureResponse, TailorResponse, WriteSummaryResponse } from '../../_shared/contracts/ai-api.ts';
import { runCli } from '../../_shared/eval-cli.ts';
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

if (import.meta.main) await runCli(EVAL_CASES, (c) => runEvalCase(c), (c) => c.request.action);

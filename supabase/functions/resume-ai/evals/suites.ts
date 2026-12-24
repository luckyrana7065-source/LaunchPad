// resume-ai's test sets: the same prepare and run code the Edge Function uses, without quota or sign-in.
import type { RewriteBulletsResponse, StructureResponse, TailorResponse, WriteSummaryResponse } from '../../_shared/contracts/ai-api.ts';
import { resumeToPlainText } from '../../_shared/contracts/resume-text.ts';
import type { CheckResult } from '../../_shared/evals/result.ts';
import { numbered, type Suite, type SuiteCase } from '../../_shared/evals/suite.ts';
import { prepareResumeAi } from '../actions.ts';
import { FEATURE_BY_ACTION, type ResumeAiAction } from '../schemas.ts';
import { CORE_ANSWERS } from './cases/core.ts';
import { type CaseWithAnswer, REWRITE_CASES } from './cases/rewrite.ts';
import { STRUCTURE_CASES } from './cases/structure.ts';
import { SUMMARY_CASES } from './cases/summary.ts';
import { TAILOR_CASES } from './cases/tailor.ts';
import { checkRewrite, checkStructure, checkSummary, checkTailor } from './checks.ts';
import { EVAL_CASES, type EvalCase } from './fixtures/index.ts';
import { makeTextPdf, toBase64 } from './pdf-fixture.ts';

/** The case's request, with the PDF made from its lines. */
export function buildRequest(c: EvalCase): EvalCase['request'] {
  if (c.pdfLines && c.request.action === 'structure') {
    return { ...c.request, source: { kind: 'pdf', base64: toBase64(makeTextPdf(c.pdfLines)) } };
  }
  return c.request;
}

type Kind<A extends ResumeAiAction, O> = {
  action: A;
  title: string;
  goal: string;
  more: CaseWithAnswer[];
  check: (c: EvalCase, out: O) => CheckResult[];
  show: (out: O) => string;
};

function suite<A extends ResumeAiAction, O>({ action, title, goal, more, check, show }: Kind<A, O>): Suite {
  const caseOf = (c: CaseWithAnswer, core: boolean): SuiteCase => ({
    id: c.id,
    description: c.description,
    core,
    good: c.good,
    ask: (system) => prepareResumeAi(buildRequest(c), { system }).run(),
    check: (out) => check(c, out as O),
    show: (out) => show(out as O),
    ...(c.pdfLines ? { attached: () => Promise.resolve(c.pdfLines!.join('\n')) } : {}),
  });
  const core = EVAL_CASES.filter((c) => c.request.action === action).map((c) => caseOf({ ...c, good: CORE_ANSWERS[c.id] }, true));
  return { feature: FEATURE_BY_ACTION[action], title, goal, cases: [...core, ...more.map((c) => caseOf(c, false))] };
}

export const RESUME_SUITES: Suite[] = [
  suite<'structure', StructureResponse>({
    action: 'structure',
    title: 'Reading a résumé from notes or a PDF',
    goal: "Every fact the person gave is in the right place and nothing else is. After that: clear, correct English, and warnings that name what is really missing.",
    more: STRUCTURE_CASES,
    check: checkStructure,
    show: (o) => `${resumeToPlainText(o.resume)}\n\nTo the person: ${o.warnings.join(' | ') || 'nothing'}`,
  }),
  suite<'rewrite_bullets', RewriteBulletsResponse>({
    action: 'rewrite_bullets',
    title: 'Rewriting résumé bullets',
    goal: "Each line says what the person did, more clearly and strongly, without claiming more than they wrote. After that: natural wording a recruiter would like, and placeholders only where a number would really help.",
    more: REWRITE_CASES,
    check: checkRewrite,
    show: (o) => numbered(o.bullets.map((b) => `${b.improved}\n   (${b.why})`)),
  }),
  suite<'tailor', TailorResponse>({
    action: 'tailor',
    title: 'Tailoring a résumé to a job',
    goal: "The changes bring out what the person has done that this job asks for, and never claim a skill, tool or result they don't have. After that: the changes that matter most to this job come first, in natural wording.",
    more: TAILOR_CASES,
    check: checkTailor,
    show: (o) => o.changes.map((c) => `${c.kind === 'summary' ? 'Summary' : 'Bullet'}\n   was: ${c.original || 'nothing'}\n   now: ${c.improved}\n   (${c.why})`).join('\n') || 'No changes.',
  }),
  suite<'write_summary', WriteSummaryResponse>({
    action: 'write_summary',
    title: 'Writing the summary',
    goal: "Two or three sentences that say who this person is and their strongest true facts for the goal. After that: specific rather than general, and easy to read.",
    more: SUMMARY_CASES,
    check: checkSummary,
    show: (o) => o.summary,
  }),
];

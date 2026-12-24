// The pull request body. It holds counts, the eval results and the prompt diff, and nothing else:
// never a shared example, a user id or a call id. assertReportSafe enforces that before it is written.
import type { Comparison } from './evaluate.ts';
import { findLeaks, hasIdOrEmail, type SharedExample } from './scrub.ts';
import type { Selection } from './select.ts';

export type ReportInput = {
  selection: Selection;
  /** Source file of the prompt, relative to supabase/functions. */
  file: string;
  constName: string;
  oldVersion: string;
  newVersion: string;
  changeSummary: string;
  comparison: Comparison;
  /** Unified diff of the prompt template. */
  diff: string;
};

const pct = (r: number | null) => (r === null ? '–' : `${Math.round(r * 100)}%`);
const ratio = (good: number, bad: number) => pct(good + bad ? good / (good + bad) : null);
const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();

export function buildReport(r: ReportInput): string {
  const s = r.selection;
  const weeks = s.weeks.map(
    (w) =>
      `| ${w.week} | ${w.answers} | ${w.failedCalls} | ${w.thumbsUp} | ${w.thumbsDown} | ${ratio(w.thumbsUp, w.thumbsDown)} | ${w.accepted} | ${w.rejected} | ${ratio(w.accepted, w.rejected)} |`,
  );
  const reasons = s.topReasons.length ? s.topReasons.map((x) => `| ${cell(x.reason)} | ${x.count} |`) : ['| (none given) | 0 |'];
  const byId = new Map(r.comparison.candidate.map((c) => [c.id, c]));
  const result = (c: { pass: boolean; failed: string[] } | undefined) =>
    !c ? 'not run' : c.pass ? 'pass' : `**fail** (${cell(c.failed.join(', '))})`;
  const evals = r.comparison.baseline.map((b) => `| ${b.id} | ${result(b)} | ${result(byId.get(b.id))} |`);
  const summary = r.changeSummary
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => (l.startsWith('- ') ? l : `- ${l}`));

  return [
    `## Improve ${s.feature} AI instructions`,
    '',
    'Drafted by the weekly prompt improver (docs/ai-feedback-loop.md). **Review the wording before merging**; nothing reaches users until this is merged and the Edge Functions are redeployed.',
    '',
    `- Feature: \`${s.feature}\``,
    `- Prompt: \`${r.constName}\` in \`supabase/functions/${r.file}\``,
    `- Prompt version: \`${r.oldVersion}\` → \`${r.newVersion}\``,
    `- Current prompt over the window: ${s.ratings} ratings, thumbs up ${pct(s.thumbsUpRate)}, suggestions used ${pct(s.acceptRate)}`,
    '',
    '### Weekly numbers (current prompt)',
    '',
    '| Week | Answers | Failed | 👍 | 👎 | 👍 rate | Used | Dismissed | Used rate |',
    '|---|---|---|---|---|---|---|---|---|',
    ...weeks,
    '',
    '### Top reasons for 👎',
    '',
    '| Reason | Count |',
    '|---|---|',
    ...reasons,
    '',
    '### What changed (AI summary)',
    '',
    ...summary,
    '',
    `### Evals: ${r.comparison.baselinePasses}/${r.comparison.baseline.length} → ${r.comparison.candidatePasses}/${r.comparison.candidate.length} cases passed`,
    '',
    '| Case | Current prompt | New prompt |',
    '|---|---|---|',
    ...evals,
    '',
    `The model does not answer the same way every time: run \`npm run evals -- ${s.feature}\` on this branch if a result looks surprising. It uses the whole test set, not only the cases above.`,
    '',
    '### Prompt diff',
    '',
    '```diff',
    r.diff,
    '```',
    '',
  ].join('\n');
}

/** Throws if the report quotes a shared example or carries an id or email address. */
export function assertReportSafe(report: string, examples: SharedExample[], oldPrompt: string): void {
  if (findLeaks(report, examples, oldPrompt).length) throw new Error('Report quotes a shared example; not writing it');
  if (hasIdOrEmail(report)) throw new Error('Report contains an id or email address; not writing it');
}

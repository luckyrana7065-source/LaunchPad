// Hard rules a drafted prompt must meet before it is even tested. A draft that breaks any of them
// is thrown away: these protect the product's non-negotiables, not its style.
import { findLeaks, type SharedExample } from './scrub.ts';
import { placeholdersIn } from './template.ts';

/** A new prompt may be at most this much longer than the old one. */
export const MAX_GROWTH = 0.5;

/** XML-style tags such as <resume_notes> or </rules>. */
export function tagsIn(text: string): string[] {
  return [...new Set(text.match(/<\/?[A-Za-z_][\w-]*>/g) ?? [])];
}

/** Lines that state a rule the model must not break ("Never invent...", "do not guess..."). */
export function protectedLines(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /\b(never|Never|do not|Do not)\b/.test(l));
}

/** Everything wrong with a draft; empty when it may go on to the evals. */
export function validateDraft(oldPrompt: string, draft: { prompt: string; changeSummary: string }, examples: SharedExample[] = []): string[] {
  const next = draft.prompt;
  const problems: string[] = [];
  if (!next.trim()) return ['the new prompt is empty'];
  if (next.trim() === oldPrompt.trim()) problems.push('the new prompt is the same as the old one');

  const oldPlaceholders = new Set(placeholdersIn(oldPrompt));
  const missing = [...oldPlaceholders].filter((p) => !next.includes(p));
  if (missing.length) problems.push(`placeholders removed: ${missing.join(', ')}`);
  const added = [...new Set(placeholdersIn(next))].filter((p) => !oldPlaceholders.has(p));
  if (added.length) problems.push(`unknown placeholders added: ${added.join(', ')}`);

  const lostTags = tagsIn(oldPrompt).filter((t) => !next.includes(t));
  if (lostTags.length) problems.push(`tags removed: ${lostTags.join(' ')}`);

  const nextLines = new Set(next.split('\n').map((l) => l.trim()));
  const lostRules = protectedLines(oldPrompt).filter((l) => !nextLines.has(l));
  if (lostRules.length) problems.push(`${lostRules.length} "never"/"do not" rule line(s) changed or removed, e.g. "${lostRules[0].slice(0, 80)}"`);

  if (next.length > oldPrompt.length * (1 + MAX_GROWTH)) {
    problems.push(`the prompt grew by ${Math.round((next.length / oldPrompt.length - 1) * 100)}% (limit ${MAX_GROWTH * 100}%)`);
  }
  // The prompt is written back into a template literal as is.
  if (/[`\\]/.test(next)) problems.push('the prompt contains a backtick or backslash');
  if ((next.match(/\$\{/g) ?? []).length !== placeholdersIn(next).length) problems.push('the prompt has an unclosed ${');

  if (findLeaks(`${next}\n${draft.changeSummary}`, examples, oldPrompt).length) {
    problems.push('the draft quotes a shared example');
  }
  if (!draft.changeSummary.trim()) problems.push('no change summary');
  return problems;
}

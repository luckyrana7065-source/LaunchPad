// New instructions on trial. The app doesn't use them: `--draft` puts them on the new side of a run, and
// only when they have done better do they move into the feature's own prompts.ts and out of here.
import type { AiFeature } from '../../_shared/contracts/ai-api.ts';

/** The live instructions with some lines replaced. Says so when the live ones have moved on. */
export function changed(live: string, lines: readonly (readonly [from: string, to: string])[]): string {
  return lines.reduce((text, [from, to]) => {
    if (text.split(from).length !== 2) throw new Error(`the draft no longer fits the live instructions: ${from}`);
    return text.replace(from, () => to);
  }, live);
}

/** For example: { resume_rewrite: changed(REWRITE_SYSTEM, [['old line', 'new line']]) }. None right now. */
export const DRAFTS: Partial<Record<AiFeature, string>> = {};

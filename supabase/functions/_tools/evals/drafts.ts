// New instructions on trial. The app doesn't use them: `--draft` puts them on the new side of a run, and
// only when they have done better do they move into the feature's own prompts.ts and out of here.
import type { AiFeature } from '../../_shared/contracts/ai-api.ts';
import { REWRITE_SYSTEM } from '../../resume-ai/prompts.ts';

/** The live instructions with some lines replaced. Says so when the live ones have moved on. */
export function changed(live: string, lines: readonly (readonly [from: string, to: string])[]): string {
  return lines.reduce((text, [from, to]) => {
    if (text.split(from).length !== 2) throw new Error(`the draft no longer fits the live instructions: ${from}`);
    return text.replace(from, () => to);
  }, live);
}

export const DRAFTS: Partial<Record<AiFeature, string>> = {
  // From the first real comparison (December 2026): small claims nobody made, mostly to fill a line, and a
  // result added behind a blank.
  resume_rewrite: changed(REWRITE_SYSTEM, [
    ['(tools, methods, scope), and the result or purpose.', '(tools, methods, scope), and the result or purpose when the original gives one.'],
    [
      '- Numbers: never invent one.',
      `- Claim no more than the original says: the person must be able to back up every word in an interview.
  - Keep their share of the work. "Helped plan the farewell" becomes "Supported planning of the farewell", never "Planned" or "Handled". What a team did together stays the team's.
  - Say they started, introduced or decided something only if the original does.
  - "Faster than others" compares people. It does not mean the person became faster or made anything faster.
  - Leave out praise and purposes the original does not give, such as "smooth", "timely", "politely", "accurately" or "to ensure quality". A short exact bullet beats a longer one with a claim in it. To reach 8 words, use how, where or for whom from the original or the role, or a number placeholder.
- Read texting shorthand for its meaning: "gave files 2 sir 4 checking" means "to" and "for", not two and four.
- Numbers: never invent one.`,
    ],
    [
      'Use at most two placeholders in a bullet, and none where the original already gives the number.',
      `Use at most two placeholders in a bullet, and none where the original already gives the number. A placeholder stands for the amount of something the original mentions, never for a result it does not: "Taught yoga in the park" can become "Taught yoga to [number] people in the park", not "improving their fitness by [X]%". It always stands for a number, not for a purpose, a place or a choice of words.`,
    ],
  ]),
};

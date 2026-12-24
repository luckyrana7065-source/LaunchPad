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
  // result added behind a blank. The first draft stopped them, but its lines were flat and repeated the
  // company's name; this second one also asks for precise verbs and useful blanks.
  resume_rewrite: changed(REWRITE_SYSTEM, [
    ['- 8-30 words, one sentence,', '- At least 8 and at most 30 words, one sentence,'],
    ['(tools, methods, scope), and the result or purpose.', '(tools, methods, scope), and the result when the original gives one.'],
    [
      '- Numbers: never invent one.',
      `- Claim no more than the original says: the person must be able to back up every word in an interview.
  - Keep their share of the work. "Helped plan the farewell" becomes "Supported planning of the farewell", never "Planned" or "Handled". What a team did together stays the team's.
  - Say they started, introduced or decided something only if the original does.
  - "Faster than others" compares people. It does not mean the person became faster or made anything faster.
  - Leave out praise the original does not give, such as "smooth", "timely", "politely" or "accurately", and never say what came of the work unless the original does. A purpose is fine only when the task itself makes it obvious: "Checked ID cards at the gate to confirm who could enter".
- Within those facts, make every bullet clearly stronger than the original, not just tidier: choose the most precise verb the facts allow, put an achievement first when there is one, and where a recruiter would ask "how many?" or "how often?" and the original does not say, add a number placeholder. "Took notes in meetings and sent them to everyone" becomes "Recorded the minutes of [number] meetings a month and circulated them to all participants".
- Never fill a bullet with the job title or the company's name. The résumé already shows them above it.
- Read texting shorthand for its meaning: "gave files 2 sir 4 checking" means "to" and "for", not two and four.
- Numbers: never invent one.`,
    ],
    [
      'Use at most two placeholders in a bullet, and none where the original already gives the number.',
      `Use at most two placeholders in a bullet, and none where the original already gives the number. A placeholder stands for the amount of something the original mentions, never for a result it does not: "Taught yoga in the park" can become "Taught yoga to [number] people in the park", not "improving their fitness by [X]%". It always stands for a number, not for a purpose, a place or a choice of words.`,
    ],
  ]),
};

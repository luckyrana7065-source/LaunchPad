// What the person typed after `npm run evals --`. Short names are enough: "rewrite", "haiku".
import type { Effort } from '../../_shared/claude.ts';
import { AI_FEATURES, type AiFeature } from '../../_shared/contracts/ai-api.ts';
import { CLAUDE_MODELS, type ClaudeModel } from '../../_shared/models.ts';
import { DRAFTS } from './drafts.ts';

export type Options = {
  command: 'help' | 'list' | 'run' | 'compare';
  features: AiFeature[];
  /** Under test instead of the model the app uses. */
  model?: ClaudeModel;
  effort?: Effort;
  /** With the new instructions on trial (drafts.ts) instead of the live ones. */
  draft: boolean;
  /** Answers per case. */
  repeat: number;
  only: string[];
  core: boolean;
  fresh: boolean;
  secondLook: boolean;
  verbose: boolean;
  atOnce: number;
};

/** Something typed that can't be understood. The message says what would. */
export class UsageError extends Error {}

const EFFORTS: readonly Effort[] = ['low', 'medium', 'high'];

/** The one name that `typed` means: in full, or a part only one of them has. */
function pick<T extends string>(what: string, typed: string, names: readonly T[]): T {
  const wanted = typed.toLowerCase().replaceAll('-', '_');
  const plain = (n: string) => n.replaceAll('-', '_');
  const found = names.filter((n) => plain(n) === wanted);
  const near = found.length ? found : names.filter((n) => plain(n).includes(wanted));
  if (near.length === 1) return near[0];
  throw new UsageError(near.length ? `"${typed}" could be: ${near.join(', ')}` : `No ${what} called "${typed}". There are: ${names.join(', ')}`);
}

function count(flag: string, typed: string, max: number): number {
  const n = Number(typed);
  if (!Number.isInteger(n) || n < 1 || n > max) throw new UsageError(`${flag} takes a number from 1 to ${max}`);
  return n;
}

export function parseArgs(argv: readonly string[]): Options {
  const o: Options = { command: 'run', features: [], draft: false, repeat: 1, only: [], core: false, fresh: false, secondLook: false, verbose: false, atOnce: 2 };
  const words: string[] = [];
  const rest = [...argv];
  let withModel = false;
  while (rest.length) {
    const arg = rest.shift()!;
    const value = () => {
      const v = rest.shift();
      if (!v || v.startsWith('--')) throw new UsageError(`${arg} needs a value after it`);
      return v;
    };
    if (arg === '--model') o.model = pick('model', value(), CLAUDE_MODELS);
    else if (arg === '--with') {
      o.model = pick('model', value(), CLAUDE_MODELS);
      withModel = true;
    } else if (arg === '--effort') o.effort = pick('effort', value(), EFFORTS);
    else if (arg === '--draft') o.draft = true;
    else if (arg === '--repeat') o.repeat = count(arg, value(), 5);
    else if (arg === '--at-once') o.atOnce = count(arg, value(), 3);
    else if (arg === '--only') o.only.push(...value().split(',').filter(Boolean));
    else if (arg === '--core') o.core = true;
    else if (arg === '--fresh') o.fresh = true;
    else if (arg === '--second-look') o.secondLook = true;
    else if (arg === '--verbose') o.verbose = true;
    else if (arg === '--help' || arg === '-h') return { ...o, command: 'help' };
    else if (arg.startsWith('-')) throw new UsageError(`${arg} is not something this command knows`);
    else words.push(arg);
  }
  if (words[0] === 'help' || (!words.length && !argv.length)) return { ...o, command: 'help' };
  if (words[0] === 'list') return { ...o, command: 'list' };
  if (words[0] === 'compare' || withModel) o.command = 'compare';
  const names = words.filter((w) => w !== 'compare');
  if (!names.length) throw new UsageError('Which feature? For example: npm run evals -- rewrite');
  o.features = names.includes('all') ? [...AI_FEATURES] : [...new Set(names.map((n) => pick('feature', n, AI_FEATURES)))];
  const without = o.draft ? o.features.filter((f) => !DRAFTS[f]) : [];
  if (without.length) throw new UsageError(`No new instructions on trial for ${without.join(', ')}. There are for: ${Object.keys(DRAFTS).join(', ') || 'none'}`);
  if (o.command === 'compare' && !o.model && !o.effort && !o.draft) throw new UsageError('Compare with what? Add --with haiku, --effort low or --draft');
  return o;
}

export const HELP = `Tries the app's AI on made-up people and jobs, on your own Claude plan. No bill, but it uses the
same allowance as the app's AI. The Claude bridge must be running (docs/claude-bridge.md).

  npm run evals -- list                          Every test case, as a page to read. No AI needed.
  npm run evals -- rewrite                       Try one feature with the model the app uses now.
  npm run evals -- compare rewrite --with sonnet Is another model as good? Both answer, a third
                                                 reads both without knowing which is which.
                                                 (Five features run on Haiku first since 26 Dec.)
Features (a part of the name is enough, or "all"):
  ${AI_FEATURES.slice(0, 5).join(', ')},
  ${AI_FEATURES.slice(5).join(', ')}

Add to a command:
  --model haiku     Try another model without comparing.
  --effort low      Let it think less (low, medium, high).
  --draft           Use the new instructions on trial. The app keeps the ones it has.
  --repeat 3        Ask everything three times. Slower, and three times the calls, but surer.
  --second-look     A stronger model reads each answer for what plain rules can't see.
  --only a,b        Only these cases.          --core      Only the few the weekly improver uses.
  --fresh           Ask again, although an answer is saved.
  --verbose         Print every answer.        --at-once 1 Slower and lighter (1 to 3, normally 2).

Answers are saved in eval-results/ as they come in. Stop with Ctrl+C whenever you like: the same
command carries on where it stopped.`;

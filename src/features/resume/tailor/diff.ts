/** One run of words in a before/after comparison. */
export type DiffPart = { text: string; kind: 'same' | 'added' | 'removed' };

/** Above this many words on either side, the comparison is shown as a plain swap. */
const MAX_WORDS = 160;

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);
/** "reports," and "Reports" are the same word for the reader. */
const key = (w: string) => w.toLowerCase().replace(/^[^\p{L}\p{N}₹]+|[^\p{L}\p{N}%+#]+$/gu, '');

/**
 * Word-level difference between two short texts (a bullet or a summary), via the longest
 * common subsequence. Runs of the same kind are merged, so the result reads as a few spans.
 */
export function wordDiff(before: string, after: string): DiffPart[] {
  const a = words(before);
  const b = words(after);
  if (!a.length && !b.length) return [];
  if (a.length > MAX_WORDS || b.length > MAX_WORDS) {
    return [
      ...(a.length ? [{ text: a.join(' '), kind: 'removed' as const }] : []),
      ...(b.length ? [{ text: b.join(' '), kind: 'added' as const }] : []),
    ];
  }
  const ka = a.map(key);
  const kb = b.map(key);
  // lcs[i][j] = length of the LCS of a[i..] and b[j..]
  const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = ka[i] === kb[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const parts: DiffPart[] = [];
  const push = (text: string, kind: DiffPart['kind']) => {
    const last = parts[parts.length - 1];
    if (last?.kind === kind) last.text += ` ${text}`;
    else parts.push({ text, kind });
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && ka[i] === kb[j]) {
      push(b[j], 'same'); // the new spelling of an unchanged word
      i++;
      j++;
    } else if (i < a.length && (j === b.length || lcs[i + 1][j] >= lcs[i][j + 1])) {
      push(a[i++], 'removed'); // on a tie the old word comes first, so it reads "old → new"
    } else {
      push(b[j++], 'added');
    }
  }
  return parts;
}

// A small unified line diff (longest common subsequence), for showing a prompt change in the
// pull request body. Prompts are a few hundred lines at most, so the quadratic table is fine.

type Op = { kind: ' ' | '-' | '+'; line: string };

function lineOps(a: string[], b: string[]): Op[] {
  const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      ops.push({ kind: ' ', line: a[i++] });
      j++;
    } else if (i < a.length && (j === b.length || lcs[i + 1][j] >= lcs[i][j + 1])) {
      ops.push({ kind: '-', line: a[i++] });
    } else {
      ops.push({ kind: '+', line: b[j++] });
    }
  }
  return ops;
}

/** Unified diff of two texts, with `context` unchanged lines around each change. Empty if equal. */
export function unifiedDiff(before: string, after: string, names: { from: string; to: string }, context = 3): string {
  const ops = lineOps(before.split('\n'), after.split('\n'));
  const changed = ops.map((op, k) => (op.kind === ' ' ? -1 : k)).filter((k) => k >= 0);
  if (!changed.length) return '';

  // Group changes whose context overlaps into hunks of op indices [start, end).
  const hunks: [number, number][] = [];
  for (const k of changed) {
    const start = Math.max(0, k - context);
    const end = Math.min(ops.length, k + context + 1);
    const last = hunks[hunks.length - 1];
    if (last && start <= last[1]) last[1] = end;
    else hunks.push([start, end]);
  }

  const out = [`--- ${names.from}`, `+++ ${names.to}`];
  for (const [start, end] of hunks) {
    // Line numbers (1-based) of the hunk's first line in each text.
    const before0 = ops.slice(0, start).filter((op) => op.kind !== '+').length;
    const after0 = ops.slice(0, start).filter((op) => op.kind !== '-').length;
    const body = ops.slice(start, end);
    const oldLen = body.filter((op) => op.kind !== '+').length;
    const newLen = body.filter((op) => op.kind !== '-').length;
    out.push(`@@ -${before0 + (oldLen ? 1 : 0)},${oldLen} +${after0 + (newLen ? 1 : 0)},${newLen} @@`);
    for (const op of body) out.push(`${op.kind}${op.line}`);
  }
  return out.join('\n');
}

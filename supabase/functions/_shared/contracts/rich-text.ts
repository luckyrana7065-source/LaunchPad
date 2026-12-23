/**
 * A very small text format for lessons and UI strings, so key words can stand out on a phone.
 *
 *   **bold**        a key term or number
 *   ==highlight==   the one idea to remember (used sparingly)
 *   `code`          a formula, function name, code or keyboard key
 *   - item          a bullet list (also "• item")
 *   1. item         a numbered list of steps
 *   ``` … ```       lines of code or a formula, on their own
 *
 * Markers only count when they touch the text inside them ("x == 5" is not a highlight). Anything
 * else is shown as written, and a stray "**" (a clipped string) is dropped. No links, no HTML.
 */
export type InlineStyle = 'bold' | 'mark' | 'code';
export type Span = { text: string; style?: InlineStyle };
export type Block =
  | { kind: 'paragraph'; lines: Span[][] }
  | { kind: 'bullets'; items: Span[][] }
  | { kind: 'steps'; items: Span[][]; start: number }
  | { kind: 'code'; text: string };

const INLINE = /\*\*([^\s*](?:[^*\n]*[^\s*])?)\*\*|==([^\s=](?:[^=\n]*[^\s=])?)==|`([^`\n]+)`/g;
const BULLET = /^\s*[-•*]\s+(.*)$/;
const STEP = /^\s*(\d{1,2})[.)]\s+(.*)$/;
const FENCE = /^\s*```/;

export function parseInline(text: string): Span[] {
  const spans: Span[] = [];
  const plain = (s: string) => {
    const t = s.replace(/\*\*/g, '');
    if (t) spans.push({ text: t });
  };
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    plain(text.slice(last, m.index));
    if (m[1] !== undefined) spans.push({ text: m[1], style: 'bold' });
    else if (m[2] !== undefined) spans.push({ text: m[2], style: 'mark' });
    else spans.push({ text: m[3], style: 'code' });
    last = m.index + m[0].length;
  }
  plain(text.slice(last));
  return spans;
}

export function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let current: Block | null = null;
  let code: string[] | null = null;
  const close = () => {
    if (current) blocks.push(current);
    current = null;
  };
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (FENCE.test(line)) {
      if (code) {
        blocks.push({ kind: 'code', text: code.join('\n') });
        code = null;
      } else {
        close();
        code = [];
      }
      continue;
    }
    if (code) {
      code.push(line);
      continue;
    }
    const bullet = BULLET.exec(line);
    const step = bullet ? null : STEP.exec(line);
    if (!line.trim()) close();
    else if (bullet) {
      if (current?.kind !== 'bullets') {
        close();
        current = { kind: 'bullets', items: [] };
      }
      current.items.push(parseInline(bullet[1]));
    } else if (step) {
      if (current?.kind !== 'steps') {
        close();
        current = { kind: 'steps', items: [], start: Number(step[1]) };
      }
      current.items.push(parseInline(step[2]));
    } else {
      if (current?.kind !== 'paragraph') {
        close();
        current = { kind: 'paragraph', lines: [] };
      }
      current.lines.push(parseInline(line.trim()));
    }
  }
  if (code) blocks.push({ kind: 'code', text: code.join('\n') });
  close();
  return blocks;
}

/** The text without its markers, for screen-reader labels and anywhere formatting can't show. */
export function plainText(text: string): string {
  return text
    .split('\n')
    .filter((l) => !FENCE.test(l))
    .map((l) => {
      const step = STEP.exec(l);
      const bullet = BULLET.exec(l);
      const body = step ? `${step[1]}. ${step[2]}` : bullet ? bullet[1] : l;
      return parseInline(body)
        .map((s) => s.text)
        .join('');
    })
    .join('\n');
}

/** How much formatting a text uses, for the lesson evals. */
export function formatStats(text: string): {
  bold: number;
  /** Bold labels that open a list item ("- **Reader:** …"): structure, not emphasis. */
  labels: number;
  /** Words in the longest bold run: a whole sentence in bold is shouting. */
  longestBold: number;
  marks: number;
  code: number;
  words: number;
  strayMarkers: boolean;
  headings: boolean;
  links: boolean;
} {
  const spans = text.split('\n').flatMap((l) => parseInline(l));
  const count = (s: InlineStyle) => spans.filter((x) => x.style === s).length;
  const outsideCode = text.replace(/`[^`\n]+`/g, '');
  return {
    bold: count('bold'),
    labels: parseBlocks(text)
      .flatMap((b) => (b.kind === 'bullets' || b.kind === 'steps' ? b.items : []))
      .filter((item) => item[0]?.style === 'bold').length,
    longestBold: Math.max(0, ...spans.filter((x) => x.style === 'bold').map((x) => x.text.split(/\s+/).length)),
    words: plainText(text).split(/\s+/).filter(Boolean).length,
    marks: count('mark'),
    code: count('code') + (text.match(/^\s*```/gm)?.length ?? 0) / 2,
    // Markers that did not pair up, e.g. "**term" or "==idea".
    strayMarkers: /\*\*/.test(outsideCode.replace(/\*\*([^\s*](?:[^*\n]*[^\s*])?)\*\*/g, '')),
    headings: /^\s*#{1,6}\s/m.test(text),
    links: /https?:\/\/|\]\(/.test(text),
  };
}

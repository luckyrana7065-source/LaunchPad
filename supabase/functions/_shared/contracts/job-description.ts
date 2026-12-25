// A job post's plain text, read into blocks a screen can lay out: headings, short paragraphs,
// bullet and numbered lists, "Location: Pune" facts, and notes. The same rules on the app's job
// page and on the website's, so a post reads the same in both. Pure, no I/O.
//
// Emphasis, kept to what helps someone scan a post:
//   bold       headings, the label of a fact ("Experience:"), and the figures people look for
//              first (years of experience, pay), plus anything the employer wrapped in **…**
//   italic     notes and small print ("Note: …", "(Immediate joiners preferred)"), and _…_ / *…*
//   underline  links only (web pages and email addresses), so underlined text always means a link
import { headingOf, unwrap } from './job-text.ts';

export type DescStyle = 'bold' | 'italic' | 'link';
export type DescSpan = { text: string; style?: DescStyle; href?: string };
export type DescFact = { label: string; value: DescSpan[] };
export type DescBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'paragraph'; lines: DescSpan[][] }
  | { kind: 'note'; spans: DescSpan[] }
  | { kind: 'bullets'; items: DescSpan[][] }
  | { kind: 'steps'; items: DescSpan[][]; start: number }
  | { kind: 'facts'; items: DescFact[] };

const BULLET = /^(?:[•·▪●◦○✓✔➤►▸]|[-–—*+](?=\s))\s*(.+)$/u;
const STEP = /^(\d{1,2})[.)]\s+(.+)$/;
const MD_HEADING = /^#{1,4}\s+(.+)$/;
const WRAPPED_BOLD = /^\*\*([^*]+)\*\*:?$/;
const NOTE = /^(?:\*(?=[^\s*])|\((?=.*\)$)|(?:please\s+)?note\b|n\.?b\.?\b|disclaimer\b)/i;
/** "Location: Pune". The label is a few words, not a sentence and not a link. */
const FACT = /^([\p{L}][\p{L}\p{N} &/().'-]{1,32}?)\s*:\s+(.+)$/u;
const FACT_MAX_LABEL_WORDS = 4;
const HEADING_MAX_WORDS = 8;
/** A heading known by its words ("Key responsibilities") is short; a longer line is a sentence. */
const NAMED_HEADING_MAX_WORDS = 6;
/** "Important Notice" before a long paragraph: a few capitalised words introducing it. */
const TITLE_MAX_WORDS = 4;
const LONG_LINE = 60;
const HEADING_MAX_CHARS = 60;
/** A short line with no sentence punctuation that starts a list is that list's heading. */
const LEAD_MAX_WORDS = 5;

// Inline: **bold**, __bold__, *italic*, _italic_, links, emails. Markers must touch their text.
const INLINE =
  /\*\*([^\s*](?:[^*\n]*[^\s*])?)\*\*|__([^\s_](?:[^_\n]*[^\s_])?)__|(?<![\p{L}\p{N}*])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?![\p{L}\p{N}*])|(?<![\p{L}\p{N}_])_([^\s_](?:[^_\n]*[^\s_])?)_(?![\p{L}\p{N}_])|((?:https?:\/\/|www\.)[^\s<>()]+[^\s<>().,;:!?'"])|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/gu;

// The figures people scan a post for. "2-4 years", "3+ yrs", "₹6–9 LPA", "INR 25,000/month", "6-9 LPA".
const MONEY_UNIT = String.raw`(?:\s?(?:k|l|lakhs?|lacs?|lpa|cr|crores?)\b)?`;
const CURRENCY = String.raw`(?:₹|\brs\.?\s?|\binr\s?)`;
const MONEY_ONE = String.raw`${CURRENCY}\s?\d[\d,.]*${MONEY_UNIT}`;
const PER = String.raw`(?:\s?(?:\/|per\s)\s?(?:month|annum|year|yr|mo)\b)?`;
const FIGURES = new RegExp(
  [
    String.raw`${MONEY_ONE}(?:\s?(?:-|–|to)\s?(?:${CURRENCY}\s?)?\d[\d,.]*${MONEY_UNIT})?${PER}`,
    String.raw`\b\d[\d.,]*(?:\s?(?:-|–|to)\s?\d[\d.,]*)?\s?(?:lpa|lakhs? per annum)\b`,
    String.raw`\b\d{1,2}(?:\.\d)?\+?(?:\s?(?:-|–|to)\s?\d{1,2}(?:\.\d)?\+?)?\s?(?:years?|yrs?)(?:\(s\)|\b)`,
  ].join('|'),
  'gi',
);

/** Plain text with the figures in it made bold. */
function withFigures(text: string): DescSpan[] {
  const out: DescSpan[] = [];
  let last = 0;
  for (const m of text.matchAll(FIGURES)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[0], style: 'bold' });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** One line of text as styled pieces. Stray markers (a clipped "**") are dropped. */
export function descInline(text: string): DescSpan[] {
  const spans: DescSpan[] = [];
  const plain = (s: string) => {
    const t = s.replace(/\*\*|__/g, '');
    if (t) spans.push(...withFigures(t));
  };
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    plain(text.slice(last, m.index));
    const [, b1, b2, i1, i2, url, email] = m;
    if (b1 ?? b2) spans.push({ text: (b1 ?? b2)!, style: 'bold' });
    else if (i1 ?? i2) spans.push({ text: (i1 ?? i2)!, style: 'italic' });
    else if (url) spans.push({ text: url, style: 'link', href: url.startsWith('www.') ? `https://${url}` : url });
    else if (email) spans.push({ text: email, style: 'link', href: `mailto:${email}` });
    last = m.index + m[0].length;
  }
  plain(text.slice(last));
  return spans;
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const hasSentencePunctuation = (s: string) => /[.,;!?]/.test(s);
const isAllCaps = (s: string) => /\p{Lu}{2}/u.test(s) && s === s.toUpperCase();
/** A heading written in capitals ("KEY SKILLS"), not a lone acronym ("SQL"). */
const SHOUT_MIN_LETTERS = 5;
const shouted = (s: string) => isAllCaps(s) && (words(s) > 1 || s.replace(/\P{L}/gu, '').length >= SHOUT_MIN_LETTERS);

/** The heading's text when a line is one, else null. `next` is the following non-empty line. */
function headingText(line: string, next: string | undefined): string | null {
  const md = MD_HEADING.exec(line) ?? WRAPPED_BOLD.exec(line);
  if (md) return md[1]!.replace(/\*\*/g, '').replace(/:$/, '').trim();
  const bare = line.replace(/\s*[:\-–]\s*$/, '').trim();
  if (!bare || bare.length > HEADING_MAX_CHARS || words(bare) > HEADING_MAX_WORDS || hasSentencePunctuation(bare)) return null;
  // "Location: Pune" is a fact, and a link or an email address is never a heading.
  if (bare.includes(': ') || /^https?:|@/.test(bare)) return null;
  if (line.trimEnd().endsWith(':') || shouted(bare) || (words(bare) <= NAMED_HEADING_MAX_WORDS && headingOf(bare))) return bare;
  const startsList = next !== undefined && (BULLET.test(next) || STEP.test(next));
  if (startsList && words(bare) <= LEAD_MAX_WORDS && /^\p{Lu}/u.test(bare)) return bare;
  const titled = words(bare) >= 2 && words(bare) <= TITLE_MAX_WORDS && bare.split(/\s+/).every((w) => /^[\p{Lu}&]/u.test(w));
  if (titled && next !== undefined && next.length >= LONG_LINE && !BULLET.test(next)) return bare;
  return null;
}

/** What job boards write when they have no value: "unavailable", "NA", "Not disclosed". */
const PLACEHOLDER = /^(?:unavailable|n\/?a|nil|none|-+|not (?:disclosed|specified|available))$/i;

/** A value without its placeholder parts ("Bengaluru, unavailable, India"), or '' when nothing is left. */
function cleanValue(value: string): string {
  const parts = value.split(/,\s*/).filter((p) => !PLACEHOLDER.test(p.trim()));
  const kept = parts.join(', ').replace(/^[-–—•]\s+/, '').trim();
  return kept.split(/\s+/).every((w) => PLACEHOLDER.test(w) || /^per$/i.test(w)) ? '' : kept;
}

/**
 * A "Label: value" fact, null when the line isn't one, or 'empty' when its value is only a
 * placeholder ("Salary: unavailable"), which is better left out. A label that names a section
 * ("Skills: SQL") still reads as a fact.
 */
function factOf(line: string): DescFact | 'empty' | null {
  const m = FACT.exec(line);
  if (!m || /^https?$/i.test(m[1]!) || words(m[1]!) > FACT_MAX_LABEL_WORDS || NOTE.test(line)) return null;
  const value = cleanValue(m[2]!);
  return value ? { label: m[1]!.trim(), value: descInline(value) } : 'empty';
}

/** A list item; one that opens with a short label ("Must have skills: SQL") shows the label in bold. */
function itemOf(text: string): DescSpan[] {
  const m = FACT.exec(text);
  if (!m || words(m[1]!) > FACT_MAX_LABEL_WORDS || /^https?$/i.test(m[1]!)) return descInline(text);
  return [{ text: `${m[1]!.trim()}: `, style: 'bold' }, ...descInline(m[2]!.trim())];
}

/** Title case, for a heading the employer wrote in capitals: "KEY SKILLS" → "Key skills". */
function calm(heading: string): string {
  return shouted(heading) ? heading.charAt(0) + heading.slice(1).toLowerCase() : heading;
}

/** Lines straight under a heading, one after another, that read as a list without bullets. */
const LIST_MIN_LINES = 2;
const LIST_ITEM_MAX_CHARS = 300;
const itemLike = (line: DescSpan[]) => {
  const text = line.map((s) => s.text).join('');
  return text.length <= LIST_ITEM_MAX_CHARS && /^[\p{Lu}\p{N}]/u.test(text);
};

/** The same words, whatever the case and punctuation: "Data Analyst (Pune)" ~ "data analyst pune". */
const same = (a: string, b: string) => {
  const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return key(a) === key(b);
};

/**
 * A job post's text as blocks. Blank lines and headings end a paragraph; empty input gives none.
 * Lines one after another under a heading ("Responsibilities", then a line per duty) are a list,
 * as the employer meant them. Pass the job's title to drop a first line that only repeats it.
 */
export function describeJob(text: string | null | undefined, title?: string | null): DescBlock[] {
  const lines = unwrap((text ?? '').replace(/\r\n?/g, '\n'));
  // A post that opens by repeating its title: the page shows the title already.
  const firstLine = lines.findIndex(Boolean);
  if (title && firstLine >= 0 && same(lines[firstLine]!, title)) lines.splice(firstLine, 1);
  const blocks: DescBlock[] = [];
  const top = () => blocks.at(-1);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!line) {
      // A blank line ends a paragraph; lists and facts carry on across one.
      if (top()?.kind === 'paragraph') blocks.push({ kind: 'paragraph', lines: [] });
      continue;
    }
    const next = lines.slice(i + 1).find(Boolean);
    const heading = BULLET.test(line) || STEP.test(line) ? null : headingText(line, next);
    if (heading) {
      blocks.push({ kind: 'heading', text: calm(heading) });
      continue;
    }
    const bullet = BULLET.exec(line);
    if (bullet) {
      const last = top();
      if (last?.kind === 'bullets') last.items.push(itemOf(bullet[1]!));
      else blocks.push({ kind: 'bullets', items: [itemOf(bullet[1]!)] });
      continue;
    }
    const step = STEP.exec(line);
    if (step) {
      const last = top();
      if (last?.kind === 'steps') last.items.push(itemOf(step[2]!));
      else blocks.push({ kind: 'steps', items: [itemOf(step[2]!)], start: Number(step[1]) });
      continue;
    }
    if (NOTE.test(line)) {
      blocks.push({ kind: 'note', spans: descInline(line.replace(/^\*+\s*/, '')) });
      continue;
    }
    const fact = factOf(line);
    if (fact === 'empty') continue;
    if (fact) {
      const last = top();
      if (last?.kind === 'facts') last.items.push(fact);
      else blocks.push({ kind: 'facts', items: [fact] });
      continue;
    }
    const last = top();
    if (last?.kind === 'paragraph') last.lines.push(descInline(line));
    else blocks.push({ kind: 'paragraph', lines: [descInline(line)] });
  }
  const kept = blocks
    .filter((b) => b.kind !== 'paragraph' || b.lines.length > 0)
    .map((b, i, all): DescBlock => {
      const after = all[i - 1]?.kind === 'heading';
      return b.kind === 'paragraph' && after && b.lines.length >= LIST_MIN_LINES && b.lines.every(itemLike) ? { kind: 'bullets', items: b.lines } : b;
    });
  return kept;
}

/** About how many lines a block takes on a phone, for showing only the start of a long post. */
const CHARS_PER_LINE = 40;
const spanLength = (spans: DescSpan[]) => spans.reduce((n, s) => n + s.text.length, 0);
const linesFor = (spans: DescSpan[]) => Math.max(1, Math.ceil(spanLength(spans) / CHARS_PER_LINE));

export function blockLines(block: DescBlock): number {
  switch (block.kind) {
    case 'heading':
      return 1;
    case 'paragraph':
      return block.lines.reduce((n, l) => n + linesFor(l), 0);
    case 'note':
      return linesFor(block.spans);
    case 'bullets':
    case 'steps':
      return block.items.reduce((n, item) => n + linesFor(item), 0);
    case 'facts':
      return block.items.reduce((n, f) => n + linesFor([{ text: `${f.label}: ` }, ...f.value]), 0);
  }
}

/**
 * The first blocks of a post, up to about `maxLines` lines, and whether anything was left out. A
 * list is cut between items, never mid-item; a heading is never left at the end on its own.
 */
export function descPreview(blocks: DescBlock[], maxLines: number): { blocks: DescBlock[]; more: boolean } {
  const total = blocks.reduce((n, b) => n + blockLines(b), 0);
  if (total <= maxLines) return { blocks, more: false };
  const out: DescBlock[] = [];
  let used = 0;
  for (const block of blocks) {
    const size = blockLines(block);
    if (used + size <= maxLines) {
      out.push(block);
      used += size;
      continue;
    }
    if (block.kind === 'bullets' || block.kind === 'steps') {
      const items: DescSpan[][] = [];
      for (const item of block.items) {
        if (used + linesFor(item) > maxLines) break;
        items.push(item);
        used += linesFor(item);
      }
      if (items.length) out.push({ ...block, items });
    } else if (block.kind === 'paragraph') {
      const lines: DescSpan[][] = [];
      for (const l of block.lines) {
        if (used + linesFor(l) > maxLines) break;
        lines.push(l);
        used += linesFor(l);
      }
      if (lines.length) out.push({ ...block, lines });
    }
    break;
  }
  while (out.at(-1)?.kind === 'heading') out.pop();
  return { blocks: out.length ? out : blocks.slice(0, 1), more: true };
}

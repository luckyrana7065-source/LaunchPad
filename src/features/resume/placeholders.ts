import type { ResumeContent } from '@contracts/resume.ts';

/**
 * The AI writes "[number]" or "[X%]" where a real fact is needed rather than
 * inventing one. These helpers find those gaps so the UI can highlight them.
 */
const PLACEHOLDER = /\[[^\][\n]{1,40}\]/g;

export type TextSegment = { text: string; placeholder: boolean };

export function findPlaceholders(text: string): string[] {
  return text.match(PLACEHOLDER) ?? [];
}

/** Each placeholder with where it sits in the text (`end` is exclusive), in order. */
export function placeholderRanges(text: string): { placeholder: string; start: number; end: number }[] {
  return [...text.matchAll(PLACEHOLDER)].map((m) => ({ placeholder: m[0], start: m.index ?? 0, end: (m.index ?? 0) + m[0].length }));
}

export function hasPlaceholders(text: string): boolean {
  return findPlaceholders(text).length > 0;
}

/** Splits text into plain and placeholder runs, in order. */
export function splitPlaceholders(text: string): TextSegment[] {
  const out: TextSegment[] = [];
  let last = 0;
  for (const m of text.matchAll(PLACEHOLDER)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ text: text.slice(last, at), placeholder: false });
    out.push({ text: m[0], placeholder: true });
    last = at + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), placeholder: false });
  return out;
}

/** How many placeholders are left anywhere in the résumé (bullets, summary, achievements). */
export function countPlaceholders(c: ResumeContent): number {
  const texts = [
    c.summary,
    ...c.experience.flatMap((e) => e.bullets),
    ...c.projects.flatMap((p) => p.bullets),
    ...c.achievements,
  ];
  return texts.reduce((n, t) => n + findPlaceholders(t).length, 0);
}

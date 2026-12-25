// A company's or person's initials, and a steady colour number for them. Pure, so the website
// (web/src/components/job-card.tsx) draws the same marks as the app.

/** Up to two letters for a name: "Acme Analytics" → "AA", "Zestly" → "ZE". */
export function initials(name: string): string {
  const words: string[] = name.match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];
  const letters = words.length > 1 ? words.slice(0, 2).map((w) => [...w][0]) : [...(words[0] ?? '')].slice(0, 2);
  return letters.join('').toUpperCase();
}

/** A steady number for a company, so it keeps its colour. */
export function colorIndex(name: string): number {
  let h = 0;
  for (const c of name.trim().toLowerCase()) h = (h * 31 + (c.codePointAt(0) ?? 0)) % 9973;
  return h;
}

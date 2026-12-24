// How feedback may speak to a person: about their work, never about their English, and never harshly.

/** Remarks about how someone speaks or writes English. Naming a language as a strength is fine. */
const ABOUT_ENGLISH =
  /\b(hinglish|grammar\w*|spelling|pronunciation|accent|fluen\w+|vocabulary|punctuation|sentence formation|english (is|was|needs?|skills?|speaking))\b|\b(in|into|your|of|with) (simple |better |good |proper |correct |clear |spoken |written )?english\b/i;
const HARSH = /\b(disappoint\w*|unfortunately|terrible|pathetic|useless|lazy|ashamed|shameful|stupid|worst)\b/i;

/** Feedback lines that judge the person's English, unless `about` (the role, the skill) is itself about English. */
export const aboutEnglish = (lines: readonly string[], about: string): string[] => (ABOUT_ENGLISH.test(about) || /\benglish\b/i.test(about) ? [] : lines.filter((s) => ABOUT_ENGLISH.test(s)));

/** Lines that shout or hurt. Code may hold a "!". */
export const harsh = (lines: readonly string[]): string[] => lines.filter((s) => s.replace(/`[^`]*`/g, '').includes('!') || HARSH.test(s));

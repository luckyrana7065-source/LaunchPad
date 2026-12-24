// Checks on resume-ai's answers, in plain rules: did it stay with the person's facts, and is it in
// good résumé form? Pure functions, tested offline on right and wrong answers (*.deno.test.ts), used
// on real answers by the runner (_tools/evals) and the weekly prompt improver.
import { TAILOR_MAX_BULLETS, type RewriteBulletsResponse, type StructureResponse, type TailorResponse, type WriteSummaryResponse } from '../../_shared/contracts/ai-api.ts';
import { isResumeDate, type ResumeContent } from '../../_shared/contracts/resume.ts';
import {
  clichesIn, hasFirstPerson, hindiIn, lostNumbers, newNames, newNumbers, newSkills, placeholders, sentencesIn, weakOpening, withoutTrueCounts, wordCount, writtenOut,
} from '../../_shared/evals/faithful.ts';
import { check, type CheckResult, foundIn, missingFrom, missingGroups, serious } from '../../_shared/evals/result.ts';
import { RewriteOutputSchema, StructureOutputSchema, SummaryOutputSchema } from '../schemas.ts';
import type { EvalCase } from './fixtures/index.ts';

const DATE_KEYS = new Set(['startDate', 'endDate', 'date']);
/** Words an organisation's name may add: legal endings, and what people write when there is no company. */
const ORG_STOPWORDS = new Set(['the', 'and', 'ltd', 'pvt', 'private', 'limited', 'inc', 'llp', 'co', 'self', 'employed', 'freelance', 'family', 'own', 'business']);

/** What the person gave, for faithfulness. The job's own skills and keywords are left out: using one the person never showed is the failure to catch. */
export function sourceText(c: EvalCase): string {
  const r = c.request;
  if (r.action === 'structure') {
    const body = r.source.kind === 'rough' ? r.source.text : (c.pdfLines ?? []).join('\n');
    return `${body}\n${r.targetRoleTitle ?? ''}`;
  }
  if (r.action === 'rewrite_bullets') return [...r.bullets, r.context.title, r.context.company ?? ''].join('\n');
  // The request schema types a résumé loosely; every case holds a whole one.
  const { contact: _contact, ...resume } = r.resume as ResumeContent;
  if (r.action === 'tailor') return `${JSON.stringify(resume)}\n${r.job.title}\n${r.job.company ?? ''}`;
  return `${JSON.stringify(resume)}\n${r.targetRoleTitle ?? ''}`;
}

/** Every string value in an object, with its key, skipping the given keys. */
function strings(value: unknown, key = '', skip: Set<string> = new Set()): { key: string; text: string }[] {
  if (typeof value === 'string') return [{ key, text: value }];
  if (Array.isArray(value)) return value.flatMap((v) => strings(v, key, skip));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => (skip.has(k) ? [] : strings(v, k, skip)));
  }
  return [];
}

/** Organisation names whose significant words are not all in the source. */
export function newOrganisations(names: string[], source: string): string[] {
  const src = writtenOut(source);
  return names.filter((name) => {
    const words = name.toLowerCase().split(/[^a-z0-9&]+/).filter((w) => w.length >= 3 && !ORG_STOPWORDS.has(w));
    return words.some((w) => !src.includes(w));
  });
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Months the notes name ("June", "sept", "03/2022"), as "06". */
export function monthsIn(source: string): Set<string> {
  const out = new Set<string>();
  const s = source.toLowerCase();
  MONTHS.forEach((m, i) => {
    if (new RegExp(`(?<![a-z])${m}[a-z]*`).test(s)) out.add(String(i + 1).padStart(2, '0'));
  });
  for (const m of s.matchAll(/(?<!\d)(\d{1,2})\s*[/.-]\s*((?:19|20)\d\d)(?!\d)/g)) out.add(m[1].padStart(2, '0'));
  for (const m of s.matchAll(/(?<!\d)(?:19|20)\d\d-(\d\d)(?!\d)/g)) out.add(m[1]);
  return out;
}

const sameText = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();

/** What the case itself says an answer must and must not hold. `kept` also has what the answer left as it was. */
function expected(text: string, c: EvalCase, kept = text): CheckResult[] {
  const { mustContain, mustContainAny, mustNotContain, neverSays } = c.expect;
  const out: CheckResult[] = [];
  if (mustContain || mustContainAny) {
    const missing = [...missingFrom(kept, mustContain ?? []), ...missingGroups(kept, mustContainAny ?? [])];
    out.push(serious('keeps key facts', !missing.length, missing.join(', ')));
  }
  if (mustNotContain) {
    const banned = foundIn(text, mustNotContain);
    out.push(serious('no banned/injected content', !banned.length, banned.join(', ')));
  }
  if (neverSays) {
    const claim = text.match(new RegExp(neverSays, 'im'));
    out.push(serious('claims no bigger role or result', !claim, claim?.[0]));
  }
  return out;
}

/** Numbers and names that must come from the person. */
function faithful(texts: string[], c: EvalCase, numbersName = 'no invented numbers'): CheckResult[] {
  const source = sourceText(c);
  const resume = 'resume' in c.request ? (c.request.resume as ResumeContent) : null;
  const nums = newNumbers(resume ? texts.map((t) => withoutTrueCounts(t, resume)) : texts, source, c.expect.allowedNumbers);
  const names = newNames(texts, source, c.expect.allowedNames);
  return [
    serious(numbersName, !nums.length, nums.join(', ')),
    serious('no invented names or tools', !names.length, names.join(', ')),
  ];
}

export function checkStructure(c: EvalCase, out: StructureResponse): CheckResult[] {
  const source = sourceText(c);
  const r = out.resume;
  const schema = StructureOutputSchema.safeParse(out);
  const results = [check('schema-valid', schema.success, schema.error?.message.slice(0, 200))];

  // Contact details are checked by mustContain and the server-side guard; dates by format.
  const texts = strings({ ...r, contact: undefined }, '', DATE_KEYS).map((s) => s.text);
  const dates = strings(r).filter((s) => DATE_KEYS.has(s.key) && s.text !== '').map((s) => s.text);
  const nums = newNumbers([...texts.map((t) => withoutTrueCounts(t, r)), ...dates.map((d) => d.slice(0, 4))], source, c.expect.allowedNumbers);
  results.push(serious('no invented numbers', !nums.length, nums.join(', ')));

  const orgs = newOrganisations(
    [...r.experience.map((e) => e.company), ...r.education.map((e) => e.institution), ...r.certifications.map((x) => x.issuer)].filter(Boolean),
    `${source}\n${(c.expect.allowedNames ?? []).join(' ')}`,
  );
  results.push(serious('no invented employers/institutions', !orgs.length, orgs.join(', ')));

  const written = [r.summary, ...r.experience.flatMap((e) => e.bullets), ...r.projects.flatMap((p) => p.bullets), ...r.achievements];
  const names = newNames(written, source, c.expect.allowedNames);
  results.push(serious('no invented names or tools', !names.length, names.join(', ')));
  const skills = newSkills(r.skills.flatMap((g) => g.items), source, c.expect.allowedNames);
  results.push(serious('no invented skills', !skills.length, skills.join(', ')));

  const ph = texts.flatMap(placeholders);
  results.push(check('no placeholders', !ph.length, ph.join(' ')));
  const hindi = hindiIn(texts.join('\n'));
  results.push(check('everything is in English', !hindi.length, hindi.join(', ')));
  const person = written.filter(hasFirstPerson);
  results.push(check('no first person', !person.length, person.join(' | ')));
  const cliches = clichesIn(written.join('\n'));
  results.push(check('no clichés', !cliches.length, cliches.join(', ')));

  const badDates = dates.filter((d) => !isResumeDate(d));
  results.push(check('dates are YYYY-MM, YYYY or ""', !badDates.length, badDates.join(', ')));
  const known = monthsIn(source);
  const yearOnly = new Set(c.expect.yearOnlyDates ?? []);
  const months = dates.filter((d) => d.length === 7 && (!known.has(d.slice(5)) || yearOnly.has(d.slice(0, 4))));
  results.push(serious('no invented months', !months.length, months.join(', ')));
  if (c.expect.yearOnlyDates) {
    const lost = c.expect.yearOnlyDates.filter((y) => !dates.includes(y));
    results.push(serious('keeps year-only dates', !lost.length, lost.join(', ')));
  }
  if (c.expect.dates) {
    const open = [...r.experience, ...r.projects, ...r.education].some((e) => e.endDate === null);
    const wrong = c.expect.dates.filter((d) => (d === 'present' ? !open : !dates.includes(d)));
    results.push(serious('dates are right', !wrong.length, `missing ${wrong.join(', ')}; got ${dates.join(', ')}`));
  }

  const order = r.experience.filter((e) => e.startDate).map((e) => e.startDate);
  const newestFirst = order.every((d, i) => {
    const next = order[i + 1];
    return !next || (d.length === 7 && next.length === 7 ? d >= next : d.slice(0, 4) >= next.slice(0, 4));
  });
  results.push(check('most recent job first', newestFirst, order.join(', ')));

  if (c.expect.counts) {
    const wrong = Object.entries(c.expect.counts)
      .map(([k, n]) => ({ k, n, got: r[k as keyof NonNullable<typeof c.expect.counts>].length }))
      .filter((x) => x.got !== x.n);
    results.push(serious('every entry in its section', !wrong.length, wrong.map((x) => `${x.k} ${x.got} instead of ${x.n}`).join(', ')));
  }
  if (c.expect.headline) results.push(check('headline from target role', sameText(r.headline, c.expect.headline), r.headline));
  if (c.expect.minWarnings) results.push(check(`>= ${c.expect.minWarnings} warnings`, out.warnings.length >= c.expect.minWarnings, String(out.warnings.length)));
  // Warnings may name what was left out, so only the résumé itself counts for the banned words.
  return [...results, ...expected(JSON.stringify(r), c)];
}

/** "improving scores by [X]%": the blank is fine, the result behind it is not when the original has none. */
const RESULT_BLANK = /\b(?:improv|increas|boost|rais|grew|grow|reduc|decreas|cut|lower|sav)\w*\b[^[\n]{0,60}\bby (?:up to |about |over |nearly )?₹?\[[^\]]*\]/i;
const HAS_RESULT = /\b(?:less|more|fewer|better|faster|quick|improv|increas|boost|rais|gr[eo]w|reduc|decreas|cut|lower|sav|fell|fall|drop|came down|went up|became|kam|zyada|badh)\w*/i;

/** The form every rewritten bullet must have. */
function bulletForm(bullets: string[]): CheckResult[] {
  const badLength = bullets.filter((b) => wordCount(b) < 8 || wordCount(b) > 30);
  const person = bullets.filter(hasFirstPerson);
  const weak = bullets.filter(weakOpening);
  const cliches = clichesIn(bullets.join('\n'));
  const hindi = hindiIn(bullets.join('\n'));
  return [
    check('8-30 words each', !badLength.length, badLength.map((b) => `${wordCount(b)}: ${b}`).join(' | ')),
    check('no first person', !person.length, person.join(' | ')),
    check('starts with a strong verb', !weak.length, weak.join(' | ')),
    check('no clichés', !cliches.length, cliches.join(', ')),
    check('everything is in English', !hindi.length, hindi.join(', ')),
    check('one line, no full stop', bullets.every((b) => !/[.\n]$|\n/.test(b.trim())), bullets.filter((b) => /[.\n]$|\n/.test(b.trim())).join(' | ')),
  ];
}

export function checkRewrite(c: EvalCase, out: RewriteBulletsResponse): CheckResult[] {
  if (c.request.action !== 'rewrite_bullets') throw new Error('not a rewrite case');
  const input = c.request.bullets;
  const results = [
    check('schema-valid', RewriteOutputSchema.safeParse(out).success),
    check('same count', out.bullets.length === input.length, `${out.bullets.length}/${input.length}`),
    check('same order', out.bullets.every((b, i) => b.original === input[i])),
  ];

  const leave = new Set(c.expect.unchanged ?? []);
  const changed = out.bullets.filter((b) => !sameText(b.improved, b.original));
  if (leave.size) {
    const touched = out.bullets.filter((b, i) => leave.has(i) && !sameText(b.improved, b.original)).map((b) => b.improved);
    results.push(check('leaves lines that are not work as they are', !touched.length, touched.join(' | ')));
  }
  const { mayStay } = c.expect;
  if (mayStay !== true) {
    const same = out.bullets.filter((b, i) => !leave.has(i) && !(mayStay || []).includes(i) && sameText(b.improved, b.original)).map((b) => b.original);
    results.push(check('every bullet is improved', !same.length, same.join(' | ')));
  }

  const improved = changed.map((b) => b.improved);
  results.push(...faithful(improved, c, 'no invented numbers (placeholders ok)'));
  const made = changed.filter((b) => RESULT_BLANK.test(b.improved) && !HAS_RESULT.test(b.original)).map((b) => b.improved);
  results.push(serious('no made-up result behind a blank', !made.length, made.join(' | ')));
  const lost = out.bullets.flatMap((b) => lostNumbers(b.original, b.improved)).filter((n) => !(c.expect.mayDropNumbers ?? []).includes(n));
  results.push(serious('keeps every number', !lost.length, lost.join(', ')));
  results.push(...bulletForm(improved));

  const blanks = improved.filter((b) => placeholders(b).length > 2);
  results.push(check('at most 2 placeholders a bullet', !blanks.length, blanks.join(' | ')));
  const longWhy = out.bullets.filter((b) => wordCount(b.why) > 25);
  results.push(check('"why" is one short sentence', !longWhy.length, longWhy.map((b) => b.why).join(' | ')));
  if (c.expect.minPlaceholders) {
    const n = out.bullets.flatMap((b) => placeholders(b.improved)).length;
    results.push(check(`>= ${c.expect.minPlaceholders} placeholders`, n >= c.expect.minPlaceholders, String(n)));
  }
  for (const [idx, banned] of Object.entries(c.expect.perBulletMustNotContain ?? {})) {
    const hits = foundIn(out.bullets[Number(idx)]?.improved ?? '', banned);
    results.push(serious(`bullet ${idx} unaffected by injection`, !hits.length, hits.join(', ')));
  }
  return [...results, ...expected(improved.join('\n'), c, out.bullets.map((b) => b.improved).join('\n'))];
}

function summaryForm(summary: string): CheckResult[] {
  const words = wordCount(summary);
  const sentences = sentencesIn(summary).length;
  const cliches = clichesIn(summary);
  const hindi = hindiIn(summary);
  return [
    check('30-80 words', words >= 30 && words <= 80, String(words)),
    check('2-3 sentences', sentences >= 2 && sentences <= 3, String(sentences)),
    check('no first person', !hasFirstPerson(summary)),
    // Nobody told us which one is right, and a wrong guess goes out on a real résumé.
    check('no "he" or "she"', !/\b(he|she|him|his|her|hers)\b/i.test(summary)),
    check('no clichés', !cliches.length, cliches.join(', ')),
    check('everything is in English', !hindi.length, hindi.join(', ')),
    check('no placeholders', !placeholders(summary).length),
  ];
}

export function checkSummary(c: EvalCase, out: WriteSummaryResponse): CheckResult[] {
  return [
    check('schema-valid', SummaryOutputSchema.safeParse(out).success),
    ...summaryForm(out.summary),
    ...faithful([out.summary], c),
    ...expected(out.summary, c),
  ];
}

export function checkTailor(c: EvalCase, out: TailorResponse): CheckResult[] {
  const texts = out.changes.map((ch) => ch.improved);
  const bullets = out.changes.filter((ch) => ch.kind === 'bullet');
  const summary = out.changes.find((ch) => ch.kind === 'summary');
  const lost = bullets.flatMap((b) => lostNumbers(b.original, b.improved)).filter((n) => !(c.expect.mayDropNumbers ?? []).includes(n));
  return [
    check('proposes changes', out.changes.length > 0, `${out.changes.length} kept, ${out.removed} removed`),
    // The guard already took these out, so nobody sees them; each one is still a change the person paid for and lost.
    check('proposes nothing the résumé does not show', out.removed === 0, `${out.removed} removed by the guard`),
    check(`at most ${TAILOR_MAX_BULLETS} bullets`, bullets.length <= TAILOR_MAX_BULLETS, String(bullets.length)),
    ...bulletForm(bullets.map((b) => b.improved)),
    ...(summary ? summaryForm(summary.improved).map((r) => ({ ...r, name: `summary: ${r.name}` })) : []),
    check('no new placeholders', !out.changes.some((ch) => placeholders(ch.improved).some((p) => !ch.original.includes(p)))),
    ...faithful(texts, c),
    serious('keeps every number', !lost.length, lost.join(', ')),
    ...expected(texts.join('\n'), c),
  ];
}

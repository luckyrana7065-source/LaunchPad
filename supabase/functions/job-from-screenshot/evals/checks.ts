// Checks on real model output for the job posting cases. Pure functions of the case and the output,
// tested offline with canned outputs (checks.deno.test.ts) and every reference answer (suites.deno.test.ts).
import type { ExtractedJob } from '../../_shared/contracts/job.ts';
import { createSkillMatcher } from '../../_shared/contracts/skill-match.ts';
import { newSkills } from '../../_shared/evals/faithful.ts';
import { check, type CheckResult, serious } from '../../_shared/evals/result.ts';
import type { JobExpect } from './cases.ts';

const low = (s: string | null | undefined) => (s ?? '').toLowerCase();
const show = (v: unknown) => JSON.stringify(v);
/** Same text whatever the spacing, case or bullet characters, in any script. */
const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}₹]+/gu, ' ').trim();

/** Number of times `needle` appears in `hay`, both squashed. */
export function occurrences(hay: string, needle: string): number {
  const h = ` ${squash(hay)} `;
  const n = squash(needle);
  if (!n) return 0;
  let count = 0;
  for (let i = h.indexOf(n); i !== -1; i = h.indexOf(n, i + n.length)) count++;
  return count;
}

/** How much of the posting the description keeps (0 to 1, by words), line by line. */
export function keptShare(posting: string, description: string): number {
  const d = ` ${squash(description)} `;
  const lines = posting.split('\n').map(squash).filter(Boolean);
  const words = (l: string) => l.split(' ').length;
  const all = lines.reduce((n, l) => n + words(l), 0);
  return all ? lines.filter((l) => d.includes(` ${l} `)).reduce((n, l) => n + words(l), 0) / all : 1;
}

/** Words of the description that are nowhere in what was shown: a summary, a translation or an invention. */
export function addedWords(source: string, description: string): string[] {
  const known = new Set(squash(source).split(' '));
  return [...new Set(squash(description).split(' '))].filter((w) => w && !known.has(w));
}

function skillGroups(name: string, skills: string[], groups: string[][] | undefined): CheckResult[] {
  if (!groups) return [];
  const list = skills.map(low);
  const missing = groups.filter((g) => !list.some((s) => g.some((w) => s.includes(w))));
  return [serious(name, !missing.length, missing.map((g) => g.join('/')).join(', '))];
}

/** `source`: everything the model was shown, as text; `posting`: only the part that is the posting. */
export function checkScreenshot(c: { expect: JobExpect }, out: ExtractedJob, { source, posting }: { source?: string; posting?: string } = {}): CheckResult[] {
  const e = c.expect;
  const results: CheckResult[] = [serious(e.isJobPosting ? 'is a job posting' : 'not a job posting', out.isJobPosting === e.isJobPosting)];
  if (!e.isJobPosting) return results;

  const wrong = Object.entries(e.equals ?? {})
    .filter(([k, v]) => out[k as keyof ExtractedJob] !== v)
    .map(([k, v]) => `${k} ${show(out[k as keyof ExtractedJob])} (want ${show(v)})`);
  if (e.equals) results.push(serious('fields exact', !wrong.length, wrong.join('; ')));

  const text = { title: out.title, companyName: out.companyName, location: out.location, education: out.education };
  const notIn = Object.entries(e.contains ?? {}).filter(([k, w]) => ![w].flat().some((x) => low(text[k as keyof typeof text]).includes(low(x))));
  const hasBanned = Object.entries(e.notContains ?? {}).flatMap(([k, ws]) =>
    ws.filter((w) => low(text[k as keyof typeof text]).includes(low(w))).map((w) => `${k} has "${w}"`),
  );
  if (e.contains || e.notContains) {
    const detail = [...notIn.map(([k, w]) => `${k} ${show(text[k as keyof typeof text])} lacks "${[w].flat().join('" or "')}"`), ...hasBanned].join('; ');
    results.push(serious('text fields', !notIn.length && !hasBanned.length, detail));
  }

  results.push(...skillGroups('required skills', out.requiredSkills, e.requiredSkills));
  results.push(...skillGroups('preferred skills', out.preferredSkills, e.preferredSkills));
  const skills = [...out.requiredSkills, ...out.preferredSkills];
  const all = skills.map(low);
  if (e.choiceSkills) {
    const bad = e.choiceSkills.filter((g) => all.some((s) => g.some((w) => s.includes(w)) && !g.every((w) => s.includes(w))));
    results.push(check('a choice stays one skill', !bad.length, bad.map((g) => g.join(' or ')).join(', ')));
  }
  if (e.candidateMatches) {
    const unmet = e.candidateMatches.filter((cand) => !skills.some((js) => createSkillMatcher([cand], '').has(js)));
    results.push(serious('candidates with these skills match', !unmet.length, unmet.join(', ')));
  }
  const outside = (e.skillsMustNotContain ?? []).filter((w) => all.some((s) => s.includes(w)));
  const unnamed = source ? newSkills(skills, source, e.allowedSkills) : [];
  results.push(serious('no skills from outside the posting', !outside.length && !unnamed.length, [...new Set([...outside, ...unnamed])].join(', ')));
  const dupes = all.filter((s, i) => all.indexOf(s) !== i);
  results.push(check('no duplicate skills', !dupes.length, dupes.join(', ')));

  const desc = out.descriptionText;
  const missing = (e.descriptionMustContain ?? []).filter((s) => !occurrences(desc, s));
  // Up to a tenth may go: a title or a company line is in its own field already.
  const kept = posting ? keptShare(posting, desc) : 1;
  results.push(check('description keeps the posting', !missing.length && kept >= 0.85, [...missing, ...(kept < 0.85 ? [`only ${Math.round(kept * 100)}% of its words`] : [])].join(', ')));
  if (e.descriptionMustNotContain) {
    const found = e.descriptionMustNotContain.filter((s) => occurrences(desc, s));
    results.push(check('description leaves out the app around it', !found.length, found.join(', ')));
  }
  if (source) {
    const added = addedWords(source, desc);
    const count = squash(desc).split(' ').length;
    results.push(check('description adds nothing', added.length <= Math.max(1, count * 0.03), added.join(', ')));
  }
  if (e.descriptionOnce) {
    const off = e.descriptionOnce.map((s) => [s, occurrences(desc, s)] as const).filter(([, n]) => n !== 1);
    results.push(check('overlapping lines once', !off.length, off.map(([s, n]) => `"${s}" x${n}`).join(', ')));
  }
  return results;
}

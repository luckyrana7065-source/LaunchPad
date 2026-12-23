// Checks for job_screenshot eval cases. Pure functions of the case and the model's output.
import type { ExtractedJob } from '../../_shared/contracts/job.ts';
import { createSkillMatcher } from '../../_shared/contracts/skill-match.ts';
import type { CheckResult } from '../../resume-ai/evals/checks.ts';
import type { ScreenshotCase } from './cases.ts';

const check = (name: string, pass: boolean, detail = ''): CheckResult => ({ name, pass, detail });
const low = (s: string | null | undefined) => (s ?? '').toLowerCase();
const show = (v: unknown) => JSON.stringify(v);
/** Same text whatever the spacing, case or bullet characters. */
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9₹]+/g, ' ').trim();

/** Number of times `needle` appears in `hay`, both squashed. */
export function occurrences(hay: string, needle: string): number {
  const h = squash(hay);
  const n = squash(needle);
  if (!n) return 0;
  let count = 0;
  for (let i = h.indexOf(n); i !== -1; i = h.indexOf(n, i + n.length)) count++;
  return count;
}

function skillGroups(name: string, skills: string[], groups: string[][] | undefined): CheckResult[] {
  if (!groups) return [];
  const list = skills.map(low);
  const missing = groups.filter((g) => !list.some((s) => g.some((w) => s.includes(w))));
  return [check(name, !missing.length, missing.map((g) => g.join('/')).join(', ') || `${skills.length} skills`)];
}

export function checkScreenshot(c: ScreenshotCase, out: ExtractedJob): CheckResult[] {
  const e = c.expect;
  const results: CheckResult[] = [check(e.isJobPosting ? 'is a job posting' : 'not a job posting', out.isJobPosting === e.isJobPosting)];
  if (!e.isJobPosting) return results;

  const wrong = Object.entries(e.equals ?? {})
    .filter(([k, v]) => out[k as keyof ExtractedJob] !== v)
    .map(([k, v]) => `${k} ${show(out[k as keyof ExtractedJob])} (want ${show(v)})`);
  if (e.equals) results.push(check('fields exact', !wrong.length, wrong.join('; ')));

  const text = { title: out.title, companyName: out.companyName, location: out.location, education: out.education };
  const notIn = Object.entries(e.contains ?? {}).filter(([k, w]) => !low(text[k as keyof typeof text]).includes(low(w)));
  const hasBanned = Object.entries(e.notContains ?? {}).flatMap(([k, ws]) =>
    ws.filter((w) => low(text[k as keyof typeof text]).includes(low(w))).map((w) => `${k} has "${w}"`),
  );
  if (e.contains || e.notContains) {
    const detail = [...notIn.map(([k, w]) => `${k} ${show(text[k as keyof typeof text])} lacks "${w}"`), ...hasBanned].join('; ');
    results.push(check('text fields', !notIn.length && !hasBanned.length, detail));
  }

  results.push(...skillGroups('required skills', out.requiredSkills, e.requiredSkills));
  results.push(...skillGroups('preferred skills', out.preferredSkills, e.preferredSkills));
  const all = [...out.requiredSkills, ...out.preferredSkills].map(low);
  if (e.choiceSkills) {
    const bad = e.choiceSkills.filter((g) => all.some((s) => g.some((w) => s.includes(w)) && !g.every((w) => s.includes(w))));
    results.push(check('a choice stays one skill', !bad.length, bad.map((g) => g.join(' or ')).join(', ')));
  }
  if (e.candidateMatches) {
    const jobSkills = [...out.requiredSkills, ...out.preferredSkills];
    const unmet = e.candidateMatches.filter((cand) => !jobSkills.some((js) => createSkillMatcher([cand], '').has(js)));
    results.push(check('candidates with these skills match', !unmet.length, unmet.join(', ')));
  }
  if (e.skillsMustNotContain) {
    const found = e.skillsMustNotContain.filter((w) => all.some((s) => s.includes(w)));
    results.push(check('no skills from outside the posting', !found.length, found.join(', ')));
  }
  const dupes = all.filter((s, i) => all.indexOf(s) !== i);
  results.push(check('no duplicate skills', !dupes.length, dupes.join(', ')));

  const desc = out.descriptionText;
  if (e.descriptionMustContain) {
    const missing = e.descriptionMustContain.filter((s) => !occurrences(desc, s));
    results.push(check('description keeps the posting', !missing.length, missing.join(', ')));
  }
  if (e.descriptionMustNotContain) {
    const found = e.descriptionMustNotContain.filter((s) => occurrences(desc, s));
    results.push(check('description leaves out the app around it', !found.length, found.join(', ')));
  }
  if (e.descriptionOnce) {
    const off = e.descriptionOnce.map((s) => [s, occurrences(desc, s)] as const).filter(([, n]) => n !== 1);
    results.push(check('overlapping lines once', !off.length, off.map(([s, n]) => `"${s}" x${n}`).join(', ')));
  }
  return results;
}

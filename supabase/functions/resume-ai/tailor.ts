// Deterministic checks on a tailoring answer: the model proposes, these rules decide what the
// person is shown. The promise is "never adds a skill you don't have", so it is enforced in code,
// not only asked for in the prompt.
import { TAILOR_MAX_BULLETS, type TailorChange, type TailorResponse } from '../_shared/contracts/ai-api.ts';
import { LIMITS, type ResumeContent } from '../_shared/contracts/resume.ts';
import { resumeSkills, resumeToPlainText } from '../_shared/contracts/resume-text.ts';
import { createSkillMatcher, findCatalogSkills, uniqueSkills } from '../_shared/contracts/skill-match.ts';
import { shownByWork } from '../_shared/plain-work.ts';
import { cleanSummaryText } from './guards.ts';
import { bulletRefList } from './prompts.ts';
import type { TailorOutput } from './schemas.ts';

export type TailorJob = { requiredSkills: string[]; preferredSkills: string[] };

const PLACEHOLDER = /\[[^\]\n]{1,40}\]/g;
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
const same = (a: string, b: string) => oneLine(a).toLowerCase() === oneLine(b).toLowerCase();

/** A soft skill ("Communication") can be shown by how work is described; a tool or technology can't. */
function isSoftSkill(term: string): boolean {
  return findCatalogSkills(term)[0]?.kind === 'S';
}

/**
 * Hard skills named in `text` that the résumé doesn't show anywhere (skills section, text, or the
 * work it describes: "Cleaned price data" shows data cleaning): technical skills from the catalog,
 * plus the job's own must-have and nice-to-have skills.
 */
export function unsupportedSkills(text: string, resume: ResumeContent, job: TailorJob): string[] {
  const plain = resumeToPlainText(resume);
  const source = createSkillMatcher(resumeSkills(resume), plain);
  const said = createSkillMatcher([], text);
  const fromCatalog = findCatalogSkills(text)
    .filter((h) => h.kind === 'T')
    .map((h) => h.name);
  const fromJob = [...job.requiredSkills, ...job.preferredSkills].filter((s) => !isSoftSkill(s) && said.has(s));
  return uniqueSkills([...fromCatalog, ...fromJob]).filter((s) => !source.has(s) && !shownByWork(s, plain));
}

/** New "[X]%"-style placeholders: tailoring makes a copy to send, so it must not add blanks to fill. */
function addsPlaceholder(original: string, improved: string): boolean {
  const before = new Set((original.match(PLACEHOLDER) ?? []).map((p) => p.toLowerCase()));
  return (improved.match(PLACEHOLDER) ?? []).some((p) => !before.has(p.toLowerCase()));
}

/** Bullets are one line, without a trailing full stop, within the limit. */
function cleanBullet(s: string): string {
  return oneLine(s).replace(/\.+$/, '').slice(0, LIMITS.bullet).trim();
}

/**
 * Turns the model's answer into the changes the app shows. Drops: unknown or repeated refs,
 * empty or unchanged text, new placeholders, and anything naming a skill the résumé doesn't show
 * (counted in `removed`). `original` always comes from the résumé, never from the model.
 */
export function finalizeTailor(resume: ResumeContent, job: TailorJob, out: TailorOutput): Omit<TailorResponse, 'meta'> {
  let removed = 0;
  const changes: TailorChange[] = [];
  const allowed = (original: string, improved: string) => {
    if (!improved || same(original, improved)) return false;
    if (addsPlaceholder(original, improved) || unsupportedSkills(improved, resume, job).length > 0) {
      removed += 1;
      return false;
    }
    return true;
  };

  if (out.summary) {
    const improved = cleanSummaryText(out.summary.improved);
    if (allowed(resume.summary, improved)) changes.push({ kind: 'summary', original: resume.summary, improved, why: oneLine(out.summary.why) });
  }

  const refs = new Map(bulletRefList(resume).map((b) => [b.ref, b]));
  const seen = new Set<string>();
  const bullets: Extract<TailorChange, { kind: 'bullet' }>[] = [];
  for (const b of out.bullets) {
    const ref = b.ref.trim().toUpperCase();
    const target = refs.get(ref);
    if (!target || seen.has(ref)) continue;
    seen.add(ref);
    const improved = cleanBullet(b.improved);
    if (!allowed(target.text, improved)) continue;
    bullets.push({ kind: 'bullet', section: target.section, item: target.item, bullet: target.bullet, original: target.text, improved, why: oneLine(b.why) });
    if (bullets.length === TAILOR_MAX_BULLETS) break;
  }
  // Résumé order reads better in a review than the model's relevance order.
  const order = (c: (typeof bullets)[number]) => (c.section === 'experience' ? 0 : 1000) + c.item * 10 + c.bullet;
  changes.push(...bullets.sort((a, b) => order(a) - order(b)));
  return { changes, removed };
}

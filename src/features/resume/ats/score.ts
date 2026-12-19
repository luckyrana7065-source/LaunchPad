import type { ResumeContent } from '@contracts/resume.ts';
import { monthIndex, resumeSkills, resumeToPlainText, yearsOfExperience } from '@contracts/resume-text.ts';
import { canonicalSkillKey, createSkillMatcher, findCatalogSkills, uniqueSkills } from '@contracts/skill-match.ts';
import { i18n } from '@/i18n';
import {
  EMAIL_RE,
  firstWord,
  hasFirstPerson,
  hasUnsafeChars,
  isActionVerb,
  isQuantified,
  isShouting,
  isValidPhone,
  sentenceCount,
  stripCliches,
  unprovenCliches,
  weakPhrase,
  wordCount,
} from './rules';
import { canAddLink, findGaps, suggestLinkKind } from './fixes';
import { ATS_READY_SCORE, type AtsCheck, type AtsFixAction, type AtsOptions, type AtsReport } from './types';

/**
 * ATS score = sum of the points of the checks below (weights sum to 100).
 *
 * Every check is deterministic and gives partial credit in proportion to how much
 * of it is met (7 of 10 bullets quantified → 70% of the points). A check counts as
 * passed at 80% of its weight. docs/scoring.md explains each one for support and
 * product, with sources.
 */
export const ATS_WEIGHTS = {
  // Contact (12). Parsers (Workday, Greenhouse, Lever, Naukri RMS) pull these into
  // fixed fields; a recruiter who cannot reach you cannot shortlist you.
  'contact.name': 2,
  'contact.email': 3,
  'contact.phone': 3,
  'contact.location': 2, // recruiters filter by city; Indian ATSs have a "current location" field
  'contact.links': 2, // LinkedIn / GitHub / portfolio: most recruiters check one before calling

  // Sections (20). Parsers find content by standard section names; missing
  // sections leave fields empty in the recruiter's view.
  'sections.headline': 3, // target title matches the job title the recruiter searches for
  'sections.summary': 5, // first thing read; a 2–4 sentence pitch with keywords
  'sections.experience': 5, // experience, or projects for freshers
  'sections.education': 3, // degree filters are common in Indian hiring
  'skills.count': 4, // a grouped skills list is the easiest place for an ATS to find keywords

  // Content (28). How recruiters judge bullets in the few seconds they spend.
  'bullets.count': 4, // 2–6 bullets per role/project: enough detail, still skimmable
  'bullets.verbs': 6, // start with an action verb: shows what *you* did
  'bullets.metrics': 7, // numbers prove impact; the most repeated recruiter advice
  'bullets.length': 3, // 8–35 words: one idea, one or two lines
  'bullets.pronouns': 3, // résumés are written without "I" / "my"
  'bullets.weak': 3, // "responsible for…" describes duties, not results
  'content.cliches': 2, // unproven buzzwords are skipped by readers

  // Parse safety and dates (10).
  'parse.symbols': 3, // emoji / icon glyphs can turn into "?" or break field detection
  'parse.caps': 2, // ALL-CAPS paragraphs are hard to read and can confuse section detection
  'dates.valid': 3, // parsers compute years of experience from dates; bad dates = 0 years
  'dates.order': 2, // reverse-chronological is what parsers and recruiters expect

  // Length (5).
  'length.words': 5, // about one page under 3 years of experience

  // Keywords (25). The ranking step of most ATSs is keyword match against the job.
  'keywords.coverage': 25,
} as const;
export type AtsCheckId = keyof typeof ATS_WEIGHTS;

/** Thresholds, explained in docs/scoring.md. */
export const ATS_LIMITS = {
  summaryWords: [30, 90] as const,
  summarySentences: [2, 4] as const,
  headlineMaxWords: 10,
  bulletsPerItem: [2, 6] as const,
  bulletWords: [8, 35] as const,
  minSkills: 6,
  groupSkillsAbove: 8,
  /** Full keyword credit at 80% coverage of the target terms. */
  keywordFullCoverage: 0.8,
  /**
   * Credit = (coverage / 0.8) ^ 1.5. Below full coverage, credit falls a bit
   * faster than linearly: ATSs rank candidates by match, so missing half the
   * job's keywords costs more than half the points (50% coverage → 49% credit,
   * 70% → 82%). This is what stops a well-written but untailored résumé from
   * reading as ATS-ready for a job it barely matches.
   */
  keywordCurve: 1.5,
  /** With no target job/role: full credit for 12+ distinct recognized skills and tools. */
  keywordsWithoutTarget: 12,
  /** Body text needed before parse checks can award points. */
  minBodyWords: 30,
  /** Word bands by years of experience: [upTo years, min words, max words]. */
  lengthBands: [
    [3, 300, 700],
    [8, 400, 1000],
    [Infinity, 500, 1300],
  ] as const,
} as const;

const CATEGORY: Record<AtsCheckId, AtsCheck['category']> = {
  'contact.name': 'contact',
  'contact.email': 'contact',
  'contact.phone': 'contact',
  'contact.location': 'contact',
  'contact.links': 'contact',
  'sections.headline': 'sections',
  'sections.summary': 'sections',
  'sections.experience': 'sections',
  'sections.education': 'sections',
  'skills.count': 'sections',
  'bullets.count': 'content',
  'bullets.verbs': 'content',
  'bullets.metrics': 'content',
  'bullets.length': 'content',
  'bullets.pronouns': 'content',
  'bullets.weak': 'content',
  'content.cliches': 'content',
  'parse.symbols': 'parse',
  'parse.caps': 'parse',
  'dates.valid': 'parse',
  'dates.order': 'parse',
  'length.words': 'length',
  'keywords.coverage': 'keywords',
};

const PASS_SHARE = 0.8;
const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
const round1 = (n: number) => Math.round(n * 10) / 10;
const clip = (s: string, n = 48) => {
  const t = s.trim().replace(/\s+/g, ' ');
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};
/**
 * Builds a check. Text is translated here, at call time (never at module load), so the
 * report is plain data in the current language. `tip` is only called for failing checks.
 */
function makeCheck(id: AtsCheckId, ratio: number, tip: () => string, fix: AtsFixAction | null): AtsCheck {
  const weight = ATS_WEIGHTS[id];
  const points = round1(weight * clamp01(ratio));
  const passed = points >= PASS_SHARE * weight - 1e-9;
  const label = i18n.t(`ats:checks.${id}.label`);
  return { id, category: CATEGORY[id], label, weight, points, passed, tip: passed ? null : tip(), fix: passed ? null : fix };
}

type Section = 'experience' | 'projects';
type Item = { section: Section; index: number; name: string; bullets: string[] };

function bulletItems(resume: ResumeContent): Item[] {
  return [
    ...resume.experience.map((x, index) => ({ section: 'experience' as const, index, name: x.title || x.company, bullets: x.bullets.filter((b) => b.trim()) })),
    ...resume.projects.map((p, index) => ({ section: 'projects' as const, index, name: p.name, bullets: p.bullets.filter((b) => b.trim()) })),
  ];
}

/**
 * Runs one per-bullet test over every bullet. The ratio is the share of bullets
 * that pass; the fix points at the role/project with the most failing bullets.
 */
function bulletCheck(
  id: AtsCheckId,
  items: Item[],
  ok: (bullet: string) => boolean,
  tip: (failing: number, total: number, example: string) => string,
  emptyTip: () => string,
  emptyFix: AtsFixAction,
): AtsCheck {
  let total = 0;
  let good = 0;
  let worst: { item: Item; fails: number; example: string } | null = null;
  for (const item of items) {
    let fails = 0;
    let example = '';
    for (const b of item.bullets) {
      total += 1;
      if (ok(b)) good += 1;
      else {
        fails += 1;
        if (!example) example = b;
      }
    }
    if (fails > 0 && (!worst || fails > worst.fails)) worst = { item, fails, example };
  }
  if (total === 0) return makeCheck(id, 0, emptyTip, emptyFix);
  const fix: AtsFixAction | null = worst ? { kind: 'rewrite_bullets', section: worst.item.section, index: worst.item.index } : null;
  return makeCheck(id, good / total, () => tip(total - good, total, worst ? clip(worst.example) : ''), fix);
}

/** Deterministic ATS score for a résumé. Same input, same report. */
export function scoreResume(resume: ResumeContent, opts: AtsOptions = {}): AtsReport {
  const plainText = resumeToPlainText(resume);
  const years = opts.yearsExperience ?? yearsOfExperience(resume);
  const fresher = years < 1;
  const checks: AtsCheck[] = [];
  const c = resume.contact;

  // ---------------------------------------------------------------- contact
  const nameOk = /[A-Za-z\u0900-\u097F]{2,}/.test(c.fullName) && c.fullName.trim().length >= 3;
  checks.push(makeCheck('contact.name', nameOk ? 1 : 0, () => i18n.t('ats:checks.contact.name.tip'), { kind: 'edit_section', section: 'contact' }));
  const email = c.email.trim();
  checks.push(
    makeCheck(
      'contact.email',
      EMAIL_RE.test(email) ? 1 : 0,
      () => (email ? i18n.t('ats:checks.contact.email.tipInvalid', { email: clip(email, 40) }) : i18n.t('ats:checks.contact.email.tipMissing')),
      { kind: 'edit_section', section: 'contact' },
    ),
  );
  const phone = c.phone.trim();
  checks.push(
    makeCheck(
      'contact.phone',
      isValidPhone(phone) ? 1 : 0,
      () => (phone ? i18n.t('ats:checks.contact.phone.tipInvalid') : i18n.t('ats:checks.contact.phone.tipMissing')),
      { kind: 'edit_section', section: 'contact' },
    ),
  );
  checks.push(
    makeCheck('contact.location', c.location.trim().length >= 2 ? 1 : 0, () => i18n.t('ats:checks.contact.location.tip'), {
      kind: 'edit_section',
      section: 'contact',
    }),
  );
  const links = c.links.filter((l) => l.url.trim().length > 4);
  checks.push(
    makeCheck(
      'contact.links',
      links.length > 0 ? 1 : 0,
      () => i18n.t('ats:checks.contact.links.tip'),
      canAddLink(resume) ? { kind: 'add_link', suggested: suggestLinkKind(resume) } : { kind: 'edit_section', section: 'contact' },
    ),
  );

  // ---------------------------------------------------------------- sections
  const headline = resume.headline.trim();
  const headlineWords = wordCount(headline);
  checks.push(
    makeCheck(
      'sections.headline',
      !headline ? 0 : headlineWords <= ATS_LIMITS.headlineMaxWords ? 1 : 0.5,
      () =>
        !headline
          ? i18n.t('ats:checks.sections.headline.tipMissing')
          : i18n.t('ats:checks.sections.headline.tipLong', { words: headlineWords, max: ATS_LIMITS.headlineMaxWords }),
      { kind: 'edit_section', section: 'headline' },
    ),
  );

  const summary = resume.summary.trim();
  const sWords = wordCount(summary);
  const sSentences = sentenceCount(summary);
  const [minSW, maxSW] = ATS_LIMITS.summaryWords;
  const [minSS, maxSS] = ATS_LIMITS.summarySentences;
  const lengthFactor = sWords === 0 ? 0 : sWords < minSW ? sWords / minSW : sWords > maxSW ? maxSW / sWords : 1;
  const sentenceFactor = sSentences >= minSS && sSentences <= maxSS ? 1 : 0.7;
  checks.push(
    makeCheck(
      'sections.summary',
      lengthFactor * sentenceFactor,
      () =>
        !summary
          ? i18n.t('ats:checks.sections.summary.tipMissing')
          : sWords < minSW
            ? i18n.t('ats:checks.sections.summary.tipShort', { count: sWords, min: minSW, max: maxSW })
            : sWords > maxSW
              ? i18n.t('ats:checks.sections.summary.tipLong', { words: sWords, max: maxSW })
              : i18n.t('ats:checks.sections.summary.tipSentences', { sentences: sSentences }),
      { kind: 'write_summary' },
    ),
  );

  const items = bulletItems(resume);
  const expWithBullets = resume.experience.filter((x) => x.bullets.some((b) => b.trim())).length;
  const projWithBullets = resume.projects.filter((p) => p.bullets.some((b) => b.trim())).length;
  let expRatio = 0;
  if (expWithBullets > 0) expRatio = 1;
  else if (projWithBullets >= 2) expRatio = fresher ? 1 : 0.8;
  else if (projWithBullets === 1) expRatio = 0.6;
  else if (resume.experience.length + resume.projects.length > 0) expRatio = 0.4;
  checks.push(
    makeCheck(
      'sections.experience',
      expRatio,
      () =>
        resume.experience.length + resume.projects.length === 0
          ? fresher
            ? i18n.t('ats:checks.sections.experience.tipNoneFresher')
            : i18n.t('ats:checks.sections.experience.tipNone')
          : expWithBullets + projWithBullets === 0
            ? i18n.t('ats:checks.sections.experience.tipNoBullets')
            : i18n.t('ats:checks.sections.experience.tipMore'),
      { kind: 'edit_section', section: resume.experience.length > 0 || !fresher ? 'experience' : 'projects' },
    ),
  );

  const eduOk = resume.education.filter((e) => e.institution.trim() && e.degree.trim()).length;
  checks.push(
    makeCheck(
      'sections.education',
      eduOk > 0 ? 1 : resume.education.length > 0 ? 0.5 : 0,
      () =>
        resume.education.length > 0
          ? i18n.t('ats:checks.sections.education.tipIncomplete')
          : i18n.t('ats:checks.sections.education.tipMissing'),
      { kind: 'edit_section', section: 'education' },
    ),
  );

  const skills = resumeSkills(resume);
  const nonEmptyGroups = resume.skills.filter((g) => g.items.some((i) => i.trim()));
  const countFactor = Math.min(1, skills.length / ATS_LIMITS.minSkills);
  const grouped =
    skills.length <= ATS_LIMITS.groupSkillsAbove || nonEmptyGroups.length >= 2 ? 1 : 0.7;
  const labelled = nonEmptyGroups.every((g) => g.label.trim()) ? 1 : 0.85;
  checks.push(
    makeCheck(
      'skills.count',
      countFactor * grouped * labelled,
      () =>
        skills.length < ATS_LIMITS.minSkills
          ? i18n.t('ats:checks.skills.count.tipFew', { min: ATS_LIMITS.minSkills, have: skills.length })
          : grouped < 1
            ? i18n.t('ats:checks.skills.count.tipGroup')
            : i18n.t('ats:checks.skills.count.tipLabel'),
      { kind: 'edit_section', section: 'skills' },
    ),
  );

  // ---------------------------------------------------------------- bullets
  const emptySection: AtsFixAction = { kind: 'edit_section', section: fresher && resume.experience.length === 0 ? 'projects' : 'experience' };
  const noBullets = () => i18n.t('ats:checks.bullets.tipEmpty');

  // bullets.count works per item, not per bullet.
  if (items.length === 0) {
    checks.push(makeCheck('bullets.count', 0, noBullets, emptySection));
  } else {
    const [lo, hi] = ATS_LIMITS.bulletsPerItem;
    const itemScore = (n: number) => (n >= lo && n <= hi ? 1 : n === 0 ? 0 : n < lo ? 0.5 : 0.7);
    const scored = items.map((it) => ({ it, s: itemScore(it.bullets.length) }));
    const worst = scored.reduce((a, b) => (b.s < a.s ? b : a), scored[0]);
    const avg = scored.reduce((sum, x) => sum + x.s, 0) / scored.length;
    const n = worst.it.bullets.length;
    checks.push(
      makeCheck(
        'bullets.count',
        avg,
        () => {
          const name = clip(worst.it.name || i18n.t('ats:checks.bullets.count.unnamed'), 32);
          return n > hi
            ? i18n.t('ats:checks.bullets.count.tipTooMany', { name, bullets: n, max: hi })
            : i18n.t('ats:checks.bullets.count.tipTooFew', { name, count: n, min: lo, max: hi });
        },
        { kind: 'rewrite_bullets', section: worst.it.section, index: worst.it.index },
      ),
    );
  }

  checks.push(
    bulletCheck(
      'bullets.verbs',
      items,
      (b) => isActionVerb(firstWord(b)),
      (failing, total, example) =>
        total === 1
          ? i18n.t('ats:checks.bullets.verbs.tipSingle', { example })
          : i18n.t('ats:checks.bullets.verbs.tip', { count: failing, total, example }),
      noBullets,
      emptySection,
    ),
  );
  const metrics = bulletCheck(
    'bullets.metrics',
    items,
    isQuantified,
    (failing, total, example) =>
      total === 1
        ? i18n.t('ats:checks.bullets.metrics.tipSingle', { example })
        : i18n.t('ats:checks.bullets.metrics.tip', { count: failing, total, example }),
    noBullets,
    emptySection,
  );
  // A "[number]" the AI left is where the result goes: filling it in is the fix, not another rewrite.
  const gaps = findGaps(resume);
  const bulletGap = gaps.find((g) => g.fix.field.section === 'experience' || g.fix.field.section === 'projects');
  checks.push(metrics.fix && bulletGap ? { ...metrics, fix: bulletGap.fix } : metrics);
  const [minBW, maxBW] = ATS_LIMITS.bulletWords;
  checks.push(
    bulletCheck(
      'bullets.length',
      items,
      (b) => {
        const w = wordCount(b);
        return w >= minBW && w <= maxBW;
      },
      (failing, total, example) =>
        total === 1
          ? i18n.t('ats:checks.bullets.length.tipSingle', { example, min: minBW, max: maxBW })
          : i18n.t('ats:checks.bullets.length.tip', { count: failing, total, example, min: minBW, max: maxBW }),
      noBullets,
      emptySection,
    ),
  );
  checks.push(
    bulletCheck(
      'bullets.pronouns',
      items,
      (b) => !hasFirstPerson(b),
      (failing, total, example) =>
        total === 1
          ? i18n.t('ats:checks.bullets.pronouns.tipSingle', { example })
          : i18n.t('ats:checks.bullets.pronouns.tip', { count: failing, total, example }),
      noBullets,
      emptySection,
    ),
  );
  checks.push(
    bulletCheck(
      'bullets.weak',
      items,
      (b) => weakPhrase(b) === null,
      (failing, total, example) =>
        total === 1
          ? i18n.t('ats:checks.bullets.weak.tipSingle', { example })
          : i18n.t('ats:checks.bullets.weak.tip', { count: failing, total, example }),
      noBullets,
      emptySection,
    ),
  );

  // ---------------------------------------------------------------- clichés
  const prose = [
    resume.headline,
    resume.summary,
    ...items.flatMap((i) => i.bullets),
    ...resume.achievements,
    ...resume.skills.flatMap((g) => g.items),
  ].join('\n');
  const bodyWords = wordCount(prose);
  if (bodyWords < ATS_LIMITS.minBodyWords) {
    checks.push(makeCheck('content.cliches', 0, () => i18n.t('ats:checks.content.cliches.tipEmpty'), { kind: 'write_summary' }));
  } else {
    const found = [...new Set(unprovenCliches(prose))];
    const inSummary = unprovenCliches(resume.summary).length > 0 || unprovenCliches(resume.headline).length > 0;
    const inSkills = unprovenCliches(resume.skills.flatMap((g) => g.items).join('\n')).length > 0;
    checks.push(
      makeCheck(
        'content.cliches',
        1 - found.length / 2,
        // The clichés are the user's own words, quoted as a list.
        () => i18n.t('ats:checks.content.cliches.tip', { cliches: found.slice(0, 3).join('”, “') }),
        inSummary ? { kind: 'write_summary' } : inSkills ? { kind: 'edit_section', section: 'skills' } : firstClicheFix(items),
      ),
    );
  }

  // ---------------------------------------------------------------- parse safety
  const fields: { section: AtsFixAction; text: string }[] = [
    { section: { kind: 'edit_section', section: 'contact' }, text: [c.fullName, c.location, c.phone, c.email].join(' ') },
    { section: { kind: 'edit_section', section: 'headline' }, text: resume.headline },
    { section: { kind: 'write_summary' }, text: resume.summary },
    ...items.flatMap((i) =>
      i.bullets.map((b) => ({ section: { kind: 'rewrite_bullets', section: i.section, index: i.index } as AtsFixAction, text: `${i.name} ${b}` })),
    ),
    { section: { kind: 'edit_section', section: 'skills' }, text: resume.skills.map((g) => `${g.label} ${g.items.join(' ')}`).join(' ') },
    { section: { kind: 'edit_section', section: 'education' }, text: resume.education.map((e) => `${e.degree} ${e.field} ${e.institution}`).join(' ') },
  ];
  const hasBody = bodyWords >= ATS_LIMITS.minBodyWords;
  const symbolFields = fields.filter((f) => hasUnsafeChars(f.text));
  checks.push(
    makeCheck(
      'parse.symbols',
      hasBody ? 1 - symbolFields.length / 3 : 0,
      () => (hasBody ? i18n.t('ats:checks.parse.symbols.tip', { count: symbolFields.length }) : i18n.t('ats:checks.parse.tipEmpty')),
      hasBody ? (symbolFields[0]?.section ?? null) : { kind: 'write_summary' },
    ),
  );
  const shouting = [
    { fix: { kind: 'write_summary' } as AtsFixAction, text: resume.summary },
    ...items.flatMap((i) => i.bullets.map((b) => ({ fix: { kind: 'rewrite_bullets', section: i.section, index: i.index } as AtsFixAction, text: b }))),
    ...resume.achievements.map((a) => ({ fix: { kind: 'edit_section', section: 'experience' } as AtsFixAction, text: a })),
  ].filter((x) => isShouting(x.text));
  checks.push(
    makeCheck(
      'parse.caps',
      hasBody ? 1 - shouting.length / 3 : 0,
      () => (hasBody ? i18n.t('ats:checks.parse.caps.tip', { count: shouting.length }) : i18n.t('ats:checks.parse.tipEmpty')),
      hasBody ? (shouting[0]?.fix ?? null) : { kind: 'write_summary' },
    ),
  );

  // ---------------------------------------------------------------- dates
  checks.push(datesValidCheck(resume));
  checks.push(datesOrderCheck(resume));

  // ---------------------------------------------------------------- length
  const words = wordCount(plainText);
  const band = ATS_LIMITS.lengthBands.find((b) => years < b[0]) ?? ATS_LIMITS.lengthBands[ATS_LIMITS.lengthBands.length - 1];
  const [, minW, maxW] = band;
  const lengthRatio = words === 0 ? 0 : words < minW ? words / minW : words > maxW ? maxW / words : 1;
  checks.push(
    makeCheck(
      'length.words',
      lengthRatio,
      () =>
        words < minW
          ? i18n.t('ats:checks.length.words.tipShort', { count: words, min: minW, max: maxW })
          : years < 3
            ? i18n.t('ats:checks.length.words.tipLongOnePage', { words, max: maxW })
            : i18n.t('ats:checks.length.words.tipLong', { words, max: maxW }),
      words < minW ? emptySection : firstLongItemFix(items),
    ),
  );

  // ---------------------------------------------------------------- keywords
  const targets = uniqueSkills(opts.targetKeywords ?? []);
  const matcher = createSkillMatcher(skills, plainText);
  let matchedKeywords: string[] = [];
  let missingKeywords: string[] = [];
  if (targets.length > 0) {
    for (const t of targets) (matcher.has(t) ? matchedKeywords : missingKeywords).push(t);
    const coverage = matchedKeywords.length / targets.length;
    checks.push(
      makeCheck(
        'keywords.coverage',
        Math.min(1, coverage / ATS_LIMITS.keywordFullCoverage) ** ATS_LIMITS.keywordCurve,
        () =>
          i18n.t('ats:checks.keywords.coverage.tipTarget', {
            have: matchedKeywords.length,
            count: targets.length,
            examples: missingKeywords.slice(0, 4).join(', '),
          }),
        { kind: 'add_keywords', keywords: missingKeywords.slice(0, 10) },
      ),
    );
  } else {
    // No target job or role: reward a résumé an ATS can find at all, i.e. one
    // that names specific skills and tools (catalog terms) rather than generic prose.
    const keys = new Set<string>();
    const names: string[] = [];
    const add = (name: string) => {
      const k = canonicalSkillKey(name);
      if (keys.has(k)) return;
      keys.add(k);
      names.push(name);
    };
    // Listed skills count unless they are buzzwords ("Hardworking" is not a keyword).
    skills.filter((s) => unprovenCliches(s).length === 0).forEach(add);
    findCatalogSkills(stripCliches(plainText)).forEach((h) => add(h.name));
    matchedKeywords = names;
    const target = ATS_LIMITS.keywordsWithoutTarget;
    checks.push(
      makeCheck(
        'keywords.coverage',
        names.length / target,
        () => i18n.t('ats:checks.keywords.coverage.tipNoTarget', { count: names.length, target }),
        { kind: 'edit_section', section: 'skills' },
      ),
    );
  }

  const total = checks.reduce((s, ch) => s + ch.points, 0);
  const score = Math.max(0, Math.min(100, Math.round(total)));
  const grade: AtsReport['grade'] = score >= ATS_READY_SCORE ? 'ats_ready' : score >= 70 ? 'good' : 'needs_work';
  return { score, grade, checks, matchedKeywords, missingKeywords, gaps, version: 1 };
}

function firstClicheFix(items: Item[]): AtsFixAction | null {
  for (const it of items) for (const b of it.bullets) if (unprovenCliches(b).length) return { kind: 'rewrite_bullets', section: it.section, index: it.index };
  return null;
}

function firstLongItemFix(items: Item[]): AtsFixAction | null {
  const [, hi] = ATS_LIMITS.bulletsPerItem;
  const long = items.find((i) => i.bullets.length > hi) ?? items.find((i) => i.bullets.some((b) => wordCount(b) > ATS_LIMITS.bulletWords[1]));
  return long ? { kind: 'rewrite_bullets', section: long.section, index: long.index } : null;
}

type Dated = { section: 'experience' | 'projects' | 'education'; index: number; start: string; end: string | null; startRequired: boolean };

/** A year alone ("2022") is a complete date: freshers often don't know the month, and parsers read years fine. */
function datedOk(d: Dated): boolean {
  const s = monthIndex(d.start, 'start');
  const e = d.end === null ? Number.POSITIVE_INFINITY : monthIndex(d.end, 'end');
  if (e === null) return false;
  if (s === null) return !d.startRequired && d.start.trim() === '' && d.end !== null;
  return s <= e;
}

/** Every role needs a valid start and end (or Present); education needs at least a graduation year. Month or year alone both count. */
function datesValidCheck(resume: ResumeContent): AtsCheck {
  const dated: Dated[] = [
    ...resume.experience.map((x, index) => ({ section: 'experience' as const, index, start: x.startDate, end: x.endDate, startRequired: true })),
    ...resume.education.map((x, index) => ({ section: 'education' as const, index, start: x.startDate, end: x.endDate, startRequired: false })),
    ...resume.projects
      .map((x, index) => ({ section: 'projects' as const, index, start: x.startDate, end: x.endDate, startRequired: true }))
      .filter((p) => p.start.trim() !== '' || (p.end !== null && p.end.trim() !== '')),
  ];
  if (dated.length === 0) {
    return makeCheck('dates.valid', 0, () => i18n.t('ats:checks.dates.valid.tipEmpty'), { kind: 'edit_section', section: 'education' });
  }
  const bad = dated.filter((d) => !datedOk(d));
  const first = bad[0];
  return makeCheck(
    'dates.valid',
    1 - bad.length / dated.length,
    () => (first ? i18n.t('ats:checks.dates.valid.tip', { count: bad.length }) : ''),
    first ? { kind: 'edit_section', section: first.section } : null,
  );
}

/** Experience and education should list the newest first (current roles on top). */
function datesOrderCheck(resume: ResumeContent): AtsCheck {
  const key = (start: string, end: string | null): [number, number] | null => {
    const e = end === null ? Number.POSITIVE_INFINITY : monthIndex(end, 'end');
    if (e === null) return null;
    return [e, monthIndex(start, 'start') ?? -1];
  };
  let pairs = 0;
  let ordered = 0;
  let firstBad: 'experience' | 'education' | null = null;
  const lists: ['experience' | 'education', [number, number] | null][][] = [
    resume.experience.map((x) => ['experience', key(x.startDate, x.endDate)]),
    resume.education.map((x) => ['education', key(x.startDate, x.endDate)]),
  ];
  for (const list of lists) {
    for (let i = 0; i + 1 < list.length; i++) {
      const a = list[i][1];
      const b = list[i + 1][1];
      if (!a || !b) continue;
      pairs += 1;
      if (a[0] > b[0] || (a[0] === b[0] && a[1] >= b[1])) ordered += 1;
      else firstBad ??= list[i][0];
    }
  }
  const entries = resume.experience.length + resume.education.length;
  const ratio = entries === 0 ? 0 : pairs === 0 ? 1 : ordered / pairs;
  return makeCheck(
    'dates.order',
    ratio,
    () =>
      entries === 0
        ? i18n.t('ats:checks.dates.order.tipEmpty')
        : firstBad === 'education'
          ? i18n.t('ats:checks.dates.order.tipEducation')
          : i18n.t('ats:checks.dates.order.tipExperience'),
    { kind: 'edit_section', section: firstBad ?? 'experience' },
  );
}

/** The checks with the biggest point gain if fixed, highest first (for compact views). */
export function topFixes(report: AtsReport, n = 3): AtsCheck[] {
  return report.checks
    .filter((c) => !c.passed)
    .slice()
    .sort((a, b) => b.weight - b.points - (a.weight - a.points) || a.id.localeCompare(b.id))
    .slice(0, n);
}

import type { ResumeContent } from '@contracts/resume.ts';
import { monthIndex, resumeSkills, resumeToPlainText, yearsOfExperience } from '@contracts/resume-text.ts';
import { canonicalSkillKey, createSkillMatcher, findCatalogSkills, uniqueSkills } from '@contracts/skill-match.ts';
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

const LABELS: Record<AtsCheckId, string> = {
  'contact.name': 'Full name',
  'contact.email': 'Valid email',
  'contact.phone': 'Phone number',
  'contact.location': 'City',
  'contact.links': 'LinkedIn or portfolio link',
  'sections.headline': 'Target job title',
  'sections.summary': 'Short summary (2–4 sentences)',
  'sections.experience': 'Experience or projects',
  'sections.education': 'Education',
  'skills.count': 'Skills list (6+, grouped)',
  'bullets.count': '2–6 bullets per role',
  'bullets.verbs': 'Bullets start with action verbs',
  'bullets.metrics': 'Bullets show numbers',
  'bullets.length': 'Bullets are 8–35 words',
  'bullets.pronouns': 'No “I” or “my”',
  'bullets.weak': 'No “responsible for”',
  'content.cliches': 'No empty buzzwords',
  'parse.symbols': 'No emoji or icon symbols',
  'parse.caps': 'No ALL-CAPS paragraphs',
  'dates.valid': 'Dates are complete',
  'dates.order': 'Newest first',
  'length.words': 'Right length',
  'keywords.coverage': 'Keywords recruiters search for',
};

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
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function makeCheck(id: AtsCheckId, ratio: number, tip: string, fix: AtsFixAction | null): AtsCheck {
  const weight = ATS_WEIGHTS[id];
  const points = round1(weight * clamp01(ratio));
  const passed = points >= PASS_SHARE * weight - 1e-9;
  return { id, category: CATEGORY[id], label: LABELS[id], weight, points, passed, tip: passed ? null : tip, fix: passed ? null : fix };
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
  emptyTip: string,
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
  return makeCheck(id, good / total, tip(total - good, total, worst ? clip(worst.example) : ''), fix);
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
  checks.push(makeCheck('contact.name', nameOk ? 1 : 0, 'Add your full name at the top, as it appears on your documents.', { kind: 'edit_section', section: 'contact' }));
  const email = c.email.trim();
  checks.push(
    makeCheck(
      'contact.email',
      EMAIL_RE.test(email) ? 1 : 0,
      email ? `“${clip(email, 40)}” doesn’t look like a valid email. Use a simple one like firstname.lastname@gmail.com.` : 'Add an email address. ATS forms and recruiters both need it.',
      { kind: 'edit_section', section: 'contact' },
    ),
  );
  const phone = c.phone.trim();
  checks.push(
    makeCheck(
      'contact.phone',
      isValidPhone(phone) ? 1 : 0,
      phone ? 'Write your phone as a 10-digit mobile number, e.g. +91 98765 43210.' : 'Add a mobile number. Most Indian recruiters call before they email.',
      { kind: 'edit_section', section: 'contact' },
    ),
  );
  checks.push(
    makeCheck('contact.location', c.location.trim().length >= 2 ? 1 : 0, 'Add your city (e.g. “Pune, Maharashtra”). Recruiters filter candidates by location.', {
      kind: 'edit_section',
      section: 'contact',
    }),
  );
  const links = c.links.filter((l) => l.url.trim().length > 4);
  checks.push(
    makeCheck('contact.links', links.length > 0 ? 1 : 0, 'Add your LinkedIn profile, or a GitHub / portfolio link that shows your work.', {
      kind: 'edit_section',
      section: 'contact',
    }),
  );

  // ---------------------------------------------------------------- sections
  const headline = resume.headline.trim();
  const headlineWords = wordCount(headline);
  checks.push(
    makeCheck(
      'sections.headline',
      !headline ? 0 : headlineWords <= ATS_LIMITS.headlineMaxWords ? 1 : 0.5,
      !headline
        ? 'Add the job title you are targeting (e.g. “Data Analyst”) under your name. ATS searches match on job titles.'
        : `Shorten your headline to the job title (${headlineWords} words now; aim for ${ATS_LIMITS.headlineMaxWords} or fewer).`,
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
      !summary
        ? 'Add a 2–4 sentence summary: who you are, your strongest skills, and one result you are proud of.'
        : sWords < minSW
          ? `Your summary is ${sWords} words. Grow it to ${minSW}–${maxSW} words with your top skills and one result.`
          : sWords > maxSW
            ? `Your summary is ${sWords} words. Cut it to ${maxSW} or fewer. Recruiters skim it in seconds.`
            : `Write your summary as 2–4 full sentences (it has ${sSentences} now).`,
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
      resume.experience.length + resume.projects.length === 0
        ? fresher
          ? 'Add at least two projects or an internship. For freshers, projects are your experience.'
          : 'Add your work experience with what you achieved in each role.'
        : expWithBullets + projWithBullets === 0
          ? 'Add bullet points under your roles and projects. An ATS reads the bullets, not just the titles.'
          : 'Add one more project or internship with 2–4 bullets, so recruiters see a pattern of work.',
      { kind: 'edit_section', section: resume.experience.length > 0 || !fresher ? 'experience' : 'projects' },
    ),
  );

  const eduOk = resume.education.filter((e) => e.institution.trim() && e.degree.trim()).length;
  checks.push(
    makeCheck(
      'sections.education',
      eduOk > 0 ? 1 : resume.education.length > 0 ? 0.5 : 0,
      resume.education.length > 0
        ? 'Fill in both the degree (e.g. B.Tech) and the institution for your education.'
        : 'Add your education: degree, college and graduation year. Many Indian employers filter on it.',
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
      skills.length < ATS_LIMITS.minSkills
        ? `List at least ${ATS_LIMITS.minSkills} skills (you have ${skills.length}): tools, technical skills and a few soft skills.`
        : grouped < 1
          ? 'Split your skills into groups such as “Languages”, “Tools” and “Soft skills”, so they are easy to scan.'
          : 'Give each skills group a short label, like “Tools” or “Languages”.',
      { kind: 'edit_section', section: 'skills' },
    ),
  );

  // ---------------------------------------------------------------- bullets
  const emptySection: AtsFixAction = { kind: 'edit_section', section: fresher && resume.experience.length === 0 ? 'projects' : 'experience' };
  const noBullets = 'Add 2–4 bullet points under each role or project first.';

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
        n > hi
          ? `“${clip(worst.it.name || 'One entry', 32)}” has ${n} bullets. Keep the best ${hi} or fewer.`
          : `“${clip(worst.it.name || 'One entry', 32)}” has ${plural(n, 'bullet')}. Give every role and project ${lo}–${hi}.`,
        { kind: 'rewrite_bullets', section: worst.it.section, index: worst.it.index },
      ),
    );
  }

  checks.push(
    bulletCheck(
      'bullets.verbs',
      items,
      (b) => isActionVerb(firstWord(b)),
      (f, t, ex) => `${f} of ${t} bullets don’t start with an action verb. Start with words like Built, Led, Reduced, Analysed. E.g. rewrite “${ex}”.`,
      noBullets,
      emptySection,
    ),
  );
  checks.push(
    bulletCheck(
      'bullets.metrics',
      items,
      isQuantified,
      (f, t, ex) => `${f} of ${t} bullets have no number. Add a result: % growth, ₹ saved, time cut, users or records handled. E.g. “${ex}”.`,
      noBullets,
      emptySection,
    ),
  );
  const [minBW, maxBW] = ATS_LIMITS.bulletWords;
  checks.push(
    bulletCheck(
      'bullets.length',
      items,
      (b) => {
        const w = wordCount(b);
        return w >= minBW && w <= maxBW;
      },
      (f, t, ex) => `${f} of ${t} bullets are too short or too long. Aim for ${minBW}–${maxBW} words: action, what you did, result. E.g. “${ex}”.`,
      noBullets,
      emptySection,
    ),
  );
  checks.push(
    bulletCheck(
      'bullets.pronouns',
      items,
      (b) => !hasFirstPerson(b),
      (f, t, ex) => `${f} of ${t} bullets use “I” or “my”. Drop them and start with the verb. E.g. “${ex}”.`,
      noBullets,
      emptySection,
    ),
  );
  checks.push(
    bulletCheck(
      'bullets.weak',
      items,
      (b) => weakPhrase(b) === null,
      (f, t, ex) => `${f} of ${t} bullets use phrases like “responsible for” or “worked on”. Say what you achieved instead. E.g. “${ex}”.`,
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
    checks.push(makeCheck('content.cliches', 0, 'Add your summary and bullets first, then we can check the wording.', { kind: 'write_summary' }));
  } else {
    const found = [...new Set(unprovenCliches(prose))];
    const inSummary = unprovenCliches(resume.summary).length > 0 || unprovenCliches(resume.headline).length > 0;
    const inSkills = unprovenCliches(resume.skills.flatMap((g) => g.items).join('\n')).length > 0;
    checks.push(
      makeCheck(
        'content.cliches',
        1 - found.length / 2,
        `Replace “${found.slice(0, 3).join('”, “')}” with proof: a result or example that shows it.`,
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
      hasBody
        ? `Remove emoji and icon symbols (★, ✓, ➤) from ${plural(symbolFields.length, 'place')}. Some ATSs turn them into “?” or drop the line.`
        : 'Add your summary and bullets first, then we can check how parsers read them.',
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
      hasBody
        ? `Rewrite ${plural(shouting.length, 'paragraph')} in normal sentence case. ALL CAPS reads as shouting and can confuse section detection.`
        : 'Add your summary and bullets first, then we can check how parsers read them.',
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
      words < minW
        ? `Your résumé has about ${words} words. Aim for ${minW}–${maxW}: add projects, results and skills.`
        : `Your résumé has about ${words} words. Trim it to ${maxW} or fewer${years < 3 ? ' so it fits on one page' : ''}: cut older or weaker bullets.`,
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
        `Your résumé has ${matchedKeywords.length} of ${targets.length} keywords for this job. Add the ones you genuinely have, such as ${missingKeywords
          .slice(0, 4)
          .join(', ')}, to your skills and bullets.`,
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
        `We found ${plural(names.length, 'searchable skill')} in your résumé. Name at least ${target} specific tools and skills (e.g. Excel, SQL, Canva), or pick a target job to check its keywords.`,
        { kind: 'edit_section', section: 'skills' },
      ),
    );
  }

  const total = checks.reduce((s, ch) => s + ch.points, 0);
  const score = Math.max(0, Math.min(100, Math.round(total)));
  const grade: AtsReport['grade'] = score >= ATS_READY_SCORE ? 'ats_ready' : score >= 70 ? 'good' : 'needs_work';
  return { score, grade, checks, matchedKeywords, missingKeywords, version: 1 };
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

function datedOk(d: Dated): boolean {
  const s = monthIndex(d.start);
  const e = d.end === null ? Number.POSITIVE_INFINITY : monthIndex(d.end);
  if (e === null) return false;
  if (s === null) return !d.startRequired && d.start.trim() === '' && d.end !== null;
  return s <= e;
}

/** Every role needs a valid start and end (or Present); education needs at least a graduation month. */
function datesValidCheck(resume: ResumeContent): AtsCheck {
  const dated: Dated[] = [
    ...resume.experience.map((x, index) => ({ section: 'experience' as const, index, start: x.startDate, end: x.endDate, startRequired: true })),
    ...resume.education.map((x, index) => ({ section: 'education' as const, index, start: x.startDate, end: x.endDate, startRequired: false })),
    ...resume.projects
      .map((x, index) => ({ section: 'projects' as const, index, start: x.startDate, end: x.endDate, startRequired: true }))
      .filter((p) => p.start.trim() !== '' || (p.end !== null && p.end.trim() !== '')),
  ];
  if (dated.length === 0) {
    return makeCheck('dates.valid', 0, 'Add your roles and education with month and year (e.g. Jun 2024 – Present).', { kind: 'edit_section', section: 'education' });
  }
  const bad = dated.filter((d) => !datedOk(d));
  const first = bad[0];
  return makeCheck(
    'dates.valid',
    1 - bad.length / dated.length,
    first
      ? `${plural(bad.length, 'entry', 'entries')} ${bad.length === 1 ? 'has' : 'have'} a missing or impossible date (start after end, or no month). Parsers use dates to count your experience.`
      : '',
    first ? { kind: 'edit_section', section: first.section } : null,
  );
}

/** Experience and education should list the newest first (current roles on top). */
function datesOrderCheck(resume: ResumeContent): AtsCheck {
  const key = (start: string, end: string | null): [number, number] | null => {
    const e = end === null ? Number.POSITIVE_INFINITY : monthIndex(end);
    if (e === null) return null;
    return [e, monthIndex(start) ?? -1];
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
    entries === 0
      ? 'Add your experience and education, newest first.'
      : `List your ${firstBad ?? 'experience'} newest first: current or latest at the top.`,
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

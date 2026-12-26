import type { JobFitComponent, JobFitResult, JobSummary } from '@contracts/job';
import { JOB_FIT_WEIGHTS } from '@contracts/job';
import { i18n } from '@/i18n';

/** A fit component's name ("Required skills", "Location"…) in the current language. */
export function fitComponentLabel(key: JobFitComponent): string {
  return i18n.t(`jobs:fit.components.${key}`);
}

/** The weights this score used: its own (they depend on the job's level), else the defaults. */
const weightsOf = (fit: JobFitResult) => fit.weights ?? JOB_FIT_WEIGHTS;

/**
 * Display order for this score: biggest weight first. A score saved before formula 3 has no
 * role part; it is left out until the score is re-checked.
 */
export function fitComponentOrder(fit: JobFitResult): JobFitComponent[] {
  const w = weightsOf(fit);
  return (Object.keys(JOB_FIT_WEIGHTS) as JobFitComponent[])
    .filter((k) => fit.weights || k !== 'role')
    .sort((a, b) => w[b] - w[a]);
}

export const weightPct = (key: JobFitComponent, fit: JobFitResult) => Math.round(weightsOf(fit)[key] * 100);

/** Skills the résumé only lists, with no role or project that shows them in use. */
/** Skills the résumé lists but never shows in use (practised in sprints or not): a line showing them would help. */
export const onlyListedSkills = (fit: JobFitResult) => (fit.skills ?? []).filter((s) => s.evidence === 'listed' || s.evidence === 'practised').map((s) => s.name);
/** Skills the person proved in a skill sprint's "Prove it" level. */
export const verifiedSkills = (fit: JobFitResult) => (fit.skills ?? []).filter((s) => s.evidence === 'verified').map((s) => s.name);

/** Job skills the candidate lacks but has a close substitute for: "Power BI (you have Tableau)". */
export const closeMatches = (fit: JobFitResult) =>
  (fit.skills ?? []).flatMap((s) => (s.evidence === 'related' && s.via ? [i18n.t('jobs:detail.closeMatchItem', { skill: s.name, via: s.via })] : []));

const tier = (v: number) => (v >= 0.8 ? 'high' : v >= 0.4 ? 'mid' : 'low');

/** One plain-language sentence explaining a fit component for this job. */
export function explainComponent(key: JobFitComponent, fit: JobFitResult, job: JobSummary): string {
  const v = fit.components[key] ?? 0;
  switch (key) {
    case 'requiredSkills': {
      const checked = fit.skills?.filter((x) => x.required);
      const total = checked ? checked.length : job.required_skills.length;
      if (total === 0) return i18n.t('jobs:fit.explain.requiredNone');
      if (checked) {
        const have = checked.filter((x) => x.evidence !== 'missing' && x.evidence !== 'related').length;
        const shown = checked.filter((x) => x.evidence === 'work' || x.evidence === 'project' || x.evidence === 'certification' || x.evidence === 'verified').length;
        const base = i18n.t('jobs:fit.explain.required', { have, count: total });
        return have > 0 ? `${base} ${i18n.t('jobs:fit.explain.requiredShown', { count: shown, have })}` : base;
      }
      const have = Math.max(0, total - fit.missingRequiredSkills.length);
      return i18n.t('jobs:fit.explain.required', { have, count: total });
    }
    case 'preferredSkills': {
      const checked = fit.skills?.filter((x) => !x.required);
      const total = checked ? checked.length : job.preferred_skills.length;
      if (total === 0) return i18n.t('jobs:fit.explain.preferredNone');
      const have = checked ? checked.filter((x) => x.evidence !== 'missing' && x.evidence !== 'related').length : Math.max(0, total - fit.missingPreferredSkills.length);
      return i18n.t('jobs:fit.explain.preferred', { have, count: total });
    }
    case 'role':
      return i18n.t(`jobs:fit.explain.role.${tier(v)}`);
    case 'experience': {
      if (job.experience_min == null && job.experience_max == null) return i18n.t('jobs:fit.explain.experienceNone');
      const text = i18n.t(`jobs:fit.explain.experience.${tier(v)}`);
      const years = fit.relevantYears;
      return years != null && years > 0 ? `${text} ${i18n.t('jobs:fit.explain.relevantYears', { years: Math.round(years * 10) / 10 })}` : text;
    }
    case 'education':
      if (!job.education) return i18n.t('jobs:fit.explain.educationNone');
      return i18n.t(`jobs:fit.explain.education.${tier(v)}`);
    case 'keywords':
      return i18n.t(`jobs:fit.explain.keywords.${tier(v)}`);
    case 'location':
      if (job.work_mode === 'remote') return i18n.t('jobs:fit.explain.locationRemote');
      return i18n.t(`jobs:fit.explain.location.${tier(v)}`);
  }
}

import type { JobFitComponent, JobFitResult, JobSummary } from '@contracts/job';
import { JOB_FIT_WEIGHTS } from '@contracts/job';
import { i18n } from '@/i18n';

/** A fit component's name ("Required skills", "Location"…) in the current language. */
export function fitComponentLabel(key: JobFitComponent): string {
  return i18n.t(`jobs:fit.components.${key}`);
}

/** Display order: biggest weight first. */
export const FIT_COMPONENT_ORDER = (Object.keys(JOB_FIT_WEIGHTS) as JobFitComponent[]).sort((a, b) => JOB_FIT_WEIGHTS[b] - JOB_FIT_WEIGHTS[a]);

export const weightPct = (key: JobFitComponent) => Math.round(JOB_FIT_WEIGHTS[key] * 100);

const tier = (v: number) => (v >= 0.8 ? 'high' : v >= 0.4 ? 'mid' : 'low');

/** One plain-language sentence explaining a fit component for this job. */
export function explainComponent(key: JobFitComponent, fit: JobFitResult, job: JobSummary): string {
  const v = fit.components[key] ?? 0;
  switch (key) {
    case 'requiredSkills': {
      const total = job.required_skills.length;
      if (total === 0) return i18n.t('jobs:fit.explain.requiredNone');
      const have = Math.max(0, total - fit.missingRequiredSkills.length);
      return i18n.t('jobs:fit.explain.required', { have, count: total });
    }
    case 'preferredSkills': {
      const total = job.preferred_skills.length;
      if (total === 0) return i18n.t('jobs:fit.explain.preferredNone');
      const have = Math.max(0, total - fit.missingPreferredSkills.length);
      return i18n.t('jobs:fit.explain.preferred', { have, count: total });
    }
    case 'experience':
      if (job.experience_min == null && job.experience_max == null) return i18n.t('jobs:fit.explain.experienceNone');
      return i18n.t(`jobs:fit.explain.experience.${tier(v)}`);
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

import type { JobFitComponent, JobFitResult, JobSummary } from '@contracts/job';
import { JOB_FIT_WEIGHTS } from '@contracts/job';

export const FIT_COMPONENT_LABELS: Record<JobFitComponent, string> = {
  requiredSkills: 'Required skills',
  preferredSkills: 'Preferred skills',
  experience: 'Experience',
  education: 'Education',
  keywords: 'Résumé keywords',
  location: 'Location',
};

/** Display order: biggest weight first. */
export const FIT_COMPONENT_ORDER = (Object.keys(JOB_FIT_WEIGHTS) as JobFitComponent[]).sort((a, b) => JOB_FIT_WEIGHTS[b] - JOB_FIT_WEIGHTS[a]);

export const weightPct = (key: JobFitComponent) => Math.round(JOB_FIT_WEIGHTS[key] * 100);

const tier = (v: number) => (v >= 0.8 ? 'high' : v >= 0.4 ? 'mid' : 'low');

/** One plain-English sentence explaining a fit component for this job. */
export function explainComponent(key: JobFitComponent, fit: JobFitResult, job: JobSummary): string {
  const v = fit.components[key] ?? 0;
  switch (key) {
    case 'requiredSkills': {
      const total = job.required_skills.length;
      if (total === 0) return 'The post doesn’t list must-have skills, so this counts in your favour.';
      const have = Math.max(0, total - fit.missingRequiredSkills.length);
      return `You have ${have} of the ${total} must-have skill${total === 1 ? '' : 's'} they list.`;
    }
    case 'preferredSkills': {
      const total = job.preferred_skills.length;
      if (total === 0) return 'No nice-to-have skills listed for this role.';
      const have = Math.max(0, total - fit.missingPreferredSkills.length);
      return `You have ${have} of ${total} nice-to-have skill${total === 1 ? '' : 's'}. These give you an edge.`;
    }
    case 'experience':
      if (job.experience_min == null && job.experience_max == null) return 'They don’t ask for a set amount of experience.';
      return {
        high: 'Your experience fits what they’re asking for.',
        mid: 'You’re a little short of the experience they ask for. Projects and internships help close this.',
        low: 'They’re asking for more experience than you have so far.',
      }[tier(v)];
    case 'education':
      if (!job.education) return 'No specific education requirement is mentioned.';
      return {
        high: 'Your education meets their requirement.',
        mid: 'Your education partly matches what they ask for.',
        low: 'Their education requirement is above what your profile shows.',
      }[tier(v)];
    case 'keywords':
      return {
        high: 'Your résumé uses most of the important words from this post. Great for ATS filters.',
        mid: 'Your résumé covers some of the post’s key terms. Tailoring it would lift this.',
        low: 'Few of the post’s key terms appear in your résumé. Tailor it before you apply.',
      }[tier(v)];
    case 'location':
      if (job.work_mode === 'remote') return 'It’s a remote role, so location isn’t a barrier.';
      return {
        high: 'The location and work mode suit your preferences.',
        mid: 'The location works if you’re open to moving or commuting.',
        low: 'The location doesn’t match where you want to work.',
      }[tier(v)];
  }
}

import { i18n } from '@/i18n';
import type { StepId } from './steps';

type Copy = { title: string; subtitle?: string };

/**
 * Question wording, in the current language. `first` is the user's first name, or '' when unknown.
 * Translated here at call time, so it always follows the language in use.
 */
export function stepCopy(step: StepId, first: string): Copy {
  switch (step) {
    case 'name':
      return { title: i18n.t('onboarding:steps.name.title'), subtitle: i18n.t('onboarding:steps.name.subtitle') };
    case 'status':
      return { title: first ? i18n.t('onboarding:steps.status.titleNamed', { name: first }) : i18n.t('onboarding:steps.status.title') };
    case 'education':
      return { title: i18n.t('onboarding:steps.education.title'), subtitle: i18n.t('onboarding:steps.education.subtitle') };
    case 'graduation':
      return { title: i18n.t('onboarding:steps.graduation.title'), subtitle: i18n.t('onboarding:steps.graduation.subtitle') };
    case 'experience':
      return { title: i18n.t('onboarding:steps.experience.title'), subtitle: i18n.t('onboarding:steps.experience.subtitle') };
    case 'skills':
      return { title: i18n.t('onboarding:steps.skills.title'), subtitle: i18n.t('onboarding:steps.skills.subtitle') };
    case 'interests':
      return { title: i18n.t('onboarding:steps.interests.title'), subtitle: i18n.t('onboarding:steps.interests.subtitle') };
    case 'values':
      return { title: i18n.t('onboarding:steps.values.title'), subtitle: i18n.t('onboarding:steps.values.subtitle') };
    case 'roles':
      return { title: i18n.t('onboarding:steps.roles.title'), subtitle: i18n.t('onboarding:steps.roles.subtitle') };
    case 'location':
      return { title: i18n.t('onboarding:steps.location.title') };
    case 'salary':
      return { title: i18n.t('onboarding:steps.salary.title'), subtitle: i18n.t('onboarding:steps.salary.subtitle') };
    case 'confidence':
      return { title: i18n.t('onboarding:steps.confidence.title'), subtitle: i18n.t('onboarding:steps.confidence.subtitle') };
    case 'time':
      return { title: i18n.t('onboarding:steps.time.title'), subtitle: i18n.t('onboarding:steps.time.subtitle') };
    case 'resume':
      return { title: i18n.t('onboarding:steps.resume.title'), subtitle: i18n.t('onboarding:steps.resume.subtitle') };
  }
}

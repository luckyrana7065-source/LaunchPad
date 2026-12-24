// Every namespace. Add a namespace here once; fill it in locales/en/<ns>.ts.
import en_common from './locales/en/common';
import en_auth from './locales/en/auth';
import en_onboarding from './locales/en/onboarding';
import en_career from './locales/en/career';
import en_resume from './locales/en/resume';
import en_ats from './locales/en/ats';
import en_jobs from './locales/en/jobs';
import en_settings from './locales/en/settings';
import en_errors from './locales/en/errors';
import en_legal from './locales/en/legal';
import en_drafts from './locales/en/drafts';
import en_interview from './locales/en/interview';
import en_sprints from './locales/en/sprints';
import en_banners from './locales/en/banners';

export const en = {
  common: en_common,
  auth: en_auth,
  onboarding: en_onboarding,
  career: en_career,
  resume: en_resume,
  ats: en_ats,
  jobs: en_jobs,
  settings: en_settings,
  errors: en_errors,
  legal: en_legal,
  drafts: en_drafts,
  interview: en_interview,
  sprints: en_sprints,
  banners: en_banners,
} as const;

export const NAMESPACES = Object.keys(en) as (keyof typeof en)[];

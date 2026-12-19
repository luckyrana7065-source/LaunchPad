// Every namespace, in both languages. Add a namespace here once; fill it in locales/{en,hinglish}/<ns>.ts.
import en_common from './locales/en/common';
import en_auth from './locales/en/auth';
import en_onboarding from './locales/en/onboarding';
import en_career from './locales/en/career';
import en_resume from './locales/en/resume';
import en_ats from './locales/en/ats';
import en_jobs from './locales/en/jobs';
import en_settings from './locales/en/settings';
import en_errors from './locales/en/errors';
import hinglish_common from './locales/hinglish/common';
import hinglish_auth from './locales/hinglish/auth';
import hinglish_onboarding from './locales/hinglish/onboarding';
import hinglish_career from './locales/hinglish/career';
import hinglish_resume from './locales/hinglish/resume';
import hinglish_ats from './locales/hinglish/ats';
import hinglish_jobs from './locales/hinglish/jobs';
import hinglish_settings from './locales/hinglish/settings';
import hinglish_errors from './locales/hinglish/errors';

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
} as const;

export const hinglish = {
  common: hinglish_common,
  auth: hinglish_auth,
  onboarding: hinglish_onboarding,
  career: hinglish_career,
  resume: hinglish_resume,
  ats: hinglish_ats,
  jobs: hinglish_jobs,
  settings: hinglish_settings,
  errors: hinglish_errors,
};

export const NAMESPACES = Object.keys(en) as (keyof typeof en)[];

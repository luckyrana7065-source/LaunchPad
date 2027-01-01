/** Site-wide facts: the address, contact emails and store links. */
export const SITE = {
  name: 'Aspirole',
  url: 'https://aspirole.com',
  tagline: 'Know your fit before you apply',
  description:
    'Aspirole reads any job post (a LinkedIn or Naukri screenshot, a link, a WhatsApp forward) and shows how well you fit, what is missing and how to close the gap. Then it tailors your résumé, runs mock interviews for that job and tracks every application.',
  /** One inbox for candidates and employers alike. (Privacy and grievance questions: the legal pages' own address.) */
  email: 'admin@aspirole.com',
  playStoreUrl: process.env.NEXT_PUBLIC_PLAY_STORE_URL ?? '',
  appStoreUrl: process.env.NEXT_PUBLIC_APP_STORE_URL ?? '',
  /** The waitlist Google Form (tools/waitlist-form). Its responses go to the waitlist spreadsheet in Google Drive. */
  waitlistUrl: 'https://forms.gle/ktTN37K6RAmbeGSV8',
} as const;

/** The address as people read it, without https:// (aspirole.com). */
export const SITE_HOST = new URL(SITE.url).host;

/** The waitlist is offered until the app is in both stores. */
export const SHOW_WAITLIST = !(SITE.playStoreUrl && SITE.appStoreUrl);

/** The prices in the database (supabase/migrations/20261225000001_pro_pricing.sql). */
export const PRICES = { proMonthly: 499, proSixMonths: 2499 } as const;

/**
 * Every AI limit, a calendar month in India time, back on the 1st. The same numbers as
 * public.ai_quota_limits (supabase/migrations/20270111000001_monthly_ai_limits.sql): site.test.ts checks.
 * Checking an open job and scanning a job each use a Job Fit check.
 */
export const PLAN_LIMITS = [
  { feature: 'job_screenshot', label: 'Job Fit checks (scanning a job uses one too)', free: 3, pro: 150 },
  { feature: 'interview_questions', label: 'Mock interview rounds', free: 1, pro: 30 },
  { feature: 'interview_feedback', label: 'Interview answers checked', free: 5, pro: 150 },
  { feature: 'resume_rewrite', label: 'Bullet rewrites', free: 5, pro: 300, proDaily: 30 },
  { feature: 'resume_tailor', label: 'Résumés tailored to a job', free: 2, pro: 60 },
  { feature: 'resume_structure', label: 'Résumés read from a PDF or your notes', free: 1, pro: 20 },
  { feature: 'resume_summary', label: 'Résumé summaries written', free: 1, pro: 60 },
  { feature: 'skill_check', label: 'Skill tests', free: 1, pro: 60 },
  { feature: 'sprint_task', label: 'Sprint tasks checked', free: 5, pro: 300 },
  { feature: 'sprint_lesson', label: 'Fresh lesson versions for a “Prove it” retake', free: 0, pro: 60 },
] as const;

export type PlanFeature = (typeof PLAN_LIMITS)[number]['feature'];
export const planLimit = (feature: PlanFeature) => PLAN_LIMITS.find((l) => l.feature === feature) ?? { free: 0, pro: 0 };

/** The numbers the pricing cards quote. Résumés kept at once: supabase/functions/_shared/contracts. */
export const FREE_LIMITS = { fitChecksPerMonth: planLimit('job_screenshot').free, resumes: 3, interviewRoundsPerMonth: planLimit('interview_questions').free } as const;
export const PRO_LIMITS = { fitChecksPerMonth: planLimit('job_screenshot').pro, resumes: 20, interviewRoundsPerMonth: planLimit('interview_questions').pro } as const;

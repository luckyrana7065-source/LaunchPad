/** Site-wide facts: the address, contact emails and store links. */
export const SITE = {
  name: 'NaukriSwitch',
  url: 'https://naukriswitch.com',
  tagline: 'Know your fit before you apply',
  description:
    'NaukriSwitch reads any job post (a LinkedIn or Naukri screenshot, a link, a WhatsApp forward) and shows how well you fit, what is missing and how to close the gap. Then it tailors your résumé, runs mock interviews for that job and tracks every application.',
  /** One inbox for candidates and employers alike. (Privacy and grievance questions: the legal pages' own address.) */
  email: 'admin@naukriswitch.com',
  playStoreUrl: process.env.NEXT_PUBLIC_PLAY_STORE_URL ?? '',
  appStoreUrl: process.env.NEXT_PUBLIC_APP_STORE_URL ?? '',
  /** The waitlist Google Form (tools/waitlist-form). Its responses go to the NaukriSwitch Waitlist spreadsheet. */
  waitlistUrl: 'https://forms.gle/ktTN37K6RAmbeGSV8',
} as const;

/** The waitlist is offered until the app is in both stores. */
export const SHOW_WAITLIST = !(SITE.playStoreUrl && SITE.appStoreUrl);

/** The prices in the database (supabase/migrations/20261225000001_pro_pricing.sql). */
export const PRICES = { proMonthly: 499, proSixMonths: 2499 } as const;

/** Free-plan limits, as the app enforces them (supabase/functions/_shared/contracts). */
/**
 * Limits per calendar month (checking an open job or scanning a job each use a Job Fit check), and the
 * résumés kept. The same numbers as public.ai_quota_limits (supabase/migrations/20270111000001_monthly_ai_limits.sql).
 */
export const FREE_LIMITS = { fitChecksPerMonth: 3, resumes: 3, interviewRoundsPerMonth: 1 } as const;
export const PRO_LIMITS = { fitChecksPerMonth: 150, resumes: 20, interviewRoundsPerMonth: 30 } as const;

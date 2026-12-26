import type { Metadata } from 'next';
import { Icon } from '@/components/icon';
import { ProCheckout } from '@/components/pro-checkout';
import { FREE_LIMITS, PLAN_LIMITS, PRO_LIMITS } from '@/lib/site';

export const metadata: Metadata = {
  title: 'NaukriSwitch Pro',
  description: 'More Job Fit checks, résumés, mock interviews and AI help. ₹499 for a month or ₹2,499 for 6 months, paid once, no auto-renewal.',
  alternates: { canonical: '/pro/' },
};

const PERKS = [
  `${PRO_LIMITS.fitChecksPerMonth} Job Fit checks a month (free: ${FREE_LIMITS.fitChecksPerMonth})`,
  `Up to ${PRO_LIMITS.resumes} résumés (free: ${FREE_LIMITS.resumes})`,
  `${PRO_LIMITS.interviewRoundsPerMonth} mock interview rounds a month (free: ${FREE_LIMITS.interviewRoundsPerMonth})`,
  'Pays once: no auto-renewal, nothing charged later',
];

export default function ProPage() {
  return (
    <div className="container-x py-14">
      <div className="mx-auto max-w-2xl text-center">
        <p className="eyebrow">NaukriSwitch Pro</p>
        <h1 className="mt-3 text-3xl font-bold sm:text-4xl">More of everything, for an active job search</h1>
        <ul className="mx-auto mt-8 max-w-md space-y-3 text-left">
          {PERKS.map((p) => (
            <li key={p} className="flex gap-3 text-ink-soft">
              <Icon name="check" className="mt-0.5 size-5 shrink-0 text-good" /> {p}
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-12">
        <ProCheckout />
      </div>
      <section id="limits" aria-labelledby="limits-title" className="mx-auto mt-16 max-w-3xl scroll-mt-24">
        <h2 id="limits-title" className="text-center text-2xl font-bold">Every limit, Free and Pro</h2>
        <p className="mt-2 text-center text-muted">A calendar month each. They come back on the 1st (India time).</p>
        <div className="mt-8 overflow-x-auto rounded-2xl border border-line bg-white shadow-card">
          <table className="w-full text-left">
            <caption className="sr-only">What the free plan and Pro include each month</caption>
            <thead>
              <tr className="border-b border-line text-sm">
                <th scope="col" className="px-4 py-4 sm:px-6 font-semibold text-muted">
                  A month
                </th>
                <th scope="col" className="px-4 py-4 sm:px-6 text-center font-semibold text-muted">
                  Free
                </th>
                <th scope="col" className="bg-brand-600 px-4 py-4 sm:px-6 text-center font-display font-semibold text-white">
                  Pro
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {PLAN_LIMITS.map((l) => (
                <tr key={l.feature}>
                  <th scope="row" className="px-4 py-3.5 sm:px-6 font-medium text-ink">
                    {l.label}
                  </th>
                  <td className="px-4 py-3.5 sm:px-6 text-center tabular-nums">
                    {l.free || (
                      <span className="text-muted/60">
                        –<span className="sr-only">None</span>
                      </span>
                    )}
                  </td>
                  <td className="bg-brand-50/60 px-4 py-3.5 sm:px-6 text-center font-semibold text-brand-700 tabular-nums">
                    {l.pro}
                    {'proDaily' in l ? <span className="block text-xs font-normal text-muted">at most {l.proDaily} a day</span> : null}
                  </td>
                </tr>
              ))}
              <tr>
                <th scope="row" className="px-4 py-3.5 sm:px-6 font-medium text-ink">
                  Résumés you keep at once
                </th>
                <td className="px-4 py-3.5 sm:px-6 text-center tabular-nums">{FREE_LIMITS.resumes}</td>
                <td className="bg-brand-50/60 px-4 py-3.5 sm:px-6 text-center font-semibold text-brand-700 tabular-nums">{PRO_LIMITS.resumes}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-sm text-muted">
          Skill sprint lessons and quizzes, the ATS score and the application tracker have no limit. Fair use: if an account’s AI use in a month is unusually heavy, AI
          help pauses until the 1st, and everything that doesn’t need AI keeps working.
        </p>
      </section>
    </div>
  );
}

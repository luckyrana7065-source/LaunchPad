import type { Metadata } from 'next';
import { Icon } from '@/components/icon';
import { ProCheckout } from '@/components/pro-checkout';
import { FREE_LIMITS, PRO_LIMITS } from '@/lib/site';

export const metadata: Metadata = {
  title: 'NaukriSwitch Pro',
  description: 'More Job Fit checks, résumés and mock interviews. ₹499 for a month or ₹2,499 for 6 months, paid once, no auto-renewal.',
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
    </div>
  );
}

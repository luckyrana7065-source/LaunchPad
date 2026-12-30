import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/icon';
import { LEGAL_ENTITY } from '../../../../../src/features/legal/entity.ts';
import { SITE } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Delete your account',
  description: 'How to delete your NaukriSwitch account and all its data, in the app or by email, and what happens to it.',
  alternates: { canonical: '/delete-account/' },
};

const subject = encodeURIComponent('Delete my NaukriSwitch account');
const body = encodeURIComponent('Please delete my NaukriSwitch account and all its data. I sign in with this email address.');

/**
 * Account deletion outside the app, which Google Play asks for: in the app first, else by email
 * from the address the person signs in with. What is erased follows the privacy notice.
 */
export default function DeleteAccountPage() {
  return (
    <div className="container-x py-14">
      <article className="max-w-3xl">
        <p className="eyebrow">NaukriSwitch</p>
        <h1 className="mt-3 text-3xl font-bold">Delete your NaukriSwitch account</h1>
        <p className="mt-4 text-lg text-muted">
          You can delete your account and everything in it at any time. It’s free, and you don’t need to give a reason.
        </p>

        <section className="card mt-10 p-6" aria-labelledby="in-app">
          <h2 id="in-app" className="flex items-center gap-2 text-2xl font-semibold">
            <Icon name="trash" className="size-6 text-brand-700" /> In the app (the quickest)
          </h2>
          <ol className="mt-4 list-decimal space-y-2 pl-6 leading-relaxed text-ink-soft">
            <li>Open NaukriSwitch and sign in.</li>
            <li>
              Go to <strong>Settings</strong>, then <strong>Delete my account</strong>.
            </li>
            <li>Confirm. Your account is deleted at once, and you’re signed out.</li>
          </ol>
          <p className="mt-4 text-sm text-muted">Want a copy first? Settings also lets you download all your data.</p>
        </section>

        <section className="card mt-6 p-6" aria-labelledby="by-email">
          <h2 id="by-email" className="flex items-center gap-2 text-2xl font-semibold">
            <Icon name="mail" className="size-6 text-brand-700" /> Without the app
          </h2>
          <p className="mt-4 leading-relaxed text-ink-soft">
            Deleted the app, or can’t sign in? Email us from the address you sign in with, and we’ll delete the account for you. We reply to confirm
            once it’s done, within {LEGAL_ENTITY.replyDays} days at the latest.
          </p>
          <a href={`mailto:${SITE.email}?subject=${subject}&body=${body}`} className="btn-primary mt-5 min-h-12 px-6 text-base">
            Email {SITE.email}
          </a>
          <p className="mt-4 text-sm text-muted">
            For your safety we only delete an account when the request comes from its own email address. Employers can close their employer account the same way,
            from their work email.
          </p>
        </section>

        <section className="mt-10" aria-labelledby="what">
          <h2 id="what" className="text-2xl font-semibold">What is deleted</h2>
          <ul className="mt-4 list-disc space-y-2 pl-6 leading-relaxed text-ink-soft">
            <li>Your account: your name, email, mobile number and how you sign in.</li>
            <li>Your career profile, quiz answers, skills and goals.</li>
            <li>Every résumé, every job you scanned or saved, your applications and notes.</li>
            <li>Your mock interviews, skill sprints and Job Fit results.</li>
          </ul>
          <p className="mt-4 leading-relaxed text-ink-soft">
            It’s erased from our live systems straight away, and from backups within {LEGAL_ENTITY.backupDays} days.
          </p>
        </section>

        <section className="mt-10" aria-labelledby="kept">
          <h2 id="kept" className="text-2xl font-semibold">What is kept</h2>
          <ul className="mt-4 list-disc space-y-2 pl-6 leading-relaxed text-ink-soft">
            <li>Counts of AI use and AI feedback, with nothing that links them to you, so they no longer identify you.</li>
            <li>
              For 30 days: how many free uses you had that month, under a scrambled code made from your email that can’t be turned back into it. Signing up
              again with the same email in those 30 days doesn’t restart the month’s free uses.
            </li>
            <li>If you paid for Pro: the payment record that tax law requires, held by our payment provider. It doesn’t include your résumé or career data.</li>
          </ul>
        </section>

        <p className="mt-14 border-t border-line pt-6 text-muted">
          More in our{' '}
          <Link href="/privacy/" className="font-semibold text-brand-700 hover:underline">
            Privacy notice
          </Link>
          .
        </p>
      </article>
    </div>
  );
}

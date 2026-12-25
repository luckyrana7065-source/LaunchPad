import type { Metadata } from 'next';
import Link from 'next/link';
import { PRICES, SITE } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Payments, cancellation and refunds',
  description: 'How NaukriSwitch Pro is paid for and delivered, cancellation, and our refund policy.',
  alternates: { canonical: '/refunds/' },
};

const SECTIONS: { heading: string; paragraphs: string[] }[] = [
  {
    heading: 'What you pay for',
    paragraphs: [
      `NaukriSwitch Pro is a pass: ₹${PRICES.proMonthly} for 1 month or ₹${PRICES.proSixMonths.toLocaleString('en-IN')} for 6 months. Prices are in Indian rupees and include any tax due.`,
      'You pay once, on naukriswitch.com/pro, by UPI, card or net banking through our payment service, Cashfree Payments. We never see your card, bank or UPI details.',
    ],
  },
  {
    heading: 'Delivery',
    paragraphs: [
      'Pro is a digital service: nothing is shipped. It turns on in the app as soon as the payment goes through, for the NaukriSwitch account you signed in with, on every phone you use it on.',
      `If Pro hasn’t turned on within an hour of paying, email ${SITE.email} with the payment reference from your receipt and we’ll turn it on.`,
    ],
  },
  {
    heading: 'Cancellation',
    paragraphs: [
      'There is nothing to cancel: a pass doesn’t renew by itself and nothing more is ever charged. Buy again only if you want more time; it’s added on after your current Pro ends.',
      'If you pay twice, both payments count: each one adds its time to your Pro.',
    ],
  },
  {
    heading: 'Refunds',
    paragraphs: [
      'Payments are final. We don’t refund a Pro pass once it’s bought, including for time you don’t use, so please try the free plan first.',
      'A payment that fails but still takes money from your account is returned by your bank or the payment service on its own, usually within 5 to 7 working days.',
      'Nothing in this policy takes away a right you have under Indian law.',
    ],
  },
];

export default function RefundsPage() {
  return (
    <div className="container-x py-14">
      <article className="max-w-3xl">
        <h1 className="text-3xl font-bold">Payments, cancellation and refunds</h1>
        {SECTIONS.map((s) => (
          <section key={s.heading} className="mt-10">
            <h2 className="text-2xl font-semibold">{s.heading}</h2>
            <div className="mt-4 space-y-4 leading-relaxed text-ink-soft">
              {s.paragraphs.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </section>
        ))}
        <p className="mt-14 border-t border-line pt-6 text-muted">
          Contact: {SITE.email}. See also our{' '}
          <Link href="/terms/" className="font-semibold text-brand-700 hover:underline">
            Terms of use
          </Link>{' '}
          and{' '}
          <Link href="/privacy/" className="font-semibold text-brand-700 hover:underline">
            Privacy notice
          </Link>
          .
        </p>
      </article>
    </div>
  );
}

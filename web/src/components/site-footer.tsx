import Link from 'next/link';
import { SITE } from '@/lib/site';
import { Logo } from './logo';

const COLUMNS = [
  {
    title: 'Job seekers',
    links: [
      { href: '/#features', label: 'Features' },
      { href: '/#job-fit', label: 'How Job Fit works' },
      { href: '/jobs/', label: 'Open jobs' },
      { href: '/#pricing', label: 'Pricing' },
      { href: '/#download', label: 'Get the app' },
    ],
  },
  {
    title: 'Employers',
    links: [
      { href: '/employers/', label: 'Post jobs free' },
      { href: '/employer/', label: 'Employer login' },
      { href: '/employers/#faq', label: 'Employer FAQ' },
    ],
  },
  {
    title: 'Company',
    links: [
      { href: '/privacy/', label: 'Privacy notice' },
      { href: '/terms/', label: 'Terms of use' },
      { href: '/refunds/', label: 'Payments and refunds' },
      { href: '/delete-account/', label: 'Delete your account' },
      { href: `mailto:${SITE.email}`, label: SITE.email },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="bg-night text-white/80">
      <div className="container-x grid gap-12 py-16 md:grid-cols-[1.3fr_2fr]">
        <div className="max-w-sm space-y-4">
          <Logo dark />
          <p className="text-[0.95rem] leading-relaxed text-white/70">
            The career coach for India’s job seekers: know your fit for any job, fix what’s missing, and apply with confidence.
          </p>
          <p className="text-sm text-white/50">Made in India 🇮🇳</p>
        </div>
        <div className="grid gap-8 sm:grid-cols-3">
          {COLUMNS.map((c) => (
            <div key={c.title}>
              <h2 className="font-display text-sm font-semibold tracking-wide text-lilac uppercase">{c.title}</h2>
              <ul className="mt-4 space-y-2.5">
                {c.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="text-[0.95rem] break-words text-white/75 transition hover:text-white">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-x flex flex-col gap-2 py-6 text-sm text-white/50 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} NaukriSwitch. All rights reserved.</p>
          <p>Your data is handled under India’s DPDP Act, 2023.</p>
        </div>
      </div>
    </footer>
  );
}

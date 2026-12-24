import type { Metadata } from 'next';
import Link from 'next/link';
import { FaqList, type Faq } from '@/components/faq';
import { Icon, type IconName } from '@/components/icon';
import { SectionHeading } from '@/components/section-heading';
import { SITE } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Post jobs free: for employers',
  description:
    'Post your jobs on NaukriSwitch for free by pasting their links. We publish them in the app and on the web, show each candidate their fit, and send applicants to your own careers page.',
  alternates: { canonical: '/employers/' },
};

const STEPS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'mail', title: 'Sign in with your work email', body: 'A one-time code to you@yourcompany.com proves you work there. No password to remember, no sales call.' },
  { icon: 'link', title: 'Paste your job links', body: 'The links of the jobs on your careers page or ATS: Greenhouse, Lever, Workday, Zoho Recruit, Keka, Darwinbox or your own site. Up to 50 a day.' },
  { icon: 'rocket', title: 'Publish', body: 'We read each post (title, skills, experience, pay, deadline) and publish it in the NaukriSwitch app and on our job board.' },
  { icon: 'users', title: 'Candidates apply on your site', body: 'Each candidate sees how well they fit before applying. Apply opens your own page, so applicants arrive in the ATS you already use.' },
];

const BENEFITS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'target', title: 'Better-matched applicants', body: 'Candidates see their Job Fit and the must-have skills they lack before they apply, so fewer apply blind.' },
  { icon: 'building', title: 'Nothing new to learn', body: 'No job form to fill in and no new inbox. Your careers page stays the source of truth.' },
  { icon: 'refresh', title: 'Stays up to date by itself', body: 'Jobs past their deadline close on their own, and we check every day that each job page is still open.' },
  { icon: 'shield', title: 'Only real companies', body: 'Every employer is verified by a work email at the company’s domain, and new jobs are reviewed before they go live.' },
  { icon: 'search', title: 'Found on the web too', body: 'Each job gets its own page on naukriswitch.com, marked up so search engines can list it in job results.' },
  { icon: 'rupee', title: 'Free', body: 'Posting jobs costs nothing. There’s no limit on how many people can see or apply to them.' },
];

const FAQS: Faq[] = [
  { q: 'What does it cost?', a: 'Nothing. Posting jobs on NaukriSwitch is free.' },
  {
    q: 'Which links work?',
    a: 'The page of one job on your careers site or ATS. Most ATS pages include the job in a standard format we read directly. Where a site doesn’t let us read its pages (LinkedIn and Naukri, for example), paste the job’s text instead and we’ll use that.',
  },
  {
    q: 'Why do I need a work email?',
    a: 'So candidates can trust every job here. Your email must be at your company’s website domain (you@acme.com for acme.com). Personal addresses like Gmail can’t verify a company.',
  },
  {
    q: 'How long until a job is live?',
    a: 'Reading a link takes seconds once you press Publish. A new company’s first jobs are reviewed by our team, usually within a working day; trusted companies go live straight away.',
  },
  {
    q: 'Do I receive applications on NaukriSwitch?',
    a: 'No. Apply takes candidates to your own job page, so applications arrive wherever they do today. NaukriSwitch never stands between you and the candidate.',
  },
  {
    q: 'Can I see who viewed or applied?',
    a: 'Not yet. Today the portal shows your jobs and where each one is. We will not share candidates’ data with employers unless candidates agree to it.',
  },
  {
    q: 'How do I take a job down?',
    a: 'In the portal, mark the job filled and it leaves the app and the job board at once. Jobs also close by themselves after their deadline, or when their page disappears from your site.',
  },
];

export default function EmployersPage() {
  return (
    <>
      <section className="relative overflow-hidden bg-ink text-white">
        <div aria-hidden className="absolute -top-32 right-0 size-[36rem] rounded-full bg-brand-600/40 blur-3xl" />
        <div aria-hidden className="absolute bottom-0 -left-20 size-80 rounded-full bg-spark/20 blur-3xl" />
        <div className="container-x relative grid items-center gap-14 py-20 lg:grid-cols-[1.2fr_1fr] lg:py-28">
          <div className="min-w-0 animate-rise">
            <p className="text-sm font-semibold tracking-wide text-lilac uppercase">NaukriSwitch for employers</p>
            <h1 className="mt-4 text-[2.5rem] leading-[1.06] font-extrabold sm:text-6xl">Post your jobs in a minute. Free.</h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/75 sm:text-xl">
              Paste the links of jobs on your careers page. We publish them where job seekers check their fit, and send every applicant to your own site.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/employer/" className="btn-spark min-h-12 px-6 text-base">
                Post jobs free <Icon name="arrow" className="size-4" />
              </Link>
              <a href={`mailto:${SITE.employersEmail}`} className="btn-on-dark min-h-12 px-6 text-base">
                Talk to us
              </a>
            </div>
          </div>
          <div aria-hidden className="min-w-0 animate-rise rounded-3xl border border-white/10 bg-white/5 p-5 backdrop-blur [animation-delay:0.15s]">
            <div className="rounded-2xl bg-white p-5 text-ink shadow-lift">
              <p className="text-sm font-semibold text-muted">Add job links</p>
              <div className="mt-3 space-y-2 rounded-xl border border-line bg-paper p-3 font-mono text-[0.78rem] text-ink-soft">
                <p className="truncate">https://careers.acme.com/jobs/data-analyst</p>
                <p className="truncate">https://jobs.lever.co/acme/frontend-engineer</p>
                <p className="truncate">https://boards.greenhouse.io/acme/jobs/4821</p>
              </div>
              <div className="mt-4 flex h-11 items-center justify-center gap-2 rounded-full bg-brand-600 text-sm font-semibold text-white">
                <Icon name="rocket" className="size-4" /> Publish to NaukriSwitch
              </div>
              <ul className="mt-5 space-y-2.5 text-sm">
                {[
                  ['Data Analyst', 'Live', 'bg-good-soft text-good'],
                  ['Frontend Engineer', 'Live', 'bg-good-soft text-good'],
                  ['Sales Associate', 'Reading…', 'bg-brand-50 text-brand-700'],
                ].map(([t, s, c]) => (
                  <li key={t} className="flex items-center justify-between rounded-xl border border-line px-3 py-2.5">
                    <span className="font-medium">{t}</span>
                    <span className={`chip ${c}`}>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="container-x py-24" aria-labelledby="steps">
        <SectionHeading id="steps" eyebrow="How it works" title="Four steps, no forms" />
        <ol className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card p-6">
              <span className="flex size-11 items-center justify-center rounded-xl bg-brand-600 text-white">
                <Icon name={s.icon} className="size-5" />
              </span>
              <p className="mt-5 text-sm font-semibold text-brand-600">Step {i + 1}</p>
              <h3 className="mt-1 text-lg font-semibold">{s.title}</h3>
              <p className="mt-2 leading-relaxed text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-white py-24" aria-labelledby="why">
        <div className="container-x">
          <SectionHeading id="why" eyebrow="Why post here" title="Applicants who know they fit" />
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {BENEFITS.map((b) => (
              <div key={b.title} className="rounded-2xl border border-line bg-paper p-7">
                <span className="flex size-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <Icon name={b.icon} className="size-5" />
                </span>
                <h3 className="mt-5 text-lg font-semibold">{b.title}</h3>
                <p className="mt-2 leading-relaxed text-muted">{b.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="faq" className="container-x py-24" aria-labelledby="emp-faq">
        <SectionHeading id="emp-faq" eyebrow="Questions" title="Employer FAQ" />
        <FaqList items={FAQS} />
        <div className="mt-14 text-center">
          <Link href="/employer/" className="btn-primary min-h-12 px-6 text-base">
            Post your first job <Icon name="arrow" className="size-4" />
          </Link>
        </div>
      </section>
    </>
  );
}

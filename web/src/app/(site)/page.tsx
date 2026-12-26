import Link from 'next/link';
import { FaqList, type Faq } from '@/components/faq';
import { FeatureVisual, type FeatureVisualName } from '@/components/feature-visuals';
import { Icon, type IconName } from '@/components/icon';
import { LatestJobs } from '@/components/latest-jobs';
import { PhoneMockup } from '@/components/phone-mockup';
import { SectionHeading } from '@/components/section-heading';
import { StoreButtons } from '@/components/store-buttons';
import { FREE_LIMITS, planLimit, PRICES, PRO_LIMITS, SHOW_WAITLIST, SITE } from '@/lib/site';

// Served from the CDN; rebuilt in the background at most every 5 minutes for the latest jobs.
export const revalidate = 300;

const SOURCES = ['LinkedIn', 'Naukri', 'Indeed', 'Instahyre', 'WhatsApp forwards', 'Company careers pages', 'Campus placement mails'];

const STEPS: { icon: IconName; title: string; body: string }[] = [
  {
    icon: 'scan',
    title: 'Scan any job, or pick one here',
    body: 'Take a screenshot of a post on LinkedIn or Naukri, paste its text or a WhatsApp forward, or open a job a verified company posted on NaukriSwitch.',
  },
  {
    icon: 'target',
    title: 'See your Job Fit in seconds',
    body: 'A score from 0 to 100 with every reason shown: the must-have skills you have and miss, your relevant years, role, education and location, and any deal-breaker.',
  },
  {
    icon: 'rocket',
    title: 'Close the gap, then apply',
    body: 'Tailor your résumé for that job, learn the missing skill in short daily sprints, rehearse its interview, then apply on the company’s own site and track it.',
  },
];

const FEATURES: { icon: IconName; visual: FeatureVisualName; title: string; body: string; tag?: string }[] = [
  {
    icon: 'target',
    visual: 'fit',
    title: 'Job Fit, on any job',
    body: 'Tap “Check your Job Fit” on a job here, or scan one from anywhere: one honest number for how well you match, and exactly why. The same résumé and the same job always give the same score.',
    tag: 'Our core',
  },
  {
    icon: 'resume',
    visual: 'resume',
    title: 'ATS-ready résumé builder',
    body: 'Build a clean résumé that applicant tracking systems can read, see its ATS score as you type, and make a tailored copy for each job in a tap.',
  },
  {
    icon: 'mic',
    visual: 'interview',
    title: 'Mock interviews for that job',
    body: 'Practise the questions this job is likely to ask, answer them in your own words, and get a scored debrief with the one thing to work on next.',
  },
  {
    icon: 'bolt',
    visual: 'sprint',
    title: 'Daily skill sprints',
    body: 'Short daily lessons and checks for the skills your target jobs ask for and you don’t have yet, so your fit goes up week by week.',
  },
  {
    icon: 'board',
    visual: 'tracker',
    title: 'Application tracker',
    body: 'Every job you’re chasing, from saved to offer, as a list or a board, with follow-up and interview reminders on your phone.',
  },
  {
    icon: 'compass',
    visual: 'career',
    title: 'Career path finder',
    body: 'Not sure which role suits you? A short quiz suggests roles that match your interests and skills, and what to learn for each.',
  },
];

const FIT_PARTS = [
  { label: 'Must-have skills', entry: 38, senior: 28, note: 'Shown in a job counts more than listed' },
  { label: 'Nice-to-have skills', entry: 12, senior: 10, note: 'The extras that set you apart' },
  { label: 'Relevant experience', entry: 8, senior: 20, note: 'Only years in related roles' },
  { label: 'Role fit', entry: 7, senior: 20, note: 'Past titles, level, leadership' },
  { label: 'Education', entry: 15, senior: 5, note: 'Degree, field, qualifications' },
  { label: 'Keywords and industry', entry: 10, senior: 7, note: 'The post’s key terms' },
  { label: 'Location', entry: 10, senior: 10, note: 'Can you work where it is?' },
];

const COMPARE: { row: string; us: boolean; builders: boolean; portals: boolean }[] = [
  { row: 'Fit score for a job from anywhere: a screenshot, text or link', us: true, builders: false, portals: false },
  { row: 'Shows exactly which skills you have and miss, and why', us: true, builders: false, portals: false },
  { row: 'Résumé tailored to each job, with an ATS score', us: true, builders: true, portals: false },
  { row: 'Mock interview for that exact job', us: true, builders: false, portals: false },
  { row: 'Daily lessons for the skills you’re missing', us: true, builders: false, portals: false },
  { row: 'Tracker with follow-up and interview reminders', us: true, builders: false, portals: false },
  { row: 'Open jobs, applied for on the company’s own site', us: true, builders: false, portals: true },
  { row: 'Made for Indian hiring: LPA salaries, notice periods, freshers and switchers', us: true, builders: false, portals: true },
];

const FAQS: Faq[] = [
  {
    q: 'Is NaukriSwitch free?',
    a: `Yes, to start. The free plan includes ${FREE_LIMITS.fitChecksPerMonth} Job Fit checks a month (checking a job posted here or scanning one from anywhere each use one), ${FREE_LIMITS.resumes} résumés, ${FREE_LIMITS.interviewRoundsPerMonth} mock interview round a month, skill sprints and the tracker. Pro, for heavier job searches, is coming soon at ₹${PRICES.proMonthly} a month.`,
  },
  {
    q: 'Which jobs can I check my fit for?',
    a: 'Any job you find. Take a screenshot of a post on LinkedIn, Naukri, Indeed or a careers page, or paste its text or a WhatsApp forward. Jobs listed on NaukriSwitch need no scan: check your Job Fit on them in a tap.',
  },
  {
    q: 'How is Job Fit worked out? Is it just AI guessing?',
    a: 'No. AI only reads the job post into a list of requirements. The score itself comes from fixed rules: seven parts (must-have skills, nice-to-have skills, relevant experience, role fit, education, keywords and location), weighted by the job’s level, minus any deal-breakers. You see every part, so you know what to fix.',
  },
  {
    q: 'Does NaukriSwitch apply to jobs for me?',
    a: 'No, and on purpose. You apply on the company’s own site, with a résumé tailored for that job. Mass auto-applying gets candidates ignored; we help you send fewer, stronger applications.',
  },
  {
    q: 'Can employers see my profile or résumé?',
    a: 'No. Employers only post jobs. They see nothing about you unless you apply to them yourself. We never sell your data.',
  },
  {
    q: 'Is it for freshers or for people switching jobs?',
    a: 'Both. The Job Fit weights change with the job’s level: for entry-level jobs, skills and education count most; for senior ones, what you have done and at what level.',
  },
  {
    q: 'Who can post jobs on NaukriSwitch?',
    a: 'Only verified companies. An employer signs in with an email at the company’s own domain, and new jobs are checked before they go live. NaukriSwitch also lists openings it found on company careers sites, marked “Found by NaukriSwitch”. See the page for employers.',
  },
];

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60rem_30rem_at_80%_-10%,rgb(180_213_247/0.55),transparent),radial-gradient(40rem_24rem_at_-10%_10%,rgb(255_122_69/0.12),transparent)]" />
        <div className="container-x grid items-center gap-14 pt-14 pb-20 md:pt-20 lg:grid-cols-[1.1fr_1fr] lg:pb-28">
          <div className="min-w-0 animate-rise">
            <p className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/80 px-3 py-1.5 text-sm font-medium text-brand-700">
              <span className="size-2 rounded-full bg-spark-deep" /> Made for India’s job seekers
            </p>
            <h1 className="mt-6 text-4xl leading-[1.1] font-bold text-ink sm:text-5xl lg:text-[3.4rem]">
              Know your fit <span className="text-brand-600">before</span> you apply.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
              NaukriSwitch reads any job post, from a LinkedIn screenshot to a WhatsApp forward, and shows how well you match, what’s missing and how to close the gap. Then it tailors your résumé, rehearses the interview and tracks every application.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="#download" className="btn-primary min-h-12 px-6 text-base">
                Get NaukriSwitch free <Icon name="arrow" className="size-4" />
              </Link>
              <Link href="/jobs/" className="btn-ghost min-h-12 px-6 text-base">
                Browse open jobs
              </Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-ink-soft">
              {['Free to start', 'Every score explained', 'Your data never sold'].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <Icon name="check" className="size-4 text-good" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0 animate-rise [animation-delay:0.15s]">
            <PhoneMockup />
          </div>
        </div>
      </section>

      {/* Works with */}
      <section aria-label="Works with the jobs you already find" className="border-y border-line bg-white">
        <div className="container-x flex flex-col items-center gap-4 py-7 md:flex-row md:justify-between">
          <p className="shrink-0 text-sm font-semibold text-ink-soft">Check your fit for jobs from</p>
          <ul className="flex flex-wrap justify-center gap-2">
            {SOURCES.map((s) => (
              <li key={s} className="rounded-full border border-line bg-paper px-3.5 py-1.5 text-sm text-ink-soft">
                {s}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* How it works */}
      <section className="container-x py-24" aria-labelledby="how">
        <SectionHeading id="how" eyebrow="How it works" title="From “should I apply?” to a strong application">
          Most applications fail before a person reads them. NaukriSwitch tells you where you stand first, and helps you fix it.
        </SectionHeading>
        <ol className="mt-14 grid gap-6 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card relative p-7">
              <span className="absolute top-6 right-6 font-display text-5xl font-extrabold text-brand-50">{i + 1}</span>
              <span className="flex size-12 items-center justify-center rounded-xl bg-brand-600 text-white shadow-[0_10px_20px_-10px_rgb(10_102_194/0.8)]">
                <Icon name={s.icon} className="size-6" />
              </span>
              <h3 className="mt-6 text-xl font-semibold">{s.title}</h3>
              <p className="mt-3 leading-relaxed text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Features */}
      <section id="features" className="bg-white py-24" aria-labelledby="features-title">
        <div className="container-x">
          <SectionHeading id="features-title" eyebrow="Everything in one app" title="Your whole job search, coached">
            Six tools that work together around the job you want, instead of six apps that don’t know about each other.
          </SectionHeading>
          <div className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <article key={f.title} className="group relative flex flex-col overflow-hidden rounded-xl border border-line bg-white shadow-card transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lift">
                <FeatureVisual name={f.visual} />
                {f.tag ? <span className="chip absolute top-3 left-3 bg-spark text-white shadow-card">{f.tag}</span> : null}
                <div className="p-7 pt-6">
                  <h3 className="flex items-center gap-3 text-xl font-semibold">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition group-hover:bg-brand-600 group-hover:text-white">
                      <Icon name={f.icon} className="size-5" />
                    </span>
                    {f.title}
                  </h3>
                  <p className="mt-3 leading-relaxed text-muted">{f.body}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Job Fit, explained */}
      <section id="job-fit" className="container-x py-24" aria-labelledby="fit-title">
        <div className="grid items-start gap-14 lg:grid-cols-[1fr_1.15fr]">
          <div className="lg:sticky lg:top-28">
            <SectionHeading id="fit-title" center={false} eyebrow="No black box" title="A score you can check, point by point">
              <p>
                AI reads the job post. The score comes from fixed rules, the way HR matching systems weigh candidates, so the same résumé and job always give the same number.
              </p>
              <p className="mt-4">
                Each part is shown with its weight for that job. Deal-breakers, like a required degree you don’t have or far fewer years than asked, are flagged and lower the score, so you never waste an application.
              </p>
            </SectionHeading>
            <Link href="#download" className="btn-primary mt-8">
              See your Job Fit <Icon name="arrow" className="size-4" />
            </Link>
          </div>
          <div className="card overflow-hidden">
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-6 border-b border-line bg-paper px-6 py-4 text-xs font-semibold tracking-wide text-muted uppercase">
              <span>What counts</span>
              <span className="w-16 text-right">Fresher job</span>
              <span className="w-16 text-right">Senior job</span>
            </div>
            <ul className="divide-y divide-line">
              {FIT_PARTS.map((p) => (
                <li key={p.label} className="grid grid-cols-[1fr_auto_auto] items-center gap-x-6 px-6 py-4">
                  <div>
                    <p className="font-semibold text-ink">{p.label}</p>
                    <p className="text-sm text-muted">{p.note}</p>
                    <div className="mt-2 flex h-1.5 gap-1" aria-hidden>
                      <span className="rounded-full bg-brand-600" style={{ width: `${p.entry * 2}%` }} />
                      <span className="rounded-full bg-spark" style={{ width: `${p.senior * 2}%` }} />
                    </div>
                  </div>
                  <span className="w-16 text-right font-display text-lg font-semibold text-brand-700">{p.entry}%</span>
                  <span className="w-16 text-right font-display text-lg font-semibold text-spark-ink">{p.senior}%</span>
                </li>
              ))}
            </ul>
            <p className="border-t border-line bg-paper px-6 py-4 text-sm text-muted">
              Weights move with the job’s level: skills and education matter most for freshers; experience and role for senior hires. Mid-level jobs sit in between.
            </p>
          </div>
        </div>
      </section>

      {/* Open jobs */}
      <section className="border-y border-line bg-[linear-gradient(180deg,#eaf3fc,transparent)] py-24" aria-labelledby="jobs-title">
        <div className="container-x">
          <SectionHeading id="jobs-title" eyebrow="Open jobs" title="Open jobs, and your fit in a tap">
            Jobs from verified companies, and openings NaukriSwitch found on company careers sites, each marked. In the app, check your Job Fit on any of them, and Apply takes you straight to the company’s own page: no middlemen, no spam.
          </SectionHeading>
          <LatestJobs />
        </div>
      </section>

      {/* Comparison */}
      <section className="container-x py-24" aria-labelledby="compare-title">
        <SectionHeading id="compare-title" eyebrow="Why NaukriSwitch" title="More than a résumé builder. Not another job portal.">
          Résumé builders stop at the résumé. Job portals stop at the listing. NaukriSwitch covers the part in between, where most applications are won or lost.
        </SectionHeading>
        <div className="relative mt-12 overflow-x-auto rounded-2xl border border-line bg-white shadow-card">
          <table className="w-full min-w-[40rem] text-left">
            <caption className="sr-only">What NaukriSwitch does compared with typical résumé builders and job portals</caption>
            <thead>
              <tr className="border-b border-line text-sm">
                <th scope="col" className="px-6 py-5 font-semibold text-muted">
                  What you get
                </th>
                <th scope="col" className="bg-brand-600 px-6 py-5 text-center font-display font-semibold text-white">
                  NaukriSwitch
                </th>
                <th scope="col" className="px-6 py-5 text-center font-semibold text-muted">
                  Résumé builders
                </th>
                <th scope="col" className="px-6 py-5 text-center font-semibold text-muted">
                  Job portals
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {COMPARE.map((r) => (
                <tr key={r.row}>
                  <th scope="row" className="px-6 py-4 font-medium text-ink">
                    {r.row}
                  </th>
                  {[r.us, r.builders, r.portals].map((v, i) => (
                    <td key={i} className={`px-6 py-4 text-center ${i === 0 ? 'bg-brand-50/60' : ''}`}>
                      {v ? <Icon name="check" className={`mx-auto size-5 ${i === 0 ? 'text-brand-700' : 'text-good'}`} label="Yes" /> : <span className="text-muted/60">–<span className="sr-only">No</span></span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Employers band */}
      <section className="container-x pb-24" aria-labelledby="hiring-title">
        <div className="bg-hero relative overflow-hidden rounded-2xl px-8 py-14 text-white sm:px-14">
          <div aria-hidden className="absolute -top-24 -right-16 size-80 rounded-full bg-brand-600/50 blur-3xl" />
          <div aria-hidden className="absolute -bottom-24 left-1/3 size-64 rounded-full bg-spark/25 blur-3xl" />
          <div className="relative grid items-center gap-10 lg:grid-cols-[1.4fr_1fr]">
            <div>
              <p className="text-sm font-semibold tracking-wide text-lilac uppercase">For employers</p>
              <h2 id="hiring-title" className="mt-3 text-2xl font-bold sm:text-3xl">
                Hiring? Post jobs free by pasting a link.
              </h2>
              <p className="mt-4 max-w-xl text-lg leading-relaxed text-white/75">
                Paste the links of jobs on your careers page. We read each one, publish it in the app and on this site, and show candidates their fit before they apply. Applicants come to your own careers page or ATS.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col lg:items-end">
              <Link href="/employer/" className="btn-spark min-h-12 px-6 text-base">
                Post a job <Icon name="arrow" className="size-4" />
              </Link>
              <Link href="/employers/" className="btn-on-dark min-h-12 px-6 text-base">
                How it works for employers
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="bg-white py-24" aria-labelledby="pricing-title">
        <div className="container-x">
          <SectionHeading id="pricing-title" eyebrow="Pricing" title="Free to start. Fair when you need more.">
            Prices in rupees, with no hidden fees and no auto-applying to hundreds of jobs on your behalf.
          </SectionHeading>
          <div className="mx-auto mt-14 grid max-w-4xl gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-line bg-white p-8 shadow-card">
              <h3 className="text-xl font-semibold">Free</h3>
              <p className="mt-4 font-display text-4xl font-bold">₹0</p>
              <p className="mt-1 text-sm text-muted">Forever, no card needed</p>
              <ul className="mt-8 space-y-3">
                {[
                  `${FREE_LIMITS.fitChecksPerMonth} Job Fit checks a month, scans included`,
                  `${FREE_LIMITS.resumes} résumés with ATS score and tailoring`,
                  `${FREE_LIMITS.interviewRoundsPerMonth} mock interview round a month`,
                  'Daily skill sprints',
                  'Application tracker and reminders',
                ].map((t) => (
                  <li key={t} className="flex gap-3">
                    <Icon name="check" className="mt-0.5 size-5 shrink-0 text-good" /> {t}
                  </li>
                ))}
              </ul>
              <Link href="#download" className="btn-ghost mt-8 w-full">
                Get started free
              </Link>
            </div>
            <div className="relative rounded-2xl bg-brand-600 p-8 text-white shadow-lift">
              <h3 className="text-xl font-semibold">Pro</h3>
              <p className="mt-4 font-display text-4xl font-bold">
                ₹{PRICES.proMonthly}
                <span className="text-lg font-medium text-white/70"> / month</span>
              </p>
              <p className="mt-1 text-sm text-white/75">
                or ₹{PRICES.proSixMonths.toLocaleString('en-IN')} for 6 months (save ₹{(PRICES.proMonthly * 6 - PRICES.proSixMonths).toLocaleString('en-IN')})
              </p>
              <ul className="mt-8 space-y-3">
                {[
                  'Everything in Free',
                  `${PRO_LIMITS.fitChecksPerMonth} Job Fit checks a month`,
                  `Up to ${PRO_LIMITS.resumes} résumés, ${planLimit('resume_tailor').pro} tailored a month`,
                  `${PRO_LIMITS.interviewRoundsPerMonth} mock interview rounds a month`,
                  `${planLimit('resume_rewrite').pro} bullet rewrites a month`,
                  'For an active, high-volume job search',
                ].map((t) => (
                  <li key={t} className="flex gap-3">
                    <Icon name="check" className="mt-0.5 size-5 shrink-0 text-lilac" /> {t}
                  </li>
                ))}
              </ul>
              <Link href="/pro/" className="btn mt-8 w-full bg-white text-brand-700 hover:bg-brand-50">
                Get Pro
              </Link>
              <p className="mt-3 text-center text-xs text-white/70">Paid once on this website. No auto-renewal.</p>
            </div>
          </div>
          <p className="mt-8 text-center">
            <Link href="/pro/#limits" className="font-medium text-brand-700 underline-offset-4 hover:underline">
              See every limit, Free and Pro
            </Link>
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="container-x py-24" aria-labelledby="faq-title">
        <SectionHeading id="faq-title" eyebrow="Questions" title="Good to know" />
        <FaqList items={FAQS} />
      </section>

      {/* Download */}
      <section id="download" className="container-x pb-24" aria-labelledby="download-title">
        <div className="relative overflow-hidden rounded-2xl border border-brand-200 bg-[linear-gradient(135deg,#eaf3fc,#ffffff_60%,#fff4ee)] px-8 py-14 text-center sm:px-14">
          {/* eslint-disable-next-line @next/next/no-img-element -- an SVG needs no resizing */}
          <img src="/favicon.svg" alt="" width={64} height={64} className="mx-auto size-16 rounded-2xl" />
          <h2 id="download-title" className="mx-auto mt-6 max-w-2xl text-2xl font-bold sm:text-3xl">
            Your next job starts with knowing where you stand.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-muted">NaukriSwitch for Android and iPhone. Free to start.</p>
          {SHOW_WAITLIST && (
            <div className="mt-8">
              <a href={SITE.waitlistUrl} target="_blank" rel="noopener" className="btn-primary min-h-12 px-6 text-base">
                Join the waitlist <Icon name="arrow" className="size-4" />
              </a>
              <p className="mx-auto mt-3 max-w-md text-sm text-muted">
                We’ll email you the day it’s out. Tick the beta box on the form to try it before everyone else.
              </p>
            </div>
          )}
          <StoreButtons className="mt-8 justify-center" />
        </div>
      </section>
    </>
  );
}

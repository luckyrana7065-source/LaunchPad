'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { errorCode, errorMessage } from '@/lib/errors';
import { employmentLabel, formatDeadline, formatExperience, formatPosted, formatSalary, workModeLabel } from '@/lib/format';
import { getPublicJob } from '@/lib/jobs-api';
import { jobPostingJsonLd, jsonLdScript, type PublicJob } from '@/lib/jobs';
import { SITE } from '@/lib/site';
import { isConfigured } from '@/lib/supabase';
import { Icon, type IconName } from './icon';
import { StoreButtons } from './store-buttons';

type Load = { state: 'loading' } | { state: 'ready'; job: PublicJob } | { state: 'missing' } | { state: 'error'; message: string };

/** One job's page (/jobs/view/?id=…): the full post, its facts, Apply, and JobPosting markup for search. */
export function JobView() {
  const [load, setLoad] = useState<Load>(isConfigured ? { state: 'loading' } : { state: 'missing' });

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id') ?? '';
    if (!isConfigured) return;
    getPublicJob(id)
      .then((job) => {
        setLoad(job ? { state: 'ready', job } : { state: 'missing' });
        if (job) document.title = `${job.title}${job.company_name ? ` at ${job.company_name}` : ''} | NaukriSwitch`;
      })
      .catch(async (e) => setLoad({ state: 'error', message: errorMessage(await errorCode(e)) }));
  }, []);

  if (load.state === 'loading') {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading the job">
        <div className="h-10 w-2/3 animate-pulse rounded-xl bg-brand-50" />
        <div className="h-5 w-1/3 animate-pulse rounded-lg bg-brand-50" />
        <div className="card mt-8 h-72 animate-pulse" />
      </div>
    );
  }
  if (load.state !== 'ready') {
    return (
      <div className="card mx-auto flex max-w-xl flex-col items-center gap-3 p-10 text-center">
        <Icon name="briefcase" className="size-8 text-brand-600" />
        <h1 className="font-display text-2xl font-semibold">{load.state === 'error' ? 'We couldn’t load this job' : 'This job has closed'}</h1>
        <p className="text-muted">{load.state === 'error' ? load.message : 'The company is no longer taking applications for it, or the link is wrong.'}</p>
        <Link href="/jobs/" className="btn-primary mt-2">
          See open jobs
        </Link>
      </div>
    );
  }

  const { job } = load;
  const salary = formatSalary(job);
  const deadline = formatDeadline(job.deadline);
  const facts: { icon: IconName; label: string; value: string | null }[] = [
    { icon: 'pin', label: 'Location', value: [job.location, workModeLabel(job.work_mode)].filter(Boolean).join(' · ') || null },
    { icon: 'rupee', label: 'Pay', value: salary },
    { icon: 'briefcase', label: 'Experience', value: formatExperience(job.experience_min, job.experience_max) },
    { icon: 'clock', label: 'Type', value: employmentLabel(job.employment_type) },
    { icon: 'resume', label: 'Education', value: job.education },
  ];

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_22rem]">
      <article>
        <Link href="/jobs/" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
          <Icon name="arrow" className="size-4 rotate-180" /> All open jobs
        </Link>
        <div className="mt-6 flex items-start gap-4">
          <div aria-hidden className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-brand-50 font-display text-2xl font-bold text-brand-700">
            {(job.company_name ?? job.title).charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="text-3xl leading-tight font-bold sm:text-4xl">{job.title}</h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 text-muted">
              <span className="font-semibold text-ink-soft">{job.company_name ?? job.company_domain}</span>
              <span className="chip bg-good-soft text-good">
                <Icon name="shield" className="size-3.5" /> Verified company
              </span>
              <span className="text-sm">Posted {formatPosted(job.created_at).toLowerCase()}</span>
            </p>
          </div>
        </div>

        <dl className="card mt-8 grid gap-x-6 gap-y-5 p-6 sm:grid-cols-2">
          {facts
            .filter((f) => f.value)
            .map((f) => (
              <div key={f.label} className="flex gap-3">
                <Icon name={f.icon} className="mt-0.5 size-5 shrink-0 text-brand-600" />
                <div>
                  <dt className="text-xs font-semibold tracking-wide text-muted uppercase">{f.label}</dt>
                  <dd className="mt-0.5 font-medium text-ink">{f.value}</dd>
                </div>
              </div>
            ))}
        </dl>

        {job.required_skills.length || job.preferred_skills.length ? (
          <section className="mt-10" aria-labelledby="skills">
            <h2 id="skills" className="text-xl font-semibold">
              Skills
            </h2>
            {job.required_skills.length ? (
              <>
                <h3 className="mt-4 text-sm font-semibold text-ink-soft">Must have</h3>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {job.required_skills.map((s) => (
                    <li key={s} className="chip bg-brand-50 px-3 py-1.5 text-sm text-brand-700">
                      {s}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            {job.preferred_skills.length ? (
              <>
                <h3 className="mt-4 text-sm font-semibold text-ink-soft">Nice to have</h3>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {job.preferred_skills.map((s) => (
                    <li key={s} className="chip border border-line bg-white px-3 py-1.5 text-sm text-ink-soft">
                      {s}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </section>
        ) : null}

        {job.description_text ? (
          <section className="mt-10" aria-labelledby="about">
            <h2 id="about" className="text-xl font-semibold">
              About the job
            </h2>
            <div className="mt-4 space-y-4 leading-relaxed whitespace-pre-line text-ink-soft">{job.description_text}</div>
          </section>
        ) : null}
      </article>

      <aside className="lg:pt-14">
        <div className="space-y-4 lg:sticky lg:top-24">
          <div className="card p-6">
            {deadline ? <p className={`text-sm font-semibold ${deadline === 'Closes today' ? 'text-warn' : 'text-ink-soft'}`}>{deadline}</p> : null}
            {job.apply_url ? (
              <a href={job.apply_url} target="_blank" rel="noopener nofollow" className="btn-primary mt-3 w-full min-h-12 text-base">
                Apply on company site <Icon name="external" className="size-4" />
              </a>
            ) : null}
            <p className="mt-3 text-xs leading-relaxed text-muted">You’ll apply on {job.company_domain ? `the company’s own site (${job.company_domain})` : 'the company’s own site'}. NaukriSwitch never charges candidates to apply.</p>
          </div>
          <div className="rounded-2xl bg-ink p-6 text-white">
            <p className="flex items-center gap-2 font-display text-lg font-semibold">
              <Icon name="target" className="size-5 text-spark" /> What’s your fit?
            </p>
            <p className="mt-2 text-sm leading-relaxed text-white/75">
              Open this job in the NaukriSwitch app to see your Job Fit, the skills you’re missing, a résumé tailored for it and a mock interview.
            </p>
            <StoreButtons className="mt-4 [&>*]:min-w-0 [&>*]:flex-1 [&>*]:border-white/25 [&>*]:text-white" />
          </div>
        </div>
      </aside>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(jobPostingJsonLd(job, SITE.url)) }} />
    </div>
  );
}

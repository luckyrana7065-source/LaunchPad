import Link from 'next/link';
import { employmentLabel, formatDeadline, formatExperience, formatPosted, formatSalary, workModeLabel } from '@/lib/format';
import { jobPostingJsonLd, jsonLdScript, type PublicJob } from '@/lib/jobs';
import { SITE } from '@/lib/site';
import { CompanyMark } from './company-mark';
import { Icon, type IconName } from './icon';
import { JobDescription } from './job-description';
import { StoreButtons } from './store-buttons';
import { Wrappable } from './wrappable';

/**
 * One job's page: the full post, its facts, Apply, and JobPosting markup for search engines (in the HTML itself).
 * The columns can shrink (min-w-0) and a long title wraps after its slashes (Wrappable), or inside a
 * word if it must (wrap-anywhere): a board's title such as "(Linux/Network Troubleshooting/Automation)"
 * must not push the page past a phone's edge.
 */
export function JobDetail({ job, now }: { job: PublicJob; now: Date }) {
  const salary = formatSalary(job);
  const deadline = formatDeadline(job.deadline, now);
  const facts: { icon: IconName; label: string; value: string | null }[] = [
    { icon: 'pin', label: 'Location', value: [job.location, workModeLabel(job.work_mode)].filter(Boolean).join(' · ') || null },
    { icon: 'rupee', label: 'Pay', value: salary },
    { icon: 'briefcase', label: 'Experience', value: formatExperience(job.experience_min, job.experience_max) },
    { icon: 'clock', label: 'Type', value: employmentLabel(job.employment_type) },
    { icon: 'resume', label: 'Education', value: job.education },
  ];

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_22rem]">
      <article className="min-w-0">
        <Link href="/jobs/" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
          <Icon name="arrow" className="size-4 rotate-180" /> All open jobs
        </Link>
        <div className="mt-6 flex items-start gap-4">
          <CompanyMark name={job.company_name ?? job.company_domain ?? job.title} size="lg" />
          <div className="min-w-0">
            <h1 className="text-2xl leading-tight font-bold wrap-anywhere sm:text-3xl">
              <Wrappable text={job.title} />
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 text-muted">
              <span className="font-semibold text-ink-soft">{job.company_name ?? job.company_domain}</span>
              {job.found_by_naukriswitch ? (
                <span className="chip bg-brand-50 text-brand-700" title="NaukriSwitch found this job on the company’s own careers site. The company didn’t post it here.">
                  <Icon name="search" className="size-3.5" /> Found by NaukriSwitch
                </span>
              ) : (
                <span className="chip bg-good-soft text-good">
                  <Icon name="shield" className="size-3.5" /> Verified company
                </span>
              )}
              <span className="text-sm">Posted {formatPosted(job.created_at, now).toLowerCase()}</span>
            </p>
          </div>
        </div>

        <dl className="card mt-8 grid gap-x-6 gap-y-5 p-6 sm:grid-cols-2">
          {facts
            .filter((f) => f.value)
            .map((f) => (
              <div key={f.label}>
                <dt className="flex items-center gap-3 text-xs font-semibold tracking-wide text-muted uppercase">
                  <Icon name={f.icon} className="size-5 shrink-0 text-brand-600" />
                  {f.label}
                </dt>
                <dd className="mt-0.5 pl-8 font-medium wrap-anywhere text-ink">{f.value}</dd>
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
            <div className="card mt-4 p-6 sm:p-8">
              <JobDescription text={job.description_text} title={job.title} />
            </div>
          </section>
        ) : null}
      </article>

      <aside className="min-w-0 lg:pt-14">
        <div className="space-y-4 lg:sticky lg:top-24">
          <div className="card p-6">
            {deadline ? <p className={`text-sm font-semibold ${deadline === 'Closes today' ? 'text-warn' : 'text-ink-soft'}`}>{deadline}</p> : null}
            {job.apply_url ? (
              <a href={job.apply_url} target="_blank" rel="noopener nofollow" className="btn-primary mt-3 w-full min-h-12 text-base">
                Apply on company site <Icon name="external" className="size-4" />
              </a>
            ) : null}
            <p className="mt-3 text-xs leading-relaxed text-muted">
              You’ll apply on {job.company_domain ? `the company’s own site (${job.company_domain})` : 'the company’s own site'}. NaukriSwitch never charges candidates to apply.
              {job.found_by_naukriswitch ? ' NaukriSwitch found this job on the company’s careers site; the company didn’t post it here.' : null}
            </p>
          </div>
          <div className="bg-hero rounded-xl p-6 text-white">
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

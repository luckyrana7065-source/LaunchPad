import Link from 'next/link';
import { employmentLabel, formatDeadline, formatExperience, formatPosted, formatSalary, workModeLabel } from '@/lib/format';
import { jobPath, type BoardJob } from '@/lib/jobs';
import { CompanyMark } from './company-mark';
import { Icon } from './icon';
import { Wrappable } from './wrappable';

/** One open job on the board: what it is, where, the pay and the skills it asks for. A long title wraps after its slashes (Wrappable), or inside a word if it must (wrap-anywhere), rather than widening the card. */
export function JobCard({ job, now }: { job: BoardJob; now: Date }) {
  const salary = formatSalary(job);
  const facts = [workModeLabel(job.work_mode), employmentLabel(job.employment_type), formatExperience(job.experience_min, job.experience_max)].filter(Boolean);
  const deadline = formatDeadline(job.deadline, now);
  const skills = job.required_skills.slice(0, 4);
  return (
    <article className="card group relative flex h-full flex-col p-5 transition hover:border-brand-300 hover:shadow-lift">
      <div className="flex items-start gap-3">
        <CompanyMark name={job.company_name ?? job.company_domain ?? job.title} />
        <div className="min-w-0 flex-1">
          <h3 className="text-[1.05rem] leading-snug font-semibold wrap-anywhere text-brand-600 group-hover:underline">
            <Link href={jobPath(job.id)} className="after:absolute after:inset-0 after:rounded-xl focus:outline-none">
              <Wrappable text={job.title} />
            </Link>
          </h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
            <span className="font-medium text-ink-soft">{job.company_name ?? job.company_domain}</span>
            {job.found_by_naukriswitch ? (
              <span className="inline-flex items-center gap-0.5 text-brand-700" title="Found by NaukriSwitch on the company’s own careers site">
                <Icon name="search" className="size-3.5" />
                <span className="text-xs font-medium">Found by NaukriSwitch</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-0.5 text-good" title="Company verified by work email">
                <Icon name="shield" className="size-3.5" />
                <span className="sr-only">Verified company</span>
              </span>
            )}
            {job.location ? (
              <>
                <span aria-hidden>·</span>
                <span className="inline-flex items-center gap-1">
                  <Icon name="pin" className="size-3.5" />
                  {job.location}
                </span>
              </>
            ) : null}
          </p>
        </div>
      </div>
      <p className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink-soft">
        {salary ? <span className="font-semibold text-ink">{salary}</span> : null}
        {facts.map((f) => (
          <span key={f}>{f}</span>
        ))}
      </p>
      {skills.length ? (
        <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Skills it asks for">
          {skills.map((s) => (
            <li key={s} className="chip bg-brand-50 text-brand-700">
              {s}
            </li>
          ))}
          {job.required_skills.length > skills.length ? <li className="chip bg-paper text-muted">+{job.required_skills.length - skills.length}</li> : null}
        </ul>
      ) : null}
      <p className="mt-auto flex items-center justify-between pt-5 text-xs text-muted">
        <span>{formatPosted(job.created_at, now)}</span>
        {deadline ? <span className={deadline === 'Closes today' ? 'font-semibold text-warn' : ''}>{deadline}</span> : null}
      </p>
    </article>
  );
}

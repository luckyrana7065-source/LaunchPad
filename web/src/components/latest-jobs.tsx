import Link from 'next/link';
import { liveJobs } from '@/lib/server-jobs';
import { Icon } from './icon';
import { JobCard } from './job-card';

/** The newest live jobs (posted by verified companies, or found by NaukriSwitch), on the home page (rendered with the page, cached). Nothing posted yet: an invitation to employers. */
export async function LatestJobs() {
  const jobs = (await liveJobs()).slice(0, 6);
  const now = new Date();
  if (jobs.length === 0) {
    return (
      <div className="card mx-auto mt-12 flex max-w-2xl flex-col items-center gap-4 p-8 text-center">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
          <Icon name="building" className="size-6" />
        </span>
        <p className="font-display text-xl font-semibold">Verified companies are adding their first jobs</p>
        <p className="text-muted">Until then, scan any job you find on LinkedIn, Naukri or WhatsApp in the app to see your fit. Hiring? Your jobs could be first here.</p>
        <Link href="/employers/" className="btn-primary">
          Post jobs free <Icon name="arrow" className="size-4" />
        </Link>
      </div>
    );
  }
  return (
    <>
      <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {jobs.map((j) => (
          <JobCard key={j.id} job={j} now={now} />
        ))}
      </div>
      <div className="mt-10 text-center">
        <Link href="/jobs/" className="btn-ghost">
          See all open jobs <Icon name="arrow" className="size-4" />
        </Link>
      </div>
    </>
  );
}

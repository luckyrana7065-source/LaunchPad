import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/icon';
import { JobBoard } from '@/components/job-board';
import { toBoardJob } from '@/lib/jobs';
import { liveJobs } from '@/lib/server-jobs';

// Rendered once and served from the CDN; rebuilt in the background at most every 5 minutes.
export const revalidate = 300;

export const metadata: Metadata = {
  title: 'Open jobs in India, with your Job Fit',
  description: 'Browse jobs posted by verified companies, and openings NaukriSwitch found on company careers sites. See your Job Fit for each one in the app, then apply on the company’s own site.',
  alternates: { canonical: '/jobs/' },
};

export default async function JobsPage() {
  const jobs = (await liveJobs()).map(toBoardJob);
  return (
    <div className="container-x py-14">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="eyebrow">Open jobs</p>
          <h1 className="mt-3 text-3xl font-bold sm:text-4xl">Open jobs</h1>
          <p className="mt-4 text-lg text-muted">Jobs posted by verified companies, and openings NaukriSwitch found on company careers sites. Either way, you apply on the company’s own site.</p>
        </div>
        <Link href="/#download" className="group flex max-w-md items-center gap-4 rounded-2xl border border-brand-200 bg-brand-50 p-4 transition hover:bg-brand-100">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white">
            <Icon name="target" className="size-5" />
          </span>
          <span className="text-sm">
            <span className="block font-semibold text-ink">Check your Job Fit on any job</span>
            <span className="text-muted">In the app: your score, what you’re missing and why.</span>
          </span>
          <Icon name="arrow" className="size-4 shrink-0 text-brand-700 transition group-hover:translate-x-0.5" />
        </Link>
      </div>
      <div className="mt-10">
        <JobBoard jobs={jobs} nowIso={new Date().toISOString()} />
      </div>
    </div>
  );
}

'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { listPublicJobs } from '@/lib/jobs-api';
import type { PublicJob } from '@/lib/jobs';
import { isConfigured } from '@/lib/supabase';
import { Icon } from './icon';
import { JobCard } from './job-card';

/** The newest jobs verified companies posted, on the home page. Nothing posted yet: an invitation to employers. */
export function LatestJobs() {
  const [jobs, setJobs] = useState<PublicJob[] | null>(isConfigured ? null : []);
  useEffect(() => {
    if (!isConfigured) return;
    listPublicJobs(6)
      .then(setJobs)
      .catch(() => setJobs([]));
  }, []);

  if (jobs === null) {
    return (
      <div className="mt-12 grid gap-5 md:grid-cols-3" aria-busy="true" aria-label="Loading open jobs">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card h-52 animate-pulse bg-white/70" />
        ))}
      </div>
    );
  }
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
        {jobs.slice(0, 6).map((j) => (
          <JobCard key={j.id} job={j} />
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

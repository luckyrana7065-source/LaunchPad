'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { errorCode, errorMessage } from '@/lib/errors';
import { listPublicJobs } from '@/lib/jobs-api';
import { type PublicJob, searchText } from '@/lib/jobs';
import { isConfigured } from '@/lib/supabase';
import { Icon } from './icon';
import { JobCard } from './job-card';

const MODES = [
  { id: '', label: 'Any' },
  { id: 'remote', label: 'Remote' },
  { id: 'hybrid', label: 'Hybrid' },
  { id: 'onsite', label: 'On-site' },
];
const LEVELS = [
  { id: '', label: 'Any experience' },
  { id: 'fresher', label: 'Fresher (0–1 yrs)' },
  { id: 'junior', label: '1–3 years' },
  { id: 'mid', label: '3–6 years' },
  { id: 'senior', label: '6+ years' },
];

/** Does the job's range of years overlap the level picked? Unknown experience fits every level. */
function fitsLevel(job: PublicJob, level: string): boolean {
  if (!level) return true;
  const lo = job.experience_min ?? 0;
  const hi = job.experience_max ?? Math.max(lo, 40);
  const [a, b] = level === 'fresher' ? [0, 1] : level === 'junior' ? [1, 3] : level === 'mid' ? [3, 6] : [6, 40];
  if (job.experience_min == null && job.experience_max == null) return true;
  return lo <= b && hi >= a;
}

/** The job board: every live job from verified companies, searchable, with filters kept in the address. */
export function JobBoard() {
  const [jobs, setJobs] = useState<PublicJob[] | null>(isConfigured ? null : []);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('');
  const [level, setLevel] = useState('');
  const [city, setCity] = useState('');

  useEffect(() => {
    // Filters from a shared or bookmarked address, applied with the jobs (the page itself is static).
    const p = new URLSearchParams(window.location.search);
    const fromAddress = () => {
      setQuery(p.get('q') ?? '');
      setMode(p.get('mode') ?? '');
      setLevel(p.get('level') ?? '');
      setCity(p.get('city') ?? '');
    };
    if (!isConfigured) return;
    listPublicJobs(200)
      .then((list) => {
        fromAddress();
        setJobs(list);
      })
      .catch(async (e) => {
        setError(errorMessage(await errorCode(e)));
        setJobs([]);
      });
  }, []);

  // Keep the filters in the address, so a search can be shared or bookmarked.
  useEffect(() => {
    const p = new URLSearchParams();
    if (query) p.set('q', query);
    if (mode) p.set('mode', mode);
    if (level) p.set('level', level);
    if (city) p.set('city', city);
    const next = `${window.location.pathname}${p.size ? `?${p}` : ''}`;
    window.history.replaceState(null, '', next);
  }, [query, mode, level, city]);

  const cities = useMemo(() => [...new Set((jobs ?? []).map((j) => j.location).filter((c): c is string => !!c))].sort(), [jobs]);
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return (jobs ?? []).filter((j) => {
      if (mode && j.work_mode !== mode) return false;
      if (city && j.location !== city) return false;
      if (!fitsLevel(j, level)) return false;
      const text = searchText(j);
      return words.every((w) => text.includes(w));
    });
  }, [jobs, query, mode, level, city]);
  const filtered = Boolean(query || mode || level || city);

  return (
    <div>
      <form role="search" className="card grid gap-3 p-3 md:grid-cols-[1fr_auto_auto_auto]" onSubmit={(e) => e.preventDefault()}>
        <label className="relative">
          <span className="sr-only">Search jobs</span>
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Job title, skill or company" className="field pl-12" />
        </label>
        <label>
          <span className="sr-only">Work mode</span>
          <select value={mode} onChange={(e) => setMode(e.target.value)} className="field md:w-44">
            {MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id ? m.label : 'Any work mode'}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Experience</span>
          <select value={level} onChange={(e) => setLevel(e.target.value)} className="field md:w-44">
            {LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">City</span>
          <select value={city} onChange={(e) => setCity(e.target.value)} className="field md:w-40" disabled={cities.length === 0}>
            <option value="">Any city</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      </form>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3" aria-live="polite">
        <p className="text-sm font-medium text-ink-soft">
          {jobs === null ? 'Loading jobs…' : `${shown.length} ${shown.length === 1 ? 'job' : 'jobs'}${filtered ? ' match' : ' open'}`}
        </p>
        {filtered ? (
          <button
            type="button"
            className="text-sm font-semibold text-brand-700 hover:underline"
            onClick={() => {
              setQuery('');
              setMode('');
              setLevel('');
              setCity('');
            }}
          >
            Clear filters
          </button>
        ) : null}
      </div>

      {error ? <p className="mt-6 rounded-xl bg-bad-soft px-4 py-3 text-bad">{error}</p> : null}

      {jobs === null ? (
        <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3" aria-hidden>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="card h-52 animate-pulse" />
          ))}
        </div>
      ) : shown.length ? (
        <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((j) => (
            <JobCard key={j.id} job={j} />
          ))}
        </div>
      ) : (
        <div className="card mt-6 flex flex-col items-center gap-3 p-10 text-center">
          <Icon name={filtered ? 'search' : 'building'} className="size-8 text-brand-600" />
          <p className="font-display text-xl font-semibold">{filtered ? 'No jobs match those filters' : 'No open jobs yet'}</p>
          <p className="max-w-md text-muted">
            {filtered
              ? 'Try fewer words or another city. You can also scan any job you find elsewhere in the app to see your fit.'
              : 'Verified companies are adding their first jobs. Meanwhile, scan any job you find on LinkedIn, Naukri or WhatsApp in the app to see your fit.'}
          </p>
          {!filtered ? (
            <Link href="/employers/" className="btn-ghost mt-2">
              Hiring? Post jobs free
            </Link>
          ) : null}
        </div>
      )}
    </div>
  );
}

'use client';
import Link from 'next/link';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { type BoardJob, searchText } from '@/lib/jobs';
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
function fitsLevel(job: BoardJob, level: string): boolean {
  if (!level) return true;
  const lo = job.experience_min ?? 0;
  const hi = job.experience_max ?? Math.max(lo, 40);
  const [a, b] = level === 'fresher' ? [0, 1] : level === 'junior' ? [1, 3] : level === 'mid' ? [3, 6] : [6, 40];
  if (job.experience_min == null && job.experience_max == null) return true;
  return lo <= b && hi >= a;
}

const PAGE = 24;

// The filters live in the address (shareable, bookmarkable), read through React's external-store
// hook: the cached page is the same for everyone, and each browser applies its own filters.
const FILTER_EVENT = 'naukriswitch:filters';
function subscribe(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  window.addEventListener(FILTER_EVENT, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(FILTER_EVENT, onChange);
  };
}
function setFilters(next: Record<string, string>) {
  const p = new URLSearchParams(window.location.search);
  for (const [k, v] of Object.entries(next)) {
    if (v) p.set(k, v);
    else p.delete(k);
  }
  window.history.replaceState(null, '', `${window.location.pathname}${p.size ? `?${p}` : ''}`);
  window.dispatchEvent(new Event(FILTER_EVENT));
}

/**
 * The job board: every live job, from verified companies or found by NaukriSwitch (rendered with the page, from the cache),
 * searched and filtered in the browser, so typing never waits for a server.
 */
export function JobBoard({ jobs, nowIso }: { jobs: BoardJob[]; nowIso: string }) {
  const search = useSyncExternalStore(subscribe, () => window.location.search, () => '');
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const query = params.get('q') ?? '';
  const mode = params.get('mode') ?? '';
  const level = params.get('level') ?? '';
  const city = params.get('city') ?? '';
  const [limit, setLimit] = useState(PAGE);
  const now = useMemo(() => new Date(nowIso), [nowIso]);

  const cities = useMemo(() => [...new Set(jobs.map((j) => j.location).filter((c): c is string => !!c))].sort(), [jobs]);
  const indexed = useMemo(() => jobs.map((j) => ({ job: j, text: searchText(j) })), [jobs]);
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return indexed
      .filter(({ job: j, text }) => {
        if (mode && j.work_mode !== mode) return false;
        if (city && j.location !== city) return false;
        if (!fitsLevel(j, level)) return false;
        return words.every((w) => text.includes(w));
      })
      .map(({ job }) => job);
  }, [indexed, query, mode, level, city]);
  const filtered = Boolean(query || mode || level || city);

  return (
    <div>
      <form role="search" className="card grid gap-3 p-3 md:grid-cols-[1fr_auto_auto_auto]" onSubmit={(e) => e.preventDefault()}>
        <label className="relative">
          <span className="sr-only">Search jobs</span>
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
          <input type="search" value={query} onChange={(e) => setFilters({ q: e.target.value })} placeholder="Job title, skill or company" className="field pl-12" />
        </label>
        <label>
          <span className="sr-only">Work mode</span>
          <select value={mode} onChange={(e) => setFilters({ mode: e.target.value })} className="field md:w-44">
            {MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id ? m.label : 'Any work mode'}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Experience</span>
          <select value={level} onChange={(e) => setFilters({ level: e.target.value })} className="field md:w-44">
            {LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">City</span>
          <select value={city} onChange={(e) => setFilters({ city: e.target.value })} className="field md:w-40" disabled={cities.length === 0}>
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
        <p className="text-sm font-medium text-ink-soft">{`${shown.length} ${shown.length === 1 ? 'job' : 'jobs'}${filtered ? ' match' : ' open'}`}</p>
        {filtered ? (
          <button type="button" className="text-sm font-semibold text-brand-700 hover:underline" onClick={() => setFilters({ q: '', mode: '', level: '', city: '' })}>
            Clear filters
          </button>
        ) : null}
      </div>

      {shown.length ? (
        <>
          <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {shown.slice(0, limit).map((j) => (
              <JobCard key={j.id} job={j} now={now} />
            ))}
          </div>
          {shown.length > limit ? (
            <div className="mt-10 text-center">
              <button type="button" className="btn-ghost" onClick={() => setLimit((n) => n + PAGE)}>
                Show more jobs ({shown.length - limit} more)
              </button>
            </div>
          ) : null}
        </>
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

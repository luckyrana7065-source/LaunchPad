'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { isAdmin, type PendingJob, pendingJobs, reviewJob, trustCompany } from '@/lib/employer';
import { errorCode, errorMessage } from '@/lib/errors';
import { formatPosted } from '@/lib/format';
import { isConfigured } from '@/lib/supabase';
import { Icon } from '../icon';
import { Notice, Spinner } from './ui';
import { useSession } from './use-session';

/** NaukriSwitch admins: approve or reject employer jobs waiting for review, and trust companies. */
export function AdminReview() {
  const { loading, user } = useSession();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [jobs, setJobs] = useState<PendingJob[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    isAdmin()
      .then(async (yes) => {
        if (!active) return;
        setAllowed(yes);
        if (yes) setJobs(await pendingJobs());
      })
      .catch(async (e) => active && setError(errorMessage(await errorCode(e))));
    return () => {
      active = false;
    };
  }, [user]);

  async function act(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
      setJobs(await pendingJobs());
    } catch (e) {
      setError(errorMessage(await errorCode(e)));
    }
    setBusy(null);
  }

  if (!isConfigured) return <Notice tone="warn">{errorMessage('not_configured')}</Notice>;
  if (loading || (user && allowed === null && !error)) {
    return (
      <div className="flex justify-center py-24 text-brand-600">
        <Spinner className="size-8" />
      </div>
    );
  }
  if (!user) {
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <p className="font-display text-xl font-semibold">Sign in first</p>
        <p className="mt-2 text-muted">Sign in on the employer portal with your NaukriSwitch admin email, then come back here.</p>
        <Link href="/employer/" className="btn-primary mt-6">
          Go to sign in
        </Link>
      </div>
    );
  }
  if (allowed === false) return <Notice>{errorMessage('not_admin')}</Notice>;

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Admin</p>
        <h1 className="mt-2 text-3xl font-bold">Jobs waiting for review</h1>
        <p className="mt-2 text-muted">Approve real, lawful jobs that match the company. “Trust company” approves this job and lets the company’s future jobs go live without review.</p>
      </div>
      {error ? <Notice>{error}</Notice> : null}
      {jobs === null ? (
        <Spinner className="size-6" />
      ) : jobs.length === 0 ? (
        <div className="card p-10 text-center text-muted">Nothing waiting. 🎉</div>
      ) : (
        <ul className="space-y-4">
          {jobs.map((j) => (
            <li key={j.id} className="card p-5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-display text-lg font-semibold">{j.title}</p>
                  <p className="text-sm text-muted">
                    {j.company ? `${j.company.name} · ${j.company.domain}` : 'Unknown company'}
                    {j.location ? ` · ${j.location}` : ''} · added {formatPosted(j.createdAt).toLowerCase()}
                  </p>
                </div>
                {j.applyUrl ? (
                  <a href={j.applyUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
                    Open the employer’s page <Icon name="external" className="size-4" />
                  </a>
                ) : null}
              </div>
              {j.applyUrl && j.company && !new URL(j.applyUrl).hostname.endsWith(j.company.domain) ? (
                <p className="mt-3 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">The link isn’t on {j.company.domain}: check it really is this company’s job (an ATS such as Lever or Greenhouse is fine).</p>
              ) : null}
              {j.description ? (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-semibold text-ink-soft">Job description</summary>
                  <p className="mt-2 max-h-64 overflow-auto text-sm whitespace-pre-line text-muted">{j.description}</p>
                </details>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className="btn-primary min-h-9 px-4 text-sm" disabled={busy !== null} onClick={() => act(`a${j.id}`, () => reviewJob(j.id, true))}>
                  {busy === `a${j.id}` ? <Spinner /> : <Icon name="check" className="size-4" />} Approve
                </button>
                {j.company?.needsReview ? (
                  <button type="button" className="btn-ghost min-h-9 px-4 text-sm" disabled={busy !== null} onClick={() => act(`t${j.id}`, () => trustCompany(j.company!.id, true))}>
                    {busy === `t${j.id}` ? <Spinner /> : <Icon name="shield" className="size-4" />} Trust company
                  </button>
                ) : null}
                <button type="button" className="btn min-h-9 px-4 text-sm text-bad hover:bg-bad-soft" disabled={busy !== null} onClick={() => act(`r${j.id}`, () => reviewJob(j.id, false))}>
                  {busy === `r${j.id}` ? <Spinner /> : <Icon name="x" className="size-4" />} Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

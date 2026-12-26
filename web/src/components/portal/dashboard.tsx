'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { addLink, closeLink, type Company, type JobLink, linkState, type LinkState, listLinks, parseLinks, publishWaiting, type PublishRun, retryLink } from '@/lib/employer';
import { errorCode, errorMessage, LINK_ERRORS } from '@/lib/errors';
import { formatPosted } from '@/lib/format';
import { jobPath } from '@/lib/jobs';
import { Icon, type IconName } from '../icon';
import { Modal, Notice, Spinner } from './ui';

const STATES: Record<LinkState, { label: string; chip: string; icon: IconName }> = {
  live: { label: 'Live', chip: 'bg-good-soft text-good', icon: 'check' },
  in_review: { label: 'In review', chip: 'bg-warn-soft text-warn', icon: 'eye' },
  waiting: { label: 'Waiting to publish', chip: 'bg-brand-50 text-brand-700', icon: 'clock' },
  reading: { label: 'Reading…', chip: 'bg-brand-50 text-brand-700', icon: 'refresh' },
  needs_attention: { label: 'Needs attention', chip: 'bg-bad-soft text-bad', icon: 'x' },
  closed: { label: 'Closed', chip: 'bg-paper text-muted border border-line', icon: 'lock' },
};
const FILTERS: { id: LinkState | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 'in_review', label: 'In review' },
  { id: 'waiting', label: 'Waiting' },
  { id: 'needs_attention', label: 'Needs attention' },
  { id: 'closed', label: 'Closed' },
];

function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, '')}${u.pathname === '/' ? '' : u.pathname}`;
  } catch {
    return url;
  }
}

type Pending = { kind: 'paste'; link: JobLink } | { kind: 'close'; link: JobLink } | { kind: 'remove'; link: JobLink } | null;

/** A company's job links: add them, publish them, and see where each one is. */
export function Dashboard({ company }: { company: Company }) {
  const [links, setLinks] = useState<JobLink[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const [run, setRun] = useState<PublishRun | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [filter, setFilter] = useState<LinkState | 'all'>('all');
  const [pending, setPending] = useState<Pending>(null);
  const [pasted, setPasted] = useState('');
  const [acting, setActing] = useState(false);

  const reload = useCallback(async () => {
    try {
      setLinks(await listLinks(company.id));
    } catch (e) {
      setError(errorMessage(await errorCode(e)));
    }
  }, [company.id]);

  useEffect(() => {
    let active = true;
    listLinks(company.id)
      .then((l) => active && setLinks(l))
      .catch(async (e) => active && setError(errorMessage(await errorCode(e))));
    return () => {
      active = false;
    };
  }, [company.id]);

  const counts = useMemo(() => {
    const c: Record<LinkState, number> = { live: 0, in_review: 0, waiting: 0, reading: 0, needs_attention: 0, closed: 0 };
    (links ?? []).forEach((l) => c[linkState(l)]++);
    return c;
  }, [links]);
  const toPublish = counts.waiting + counts.reading;
  const shown = (links ?? []).filter((l) => filter === 'all' || linkState(l) === filter || (filter === 'waiting' && linkState(l) === 'reading'));
  const parsed = parseLinks(text);

  async function add() {
    if (!parsed.links.length) return;
    setAdding(true);
    setError(null);
    setNotice(null);
    let added = 0;
    const failed: string[] = [];
    for (const url of parsed.links) {
      try {
        await addLink(company.id, url);
        added++;
      } catch (e) {
        const code = await errorCode(e);
        failed.push(code === 'rate_limited' ? 'The daily limit of 50 new links is reached: add the rest tomorrow.' : `${shortUrl(url)}: ${errorMessage(code)}`);
        if (code === 'rate_limited') break;
      }
    }
    setAdding(false);
    setText(failed.length ? parsed.links.slice(added).join('\n') : '');
    if (added) setNotice(`Added ${added} ${added === 1 ? 'link' : 'links'}. Press Publish to put ${added === 1 ? 'it' : 'them'} live.`);
    if (failed.length || parsed.rejected.length) setError([...failed, ...(parsed.rejected.length ? [`Not links, skipped: ${parsed.rejected.slice(0, 5).join(', ')}`] : [])].join(' '));
    await reload();
  }

  async function publish() {
    setPublishing(true);
    setError(null);
    setNotice(null);
    setRun({ processed: 0, published: 0, failed: 0, remaining: toPublish });
    try {
      const total = await publishWaiting(company.id, (sofar) => {
        setRun(sofar);
        void reload();
      });
      const parts = [
        total.published ? `${total.published} ${total.published === 1 ? 'job' : 'jobs'} published${company.needsReview ? ' (in review first)' : ''}` : null,
        total.failed ? `${total.failed} need your attention` : null,
        total.remaining ? `${total.remaining} still waiting: they’ll publish within the hour` : null,
      ].filter(Boolean);
      setNotice(parts.length ? `${parts.join('. ')}.` : 'Nothing was waiting to publish.');
    } catch (e) {
      setError(errorMessage(await errorCode(e)));
    }
    setPublishing(false);
    setRun(null);
    await reload();
  }

  async function confirm() {
    if (!pending) return;
    setActing(true);
    setError(null);
    try {
      if (pending.kind === 'paste') await retryLink(pending.link.id, pasted);
      if (pending.kind === 'close') await closeLink(pending.link.id, false);
      if (pending.kind === 'remove') await closeLink(pending.link.id, true);
      setNotice(pending.kind === 'paste' ? 'Text saved. Press Publish to read it.' : pending.kind === 'close' ? 'Marked filled: it’s no longer shown to candidates.' : 'Link removed.');
      setPending(null);
      setPasted('');
      await reload();
    } catch (e) {
      setError(errorMessage(await errorCode(e)));
    }
    setActing(false);
  }

  async function retry(link: JobLink) {
    try {
      await retryLink(link.id);
      await reload();
      setNotice('Ready to try again. Press Publish.');
    } catch (e) {
      setError(errorMessage(await errorCode(e)));
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-good">
            <Icon name="shield" className="size-4" /> Verified company · {company.domain}
          </p>
          <h1 className="mt-1 text-3xl font-bold">{company.name}</h1>
        </div>
        {company.needsReview ? (
          <p className="max-w-sm text-sm text-muted">New jobs are checked by our team before they go live, usually within a working day.</p>
        ) : null}
      </div>

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {(
          [
            ['live', 'Live jobs'],
            ['in_review', 'In review'],
            ['waiting', 'Waiting to publish'],
            ['needs_attention', 'Need attention'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`card p-4 text-left transition hover:border-brand-200 ${filter === k ? 'ring-2 ring-brand-500' : ''}`}
            aria-pressed={filter === k}
          >
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1 font-display text-3xl font-bold">{links ? (k === 'waiting' ? toPublish : counts[k]) : '–'}</dd>
          </button>
        ))}
      </dl>

      <section className="card p-6" aria-labelledby="add-title">
        <h2 id="add-title" className="font-display text-xl font-semibold">
          Add job links
        </h2>
        <p className="mt-1 text-sm text-muted">The link of each job on your careers site or ATS, one per line. Up to 50 new links a day.</p>
        <label className="mt-4 block">
          <span className="sr-only">Job links</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            placeholder={'https://careers.yourcompany.com/jobs/data-analyst\nhttps://jobs.lever.co/yourcompany/1234'}
            className="field font-mono text-sm"
          />
        </label>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" className="btn-ghost" onClick={add} disabled={adding || !parsed.links.length}>
            {adding ? <Spinner /> : <Icon name="link" className="size-4" />}
            {parsed.links.length > 1 ? `Add ${parsed.links.length} links` : 'Add link'}
          </button>
          <button type="button" className="btn-primary" onClick={publish} disabled={publishing || toPublish === 0}>
            {publishing ? <Spinner /> : <Icon name="rocket" className="size-4" />}
            {publishing ? 'Publishing…' : `Publish to NaukriSwitch${toPublish ? ` (${toPublish})` : ''}`}
          </button>
          <p className="text-sm text-muted">Waiting links also publish on their own within the hour.</p>
        </div>
        {run ? (
          <div className="mt-5" role="status">
            <div className="flex justify-between text-sm font-medium text-ink-soft">
              <span>Reading your jobs… {run.processed} done</span>
              <span>{run.remaining} left</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-brand-50">
              <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${Math.max(6, (run.processed / Math.max(1, run.processed + run.remaining)) * 100)}%` }} />
            </div>
          </div>
        ) : null}
        <div className="mt-4 space-y-2">
          {notice ? <Notice tone="good">{notice}</Notice> : null}
          {error ? <Notice>{error}</Notice> : null}
        </div>
      </section>

      <section aria-labelledby="links-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="links-title" className="font-display text-xl font-semibold">
            Your jobs
          </h2>
          <button type="button" onClick={reload} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
            <Icon name="refresh" className="size-4" /> Refresh
          </button>
        </div>
        <div className="mt-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Show">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${filter === f.id ? 'bg-brand-600 text-white' : 'border border-line bg-white text-ink-soft hover:border-brand-200'}`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {links === null ? (
          <div className="mt-4 space-y-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="card h-20 animate-pulse" />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <div className="card mt-4 p-10 text-center text-muted">{links.length ? 'No jobs here.' : 'No job links yet. Paste your first one above.'}</div>
        ) : (
          <ul className="mt-4 space-y-3">
            {shown.map((l) => {
              const state = linkState(l);
              const s = STATES[state];
              const why = l.error ? LINK_ERRORS[l.error] : undefined;
              return (
                <li key={l.id} className="card p-4 sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">{l.job?.title ?? shortUrl(l.url)}</p>
                      <a href={l.url} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate text-sm text-muted hover:text-brand-700">
                        <span className="truncate">{shortUrl(l.url)}</span>
                        <Icon name="external" className="size-3.5 shrink-0" />
                      </a>
                      <p className="mt-1 text-xs text-muted">
                        Added {formatPosted(l.createdAt).toLowerCase()}
                        {l.job?.location ? ` · ${l.job.location}` : ''}
                        {l.hasText ? ' · from pasted text' : ''}
                      </p>
                    </div>
                    <span className={`chip shrink-0 self-start ${s.chip}`}>
                      {state === 'reading' ? <Spinner className="size-3" /> : <Icon name={s.icon} className="size-3.5" />} {s.label}
                    </span>
                  </div>
                  {state === 'needs_attention' && why ? (
                    <p className="mt-3 rounded-xl bg-bad-soft/60 px-3 py-2 text-sm text-bad">
                      <span className="font-semibold">{why.title}.</span> {why.help}
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {state === 'live' && l.job ? (
                      <Link href={jobPath(l.job.id)} className="btn-ghost min-h-9 px-3 text-sm" target="_blank">
                        <Icon name="eye" className="size-4" /> View on NaukriSwitch
                      </Link>
                    ) : null}
                    {state === 'needs_attention' && (why?.paste ?? true) ? (
                      <button type="button" className="btn-ghost min-h-9 px-3 text-sm" onClick={() => setPending({ kind: 'paste', link: l })}>
                        <Icon name="resume" className="size-4" /> Paste job text
                      </button>
                    ) : null}
                    {state === 'needs_attention' ? (
                      <button type="button" className="btn-ghost min-h-9 px-3 text-sm" onClick={() => retry(l)}>
                        <Icon name="refresh" className="size-4" /> Try again
                      </button>
                    ) : null}
                    {state === 'live' || state === 'in_review' ? (
                      <button type="button" className="btn-ghost min-h-9 px-3 text-sm" onClick={() => setPending({ kind: 'close', link: l })}>
                        <Icon name="check" className="size-4" /> Mark filled
                      </button>
                    ) : null}
                    {state !== 'reading' ? (
                      <button type="button" className="btn min-h-9 px-3 text-sm text-bad hover:bg-bad-soft" onClick={() => setPending({ kind: 'remove', link: l })}>
                        <Icon name="trash" className="size-4" /> Remove
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <Modal
        open={pending !== null}
        title={pending?.kind === 'paste' ? 'Paste the job text' : pending?.kind === 'close' ? 'Mark this job filled?' : 'Remove this link?'}
        onClose={() => setPending(null)}
      >
        {pending?.kind === 'paste' ? (
          <>
            <p className="text-sm text-muted">Copy the whole job post from {shortUrl(pending.link.url)} (title, requirements, description) and paste it here. Apply will still open your link.</p>
            <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={10} maxLength={20000} className="field mt-3 text-sm" autoFocus />
            <p className="mt-1 text-right text-xs text-muted">{pasted.length.toLocaleString('en-IN')} / 20,000</p>
          </>
        ) : (
          <p className="text-muted">
            {pending?.kind === 'close'
              ? 'Candidates will no longer see it in the app or on the job board. People who saved it see it as closed.'
              : 'The link is deleted. If its job is live, it is taken down too.'}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" className="btn-ghost" onClick={() => setPending(null)}>
            Cancel
          </button>
          <button
            type="button"
            className={pending?.kind === 'remove' ? 'btn bg-bad text-white hover:bg-bad/90' : 'btn-primary'}
            onClick={confirm}
            disabled={acting || (pending?.kind === 'paste' && pasted.trim().length < 200)}
          >
            {acting ? <Spinner /> : null}
            {pending?.kind === 'paste' ? 'Save text' : pending?.kind === 'close' ? 'Mark filled' : 'Remove'}
          </button>
        </div>
        {pending?.kind === 'paste' && pasted.trim().length > 0 && pasted.trim().length < 200 ? <p className="mt-2 text-right text-xs text-muted">Paste the whole post: at least 200 characters.</p> : null}
      </Modal>
    </div>
  );
}

'use client';
import Link from 'next/link';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { errorCode, errorMessage } from '@/lib/errors';
import {
  aiName,
  biggestDrop,
  change,
  count,
  duration,
  featureName,
  GOALS,
  type Insights,
  loadInsights,
  pct,
  people,
  problemName,
  rate,
  rupees,
  STEPS,
  type Suggestion,
  suggestions,
  sureness,
  type Tone,
} from '@/lib/insights';
import { sampleInsights } from '@/lib/insights-sample';
import { SITE_HOST } from '@/lib/site';
import { isConfigured } from '@/lib/supabase';
import { Icon, type IconName } from '../icon';
import { CodeSignIn } from '../portal/code-sign-in';
import { Notice, Spinner } from '../portal/ui';
import { Bars, BLUE, ChartCard, Cohorts, DailyLines, GoalMeter, Split } from './charts';
import { useAdmin } from './use-admin';

const PERIODS: { days: number | null; label: string }[] = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: null, label: 'All time' },
];

/** The admin page (/admin): sign in, then the dashboard for admins only. The database refuses everyone else. */
export function AdminDashboard() {
  const { loading, email, admin, error } = useAdmin();
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (error) errorCode(error).then((code) => setMessage(errorMessage(code)));
  }, [error]);

  if (!isConfigured) return <Notice tone="warn">{errorMessage('not_configured')}</Notice>;
  if (loading) return <Waiting />;
  if (!email)
    return (
      <CodeSignIn
        title="Admin sign-in"
        intro="For the Aspirole team. Use the email of your admin account."
        path="/admin/"
        noAccount="No Aspirole account uses this email. Sign up in the app first, then ask to be made an admin."
      />
    );
  if (error) return <Notice>{message ?? errorMessage('internal_error')}</Notice>;
  if (!admin)
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <Icon name="lock" className="mx-auto size-8 text-muted" />
        <h1 className="mt-3 text-xl font-semibold">This page is for admins</h1>
        <p className="mt-2 text-muted">{email} isn’t an admin account.</p>
        <Link href="/" className="btn-ghost mt-6">
          Go to {SITE_HOST}
        </Link>
      </div>
    );
  return <Dashboard />;
}

function Waiting() {
  return (
    <div className="flex justify-center py-24 text-brand-600" role="status" aria-label="Loading">
      <Spinner className="size-8" />
    </div>
  );
}

function Dashboard() {
  const [days, setDays] = useState<number | null>(30);
  const [turn, setTurn] = useState(0);
  const [example, setExample] = useState(false);
  const [got, setGot] = useState<{ key: string; data: Insights | null; error: string | null } | null>(null);
  const key = `${days}/${turn}`;

  useEffect(() => {
    let active = true;
    loadInsights(days).then(
      (data) => active && setGot({ key, data, error: null }),
      async (e) => {
        const error = errorMessage(await errorCode(e));
        // The last numbers stay on screen under the message.
        if (active) setGot((was) => ({ key, data: was?.data ?? null, error }));
      },
    );
    return () => {
      active = false;
    };
  }, [days, key]);

  const busy = got?.key !== key;
  const shown = useMemo(() => (example ? sampleInsights(days) : (got?.data ?? null)), [example, days, got]);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">How Aspirole is doing</h1>
          <p className="mt-1 text-sm text-muted">
            {shown && !example ? `Updated ${new Date(shown.generated_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}. ` : ''}
            Job seekers only: admins, employers and test accounts aren’t counted.
          </p>
        </div>
        <button type="button" onClick={() => setExample((v) => !v)} aria-pressed={example} className="text-sm font-semibold text-brand-700 hover:underline">
          {example ? 'Back to real numbers' : 'See it with example numbers'}
        </button>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2 sm:gap-3">
        <div role="group" aria-label="Period" className="flex rounded-full border border-line bg-white p-1">
          {PERIODS.map((p) => (
            <button
              key={p.label}
              type="button"
              aria-pressed={days === p.days}
              onClick={() => setDays(p.days)}
              className={`min-h-9 rounded-full px-2 text-sm font-semibold whitespace-nowrap sm:px-4 ${days === p.days ? 'bg-brand-600 text-white' : 'text-ink-soft hover:bg-brand-50'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {example ? null : (
          <button type="button" onClick={() => setTurn((n) => n + 1)} disabled={busy} aria-label="Refresh" title="Refresh" className="flex size-11 items-center justify-center rounded-full border border-line bg-white text-ink-soft hover:bg-brand-50">
            {busy ? <Spinner /> : <Icon name="refresh" className="size-4" />}
          </button>
        )}
      </div>

      {example ? (
        <div className="mt-5">
          <Notice tone="warn">Example numbers, made up to show how this page reads. Not your users.</Notice>
        </div>
      ) : got?.error ? (
        <div className="mt-5">
          <Notice>{got.error}</Notice>
        </div>
      ) : null}
      {shown ? (
        <div className={`mt-6 space-y-10 transition-opacity ${busy && !example ? 'opacity-60' : ''}`}>
          <Numbers d={shown} />
        </div>
      ) : busy ? (
        <Waiting />
      ) : null}
    </div>
  );
}

function Numbers({ d }: { d: Insights }) {
  const drop = biggestDrop(d);
  const next = rate(d.retention.next_day.came, d.retention.next_day.of);
  const sticky = rate(d.people.dau, d.people.mau);
  return (
    <>
      <section aria-label="Key numbers">
        <div className="bg-hero rounded-xl p-6 text-white sm:p-7">
          <p className="text-sm font-medium text-lilac">Job seekers active in this period</p>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className="text-5xl font-semibold">{count(d.people.active)}</p>
            <Change now={d.people.active} before={d.people.active_before} compares={d.compares} dark />
          </div>
          <p className="mt-3 max-w-2xl text-lilac">
            {d.people.total === 0
              ? 'Nobody has signed up yet. The numbers fill in by themselves from the first sign-up.'
              : drop
                ? `Most people stop before this step: “${STEPS[drop.key].label}”. ${count(drop.lost)} of ${people(drop.from)} who got that far didn’t go on.`
                : 'Nobody has dropped out of the journey in this period.'}
          </p>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Tile label="New people" value={count(d.people.new)} note={`${count(d.people.total)} since the start`}>
            <Change now={d.people.new} before={d.people.new_before} compares={d.compares} />
          </Tile>
          <Tile label="Came back the next day" value={pct(next)} note={d.retention.next_day.of ? `${count(d.retention.next_day.came)} of ${count(d.retention.next_day.of)} new people` : 'Known from the day after someone joins'} />
          <Tile label="Daily users (DAU)" value={count(d.people.dau)} note={`Average a day, last 30 days. Today: ${count(d.people.today)}`} />
          <Tile label="Monthly users (MAU)" value={count(d.people.mau)} note={`Last 30 days. In the last 7: ${count(d.people.wau)}`} />
          <Tile label="DAU ÷ MAU" value={pct(sticky)} note={sticky === null ? 'How often people come back in a month' : `A monthly user is here about ${count(Math.max(sticky * 30, 1))} days in 30`} />
        </div>
      </section>

      <Block title="What to do next" intro="Suggestions from the numbers below, most urgent first.">
        <Suggestions items={suggestions(d)} />
      </Block>

      <Block title="The journey" intro={`How far the ${people(d.people.new)} who joined in this period have got.`}>
        <Journey d={d} />
      </Block>

      <Block title="Do people come back?">
        <div className="grid gap-4 lg:grid-cols-3">
          <ChartCard
            className="lg:col-span-2"
            title="People here each day"
            hint={d.daily.length < d.days ? 'The last 180 days.' : 'Everyone who opened or used the app, and those who had joined on an earlier day.'}
            table={{ head: ['Day', 'All', 'Returning', 'New', 'New who came back next day'], rows: [...d.daily].reverse().map((x) => [x.day, x.active, x.returning, x.new, x.day < d.today ? x.next_day : '–']) }}
          >
            <DailyLines days={d.daily.map((x) => ({ day: x.day, a: x.active, b: x.returning }))} names={['Everyone', 'Returning']} />
          </ChartCard>
          <ChartCard title="Against our goals" hint="The black mark is the goal.">
            <div className="space-y-5">
              <GoalMeter label="Came back the next day" value={next} goal={GOALS.nextDay} shown={pct(next)} detail={known(d.retention.next_day)} basis={d.retention.next_day.of} />
              <GoalMeter label="Came back in their first week" value={rate(d.retention.week_1.came, d.retention.week_1.of)} goal={GOALS.week1} shown={pct(rate(d.retention.week_1.came, d.retention.week_1.of))} detail={known(d.retention.week_1)} basis={d.retention.week_1.of} />
              <GoalMeter label="Still here in week 4" value={rate(d.retention.week_4.came, d.retention.week_4.of)} goal={GOALS.week4} shown={pct(rate(d.retention.week_4.came, d.retention.week_4.of))} detail={known(d.retention.week_4)} basis={d.retention.week_4.of} />
              <GoalMeter
                label="Résumé or job added in week 1"
                value={rate(d.activated.did, d.activated.of)}
                goal={GOALS.activated}
                shown={pct(rate(d.activated.did, d.activated.of))}
                detail={known({ of: d.activated.of, came: d.activated.did })}
                basis={d.activated.of}
              />
            </div>
          </ChartCard>
          {d.cohorts.length ? (
            <ChartCard className="lg:col-span-3" title="Do they stay, week after week?" hint="Read across: of the people who joined in a week, how many were here in each week after. Darker is better. Dashed boxes are this week, which isn’t over. Always the last 8 weeks.">
              <Cohorts rows={d.cohorts} />
            </ChartCard>
          ) : null}
        </div>
      </Block>

      <Block title="What people use">
        <div className="grid gap-4 lg:grid-cols-3">
          <Features d={d} />
          <ChartCard title="Do they finish?" hint="Of those started, how many were finished.">
            <div className="space-y-5">
              {(
                [
                  ['interview', 'Mock interviews'],
                  ['sprints', 'Skill sprints'],
                  ['skill_tests', 'Skill tests'],
                ] as const
              ).map(([key, label]) => {
                const f = d.finishing[key];
                return <GoalMeter key={key} label={label} value={rate(f.finished, f.started)} goal={0.6} shown={pct(rate(f.finished, f.started))} detail={f.started ? `${count(f.finished)} of ${count(f.started)} started.` : 'None started yet.'} basis={f.started} />;
              })}
            </div>
          </ChartCard>
        </div>
      </Block>

      <Block title="Is it helping them get jobs?">
        <Results d={d} />
      </Block>

      <Block title="AI and money">
        <AiAndMoney d={d} />
      </Block>

      <details className="card p-5 text-sm text-ink-soft">
        <summary className="cursor-pointer font-semibold">How these numbers are counted</summary>
        <ul className="mt-3 list-disc space-y-1.5 pl-5">
          <li>Days are India time. A person is “here” on a day they joined, opened the app or used any feature.</li>
          <li>Opening the app is only counted for people who leave “Share usage stats” on, so real numbers can be a little higher.</li>
          <li>The journey shows people who joined in the chosen period, and everything they have done since.</li>
          <li>Came back the next day, in week 1 and in week 4 leave out people who joined too recently to know.</li>
          <li>Daily, weekly and monthly users always cover the last 30 full days (7 for weekly) up to yesterday, whatever period you choose.</li>
          <li>Applications and interview calls are what people record in their tracker. Some won’t tell us.</li>
          <li>Goals for week 1 résumés and jobs, week 4 and Pro come from our pitch decks. The others are starting points to adjust.</li>
        </ul>
      </details>
    </>
  );
}

const known = (r: { of: number; came: number }) => (r.of ? `${count(r.came)} of ${people(r.of)}.` : 'Too early to know.');

function Block({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-xl font-bold sm:text-2xl">{title}</h2>
      {intro ? <p className="mt-1 text-sm text-muted">{intro}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Tile({ label, value, note, children }: { label: string; value: string; note: string; children?: ReactNode }) {
  return (
    <div className="card p-4 last:col-span-2 lg:last:col-span-1">
      <p className="text-sm font-medium text-ink-soft">{label}</p>
      <p className="mt-1 text-3xl font-semibold">{value}</p>
      {children}
      <p className="mt-1 text-xs text-muted">{note}</p>
    </div>
  );
}

function Change({ now, before, compares, dark = false }: { now: number; before: number; compares: boolean; dark?: boolean }) {
  const c = change(now, before, compares);
  if (c === null) return null;
  const up = c >= 0;
  return (
    <p className={`text-sm font-semibold ${dark ? 'text-white' : up ? 'text-good' : 'text-bad'}`}>
      {up ? '▲' : '▼'} {Math.abs(Math.round(c * 100))}% <span className={`font-normal ${dark ? 'text-lilac' : 'text-muted'}`}>vs the period before</span>
    </p>
  );
}

const TONES: Record<Tone, { label: string; icon: IconName; chip: string }> = {
  fix: { label: 'Fix first', icon: 'bolt', chip: 'bg-bad-soft text-bad' },
  watch: { label: 'Improve', icon: 'eye', chip: 'bg-warn-soft text-warn' },
  start: { label: 'Get started', icon: 'rocket', chip: 'bg-brand-50 text-brand-700' },
  good: { label: 'Going well', icon: 'check', chip: 'bg-good-soft text-good' },
};

function Suggestions({ items }: { items: Suggestion[] }) {
  const [all, setAll] = useState(false);
  if (!items.length) return <div className="card p-6 text-muted">Nothing stands out yet. Check again when more people have used the app.</div>;
  return (
    <>
      <ol className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {(all ? items : items.slice(0, 3)).map((s) => {
          const tone = TONES[s.tone];
          const sure = s.basis > 0 ? sureness(s.basis) : null;
          return (
            <li key={s.id} className="card flex flex-col p-5">
              <div className="flex items-center justify-between gap-2">
                <span className={`chip font-semibold ${tone.chip}`}>
                  <Icon name={tone.icon} className="size-3.5" /> {tone.label}
                </span>
                {sure ? (
                  <span className="text-xs text-muted" title={sure.note}>
                    {sure.label}
                  </span>
                ) : null}
              </div>
              <h3 className="mt-3 text-lg leading-snug font-semibold">{s.title}</h3>
              <p className="mt-1.5 text-sm text-muted">{s.why}</p>
              <p className="mt-4 text-sm font-semibold text-ink-soft">Try this</p>
              <ul className="mt-1.5 space-y-1.5 text-sm text-ink-soft">
                {s.tries.map((t) => (
                  <li key={t} className="flex gap-2">
                    <Icon name="arrow" className="mt-0.5 size-4 shrink-0 text-brand-600" /> {t}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
      {items.length > 3 ? (
        <button type="button" onClick={() => setAll((v) => !v)} className="btn-ghost mt-4 min-h-10 text-sm">
          {all ? 'Show the top 3' : `Show all ${items.length}`}
        </button>
      ) : null}
    </>
  );
}

function Journey({ d }: { d: Insights }) {
  const start = Math.max(d.people.new, 1);
  const drop = biggestDrop(d);
  return (
    <ChartCard
      title="How far people get"
      hint="Each bar is the share of new people who reached the step. The time is how long after joining it usually takes."
      table={{
        head: ['Step', 'People', 'Of all who joined', 'Of those who could go on', 'Usual time after joining'],
        rows: d.journey.map((s) => [STEPS[s.key].label, s.reached, pct(rate(s.reached, d.people.new)), s.key === 'signed_up' ? '–' : pct(rate(s.continued, s.from)), duration(s.median_hours) ?? '–']),
      }}
    >
      <ol>
        {d.journey.map((s, i) => {
          const step = STEPS[s.key];
          const lost = s.from - s.continued;
          const when = duration(s.median_hours);
          const worst = drop?.key === s.key;
          return (
            <li key={s.key} className={`grid gap-x-4 gap-y-1 rounded-lg px-2 py-2.5 sm:grid-cols-[15rem_1fr_11rem] sm:items-center ${worst ? 'bg-warn-soft' : ''}`}>
              <p className="flex items-center gap-2.5 text-sm font-medium text-ink">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{i + 1}</span>
                <span>
                  {step.label}
                  {s.key === 'improved' ? <span className="block text-xs font-normal text-muted">Tailored a résumé, practised or built a skill. Optional.</span> : null}
                </span>
              </p>
              <div className="flex items-center gap-2">
                <span className="h-5 rounded-r-[4px]" style={{ width: `calc((100% - 5.5rem) * ${s.reached / start})`, minWidth: s.reached ? 3 : 0, background: BLUE }} />
                <span className="text-sm font-semibold whitespace-nowrap">
                  {count(s.reached)} <span className="font-normal text-muted">({pct(rate(s.reached, d.people.new))})</span>
                </span>
              </div>
              <p className="text-xs text-muted sm:text-right">
                {i > 0 && lost > 0 ? (
                  <span className={worst ? 'font-semibold text-warn' : ''}>
                    {worst ? 'Biggest drop: ' : ''}
                    {count(lost)} {s.key === 'interview' ? 'waiting for a call' : s.key === 'improved' ? 'skipped it' : 'stopped before this'}
                  </span>
                ) : null}
                {when ? <span className="block">{when.charAt(0).toUpperCase() + when.slice(1)}</span> : null}
              </p>
            </li>
          );
        })}
      </ol>
    </ChartCard>
  );
}

function Features({ d }: { d: Insights }) {
  const [by, setBy] = useState<'people' | 'uses'>('people');
  const rows = [...d.features].sort((a, b) => b[by] - a[by]);
  return (
    <ChartCard
      className="lg:col-span-2"
      title="Most used features"
      hint={by === 'people' ? 'How many different people used each feature.' : 'How many times each feature was used.'}
      table={{ head: ['Feature', 'People', 'Times used', 'Used it more than once', 'People, period before'], rows: rows.map((f) => [featureName(f.key), f.people, f.uses, f.repeat, d.compares ? f.people_before : '–']) }}
    >
      {rows.length ? (
        <>
          <div role="group" aria-label="Count by" className="mb-3 flex gap-1 text-sm">
            {(['people', 'uses'] as const).map((k) => (
              <button key={k} type="button" aria-pressed={by === k} onClick={() => setBy(k)} className={`rounded-full px-3 py-1.5 font-semibold ${by === k ? 'bg-brand-50 text-brand-700' : 'text-muted hover:bg-paper'}`}>
                {k === 'people' ? 'By people' : 'By times used'}
              </button>
            ))}
          </div>
          <Bars
            bars={rows.map((f) => ({
              key: f.key,
              label: featureName(f.key),
              value: f[by],
              shown: count(f[by]),
              tip: (
                <>
                  <strong className="text-ink">{people(f.people)}</strong>, {pct(rate(f.people, d.people.active))} of everyone active
                  <br />
                  Used {count(f.uses)} times; {count(f.repeat)} used it more than once
                </>
              ),
            }))}
          />
        </>
      ) : (
        <Empty>Features appear here once people use them.</Empty>
      )}
    </ChartCard>
  );
}

function Results({ d }: { d: Insights }) {
  const a = d.applications;
  const perTen = a.sent ? (a.interviews / a.sent) * 10 : null;
  const checked = d.fit.low + d.fit.mid + d.fit.high;
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <ChartCard title="Applications" hint="From people’s own trackers.">
        <dl className="grid grid-cols-3 gap-2 text-center">
          {[
            ['Applied', a.sent],
            ['Interviews', a.interviews],
            ['Offers', a.offers],
          ].map(([label, n]) => (
            <div key={label} className="flex flex-col-reverse rounded-lg bg-paper px-2 py-3">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="text-2xl font-semibold">{count(n as number)}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-5">
          <GoalMeter label="Interview calls for every 10 applications" value={perTen} goal={GOALS.callsPerTen} max={4} shown={perTen === null ? '–' : count(perTen)} detail={a.sent ? `By ${people(a.people)}.` : 'No applications yet.'} basis={a.sent} />
        </div>
      </ChartCard>
      <ChartCard
        title="How well do jobs suit them?"
        hint="Job Fit scores people got on the jobs they checked."
        table={{ head: ['Job Fit', 'Checks'], rows: [['Under 40', d.fit.low], ['40 to 69', d.fit.mid], ['70 or more', d.fit.high]] }}
      >
        {checked ? (
          <>
            <p className="mb-3 text-sm text-ink-soft">
              <strong className="text-2xl font-semibold text-ink">{count(checked)}</strong> jobs checked
            </p>
            <Split
              parts={[
                { label: 'Under 40', value: d.fit.low },
                { label: '40 to 69', value: d.fit.mid },
                { label: '70 or more', value: d.fit.high },
              ]}
            />
          </>
        ) : (
          <Empty>No Job Fit checks in this period.</Empty>
        )}
      </ChartCard>
      <ChartCard title="What jobs do they want?" hint="Target roles of new people.">
        {d.roles.length ? (
          <ol className="divide-y divide-line/60 text-sm">
            {d.roles.map((r) => (
              <li key={r.title} className="flex justify-between gap-3 py-2">
                <span className="text-ink-soft">{r.title}</span>
                <span className="font-semibold tabular-nums">{count(r.people)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <Empty>Nobody has picked a target role yet.</Empty>
        )}
      </ChartCard>
    </div>
  );
}

function AiAndMoney({ d }: { d: Insights }) {
  const cost = d.ai.reduce((n, a) => n + a.cost_inr, 0);
  const calls = d.ai.reduce((n, a) => n + a.calls, 0);
  const failed = d.ai.reduce((n, a) => n + a.failed, 0);
  const pro = rate(d.money.pro, d.people.total);
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <ChartCard
        className="lg:col-span-2"
        title="Is the AI working well?"
        hint={`${count(calls)} requests, ${count(failed)} failed. Cost ${rupees(cost)}, about ${rupees(d.people.active ? cost / d.people.active : 0)} for each active person.${d.days > 90 ? ' AI records are kept for 90 days.' : ''}`}
      >
        {d.ai.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-lg text-left text-sm">
              <thead className="border-b border-line text-ink-soft">
                <tr>
                  {['What it does', 'Requests', 'Failed', 'Usual wait', 'Thumbs up / down', 'Cost'].map((h, i) => (
                    <th key={h} scope="col" className={`py-2 pr-3 font-semibold last:pr-0 ${i ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.ai.map((a) => {
                  const bad = a.calls >= 20 && a.failed / a.calls > 0.05;
                  return (
                    <tr key={a.key} className="border-b border-line/60 last:border-0 [&>td]:py-2 [&>td]:pr-3 [&>td:last-child]:pr-0 [&>td:not(:first-child)]:text-right [&>td:not(:first-child)]:tabular-nums">
                      <td>{aiName(a.key)}</td>
                      <td>{count(a.calls)}</td>
                      <td className={bad ? 'font-semibold text-bad' : ''}>
                        {bad ? '⚠ ' : ''}
                        {pct(rate(a.failed, a.calls))}
                      </td>
                      <td>{(a.p50_ms / 1000).toFixed(1)} s</td>
                      <td>{a.up + a.down ? `${count(a.up)} / ${count(a.down)}` : '–'}</td>
                      <td>{rupees(a.cost_inr)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>No AI requests in this period.</Empty>
        )}
        {d.problems.length ? (
          <ul className="mt-4 space-y-1 rounded-lg bg-warn-soft p-3 text-sm text-warn">
            {d.problems.map((p) => (
              <li key={p.key}>
                <strong>{problemName(p.key)}</strong> {count(p.times)} {p.times === 1 ? 'time' : 'times'}, for {people(p.people)}.
              </li>
            ))}
          </ul>
        ) : null}
      </ChartCard>
      <ChartCard title="Would they pay?" hint="Pro passes bought on the website.">
        <GoalMeter label="On Pro now" value={pro} goal={GOALS.pro} max={1} shown={pct(pro)} detail={`${count(d.money.pro)} of ${people(d.people.total)}.`} basis={d.people.total} />
        <dl className="mt-5 divide-y divide-line/60 text-sm">
          {[
            ['Money in, this period', rupees(d.money.revenue_inr)],
            ['Opened the payment page', count(d.money.checkouts)],
            ['Paid', count(d.money.buyers)],
            ['Used up a free limit this month', count(d.money.at_limit)],
          ].map(([label, n]) => (
            <div key={label} className="flex justify-between gap-3 py-2">
              <dt className="text-ink-soft">{label}</dt>
              <dd className="font-semibold tabular-nums">{n}</dd>
            </div>
          ))}
        </dl>
      </ChartCard>
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-lg bg-paper px-4 py-8 text-center text-sm text-muted">{children}</p>;
}

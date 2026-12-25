import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { Icon } from './icon';
import { PlayInView } from './play-in-view';

/*
 * One small moving picture per feature on the home page, drawn in HTML like the hero's phone so it
 * is sharp at any size and weighs almost nothing. Each plays an 8-second loop (globals.css, .fx).
 * The names, scores and jobs are examples, not real people.
 */

export type FeatureVisualName = 'fit' | 'resume' | 'interview' | 'sprint' | 'tracker' | 'career';

type Style = CSSProperties & Record<`--${string}`, string | number>;

/** Waits until `start`% of the loop, then eases into the finished state over `len`% and holds it. */
function at(start: number, len = 7): Style {
  const p = (f: number) => `${(start + len * f).toFixed(1)}%`;
  return { animationTimingFunction: `linear(0, 0 ${start}%, 0.55 ${p(0.3)}, 0.85 ${p(0.6)}, 1 ${p(1)}, 1)` };
}

/** The same, overshooting a little first: for chips and badges that pop in. */
function pop(start: number, len = 7): Style {
  const p = (f: number) => `${(start + len * f).toFixed(1)}%`;
  return { animationTimingFunction: `linear(0, 0 ${start}%, 1.12 ${p(0.55)}, 0.97 ${p(0.8)}, 1 ${p(1)}, 1)` };
}

/** Moves at an even speed from `start`% to `end`% of the loop. */
function span(start: number, end: number): Style {
  return { animationTimingFunction: `linear(0, 0 ${start}%, 1 ${end}%, 1)` };
}

function Card({ className = '', style, children }: { className?: string; style?: Style; children: ReactNode }) {
  return (
    <div className={`rounded-lg border border-line bg-white shadow-card ${className}`} style={style}>
      {children}
    </div>
  );
}

function SkillChip({ ok, start, children }: { ok: boolean; start: number; children: ReactNode }) {
  return (
    <span className={`fx-pop inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[0.6rem] font-semibold ${ok ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`} style={pop(start)}>
      <Icon name={ok ? 'check' : 'x'} className="size-2.5" /> {children}
    </span>
  );
}

const RING_R = 40;
const RING_FULL = 2 * Math.PI * RING_R;

/** Job Fit: a job post is scanned, the fit ring fills and counts up, then the skills you have and miss. */
function FitVisual() {
  const score = 86;
  const gap = RING_FULL * (1 - score / 100);
  return (
    <div className="flex w-full max-w-80 items-center justify-between gap-4">
      <Card className="relative h-[118px] w-[46%] shrink-0 overflow-hidden p-2.5">
        <div className="flex items-center gap-1.5">
          <span className="size-5 shrink-0 rounded-full bg-brand-100" />
          <div className="space-y-1">
            <div className="h-1.5 w-12 rounded-full bg-ink/70" />
            <div className="h-1 w-8 rounded-full bg-muted/40" />
          </div>
        </div>
        <p className="mt-2 truncate text-[0.62rem] leading-tight font-semibold text-ink">Data Analyst · Pune</p>
        <div className="mt-1.5 space-y-1">
          {[92, 74, 86, 60].map((w) => (
            <div key={w} className="h-1 rounded-full bg-line" style={{ width: `${w}%` }} />
          ))}
        </div>
        <div className="mt-2 flex gap-1">
          {['SQL', 'Excel', 'Tableau'].map((s) => (
            <span key={s} className="rounded bg-brand-50 px-1 text-[0.5rem] font-medium text-brand-700">
              {s}
            </span>
          ))}
        </div>
        <div
          className="fx-scan absolute inset-x-0 top-0 h-10 border-b-2 border-brand-500 bg-[linear-gradient(to_bottom,transparent,rgb(55_143_233/0.3))]"
          style={{ ...span(3, 28), '--fx-scan-to': '118px' } as Style}
        />
      </Card>
      <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
        <div className="relative size-[88px]">
          <svg viewBox="0 0 100 100" className="size-full -rotate-90">
            <circle cx="50" cy="50" r={RING_R} fill="none" stroke="#eaf3fc" strokeWidth="10" />
            <circle
              cx="50"
              cy="50"
              r={RING_R}
              fill="none"
              stroke="#057642"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={RING_FULL}
              className="fx-ring"
              style={{ strokeDashoffset: gap, '--ring-full': RING_FULL, '--ring-gap': gap, ...at(30, 18) } as Style}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-display text-xl leading-none font-bold text-good">
              <span className="fx-count" style={{ '--fx-to': score, ...at(30, 18) } as Style} />%
            </span>
            <span className="mt-0.5 text-[0.55rem] font-medium text-muted">Job Fit</span>
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-1">
          <SkillChip ok start={54}>
            SQL
          </SkillChip>
          <SkillChip ok start={60}>
            Excel
          </SkillChip>
          <SkillChip ok={false} start={66}>
            Tableau
          </SkillChip>
        </div>
      </div>
    </div>
  );
}

/** Résumé: the page writes itself line by line while its ATS score climbs, then it is ATS-ready and tailored. */
function ResumeVisual() {
  const lines: [number, number][] = [
    [90, 14],
    [76, 18],
    [84, 22],
    [58, 26],
  ];
  return (
    <div className="flex w-full max-w-80 items-center justify-between gap-4">
      <Card className="h-[140px] w-[46%] shrink-0 rounded-md p-2.5">
        <div className="fx-grow h-2 w-3/4 rounded-full bg-ink/80" style={at(4, 6)} />
        <div className="fx-grow mt-1 h-1 w-1/2 rounded-full bg-muted/40" style={at(8, 6)} />
        <p className="mt-2.5 text-[0.45rem] font-bold tracking-wider text-brand-700 uppercase">Experience</p>
        <div className="mt-1 space-y-1">
          {lines.map(([w, s]) => (
            <div key={s} className="fx-grow h-1 rounded-full bg-line" style={{ width: `${w}%`, ...at(s, 6) }} />
          ))}
        </div>
        <p className="mt-2.5 text-[0.45rem] font-bold tracking-wider text-brand-700 uppercase">Skills</p>
        <div className="mt-1 flex flex-wrap gap-0.5">
          {['SQL', 'Power BI', 'Python'].map((s, i) => (
            <span key={s} className="fx-pop rounded bg-brand-50 px-1 text-[0.48rem] font-semibold text-brand-700" style={pop(32 + i * 4)}>
              {s}
            </span>
          ))}
        </div>
      </Card>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
        <Card className="w-full p-2.5">
          <p className="text-[0.6rem] font-medium text-muted">ATS score</p>
          <p className="mt-0.5 font-display text-2xl leading-none font-bold text-good">
            <span className="fx-count" style={{ '--fx-from': 41, '--fx-to': 94, ...at(10, 38) } as Style} />
            <span className="text-xs font-semibold text-muted">/100</span>
          </p>
          <div className="mt-1.5 h-1.5 rounded-full bg-brand-50">
            <div className="fx-grow h-full w-[94%] rounded-full bg-good" style={{ '--fx-from-s': 0.44, ...at(10, 38) } as Style} />
          </div>
        </Card>
        <span className="fx-pop chip bg-good-soft px-2 py-0.5 text-[0.6rem] font-semibold text-good" style={pop(54)}>
          <Icon name="check" className="size-3" /> ATS-ready
        </span>
        <span className="fx-pop chip bg-brand-50 px-2 py-0.5 text-[0.6rem] font-semibold text-brand-700" style={pop(62)}>
          <Icon name="sparkle" className="size-3" /> Tailored for Acme
        </span>
      </div>
    </div>
  );
}

const WAVE = [0.5, 0.9, 0.6, 1, 0.7, 0.4, 0.85, 0.55, 0.95, 0.65, 0.45, 0.8];

/** Mock interview: a question for this job, a spoken answer, then the scored debrief. */
function InterviewVisual() {
  const scores: [string, number, number][] = [
    ['Structure', 80, 44],
    ['Relevance', 90, 48],
    ['Clarity', 70, 52],
  ];
  return (
    <div className="w-full max-w-72 space-y-2">
      <div className="fx-up flex items-start gap-1.5" style={at(3)}>
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
          <Icon name="sparkle" className="size-3.5" />
        </span>
        <p className="rounded-xl rounded-tl-sm border border-line bg-white px-2.5 py-1.5 text-[0.66rem] leading-snug font-medium text-ink shadow-card">
          Tell me about a time you used SQL to answer a business question.
        </p>
      </div>
      <div className="fx-up ml-auto flex w-fit items-center gap-2 rounded-xl rounded-tr-sm bg-brand-600 px-2.5 py-1.5 text-white shadow-card" style={at(16)}>
        <Icon name="mic" className="size-3.5" />
        <span className="flex h-4 items-center gap-[2px]">
          {WAVE.map((h, i) => (
            <span
              key={i}
              className="fx-wave block w-[3px] rounded-full bg-white/90"
              style={{ height: `${h * 100}%`, animationDelay: `${(i % 5) * -0.17}s`, animationDuration: `${0.6 + (i % 3) * 0.2}s` }}
            />
          ))}
        </span>
        <span className="text-[0.6rem] font-semibold tabular-nums">0:42</span>
      </div>
      <Card className="fx-up p-2" style={at(36)}>
        <div className="flex items-center justify-between">
          <p className="text-[0.62rem] font-bold text-ink">Your debrief</p>
          <span className="fx-pop chip bg-good-soft px-1.5 py-0 text-[0.6rem] font-bold text-good" style={pop(60)}>
            4.2 / 5
          </span>
        </div>
        <div className="mt-1.5 grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-1">
          {scores.map(([label, value, start]) => (
            <Fragment key={label}>
              <span className="text-[0.55rem] text-muted">{label}</span>
              <span className="h-1 rounded-full bg-brand-50">
                <span className="fx-grow block h-full rounded-full bg-brand-600" style={{ width: `${value}%`, ...at(start, 10) }} />
              </span>
            </Fragment>
          ))}
        </div>
      </Card>
    </div>
  );
}

function Flame({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 2c.9 3.4-1.6 5-1.6 7.6a2.4 2.4 0 0 0 2.6 2.4c1.5 0 2.4-1.3 2.2-3 2 1.6 3.3 3.9 3.3 6.5A6.5 6.5 0 0 1 12 22a6.5 6.5 0 0 1-6.5-6.5C5.5 10.6 10.1 8 12 2Z" />
    </svg>
  );
}

/** Skill sprints: a lesson, a quiz answered right and a task, the streak grows a day and the Job Fit goes up. */
function SprintVisual() {
  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  return (
    <div className="w-full max-w-72 space-y-2">
      <Card className="flex items-center gap-2 p-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-spark/15">
          <Flame className="fx-flame size-[18px] text-spark-deep" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[0.66rem] font-bold text-ink">
            <span className="fx-count" style={{ '--fx-from': 4, '--fx-to': 5, ...span(63, 64) } as Style} />
            -day streak
          </p>
          <div className="mt-1 flex gap-1">
            {days.map((d, i) =>
              i < 5 ? (
                <span
                  key={i}
                  className={`flex size-4 items-center justify-center rounded-full bg-spark text-white ${i === 4 ? 'fx-pop' : ''}`}
                  style={i === 4 ? pop(62) : undefined}
                >
                  <Icon name="check" className="size-2.5" />
                </span>
              ) : (
                <span key={i} className="flex size-4 items-center justify-center rounded-full bg-paper text-[0.45rem] font-bold text-muted">
                  {d}
                </span>
              ),
            )}
          </div>
        </div>
      </Card>
      <Card className="p-2">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-[0.64rem] font-bold text-ink">SQL joins · 10 min</p>
          <span className="shrink-0 text-[0.52rem] text-muted">Lesson · Quiz · Task</span>
        </div>
        <div className="mt-1.5 grid grid-cols-3 gap-1">
          {[8, 26, 44].map((s) => (
            <span key={s} className="h-1.5 rounded-full bg-brand-50">
              <span className="fx-grow block h-full rounded-full bg-brand-600" style={at(s, 12)} />
            </span>
          ))}
        </div>
        <div className="relative mt-2 rounded-md border border-line px-2 py-1">
          <span className="fx-up absolute inset-0 rounded-md border border-good bg-good-soft" style={at(30, 5)} />
          <span className="relative flex items-center justify-between gap-2 text-[0.58rem] font-medium text-ink">
            LEFT JOIN keeps every row of the first table
            <span className="fx-pop shrink-0 text-good" style={pop(31)}>
              <Icon name="check" className="size-3" />
            </span>
          </span>
        </div>
      </Card>
      <div className="fx-pop ml-auto flex w-fit items-center gap-1 rounded-full bg-ink px-2.5 py-1 text-[0.6rem] font-semibold text-white shadow-card" style={pop(70)}>
        <Icon name="target" className="size-3" /> Job Fit 78% → 84%
      </div>
    </div>
  );
}

/** Tracker: one application moves from Saved to Offer while a follow-up reminder comes in. */
function TrackerVisual() {
  const columns: [string, number][] = [
    ['Saved', 2],
    ['Applied', 1],
    ['Interview', 1],
    ['Offer', 0],
  ];
  return (
    <div className="w-full max-w-80">
      <div className="relative grid grid-cols-4 gap-1.5">
        {columns.map(([name, idle]) => (
          <div key={name} className="rounded-lg bg-white/70 p-1.5 ring-1 ring-line">
            <p className="truncate text-[0.5rem] font-bold tracking-wide text-muted uppercase">{name}</p>
            <div className="mt-1 space-y-1">
              <div className="h-[34px] rounded-md border border-dashed border-brand-200" />
              {Array.from({ length: idle }, (_, k) => (
                <div key={k} className="h-[24px] rounded-md border border-line bg-white p-1">
                  <div className="h-1 w-3/4 rounded-full bg-line" />
                  <div className="mt-1 h-1 w-1/2 rounded-full bg-line/70" />
                </div>
              ))}
            </div>
          </div>
        ))}
        {/* The card that moves: as wide as a column's cards, which sit 18px apart (padding and gap). */}
        <div
          className="fx-move absolute top-[22px] left-1.5 h-[34px] w-[calc((100%-18px)/4-12px)] rounded-md border border-brand-300 border-l-[3px] border-l-brand-600 bg-white px-1.5 py-1 shadow-lift"
          style={{ animationTimingFunction: 'linear(0, 0 14%, 0.333 21%, 0.333 33%, 0.667 40%, 0.667 52%, 1 59%, 1)', '--fx-step': '18px' } as Style}
        >
          <p className="truncate text-[0.52rem] leading-tight font-bold text-ink">Analyst</p>
          <p className="truncate text-[0.46rem] text-muted">Acme · Pune</p>
          <span className="fx-pop absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full bg-good text-white shadow-card" style={pop(60)}>
            <Icon name="check" className="size-2.5" />
          </span>
        </div>
      </div>
      <div className="fx-up mt-2.5 flex w-fit max-w-full items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-[0.6rem] font-semibold text-ink shadow-card" style={at(24)}>
        <Icon name="clock" className="size-3 shrink-0 text-brand-600" />
        <span className="truncate">Follow up with Acme tomorrow, 10 am</span>
      </div>
    </div>
  );
}

/** Career path finder: your answers turn the compass, and roles that suit you come up with how well they match. */
function CareerVisual() {
  const roles: [string, number, number][] = [
    ['Data Analyst', 92, 34],
    ['Business Analyst', 84, 41],
    ['Product Analyst', 76, 48],
  ];
  return (
    <div className="flex w-full max-w-80 items-center gap-3">
      <div className="flex w-[40%] shrink-0 flex-col items-center gap-2">
        <svg viewBox="0 0 100 100" className="size-[72px]">
          <circle cx="50" cy="50" r="46" fill="#fff" stroke="#b4d5f7" strokeWidth="3" />
          <circle cx="50" cy="50" r="36" fill="#eaf3fc" />
          {[0, 90, 180, 270].map((a) => (
            <rect key={a} x="48.5" y="6" width="3" height="8" rx="1.5" fill="#0a66c2" transform={`rotate(${a} 50 50)`} />
          ))}
          <text x="50" y="28" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0a4f9c">
            N
          </text>
          <g className="fx-needle" style={{ transformOrigin: '50px 50px', animationTimingFunction: 'linear(0, 0 4%, 1.18 16%, 0.9 23%, 1.04 29%, 1 34%, 1)' }}>
            <path d="M50 22 L56 50 L44 50 Z" fill="#ff7a45" />
            <path d="M50 78 L56 50 L44 50 Z" fill="#0a66c2" />
          </g>
          <circle cx="50" cy="50" r="4" fill="#191919" />
        </svg>
        <div className="flex flex-wrap justify-center gap-1">
          {(
            [
              ['Numbers', 6],
              ['Puzzles', 12],
              ['Teamwork', 18],
            ] as const
          ).map(([t, s]) => (
            <span key={t} className="fx-pop rounded-full bg-brand-50 px-1.5 py-0.5 text-[0.55rem] font-semibold text-brand-700" style={pop(s)}>
              {t}
            </span>
          ))}
        </div>
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        {roles.map(([role, match, start], i) => (
          <Card key={role} className={`fx-up p-1.5 ${i === 0 ? 'border-brand-300 ring-2 ring-brand-100' : ''}`} style={at(start)}>
            <div className="flex items-center justify-between gap-1 text-[0.58rem] font-semibold">
              <span className="truncate text-ink">{role}</span>
              <span className="text-brand-700">{match}%</span>
            </div>
            <div className="mt-1 h-1 rounded-full bg-brand-50">
              <div className="fx-grow h-full rounded-full bg-brand-600" style={{ width: `${match}%`, ...at(start + 4, 10) }} />
            </div>
          </Card>
        ))}
        <span className="fx-pop inline-flex rounded-full bg-spark/15 px-2 py-0.5 text-[0.55rem] font-semibold text-spark-ink" style={pop(62)}>
          Next to learn: Tableau
        </span>
      </div>
    </div>
  );
}

const VISUALS: Record<FeatureVisualName, () => ReactNode> = {
  fit: FitVisual,
  resume: ResumeVisual,
  interview: InterviewVisual,
  sprint: SprintVisual,
  tracker: TrackerVisual,
  career: CareerVisual,
};

/** The picture at the top of a feature card: a soft blue stage with a dotted grid, and the loop on it. */
export function FeatureVisual({ name }: { name: FeatureVisualName }) {
  const Visual = VISUALS[name];
  return (
    <PlayInView className="fx relative h-52 overflow-hidden border-b border-line bg-[linear-gradient(165deg,#eaf3fc,#ffffff_78%)]">
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: 'radial-gradient(rgb(10 102 194 / 0.13) 1px, transparent 1px)',
          backgroundSize: '14px 14px',
          maskImage: 'linear-gradient(to bottom, black, transparent 85%)',
        }}
      />
      <div className="fx-scene absolute inset-0 flex items-center justify-center p-5 transition-[scale] duration-500 group-hover:scale-[1.03]">
        <Visual />
      </div>
    </PlayInView>
  );
}

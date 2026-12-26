'use client';
import { type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';

/*
 * Charts drawn as plain SVG and HTML. Blue is the main series and orange the second; low, middle and
 * high are three steps of blue. Every chart has a "Show as table" twin with the same numbers.
 */
export const BLUE = '#0a66c2';
const ORANGE = '#ea580c';
const LEVELS = ['#5aa9f5', '#0a66c2', '#0b2e5c'];

export type Table = { head: string[]; rows: (string | number)[][] };

/** A white card: a question as the title, one plain line on how to read it, the chart, and its table. */
export function ChartCard({ title, hint, table, children, className = '' }: { title: string; hint?: string; table?: Table; children: ReactNode; className?: string }) {
  const [asTable, setAsTable] = useState(false);
  const id = useId();
  return (
    <section aria-labelledby={id} className={`card min-w-0 p-5 sm:p-6 ${className}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 id={id} className="text-lg font-semibold">
            {title}
          </h3>
          {hint ? <p className="mt-1 text-sm text-muted">{hint}</p> : null}
        </div>
        {table ? (
          <button type="button" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)} className="shrink-0 rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-ink-soft hover:bg-paper">
            {asTable ? 'Show chart' : 'Show as table'}
          </button>
        ) : null}
      </div>
      <div className="mt-5">{asTable && table ? <DataTable {...table} /> : children}</div>
    </section>
  );
}

export function DataTable({ head, rows }: Table) {
  return (
    <div className="max-h-96 overflow-auto">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 bg-white">
          <tr className="border-b border-line">
            {head.map((h, i) => (
              <th key={h} scope="col" className={`py-2 pr-4 font-semibold text-ink-soft last:pr-1 ${i ? 'text-right' : ''}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r[0])} className="border-b border-line/60 last:border-0">
              {r.map((c, i) => (
                <td key={head[i]} className={`py-2 pr-4 last:pr-1 ${i ? 'text-right tabular-nums' : ''}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Shown under a bar or cell on hover and on keyboard focus. */
function Tip({ children, side = 'center' }: { children: ReactNode; side?: 'left' | 'center' | 'right' }) {
  const at = { left: 'left-0', center: 'left-1/2 -translate-x-1/2', right: 'right-0' }[side];
  return (
    <span
      role="tooltip"
      className={`pointer-events-none absolute top-full z-20 mt-1 hidden w-max max-w-64 rounded-lg border border-line bg-white px-3 py-2 text-left text-xs leading-relaxed font-normal text-ink-soft shadow-lift group-hover:block group-focus-visible:block ${at}`}
    >
      {children}
    </span>
  );
}

export type Bar = { key: string; label: string; value: number; shown: string; tip: ReactNode };
/** Ranked bars, one colour: the length is the number. */
export function Bars({ bars, max }: { bars: Bar[]; max?: number }) {
  const top = max ?? Math.max(1, ...bars.map((b) => b.value));
  return (
    <ul className="space-y-1">
      {bars.map((b) => (
        <li key={b.key} tabIndex={0} className="group relative grid grid-cols-1 items-center gap-x-4 gap-y-1 rounded-md px-1 py-1.5 hover:bg-paper/70 sm:grid-cols-[13rem_1fr]">
          <span className="text-sm text-ink-soft">{b.label}</span>
          <span className="flex items-center gap-2">
            <span className="h-4 rounded-r-[4px] transition-[width] duration-300 group-hover:brightness-110" style={{ width: `calc((100% - 4rem) * ${b.value / top})`, minWidth: b.value ? 3 : 0, background: BLUE }} />
            <span className="text-sm font-semibold text-ink">{b.shown}</span>
          </span>
          <Tip side="left">{b.tip}</Tip>
        </li>
      ))}
    </ul>
  );
}

/** One whole in low, middle and high parts. */
export function Split({ parts }: { parts: { label: string; value: number }[] }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  if (!total) return null;
  return (
    <div>
      <div className="flex h-7 gap-0.5">
        {parts.map((p, i) =>
          p.value ? (
            <span
              key={p.label}
              tabIndex={0}
              className="group relative flex items-center rounded-[4px] px-2 text-xs font-semibold"
              style={{ width: `${(p.value / total) * 100}%`, background: LEVELS[i], color: i ? '#fff' : '#191919' }}
            >
              {p.value / total >= 0.12 ? `${Math.round((p.value / total) * 100)}%` : null}
              <Tip side={i === 0 ? 'left' : i === parts.length - 1 ? 'right' : 'center'}>
                <strong className="text-ink">{p.value}</strong> {p.label} ({Math.round((p.value / total) * 100)}%)
              </Tip>
            </span>
          ) : null,
        )}
      </div>
      <Legend items={parts.map((p, i) => ({ label: p.label, color: LEVELS[i]! }))} />
    </div>
  );
}

function Legend({ items, line = false }: { items: { label: string; color: string }[]; line?: boolean }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-soft">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2">
          <span aria-hidden className={line ? 'h-0.5 w-4 rounded-full' : 'size-2.5 rounded-[3px]'} style={{ background: i.color }} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

/** How far along to a goal: a filled track with a mark where the goal is. No verdict from fewer than 5 (`basis`). */
export function GoalMeter({ label, value, goal, shown, detail, basis, max = 1 }: { label: string; value: number | null; goal: number; shown: string; detail: string; basis: number; max?: number }) {
  const at = (n: number) => `${Math.min(100, (n / max) * 100)}%`;
  const met = value !== null && value >= goal;
  const goalShown = max === 1 ? `${Math.round(goal * 100)}%` : String(goal);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium text-ink-soft">{label}</p>
        <p className="text-xl font-semibold">{shown}</p>
      </div>
      <div className="relative mt-2 h-2 rounded-full bg-brand-100" role="img" aria-label={`${label}: ${shown}. Goal ${goalShown}.`}>
        <span className="absolute inset-y-0 left-0 rounded-full bg-brand-600" style={{ width: at(value ?? 0) }} />
        <span aria-hidden className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: at(goal) }} />
      </div>
      <p className="mt-1.5 text-xs text-muted">
        {value === null ? null : basis < 5 ? 'Too few to judge. ' : <span className={`font-semibold ${met ? 'text-good' : 'text-warn'}`}>{met ? '✓ Goal met. ' : '↑ Below goal. '}</span>}
        Goal {goalShown}. {detail}
      </p>
    </div>
  );
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const seen = new ResizeObserver(([entry]) => setWidth(Math.round(entry!.contentRect.width)));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return { ref, width };
}

/** A round top for the axis, with three or four clean steps. */
export function axis(max: number): number[] {
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500].find((s) => max / s <= 4) ?? Math.ceil(max / 4 / 1000) * 1000;
  const top = Math.max(1, Math.ceil(max / step)) * step;
  return Array.from({ length: top / step + 1 }, (_, i) => i * step);
}

const shortDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Two lines over days. Point at it (or focus it and use the arrow keys) to read a day. */
export function DailyLines({ days, names }: { days: { day: string; a: number; b: number }[]; names: [string, string] }) {
  const { ref, width } = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const H = 240;
  const M = { top: 12, right: 14, bottom: 26, left: 34 };
  const ticks = axis(Math.max(1, ...days.map((d) => Math.max(d.a, d.b))));
  const top = ticks.at(-1)!;
  const w = Math.max(width - M.left - M.right, 1);
  const x = (i: number) => M.left + (days.length < 2 ? w / 2 : (i / (days.length - 1)) * w);
  const y = (v: number) => M.top + (1 - v / top) * (H - M.top - M.bottom);
  const path = (k: 'a' | 'b') => days.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d[k]).toFixed(1)}`).join('');
  const labels = Math.max(2, Math.min(days.length, Math.floor(w / 90)));
  const dates = days.length < 2 ? [0] : Array.from({ length: labels }, (_, i) => Math.round((i / (labels - 1)) * (days.length - 1)));
  const last = days.length - 1;
  const here = at === null ? null : days[Math.min(at, last)]!;

  const point = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setAt(Math.max(0, Math.min(last, Math.round(((px - M.left) / w) * last))));
  };
  const keys = (e: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    setAt((v) => Math.max(0, Math.min(last, (v ?? last) + move)));
  };

  return (
    <div>
      <div ref={ref} className="relative" style={{ height: H }}>
        {width > 0 ? (
          <svg
            width={width}
            height={H}
            role="img"
            tabIndex={0}
            aria-label={`${names[0]} and ${names[1].toLowerCase()} for each day. Use the arrow keys to read a day, or show the table.`}
            onPointerMove={point}
            onPointerDown={point}
            onPointerLeave={() => setAt(null)}
            onFocus={(e) => e.currentTarget.matches(':focus-visible') && setAt((v) => v ?? last)}
            onBlur={() => setAt(null)}
            onKeyDown={keys}
            className="block touch-pan-y rounded-md"
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke="#e0dfdc" />
                <text x={M.left - 8} y={y(t) + 4} textAnchor="end" className="fill-muted text-[11px] tabular-nums">
                  {t}
                </text>
              </g>
            ))}
            {dates.map((i, n) => (
              <text key={i} x={x(i)} y={H - 6} textAnchor={dates.length === 1 ? 'middle' : n === 0 ? 'start' : n === dates.length - 1 ? 'end' : 'middle'} className="fill-muted text-[11px]">
                {shortDay(days[i]!.day)}
              </text>
            ))}
            {here ? <line x1={x(at!)} x2={x(at!)} y1={M.top} y2={H - M.bottom} stroke="#5f5f5f" /> : null}
            <path d={`${path('a')}L${x(last)} ${y(0)}L${x(0)} ${y(0)}Z`} fill={BLUE} opacity={0.08} />
            <path d={path('a')} fill="none" stroke={BLUE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            <path d={path('b')} fill="none" stroke={ORANGE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {(['b', 'a'] as const).map((k) => (
              <circle key={k} cx={x(at ?? last)} cy={y((here ?? days[last]!)[k])} r={4} fill={k === 'a' ? BLUE : ORANGE} stroke="#fff" strokeWidth={2} />
            ))}
          </svg>
        ) : null}
        {here ? (
          <div
            aria-live="polite"
            className="pointer-events-none absolute top-2 z-10 rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-lift"
            style={x(at!) > width / 2 ? { right: width - x(at!) + 10 } : { left: x(at!) + 10 }}
          >
            <p className="font-semibold text-ink">{shortDay(here.day)}</p>
            {([['a', BLUE, names[0]], ['b', ORANGE, names[1]]] as const).map(([k, color, name]) => (
              <p key={k} className="mt-1 flex items-center gap-2 whitespace-nowrap text-muted">
                <span aria-hidden className="h-0.5 w-3" style={{ background: color }} />
                <strong className="text-ink">{here[k]}</strong> {name}
              </p>
            ))}
          </div>
        ) : null}
      </div>
      <Legend line items={[{ label: names[0], color: BLUE }, { label: names[1], color: ORANGE }]} />
    </div>
  );
}

/** Each row is the people who joined in one week; each box, the share of them here that many weeks later. */
export function Cohorts({ rows }: { rows: { week: string; size: number; active: number[] }[] }) {
  const weeks = Math.max(...rows.map((r) => r.active.length));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-md border-separate border-spacing-0.5 text-center text-xs">
        <thead>
          <tr className="text-muted">
            <th scope="col" className="pr-2 text-left font-medium">
              Joined in the week of
            </th>
            {Array.from({ length: weeks }, (_, k) => (
              <th key={k} scope="col" className="min-w-11 pb-1 font-medium">
                {k === 0 ? 'Week 1' : k + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.week}>
              <th scope="row" className="pr-2 text-left font-medium whitespace-nowrap text-ink-soft">
                {shortDay(r.week)} <span className="font-normal text-muted">({r.size})</span>
              </th>
              {Array.from({ length: weeks }, (_, k) => {
                const n = r.active[k];
                if (n === undefined) return <td key={k} />;
                const share = n / r.size;
                const running = k === r.active.length - 1;
                return (
                  <td
                    key={k}
                    title={`${n} of ${r.size} people who joined in this week were here in their week ${k + 1}${running ? ' (this week isn’t over)' : ''}`}
                    className={`h-9 rounded-[4px] font-semibold ${running ? 'border border-dashed border-muted' : ''}`}
                    style={{ background: `color-mix(in oklab, ${BLUE} ${Math.round(share * 100)}%, #eaf3fc)`, color: share > 0.5 ? '#fff' : '#191919' }}
                  >
                    {Math.round(share * 100)}%
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

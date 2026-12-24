import type { CSSProperties } from 'react';

const R = 52;
const FULL = 2 * Math.PI * R;

/** The Job Fit ring, as in the app: it fills to the score once, on load (not with reduced motion). */
export function FitRing({ score, size = 132, label = 'Job Fit' }: { score: number; size?: number; label?: string }) {
  const gap = FULL * (1 - score / 100);
  const color = score >= 75 ? '#15803d' : score >= 55 ? '#4338ca' : score >= 35 ? '#b45309' : '#b91c1c';
  return (
    <div className="relative" style={{ width: size, height: size }} role="img" aria-label={`${label} ${score}%`}>
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r={R} fill="none" stroke="#eef0ff" strokeWidth="11" />
        <circle
          cx="60"
          cy="60"
          r={R}
          fill="none"
          stroke={color}
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={FULL}
          className="animate-ring"
          style={{ strokeDashoffset: gap, '--ring-full': FULL, '--ring-gap': gap } as CSSProperties}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
        <span className="font-display text-[2rem] leading-none font-bold" style={{ color }}>
          {score}%
        </span>
        <span className="mt-1 text-[0.7rem] font-medium text-muted">{label}</span>
      </div>
    </div>
  );
}

import { FitRing } from './fit-ring';
import { Icon } from './icon';

const BARS = [
  { label: 'Must-have skills', value: 92 },
  { label: 'Relevant experience', value: 74 },
  { label: 'Role fit', value: 80 },
  { label: 'Location', value: 100 },
];

/**
 * The hero picture: the app's Job Fit page for one job, drawn in HTML so it is sharp, light and
 * readable by screen readers as one image. The figures are an example, not a real person.
 */
export function PhoneMockup() {
  return (
    <div className="relative mx-auto w-full max-w-[22rem]" role="img" aria-label="The NaukriSwitch app showing an 86% Job Fit for a Data Analyst job, with the skills you have and the one you're missing">
      <div aria-hidden className="absolute -inset-10 -z-10 rounded-[3rem] bg-[radial-gradient(closest-side,rgb(129_135_246/0.45),transparent)] blur-2xl" />
      <div aria-hidden className="relative rounded-[2.6rem] border border-ink/10 bg-ink p-2.5 shadow-lift">
        <div className="overflow-hidden rounded-[2.1rem] bg-paper">
          <div className="flex items-center justify-between px-6 pt-3 pb-1 text-[0.7rem] font-semibold text-ink">
            <span>9:41</span>
            <span className="h-5 w-20 rounded-full bg-ink" />
            <span>5G</span>
          </div>
          <div className="space-y-4 px-5 pt-3 pb-6">
            <div className="flex items-start gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-100 font-display text-lg font-bold text-brand-700">A</div>
              <div className="min-w-0">
                <p className="font-display text-[1.05rem] leading-tight font-semibold">Data Analyst</p>
                <p className="text-xs text-muted">Acme Analytics · Pune · Hybrid</p>
                <p className="mt-1 text-xs font-medium text-ink-soft">₹6–9 LPA · 1–3 years</p>
              </div>
            </div>
            <div className="card flex flex-col items-center gap-2 p-4">
              <FitRing score={86} size={124} />
              <p className="font-display font-semibold text-good">Strong fit</p>
              <p className="text-center text-xs text-muted">You meet the must-haves. Add Tableau to stand out.</p>
            </div>
            <div className="card space-y-2.5 p-4">
              {BARS.map((b, i) => (
                <div key={b.label}>
                  <div className="flex justify-between text-[0.7rem] font-medium text-ink-soft">
                    <span>{b.label}</span>
                    <span>{b.value}%</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-brand-50">
                    <div className="h-full origin-left animate-rise rounded-full bg-brand-600" style={{ width: `${b.value}%`, animationDelay: `${0.5 + i * 0.12}s` }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['SQL', 'Power BI', 'Excel'].map((s) => (
                <span key={s} className="chip bg-good-soft text-good">
                  <Icon name="check" className="size-3" /> {s}
                </span>
              ))}
              <span className="chip bg-bad-soft text-bad">
                <Icon name="x" className="size-3" /> Tableau
              </span>
            </div>
            <div className="flex h-11 items-center justify-center gap-2 rounded-full bg-brand-600 text-sm font-semibold text-white">
              Apply on company site <Icon name="external" className="size-4" />
            </div>
          </div>
        </div>
      </div>
      <div aria-hidden className="absolute top-24 -left-6 hidden animate-float rounded-2xl border border-line bg-white px-3.5 py-2.5 shadow-card sm:block xl:-left-16">
        <p className="text-[0.65rem] font-medium text-muted">Résumé ATS score</p>
        <p className="font-display text-lg font-bold text-good">
          94 <span className="text-xs font-semibold">ATS-ready</span>
        </p>
      </div>
      <div aria-hidden className="absolute top-52 -right-4 hidden animate-float rounded-2xl border border-line bg-white px-3.5 py-2.5 shadow-card [animation-delay:1.5s] sm:block xl:-right-14">
        <p className="flex items-center gap-1 text-[0.65rem] font-medium text-muted">
          <Icon name="bolt" className="size-3 text-spark-deep" /> Close the gap
        </p>
        <p className="text-sm font-semibold">Start a Tableau sprint</p>
      </div>
      <div aria-hidden className="absolute -bottom-5 left-4 hidden animate-float rounded-2xl border border-line bg-white px-3.5 py-2.5 shadow-card [animation-delay:3s] sm:block xl:-left-10">
        <p className="flex items-center gap-1 text-[0.65rem] font-medium text-muted">
          <Icon name="mic" className="size-3 text-brand-600" /> Mock interview
        </p>
        <p className="text-sm font-semibold">For this job · 5 questions</p>
      </div>
    </div>
  );
}

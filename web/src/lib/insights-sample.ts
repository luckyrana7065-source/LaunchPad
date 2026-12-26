import type { Insights, StepKey } from './insights.ts';

/** Made-up numbers, to show admins how the dashboard reads before there are people to count. Always labelled as an example. */
export function sampleInsights(period: number | null, now = new Date()): Insights {
  const days = Math.min(period ?? 60, 60);
  const day = (back: number) => new Date(now.getTime() - back * 86_400_000).toISOString().slice(0, 10);
  const wave = (i: number) => Math.round(2 + 1.4 * Math.sin(i * 1.7) + 0.9 * Math.cos(i * 0.6));
  const daily = Array.from({ length: days }, (_, i) => {
    const fresh = Math.max(0, wave(i));
    const back = Math.round(3 + (i * 14) / days + 2.5 * Math.sin(i * 0.9));
    return { day: day(days - 1 - i), new: fresh, active: fresh + back, returning: back, next_day: Math.min(fresh, Math.round(fresh * 0.3)) };
  });
  const joined = daily.reduce((n, d) => n + d.new, 0);
  const of = (share: number) => Math.round(joined * share);
  const step = (key: StepKey, share: number, from: number, hours: number | null) => ({ key, reached: of(share), from: of(from), continued: of(share), median_hours: hours });
  const monday = new Date(now.getTime() - ((now.getUTCDay() + 6) % 7) * 86_400_000);
  const active = of(0.92) + 6;
  return {
    generated_at: now.toISOString(),
    today: day(0),
    since: day(days - 1),
    days,
    compares: period !== null,
    people: { total: joined + 18, new: joined, new_before: Math.round(joined * 0.8), active, active_before: Math.round(active * 0.75), today: daily.at(-1)!.active, dau: 11.4, wau: 38, mau: 64 },
    daily,
    retention: { next_day: { of: of(0.95), came: of(0.2) }, week_1: { of: of(0.8), came: of(0.34) }, week_4: { of: 24, came: 6 } },
    activated: { of: of(0.8), did: of(0.46) },
    cohorts: [14, 11, 17, 15, 12, 9].map((size, i) => ({
      week: new Date(monday.getTime() - (5 - i) * 7 * 86_400_000).toISOString().slice(0, 10),
      size,
      active: [1, 0.46, 0.36, 0.3, 0.27, 0.25].slice(0, 6 - i).map((r, k) => Math.round(size * Math.min(1, k ? r * (0.85 + 0.07 * i) : 1))),
    })),
    journey: [
      step('signed_up', 1, 0, null),
      step('agreed', 0.97, 1, 0.1),
      step('onboarded', 0.85, 0.97, 0.3),
      step('resume', 0.46, 0.85, 2),
      step('job', 0.39, 0.46, 20),
      step('fit', 0.37, 0.39, 21),
      step('improved', 0.2, 0.37, 40),
      step('applied', 0.16, 0.37, 74),
      step('interview', 0.03, 0.16, null),
    ],
    features: [
      ['job_fit', 0.4, 3.1, 0.6],
      ['resume_builder', 0.46, 1.4, 0.3],
      ['job_scan', 0.36, 2.6, 0.55],
      ['resume_ai', 0.28, 4.2, 0.5],
      ['tracker', 0.22, 3.4, 0.6],
      ['resume_tailor', 0.15, 1.5, 0.35],
      ['interview', 0.12, 1.3, 0.25],
      ['open_jobs', 0.1, 1.6, 0.3],
      ['resume_export', 0.09, 1.8, 0.4],
      ['sprints', 0.05, 2, 0.4],
      ['skill_tests', 0.03, 1, 0],
    ]
      .map(([key, share, each, again]) => {
        const n = Math.max(1, of(share as number));
        return { key: key as string, people: n, uses: Math.round(n * (each as number)), repeat: Math.round(n * (again as number)), people_before: Math.round(n * 0.75) };
      })
      .sort((a, b) => b.people - a.people),
    finishing: { interview: { started: 12, finished: 6 }, sprints: { started: 9, finished: 7 }, skill_tests: { started: 4, finished: 4 } },
    fit: { low: 14, mid: 33, high: 21 },
    applications: { sent: 31, people: of(0.16), interviews: 4, offers: 1, rejected: 6, sent_before: 22 },
    problems: [{ key: 'job_scan_failed', people: 3, times: 5 }],
    ai: [
      ['job_screenshot', 96, 3, 7400, 14_800, 61.4, 9, 2],
      ['resume_rewrite', 71, 1, 2900, 5200, 12.8, 14, 3],
      ['resume_tailor', 16, 0, 9800, 17_300, 21.9, 4, 1],
      ['interview_feedback', 38, 0, 4100, 7600, 13.1, 6, 5],
      ['resume_structure', 22, 1, 8200, 15_900, 10.7, 3, 0],
    ].map(([key, calls, failed, p50, p90, cost, up, down]) => ({ key: key as string, calls: +calls!, failed: +failed!, p50_ms: +p50!, p90_ms: +p90!, cost_inr: +cost!, up: +up!, down: +down! })),
    money: { pro: 1, checkouts: 2, buyers: 1, revenue_inr: 499, at_limit: 7, at_limit_by: [{ key: 'job_screenshot', people: 6 }, { key: 'resume_tailor', people: 2 }] },
    roles: [
      { title: 'Data analyst', people: of(0.24) },
      { title: 'Software developer', people: of(0.19) },
      { title: 'Digital marketing executive', people: of(0.12) },
      { title: 'HR executive', people: of(0.07) },
    ],
  };
}

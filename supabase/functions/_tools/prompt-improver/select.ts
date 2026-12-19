// Picks the AI feature whose current prompt most needs work. Pure: main.ts fetches the rows.
import { AI_FEATURES, type AiFeature } from '../../_shared/contracts/ai-api.ts';

/** Weeks of numbers looked at, not counting the current (partial) week. */
export const WINDOW_WEEKS = 4;
/** Ratings (thumbs and accept/reject together) the current prompt needs before its numbers are trusted. */
export const MIN_RATINGS = 30;
/** A feature scoring at least this is good enough: nothing to improve. */
export const GOOD_ENOUGH_SCORE = 0.85;
/** How many top reasons are shown to the drafter and in the pull request. */
export const TOP_REASONS = 5;

/** A row of public.ai_quality_weekly. Counts may arrive as strings from the database. */
export type WeeklyRow = {
  week: string;
  feature: string;
  prompt_version: string;
  answers: number | string;
  failed_calls: number | string;
  thumbs_up: number | string;
  thumbs_down: number | string;
  accepted: number | string;
  rejected: number | string;
};

/** A row of public.ai_feedback_reasons. */
export type ReasonRow = { feature: string; prompt_version: string; reason: string; times: number | string };

export type WeekNumbers = {
  week: string;
  answers: number;
  failedCalls: number;
  thumbsUp: number;
  thumbsDown: number;
  accepted: number;
  rejected: number;
};

export type FeatureScore = {
  feature: AiFeature;
  promptVersion: string;
  /** Thumbs plus accept/reject for the current prompt in the window. */
  ratings: number;
  thumbsUpRate: number | null;
  acceptRate: number | null;
  /** The lower of the two rates (a rate with no data is ignored); null with no ratings at all. */
  score: number | null;
  /** Set when the feature can't be picked. */
  skipped?: string;
};

export type Selection = FeatureScore & {
  score: number;
  /** One row per week, oldest first, current prompt version only. */
  weeks: WeekNumbers[];
  topReasons: { reason: string; count: number }[];
};

export type SelectInput = {
  weekly: WeeklyRow[];
  reasons: ReasonRow[];
  /** promptVersion() of each feature's live prompt. */
  currentVersions: Record<AiFeature, string>;
  /**
   * Other versions that are the same rules sent in another form, counted with the current one.
   * The streamed summary is SUMMARY_SYSTEM plus a plain-text output section, so its ratings are
   * about the same rules and must not be ignored.
   */
  alsoVersions?: Partial<Record<AiFeature, string[]>>;
  /** First week (YYYY-MM-DD, a Monday) to count. */
  since: string;
  /** Features that must not be picked, with the reason (e.g. no evals). */
  skip?: Partial<Record<AiFeature, string>>;
};

const n = (v: number | string | null | undefined) => Number(v ?? 0) || 0;
const rate = (good: number, bad: number) => (good + bad > 0 ? good / (good + bad) : null);

/** Monday (UTC) WINDOW_WEEKS weeks before the week containing `today`, as YYYY-MM-DD. */
export function windowStart(today: Date, weeks = WINDOW_WEEKS): string {
  const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const sinceMonday = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - sinceMonday - 7 * weeks);
  return d.toISOString().slice(0, 10);
}

/** The current version of a feature's prompt plus any other forms of the same rules. */
export function versionsFor(input: Pick<SelectInput, 'currentVersions' | 'alsoVersions'>, feature: AiFeature): string[] {
  return [input.currentVersions[feature], ...(input.alsoVersions?.[feature] ?? [])];
}

function weeksFor(input: SelectInput, feature: AiFeature): WeekNumbers[] {
  const versions = versionsFor(input, feature);
  const byWeek = new Map<string, WeekNumbers>();
  for (const r of input.weekly) {
    if (r.feature !== feature || !versions.includes(r.prompt_version) || r.week.slice(0, 10) < input.since) continue;
    const week = r.week.slice(0, 10);
    const w = byWeek.get(week) ?? { week, answers: 0, failedCalls: 0, thumbsUp: 0, thumbsDown: 0, accepted: 0, rejected: 0 };
    w.answers += n(r.answers);
    w.failedCalls += n(r.failed_calls);
    w.thumbsUp += n(r.thumbs_up);
    w.thumbsDown += n(r.thumbs_down);
    w.accepted += n(r.accepted);
    w.rejected += n(r.rejected);
    byWeek.set(week, w);
  }
  return [...byWeek.values()].sort((a, b) => a.week.localeCompare(b.week));
}

/** Every feature's numbers for its current prompt, worst first; features that can't be picked last. */
export function scoreFeatures(input: SelectInput): FeatureScore[] {
  const scores = AI_FEATURES.map((feature): FeatureScore => {
    const weeks = weeksFor(input, feature);
    const sum = (k: keyof Omit<WeekNumbers, 'week'>) => weeks.reduce((t, w) => t + w[k], 0);
    const [up, down, acc, rej] = [sum('thumbsUp'), sum('thumbsDown'), sum('accepted'), sum('rejected')];
    const thumbsUpRate = rate(up, down);
    const acceptRate = rate(acc, rej);
    const known = [thumbsUpRate, acceptRate].filter((r): r is number => r !== null);
    const ratings = up + down + acc + rej;
    const score = known.length ? Math.min(...known) : null;
    const skipped =
      input.skip?.[feature] ?? (ratings < MIN_RATINGS ? `only ${ratings} ratings for the current prompt (needs ${MIN_RATINGS})` : undefined);
    return { feature, promptVersion: input.currentVersions[feature], ratings, thumbsUpRate, acceptRate, score, ...(skipped ? { skipped } : {}) };
  });
  return scores.sort(
    (a, b) =>
      Number(!!a.skipped) - Number(!!b.skipped) ||
      (a.score ?? 2) - (b.score ?? 2) ||
      b.ratings - a.ratings ||
      a.feature.localeCompare(b.feature),
  );
}

/** The feature to improve, or null when none has enough ratings or the worst is already good. */
export function selectFeature(input: SelectInput): Selection | null {
  const worst = scoreFeatures(input)[0];
  if (!worst || worst.skipped || worst.score === null || worst.score >= GOOD_ENOUGH_SCORE) return null;
  const counts = new Map<string, number>();
  const versions = versionsFor(input, worst.feature);
  for (const r of input.reasons) {
    if (r.feature !== worst.feature || !versions.includes(r.prompt_version)) continue;
    counts.set(r.reason, (counts.get(r.reason) ?? 0) + n(r.times));
  }
  const topReasons = [...counts]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason))
    .slice(0, TOP_REASONS);
  return { ...worst, score: worst.score, weeks: weeksFor(input, worst.feature), topReasons };
}

/** One line per feature, for the log. */
export function describeScore(s: FeatureScore): string {
  const pct = (r: number | null) => (r === null ? '-' : `${Math.round(r * 100)}%`);
  const base = `${s.feature} (${s.promptVersion}): ${s.ratings} ratings, thumbs up ${pct(s.thumbsUpRate)}, accepted ${pct(s.acceptRate)}`;
  return s.skipped ? `${base}; skipped: ${s.skipped}` : base;
}

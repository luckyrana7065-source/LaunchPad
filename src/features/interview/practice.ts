import { ROUND_PLAN, type InterviewLength, type QuestionCategory } from '@contracts/interview';
import { CLOSED_STAGES } from '@/features/jobs/tracker';
import type { JobListItem } from '@/features/jobs/types';

/** The most jobs offered side by side; the Jobs tab has them all. */
export const MAX_JOBS = 8;

/**
 * Open applications worth practising for: interviews first, then the newest. The job the tab was
 * opened for always comes first, whatever its stage.
 */
export function practiceJobs(jobs: JobListItem[], wantedId?: string): JobListItem[] {
  const rank = (j: JobListItem) => (j.jobId === wantedId ? -1 : j.trackerStatus === 'interview' ? 0 : j.trackerStatus === 'assessment' ? 1 : 2);
  return jobs
    .filter((j) => j.jobId === wantedId || (!CLOSED_STAGES.includes(j.trackerStatus) && j.trackerStatus !== 'offer'))
    .sort((a, b) => rank(a) - rank(b) || (Date.parse(b.addedAt) || 0) - (Date.parse(a.addedAt) || 0))
    .slice(0, MAX_JOBS);
}

/** One or two letters standing in for a company: "Acme Analytics" → "AA". We don't show other companies' logos. */
export function initials(name: string): string {
  const words: string[] = name.match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];
  const letters = words.length > 1 ? words.slice(0, 2).map((w) => [...w][0]) : [...(words[0] ?? '')].slice(0, 2);
  return letters.join('').toUpperCase();
}

/** A steady number for a company, so it keeps its colour. */
export function colorIndex(name: string): number {
  let h = 0;
  for (const c of name.trim().toLowerCase()) h = (h * 31 + (c.codePointAt(0) ?? 0)) % 9973;
  return h;
}

/** What a round is made of, in the order it is asked. Read from the same plan the server writes questions to. */
export function roundStages(length: InterviewLength): { category: QuestionCategory; count: number }[] {
  const plan = ROUND_PLAN[length];
  return [...new Set(plan)].map((category) => ({ category, count: plan.filter((c) => c === category).length }));
}

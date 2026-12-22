// Mock interviews (Phase 3): the interview-ai Edge Function's request and response shapes, plus
// the rules both sides share: how an answer is scored, filler-word counting and the debrief.
import { z } from 'zod';
import type { AiMeta } from './ai-feedback.ts';

export const QUESTION_CATEGORIES = ['hr', 'behavioural', 'role'] as const;
export type QuestionCategory = (typeof QUESTION_CATEGORIES)[number];

/** A quick round (about 10 minutes) or a full one (about 20). */
export const INTERVIEW_LENGTHS = [3, 5] as const;
export type InterviewLength = (typeof INTERVIEW_LENGTHS)[number];

/** Which questions a round asks, in order: an opener, then stories, then the job itself. */
export const ROUND_PLAN: Record<InterviewLength, QuestionCategory[]> = {
  3: ['hr', 'behavioural', 'role'],
  5: ['hr', 'behavioural', 'role', 'behavioural', 'role'],
};

export const INTERVIEW_LIMITS = {
  /** Shorter than this can't be judged fairly; the app asks for a little more first. */
  answerMinWords: 15,
  answerMaxChars: 3000,
  question: 400,
  lookingFor: 200,
  /** Tries per question, so a person can redo an answer after reading the feedback. */
  attemptsPerQuestion: 3,
  /** Practice rounds per rolling 7 days. Pro's number only stops abuse. */
  weeklySessions: { free: 3, pro: 30 },
  roleTitle: 120,
} as const;

export const DIMENSIONS = ['structure', 'relevance', 'clarity', 'confidence'] as const;
export type Dimension = (typeof DIMENSIONS)[number];
export type DimensionScores = Record<Dimension, number>;

export type InterviewQuestion = { category: QuestionCategory; text: string; lookingFor: string };

const uuid = z.string().uuid();

export const InterviewRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('start'),
    /** Practise for a job in the person's tracker; without it, for their career goal. */
    jobId: uuid.optional(),
    resumeId: uuid.optional(),
    length: z.union([z.literal(3), z.literal(5)]),
  }),
  z.object({
    action: z.literal('feedback'),
    sessionId: uuid,
    index: z.number().int().min(0).max(9),
    answer: z.string().trim().min(1).max(INTERVIEW_LIMITS.answerMaxChars),
  }),
  z.object({ action: z.literal('finish'), sessionId: uuid }),
]);
export type InterviewRequest = z.infer<typeof InterviewRequestSchema>;

export type InterviewStartResponse = {
  sessionId: string;
  roleTitle: string;
  company: string | null;
  questions: InterviewQuestion[];
  meta?: AiMeta;
};

export type FillerCount = { total: number; top: { word: string; count: number }[] };

export type AnswerFeedback = {
  /** 20-100, from the four dimensions (scoreFromDimensions). */
  score: number;
  dimensions: DimensionScores;
  strengths: string[];
  improvements: string[];
  /** A stronger answer built only from the person's own facts; null when it didn't pass the checks. */
  sampleAnswer: string | null;
  fillers: FillerCount;
  wordCount: number;
};

export type InterviewFeedbackResponse = { feedback: AnswerFeedback; attempt: number; attemptsLeft: number; meta?: AiMeta };

export type InterviewDebrief = {
  overallScore: number | null;
  dimensions: DimensionScores | null;
  /** The dimension to work on next: the lowest average. */
  focus: Dimension | null;
  answered: number;
  total: number;
  /** Question indexes of the best and weakest answers (null with fewer than two answers). */
  strongest: number | null;
  weakest: number | null;
};

export type InterviewFinishResponse = { debrief: InterviewDebrief };

// ---- shared rules -----------------------------------------------------------

/** Each dimension is 1-5; the answer's score is their share of the maximum, so 20-100. */
export function scoreFromDimensions(d: DimensionScores): number {
  const sum = DIMENSIONS.reduce((s, k) => s + clampDimension(d[k]), 0);
  return Math.round((sum / (DIMENSIONS.length * 5)) * 100);
}

export function clampDimension(n: number): number {
  return Math.min(5, Math.max(1, Math.round(Number.isFinite(n) ? n : 1)));
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Fillers people use in interviews, English and Hinglish. Longest first so "you know" wins over parts of it. */
export const FILLER_WORDS = ['you know', 'i mean', 'kind of', 'sort of', 'basically', 'actually', 'literally', 'matlab', 'umm', 'uhh', 'um', 'uh', 'erm', 'er', 'hmm'] as const;

/** Counts filler words and phrases as whole words, case-insensitively. Typed answers have few; spoken ones many. */
export function countFillers(text: string): FillerCount {
  let rest = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ')} `;
  const counts = new Map<string, number>();
  for (const word of FILLER_WORDS) {
    // No lookbehind (older JS engines): the leading space is consumed, the trailing one only looked at.
    const re = new RegExp(`\\s${word.replace(/ /g, '\\s+')}(?=\\s)`, 'g');
    const n = rest.match(re)?.length ?? 0;
    if (n) {
      counts.set(word, n);
      rest = rest.replace(re, ' ');
    }
  }
  const top = [...counts].map(([word, count]) => ({ word, count })).sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));
  return { total: top.reduce((s, x) => s + x.count, 0), top: top.slice(0, 3) };
}

/** The round's summary from its answered questions (latest attempt of each). No AI involved. */
export function buildDebrief(answers: { index: number; score: number; dimensions: DimensionScores }[], total: number): InterviewDebrief {
  if (!answers.length) return { overallScore: null, dimensions: null, focus: null, answered: 0, total, strongest: null, weakest: null };
  const avg = (k: Dimension) => Math.round((answers.reduce((s, a) => s + clampDimension(a.dimensions[k]), 0) / answers.length) * 10) / 10;
  const dimensions = Object.fromEntries(DIMENSIONS.map((k) => [k, avg(k)])) as DimensionScores;
  // Ties go to the earlier dimension: structure is the easiest to fix and teaches the most.
  const focus = DIMENSIONS.reduce((low, k) => (dimensions[k] < dimensions[low] ? k : low), DIMENSIONS[0]);
  const sorted = [...answers].sort((a, b) => b.score - a.score || a.index - b.index);
  const two = answers.length >= 2;
  return {
    overallScore: Math.round(answers.reduce((s, a) => s + a.score, 0) / answers.length),
    dimensions,
    focus,
    answered: answers.length,
    total,
    strongest: two ? sorted[0].index : null,
    weakest: two && sorted[sorted.length - 1].score < sorted[0].score ? sorted[sorted.length - 1].index : null,
  };
}

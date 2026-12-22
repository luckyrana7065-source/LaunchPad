// What the model must return (structured outputs). Limits are enforced again in guards.ts.
import { z } from 'zod';
import { QUESTION_CATEGORIES } from '../_shared/contracts/interview.ts';

export const MAX_BODY_BYTES = 16 * 1024;

export const QuestionsOutputSchema = z.object({
  questions: z.array(
    z.object({
      category: z.enum(QUESTION_CATEGORIES),
      text: z.string(),
      lookingFor: z.string(),
    }),
  ),
});
export type QuestionsOutput = z.infer<typeof QuestionsOutputSchema>;

export const FeedbackOutputSchema = z.object({
  dimensions: z.object({
    structure: z.number().int(),
    relevance: z.number().int(),
    clarity: z.number().int(),
    confidence: z.number().int(),
  }),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  sampleAnswer: z.string(),
});
export type FeedbackOutput = z.infer<typeof FeedbackOutputSchema>;

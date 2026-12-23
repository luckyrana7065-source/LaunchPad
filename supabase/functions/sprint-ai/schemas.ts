// What the model must return (structured outputs). Limits are enforced again in guards.ts.
import { z } from 'zod';

export const MAX_BODY_BYTES = 16 * 1024;

export const LessonOutputSchema = z.object({
  title: z.string(),
  intro: z.string(),
  sections: z.array(z.object({ heading: z.string(), body: z.string() })),
  quiz: z.array(z.object({ question: z.string(), options: z.array(z.string()), answer: z.number().int(), why: z.string() })),
  task: z.object({ prompt: z.string(), lookingFor: z.string() }),
});
export type LessonOutput = z.infer<typeof LessonOutputSchema>;

export const TaskOutputSchema = z.object({
  passed: z.boolean(),
  score: z.number().int(),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
});
export const CheckOutputSchema = z.object({
  testable: z.boolean(),
  questions: z.array(z.object({ question: z.string(), options: z.array(z.string()), answer: z.number().int(), why: z.string() })),
});
export type CheckOutput = z.infer<typeof CheckOutputSchema>;

export type TaskOutput = z.infer<typeof TaskOutputSchema>;

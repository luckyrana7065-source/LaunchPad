import type { SkillGap, StreakState } from '@contracts/sprint';
import { z } from 'zod';

// Schemas, because these are also kept on the phone (lib/store/saved.ts).

export const BadgeSchema = z.object({ skillId: z.string(), name: z.string(), earnedAt: z.string() });
export type Badge = z.infer<typeof BadgeSchema>;

export const SprintMinutesSchema = z.union([z.literal(5), z.literal(10), z.literal(20)]);

/** One of the person's sprints (no lesson, no answers). `day` is the day in India it was started. */
export const SprintHistoryItemSchema = z.object({
  id: z.string(),
  skillId: z.string(),
  skillName: z.string(),
  level: z.number(),
  minutes: SprintMinutesSchema,
  completed: z.boolean(),
  day: z.string(),
});
export type SprintHistoryItem = z.infer<typeof SprintHistoryItemSchema>;

export const StreakSchema: z.ZodType<StreakState> = z.object({
  current: z.number(),
  longest: z.number(),
  doneToday: z.boolean(),
  freezeAvailable: z.boolean(),
  lastDay: z.string().nullable(),
});

export const SkillGapSchema: z.ZodType<SkillGap> = z.object({
  skillId: z.string(),
  name: z.string(),
  fromGoal: z.boolean(),
  jobs: z.number(),
  weight: z.number(),
});

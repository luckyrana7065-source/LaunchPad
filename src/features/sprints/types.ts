import type { SprintMinutes } from '@contracts/sprint';

export type Badge = { skillId: string; name: string; earnedAt: string };

/** One of the person's sprints (no lesson, no answers). `day` is the day in India it was started. */
export type SprintHistoryItem = {
  id: string;
  skillId: string;
  skillName: string;
  level: number;
  minutes: SprintMinutes;
  completed: boolean;
  day: string;
};

import type { ArtName } from '@/components/ui/art-images';
import type { ExperienceLevel, InterestCardId, ResumeSource, WorkValue } from '../types';

/**
 * The picture on each answer. Typed by the answer ids, so a new answer can't be added without one.
 * "Which describes you" and "Highest education" draw theirs instead: components/quiz-scenes.tsx.
 */

/** One plant that grows with experience. */
export const EXPERIENCE_ART: Record<ExperienceLevel, ArtName> = { none: 'plant0', internship: 'plant1', lt_1: 'plant2', y1_3: 'plant3', y3_plus: 'plant4' };

export const VALUE_ART: Record<WorkValue, ArtName> = {
  salary: 'coins',
  stability: 'shield',
  creativity: 'palette',
  helping: 'heart',
  remote: 'house',
  growth: 'chart',
  prestige: 'trophy',
};

export const TIME_ART: Record<5 | 10 | 20, ArtName> = { 5: 'coffee', 10: 'bolt', 20: 'rocket' };

export const RESUME_ART: Record<ResumeSource, ArtName> = { upload: 'document', rough_notes: 'notes', build_with_me: 'chat', skip: 'clock' };

export const INTEREST_ART: Record<InterestCardId, ArtName> = {
  r1: 'wrench',
  r2: 'robot',
  i1: 'magnifier',
  i2: 'puzzle',
  a1: 'palette',
  a2: 'notes',
  s1: 'bulb',
  s2: 'heart',
  e1: 'rocket',
  e2: 'megaphone',
  c1: 'folder',
  c2: 'calendar',
};

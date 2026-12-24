import type { ArtName } from '@/components/ui/art-images';
import type { CurrentStatus, EducationLevel, ExperienceLevel, InterestCardId, ResumeSource, WorkValue } from '../types';

/** The picture on each answer. Typed by the answer ids, so a new answer can't be added without one. */
export const STATUS_ART: Record<CurrentStatus, ArtName> = {
  school_student: 'backpack',
  college_student: 'gradcap',
  recent_graduate: 'diploma',
  working_switching: 'briefcase',
  job_seeking: 'magnifier',
};

export const EDUCATION_ART: Record<EducationLevel, ArtName> = { 1: 'books', 2: 'diploma', 3: 'gradcap', 4: 'capbooks', 5: 'medal' };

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

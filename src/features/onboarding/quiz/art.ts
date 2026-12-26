import type { ArtName } from '@/components/ui/art-images';
import type { ResumeSource } from '../types';

/**
 * The picture on each answer. Typed by the answer ids, so a new answer can't be added without one.
 * Questions not listed here draw theirs instead: scenes/ (and the experience question grows a plant).
 */

export const TIME_ART: Record<5 | 10 | 20, ArtName> = { 5: 'coffee', 10: 'bolt', 20: 'rocket' };

export const RESUME_ART: Record<ResumeSource, ArtName> = { upload: 'document', rough_notes: 'notes', build_with_me: 'chat', skip: 'clock' };

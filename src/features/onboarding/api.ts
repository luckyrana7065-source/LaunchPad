import { supabase } from '@/lib/supabase';
import type { OnboardingAnswers, RiasecScores } from './types';

/**
 * OWNER: onboarding workstream (A).
 * Upserts the quiz answers into public.onboarding_profiles, saves the name
 * on public.profiles and adds skills via the add_skill RPC.
 */
export async function saveOnboardingAnswers(_answers: OnboardingAnswers, _riasec: RiasecScores): Promise<void> {
  void supabase;
  throw new Error('saveOnboardingAnswers: not implemented yet');
}

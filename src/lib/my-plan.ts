import { runQuery } from '@/lib/query';
import { supabase } from '@/lib/supabase';

/**
 * The person's plan, as the database has it (public.my_plan). Pro is bought on the website; the app
 * only shows it, and never links to buying (App Store and Google Play rules).
 */
export type MyPlan = { pro: boolean; proUntil: string | null };

export function toMyPlan(data: unknown): MyPlan {
  const row = (Array.isArray(data) ? data[0] : data) as { pro?: unknown; pro_until?: unknown } | null | undefined;
  return { pro: row?.pro === true, proUntil: typeof row?.pro_until === 'string' ? row.pro_until : null };
}

export async function loadMyPlan(): Promise<MyPlan> {
  return toMyPlan(await runQuery(() => supabase.rpc('my_plan')));
}

/** "25 Jan 2027", in India's time. */
export const formatPlanDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

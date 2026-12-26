import { AppState } from 'react-native';
import { getPrivacyPrefs } from '@/lib/privacy/preferences';
import { dataOf } from '@/lib/query';
import { inTime } from '@/lib/request';
import { supabase } from '@/lib/supabase';
import type { AnalyticsEvent, AnalyticsProps } from './events';

/**
 * Usage stats kept with the account: how many times a day the person opened the app and did a few
 * things our tables don't show. They count people coming back and which features help, on the
 * admin dashboard (docs/insights.md). Off with the "Share usage stats" switch. Counts only.
 * Keep in step with public.usage_event_names() (a test checks).
 */
export const USAGE_EVENTS = ['app_opened', 'career_updated', 'resume_exported', 'job_scan_failed', 'fit_check_failed', 'apply_page_opened', 'tracker_used'] as const;
export type UsageEvent = (typeof USAGE_EVENTS)[number];

/** Coming back after this long away is a new visit. */
const NEW_VISIT_MS = 30 * 60_000;
/** Things done close together are sent in one request. */
const SEND_AFTER_MS = 20_000;
const GIVE_UP_MS = 30_000;

/** The count an analytics event adds to, or null for the many that add to none. */
export function usageFor<E extends AnalyticsEvent>(event: E, props: AnalyticsProps<E>): UsageEvent | null {
  const p = props as { outcome?: string; result?: string };
  switch (event) {
    case 'career_role_chosen':
    case 'career_goal_switched':
    case 'career_quiz_retaken':
      return 'career_updated';
    case 'resume_exported':
      return 'resume_exported';
    case 'job_scanned':
      return p.outcome === 'failed' ? 'job_scan_failed' : null;
    case 'job_fit_checked':
      return p.result === 'failed' ? 'fit_check_failed' : null;
    case 'open_job_apply':
      return 'apply_page_opened';
    case 'job_status_changed':
    case 'job_removed':
    case 'application_date_set':
      return 'tracker_used';
    default:
      return null;
  }
}

let active = false;
let counts: Partial<Record<UsageEvent, number>> = {};
let timer: ReturnType<typeof setTimeout> | null = null;

export function countUsage(event: UsageEvent): void {
  if (!active || !getPrivacyPrefs().analytics) return;
  counts[event] = (counts[event] ?? 0) + 1;
  timer ??= setTimeout(() => void sendUsage(), SEND_AFTER_MS);
}

/** Sends what was counted. If it can't, the counts wait for the next time. Never gets in the person's way. */
export async function sendUsage(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!getPrivacyPrefs().analytics) counts = {};
  if (!active || Object.keys(counts).length === 0) return;
  const events = counts;
  counts = {};
  try {
    // Once, not retried: sending it twice would count twice.
    await inTime(
      (async () => dataOf(await supabase.rpc('record_usage', { events })))(),
      GIVE_UP_MS,
    );
  } catch {
    if (!active) return;
    for (const [k, n] of Object.entries(events) as [UsageEvent, number][]) counts[k] = (counts[k] ?? 0) + n;
  }
}

/** Counts for the person now signed in (who has agreed to the notice), until the returned function is called. */
export function startUsage(): () => void {
  active = true;
  counts = {};
  countUsage('app_opened');
  let left: number | null = null;
  const sub = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      if (left !== null && Date.now() - left >= NEW_VISIT_MS) countUsage('app_opened');
      left = null;
    } else {
      left ??= Date.now();
      void sendUsage();
    }
  });
  return () => {
    sub.remove();
    active = false;
    counts = {};
    if (timer) clearTimeout(timer);
    timer = null;
  };
}

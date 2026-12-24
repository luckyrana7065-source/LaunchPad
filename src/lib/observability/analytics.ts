import PostHog from 'posthog-react-native';
import { Platform } from 'react-native';
import { type AnalyticsEvent, type AnalyticsProps, validateEvent } from './events';

/**
 * Usage analytics (PostHog, EU region). On by default (owner decision 8, changed 2026-12-19);
 * the person can switch it off on the consent screen or in Settings. Off when no project key
 * is configured. Events are anonymous:
 * no identify(), no person profiles, no IP-based location, no session replay.
 */
const KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '';
const HOST = 'https://eu.i.posthog.com';
/**
 * Part of the phones that send events, 0 to 1: all of them unless this says less. PostHog charges
 * per event, and with very many people a tenth of them shows the same picture.
 */
const SHARE = Number(process.env.EXPO_PUBLIC_ANALYTICS_SHARE || 1);

let client: PostHog | null = null;
let enabled = false;

export function analyticsConfigured(): boolean {
  return KEY.length > 0 && Platform.OS !== 'web';
}

/** Whether the phone with this anonymous id is part of the share. Always the same answer, so its events are all there or not at all and funnels stay whole. */
export function inShare(id: string, share: number): boolean {
  let hash = 0x811c9dc5; // FNV-1a
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 0x01000193);
  return !((hash >>> 0) / 2 ** 32 >= share);
}

export function setAnalytics(on: boolean): void {
  if (!analyticsConfigured()) return;
  if (on && !enabled) {
    client ??= new PostHog(KEY, {
      before_send: (event) => (inShare(client?.getDistinctId() ?? '', SHARE) ? event : null),
      host: HOST,
      personProfiles: 'never',
      disableGeoip: true,
      captureAppLifecycleEvents: true,
      enableSessionReplay: false,
    });
    client.optIn().catch(() => {});
    enabled = true;
  } else if (!on && enabled) {
    enabled = false;
    // Forget the anonymous id too, so turning it back on later starts fresh.
    client?.optOut().catch(() => {});
    client?.reset();
  }
}

export function track<E extends AnalyticsEvent>(event: E, props: AnalyticsProps<E>): void {
  if (!enabled || !client) return;
  const clean = validateEvent(event, props);
  if (!clean) {
    if (__DEV__) console.warn(`[analytics] dropped "${event}": properties don't match the catalogue`);
    return;
  }
  client.capture(event, clean as Record<string, string | number | boolean | null>);
}

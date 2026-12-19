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

let client: PostHog | null = null;
let enabled = false;

export function analyticsConfigured(): boolean {
  return KEY.length > 0 && Platform.OS !== 'web';
}

export function setAnalytics(on: boolean): void {
  if (!analyticsConfigured()) return;
  if (on && !enabled) {
    client ??= new PostHog(KEY, {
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

import { getPrivacyPrefs, loadPrivacyPrefs, subscribePrivacyPrefs } from '@/lib/privacy/preferences';
import { setAnalytics, track as sendEvent } from './analytics';
import { carryOnAfterErrors, setCrashReports } from './crash';
import type { AnalyticsEvent, AnalyticsProps } from './events';
import { countUsage, usageFor } from './usage';

export { reportError } from './crash';
export { scoreBand } from './events';
export { startUsage } from './usage';

/** Something happened: an anonymous event, and for a few events a count kept with the account. */
export function track<E extends AnalyticsEvent>(event: E, props: AnalyticsProps<E>): void {
  sendEvent(event, props);
  const usage = usageFor(event, props);
  if (usage) countUsage(usage);
}

/** Starts crash reports and analytics as the saved choice allows, and follows later changes. */
export function startObservability(): () => void {
  carryOnAfterErrors();
  const apply = () => {
    const prefs = getPrivacyPrefs();
    setCrashReports(prefs.crashReports);
    setAnalytics(prefs.analytics);
  };
  const unsubscribe = subscribePrivacyPrefs(apply);
  loadPrivacyPrefs().then(apply, () => {});
  return unsubscribe;
}

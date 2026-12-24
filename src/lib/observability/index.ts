import { getPrivacyPrefs, loadPrivacyPrefs, subscribePrivacyPrefs } from '@/lib/privacy/preferences';
import { setAnalytics } from './analytics';
import { carryOnAfterErrors, setCrashReports } from './crash';

export { track } from './analytics';
export { reportError } from './crash';
export { scoreBand } from './events';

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

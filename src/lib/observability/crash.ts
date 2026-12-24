import * as Sentry from '@sentry/react-native';
import { Platform } from 'react-native';
import { scrubBreadcrumb, scrubEvent } from './scrub';

/**
 * Crash reports (Sentry). Off unless a project key is configured and the person allows it in
 * Settings. Nothing personal is sent: no user id, name, contact details, résumé text or console
 * output (see scrub.ts). The web build is a test harness, so it never reports.
 */
const DSN = process.env.EXPO_PUBLIC_SENTRY_DSN ?? '';

let running = false;

export function crashReportsConfigured(): boolean {
  return DSN.length > 0 && Platform.OS !== 'web';
}

export function setCrashReports(enabled: boolean): void {
  if (!crashReportsConfigured()) return;
  if (enabled && !running) {
    Sentry.init({
      dsn: DSN,
      environment: __DEV__ ? 'development' : 'production',
      sendDefaultPii: false,
      // Errors only for now: no performance tracing, screenshots or view trees (they can show résumé text).
      tracesSampleRate: 0,
      attachScreenshot: false,
      attachViewHierarchy: false,
      maxBreadcrumbs: 30,
      beforeSend: (event) => scrubEvent(event),
      beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb),
    });
    running = true;
  } else if (!enabled && running) {
    running = false;
    Sentry.close().catch(() => {});
  }
}

type ErrorUtils = { setGlobalHandler: (handler: (error: unknown, isFatal?: boolean) => void) => void };

/**
 * An error outside drawing (in a tap, a timer) makes the phone close a release build. This carries
 * on instead, as a web page does: that one tap did nothing, everything else still works. Errors
 * while drawing don't come here: they show a crash screen. Sentry, started after this, reports both.
 */
export function carryOnAfterErrors(): void {
  if (__DEV__) return; // keep the red box
  (globalThis as { ErrorUtils?: ErrorUtils }).ErrorUtils?.setGlobalHandler(() => {});
}

/** Reports an error that was caught and shown to the person as a friendly message. */
export function reportError(error: unknown, where: string): void {
  if (!running) return;
  Sentry.captureException(error, { tags: { where } });
}

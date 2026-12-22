/** After this long in the background, the app opens on Home again, as most apps do. */
export const RETURN_HOME_AFTER_MS = 30 * 60 * 1000;

/**
 * Screens that hold answers not saved anywhere yet. Coming back to them after a long break keeps
 * the person there rather than throwing their work away (a quiz retake, an interview answer). (The résumé editor and rough notes keep
 * drafts on the phone, so they're safe to leave.)
 */
const KEEP_ON: readonly RegExp[] = [/^\/career\/quiz/, /^\/interview\/./];

/** True when coming back to the app should return to Home. */
export function shouldReturnHome(backgroundedAt: number | null, now: number, pathname: string): boolean {
  if (backgroundedAt === null) return false;
  if (now - backgroundedAt < RETURN_HOME_AFTER_MS) return false;
  if (pathname === '/' || pathname === '') return false;
  return !KEEP_ON.some((re) => re.test(pathname));
}

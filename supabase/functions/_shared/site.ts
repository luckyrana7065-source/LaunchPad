// The website's address, as the server uses it (docs/domain-move.md). The website's own copy is
// web/src/lib/site.ts; the app's is EXPO_PUBLIC_JOBS_FEED_URL in eas.json.

/** Where people land after paying, and what the server's links point to. PUBLIC_SITE_URL overrides it. */
export const SITE_URL = 'https://aspirole.com';

/** How the job readers name themselves to the careers sites they read. */
export const BOT_USER_AGENT = `Mozilla/5.0 (compatible; AspiroleBot/1.0; +${SITE_URL}/bot)`;

/** Who the server's emails come from when the EMAIL_FROM secret isn't set. */
export const DEFAULT_EMAIL_FROM = 'Aspirole <admin@aspirole.com>';

/** A site address from a secret, or SITE_URL, with no slash at the end. */
export function siteUrl(fromEnv: string | undefined): string {
  return (fromEnv?.trim() || SITE_URL).replace(/\/+$/, '');
}

// Checks on the improver's settings, so a wrong one fails at once with a message that says how to
// fix it, not with a web page dumped into the log.

/** Why SUPABASE_URL can't be the project's API address, or null when it looks right. */
export function supabaseUrlProblem(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return 'SUPABASE_URL is not a web address. Use the project URL, https://<project-ref>.supabase.co.';
  }
  if (url.hostname === 'supabase.com' || url.hostname.endsWith('.supabase.com')) {
    return (
      'SUPABASE_URL is a Supabase dashboard link, not the project URL. Use https://<project-ref>.supabase.co ' +
      '(Supabase dashboard → Project Settings → API → Project URL; <project-ref> is the part after /project/ in the dashboard link).'
    );
  }
  if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
    return 'SUPABASE_URL must start with https://. Use the project URL, https://<project-ref>.supabase.co.';
  }
  if (url.pathname !== '/' && url.pathname !== '') {
    return 'SUPABASE_URL must be the project URL alone, with no path: https://<project-ref>.supabase.co.';
  }
  return null;
}

/** A database error message fit for the log: a web page becomes one line saying so. */
export function shortError(message: string): string {
  const m = message.trim();
  if (m.startsWith('<')) return 'the server sent a web page, not data. Check SUPABASE_URL is the project URL, https://<project-ref>.supabase.co';
  if (!m) return 'no details (check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)';
  return m.length > 300 ? `${m.slice(0, 300)}…` : m;
}

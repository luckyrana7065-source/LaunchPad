// Shared HTTP helpers for Edge Functions: JSON responses, auth, safe errors.
import type { SupabaseClient, User } from 'npm:@supabase/supabase-js@2';

export class HttpError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/** Verifies the caller's JWT with Supabase Auth and returns the user. */
export async function requireUser(req: Request, admin: SupabaseClient): Promise<User> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, 'unauthorized');
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'unauthorized');
  return data.user;
}

/** Never leaks stack traces or internal messages to the client. */
export function errorResponse(err: unknown): Response {
  if (err instanceof HttpError) return json({ error: err.code }, err.status);
  const id = crypto.randomUUID();
  console.error(JSON.stringify({ error_id: id, message: err instanceof Error ? err.message : String(err) }));
  return json({ error: 'internal_error', error_id: id }, 500);
}

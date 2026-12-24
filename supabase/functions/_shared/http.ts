// Shared HTTP helpers for Edge Functions: JSON responses, auth, safe errors.
import type { SupabaseClient, User } from 'npm:@supabase/supabase-js@2';

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    /** Seconds until trying again can help: sent as the Retry-After header. */
    public retryAfter?: number,
  ) {
    super(code);
  }
}

// The app authenticates with a bearer token (no cookies), so a wildcard origin is safe
// and lets the web build call functions too.
export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Expose-Headers': 'Retry-After',
  'Access-Control-Max-Age': '86400',
} as const;

/** Answers a CORS preflight; returns null for every other request. */
export function preflight(req: Request): Response | null {
  return req.method === 'OPTIONS' ? new Response(null, { status: 204, headers: CORS_HEADERS }) : null;
}

/**
 * Reads a JSON body without trusting Content-Length: stops reading past maxBytes.
 * Throws HttpError 413 payload_too_large or 400 bad_request.
 */
export async function readJsonBody(req: Request, maxBytes: number): Promise<unknown> {
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (declared > maxBytes) throw new HttpError(413, 'payload_too_large');
  if (!req.body) throw new HttpError(400, 'bad_request');
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new HttpError(413, 'payload_too_large');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new HttpError(400, 'bad_request');
  }
}

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS_HEADERS,
      ...headers,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function bearerToken(req: Request): string {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, 'unauthorized');
  return token;
}

/** A token that isn't valid is the person's to fix (sign in again); an auth server that doesn't answer is not. */
function authFailure(error: { name?: string; status?: number }): HttpError {
  const down = error.name === 'AuthRetryableFetchError' || (error.status ?? 0) >= 500;
  return down ? new HttpError(503, 'internal_error', 5) : new HttpError(401, 'unauthorized');
}

/**
 * Who is asking, from the signature on their token. With Supabase's signing keys it is checked right
 * here (the public keys are fetched once per ten minutes), so a busy function doesn't ask the auth
 * server about every request; a project still on the old shared secret asks it as before. Like
 * reading a table, a session ended elsewhere keeps working until its token runs out (an hour).
 */
export async function requireUser(req: Request, admin: SupabaseClient): Promise<{ id: string }> {
  const { data, error } = await admin.auth.getClaims(bearerToken(req));
  if (error) throw authFailure(error);
  const claims = data?.claims;
  // The project's own keys are signed too, but belong to nobody.
  if (typeof claims?.sub !== 'string' || !claims.sub || claims.role !== 'authenticated') throw new HttpError(401, 'unauthorized');
  return { id: claims.sub };
}

/** The account as the auth server has it at this moment, for steps that can't be undone or need its email. */
export async function requireFreshUser(req: Request, admin: SupabaseClient): Promise<User> {
  const { data, error } = await admin.auth.getUser(bearerToken(req));
  if (error) throw authFailure(error);
  if (!data.user) throw new HttpError(401, 'unauthorized');
  return data.user;
}

/** The status and body for an error, logging unexpected ones. Never leaks stack traces or internal messages. */
export function errorPayload(err: unknown): { status: number; body: { error: string; error_id?: string }; retryAfter?: number } {
  if (err instanceof HttpError) return { status: err.status, body: { error: err.code }, retryAfter: err.retryAfter };
  const id = crypto.randomUUID();
  // Name and code only: a message can carry what the person wrote (a database error quotes the row).
  const code = typeof (err as { code?: unknown })?.code === 'string' ? (err as { code: string }).code : undefined;
  console.error(JSON.stringify({ error_id: id, name: err instanceof Error ? err.name : typeof err, code }));
  return { status: 500, body: { error: 'internal_error', error_id: id } };
}

/** Never leaks stack traces or internal messages to the client. */
export function errorResponse(err: unknown): Response {
  const { status, body, retryAfter } = errorPayload(err);
  return json(body, status, retryAfter ? { 'Retry-After': String(Math.ceil(retryAfter)) } : {});
}

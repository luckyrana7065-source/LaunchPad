// Shared HTTP helpers for Edge Functions: JSON responses, auth, safe errors.
import type { SupabaseClient, User } from 'npm:@supabase/supabase-js@2';

export class HttpError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

// The app authenticates with a bearer token (no cookies), so a wildcard origin is safe
// and lets the web build call functions too.
export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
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

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS_HEADERS,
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

/** The status and body for an error, logging unexpected ones. Never leaks stack traces or internal messages. */
export function errorPayload(err: unknown): { status: number; body: { error: string; error_id?: string } } {
  if (err instanceof HttpError) return { status: err.status, body: { error: err.code } };
  const id = crypto.randomUUID();
  // Name and code only: a message can carry what the person wrote (a database error quotes the row).
  const code = typeof (err as { code?: unknown })?.code === 'string' ? (err as { code: string }).code : undefined;
  console.error(JSON.stringify({ error_id: id, name: err instanceof Error ? err.name : typeof err, code }));
  return { status: 500, body: { error: 'internal_error', error_id: id } };
}

/** Never leaks stack traces or internal messages to the client. */
export function errorResponse(err: unknown): Response {
  const { status, body } = errorPayload(err);
  return json(body, status);
}

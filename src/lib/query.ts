import { inTime } from './request';
import { withRetry } from './retry';

/** What a table request or database function resolves to. */
type Answer<T = unknown> =
  | { data: T; error: null; status?: number }
  | { data: null; error: { message: string; code?: string; details?: string | null; hint?: string | null }; status?: number };
type DataOf<A> = A extends { data: infer T; error: null } ? T : never;

/**
 * The data of a Supabase answer. Its error is thrown with the HTTP status on it, which supabase-js
 * keeps apart: without it a busy server (try again) looks like a wrong request (don't).
 */
export function dataOf<A extends Answer>(answer: A): DataOf<A> {
  if (!answer.error) return answer.data as DataOf<A>;
  const { message, code, details, hint } = answer.error;
  throw Object.assign(new Error(message), { code, details, hint, status: answer.status });
}

/** Before each request supabase-js may renew the session, which has no limit of its own and can hang. */
const GIVE_UP_MS = 30_000;

/**
 * Asks the database, and again when the connection or the server fails. For reads, and for changes
 * that are safe to send twice: `runQuery(() => supabase.from('jobs').select('id'))`.
 */
export function runQuery<A extends Answer>(request: () => PromiseLike<A>): Promise<DataOf<A>>;
/** The same, saying what the rows are: `runQuery<Row[]>(…)`. */
export function runQuery<T>(request: () => PromiseLike<Answer<T>>): Promise<T>;
export function runQuery(request: () => PromiseLike<Answer>): Promise<unknown> {
  return inTime(
    withRetry(async () => dataOf(await request())),
    GIVE_UP_MS,
  );
}

/** The database doesn't have this column yet (a migration that hasn't run): PostgREST on write, Postgres on read. */
export const isMissingColumn = (err: unknown) => ['PGRST204', '42703'].includes((err as { code?: string } | null)?.code ?? '');

/** The database doesn't have this function yet (a migration that hasn't run). */
export const isMissingFunction = (err: unknown) => ['PGRST202', '42883'].includes((err as { code?: string } | null)?.code ?? '');

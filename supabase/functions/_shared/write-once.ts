// Something everybody shares (a lesson, a skill test) is written by the AI once, however many people
// open it at the same moment: the first request takes the lease and writes; the others wait until
// the result is saved, and use that. Nobody waits for a request that died: its lease runs out.
import { HttpError } from './http.ts';

export type Leases = {
  /** True when this holder may write it now; false while somebody else is. */
  claim(key: string, holder: string, seconds: number): Promise<boolean>;
  release(key: string, holder: string): Promise<void>;
};

/** Longer than the slowest AI call (two minutes), so a lease never ends under a request still writing. */
const LEASE_SECONDS = 150;
/** Below the 90 seconds the app waits, so the person hears "busy, try again" and not a time-out. */
const WAIT_MS = 80_000;

type Options<T> = {
  /** The saved result, if there is one by now. */
  find: () => Promise<T | undefined>;
  /** Writes and saves it. */
  write: () => Promise<T>;
  /** For tests. */
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
};

const sleepFor = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Null when somebody else is writing it now. */
export async function tryWriteOnce<T>(leases: Leases, key: string, { find, write }: Options<T>): Promise<T | null> {
  const holder = crypto.randomUUID();
  if (!(await leases.claim(key, holder, LEASE_SECONDS))) return null;
  try {
    // It may have been saved between the caller's look and the lease.
    return (await find()) ?? (await write());
  } finally {
    await leases.release(key, holder).catch(() => {}); // it runs out by itself
  }
}

/** The result, written here or by the request that got there first. 503 when that takes too long. */
export async function writeOnce<T>(leases: Leases, key: string, options: Options<T>): Promise<T> {
  const { find, sleep = sleepFor, now = () => Date.now() } = options;
  const giveUp = now() + WAIT_MS;
  for (let wait = 1000; ; wait = Math.min(wait * 1.5, 5000)) {
    const mine = await tryWriteOnce(leases, key, options);
    if (mine !== null) return mine;
    if (now() >= giveUp) throw new HttpError(503, 'ai_unavailable', 10);
    await sleep(wait * (0.75 + Math.random() * 0.5)); // spread out, so waiting requests don't ask in step
    const saved = await find();
    if (saved !== undefined) return saved;
  }
}

/** Leases in public.ai_leases. Before that table exists every request writes for itself, as it used to. */
export function supabaseLeases(rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string } | null }>): Leases {
  return {
    async claim(key, holder, seconds) {
      const { data, error } = await rpc('claim_ai_lease', { p_key: key, p_holder: holder, p_seconds: seconds });
      if (error?.code === 'PGRST202') return true;
      if (error) throw error;
      return data === true;
    },
    async release(key, holder) {
      await rpc('release_ai_lease', { p_key: key, p_holder: holder });
    },
  };
}

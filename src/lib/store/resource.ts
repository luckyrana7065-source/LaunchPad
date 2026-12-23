/**
 * A list (or any value) loaded from the server once and shared by every screen that shows it.
 *
 * - Screens show what is already here at once, and reload in the background when it is older than
 *   `staleMs` (stale-while-revalidate). Loads already running are shared, never doubled.
 * - Changes made in the app go through `update` (the new value, shown everywhere at once) or
 *   `invalidate` (the next look reloads), so screens never disagree.
 * - A failed load keeps the last value and records the error; a newer success clears it.
 * - A change or an `invalidate` made while a load is running is never lost: that load read the server
 *   before the change, so the change is applied again over its answer (updaters must be repeatable).
 * - `clear` (sign-out) drops everything, including a load still running for the last person.
 * - A load that doesn't answer within `timeoutMs` fails (as a network error) instead of waiting
 *   for ever: on iOS a request cut off while the app was in the background can hang, and since
 *   loads are shared, one hung load would otherwise keep every screen on its placeholder.
 */
import { devTrace } from '../dev-trace';

export type ResourceSnapshot<T> = {
  /** undefined until the first load succeeds. */
  data: T | undefined;
  /** The last load's error, until a load succeeds. */
  error: unknown;
  /** A load is running. */
  loading: boolean;
};

export type Resource<T> = {
  snapshot(): ResourceSnapshot<T>;
  /** Fresh data from memory, else loads. `force` always loads. Rejects when the load fails. */
  load(opts?: { force?: boolean }): Promise<T>;
  /**
   * Changes the value in memory (nothing to change before the first load). While a load is running
   * the change is applied to its answer too, so `fn` must give the same result when run twice.
   */
  update(fn: (prev: T) => T): void;
  /** The next `load` goes to the server. */
  invalidate(): void;
  clear(): void;
  subscribe(listener: () => void): () => void;
};

export const DEFAULT_STALE_MS = 30_000;
/** Long enough for withRetry's three tries on a slow network. */
export const DEFAULT_TIMEOUT_MS = 20_000;

export function timeoutError(): Error {
  return Object.assign(new Error('Network request timed out'), { name: 'TimeoutError' });
}

export function createResource<T>(
  fetcher: () => Promise<T>,
  opts: { staleMs?: number; timeoutMs?: number; onLoaded?: (value: T) => void; now?: () => number; name?: string } = {},
): Resource<T> {
  const staleMs = opts.staleMs ?? DEFAULT_STALE_MS;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const now = opts.now ?? Date.now;
  let snap: ResourceSnapshot<T> = { data: undefined, error: undefined, loading: false };
  let fetchedAt = 0;
  let stale = true;
  let inFlight: Promise<T> | null = null;
  // Bumped by clear() and by each new load, so an older answer never overwrites a newer state.
  let generation = 0;
  // Changes made since the running load started: its answer may not have them yet.
  let duringLoad: ((prev: T) => T)[] = [];
  let invalidatedDuringLoad = false;
  const listeners = new Set<() => void>();

  const set = (next: Partial<ResourceSnapshot<T>>) => {
    snap = { ...snap, ...next };
    listeners.forEach((l) => l());
  };

  function fetchNow(): Promise<T> {
    const gen = ++generation;
    duringLoad = [];
    invalidatedDuringLoad = false;
    const t = Date.now();
    if (opts.name) devTrace(`load ${opts.name} start`);
    set({ loading: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(timeoutError()), timeoutMs);
    });
    const p = Promise.race([fetcher(), limit]).finally(() => clearTimeout(timer)).then(
      (answer) => {
        if (opts.name) devTrace(`load ${opts.name} done in ${Date.now() - t} ms${gen !== generation ? ' (dropped: newer load)' : ''}`);
        if (gen !== generation) return answer;
        const value = duringLoad.reduce<T>((v, fn) => fn(v), answer);
        duringLoad = [];
        fetchedAt = now();
        stale = invalidatedDuringLoad;
        inFlight = null;
        set({ data: value, error: undefined, loading: false });
        opts.onLoaded?.(value);
        return value;
      },
      (err: unknown) => {
        if (opts.name) devTrace(`load ${opts.name} failed in ${Date.now() - t} ms: ${(err as Error)?.message}`);
        if (gen === generation) {
          inFlight = null;
          set({ error: err, loading: false });
        }
        throw err;
      },
    );
    inFlight = p;
    return p;
  }

  return {
    snapshot: () => snap,
    load({ force = false } = {}) {
      if (inFlight && !force && !invalidatedDuringLoad) return inFlight;
      const fresh = snap.data !== undefined && !stale && now() - fetchedAt < staleMs;
      if (fresh && !force) return Promise.resolve(snap.data as T);
      return fetchNow();
    },
    update(fn) {
      if (inFlight) duringLoad.push(fn);
      if (snap.data === undefined) return;
      set({ data: fn(snap.data) });
    },
    invalidate() {
      stale = true;
      if (inFlight) invalidatedDuringLoad = true;
    },
    clear() {
      generation++;
      inFlight = null;
      duringLoad = [];
      invalidatedDuringLoad = false;
      stale = true;
      fetchedAt = 0;
      set({ data: undefined, error: undefined, loading: false });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

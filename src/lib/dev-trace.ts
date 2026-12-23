// Development-only timing log, printed in the Expo terminal. Used to see where a wait comes from
// on a real phone (a slow request, a request waiting its turn, or a screen not redrawing).
// Prints nothing in release builds.
const started = Date.now();

export function devTrace(message: string): void {
  if (__DEV__ && process.env.NODE_ENV !== 'test') console.log(`[trace +${((Date.now() - started) / 1000).toFixed(2)}s] ${message}`);
}

/** fetch that logs each request's path, status and time (development only). */
export function tracedFetch(base: typeof fetch): typeof fetch {
  if (!__DEV__) return base;
  return async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const path = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
    const method = init?.method ?? 'GET';
    const t = Date.now();
    devTrace(`fetch ${method} ${path} …`);
    try {
      const res = await base(input, init);
      devTrace(`fetch ${method} ${path} → ${res.status} in ${Date.now() - t} ms`);
      return res;
    } catch (e) {
      devTrace(`fetch ${method} ${path} failed in ${Date.now() - t} ms: ${(e as Error)?.message}`);
      throw e;
    }
  };
}

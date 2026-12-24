import { useCallback, useEffect, useRef, useState } from 'react';
import { isTemporary } from '@/lib/errors';
import { isKnownOffline, offlineRetryDelay, onMaybeOnline } from '@/lib/network';

/** `offline`: the server couldn't be reached or was busy, but the change is kept on this phone and will be sent later. */
export type SaveStatus = 'saved' | 'pending' | 'saving' | 'offline' | 'error';

export type AutosaveOptions<T, R> = {
  /** Wait after the last change before saving to the server. */
  delay?: number;
  /** Start as "not saved yet": the first value is a restored local draft the server doesn't have. */
  dirty?: boolean;
  /**
   * Write-ahead copy on this phone, written shortly after every change and always before the network save.
   * Resolves false when it couldn't be stored.
   */
  writeLocal?: (v: T) => Promise<boolean>;
  /**
   * After `v` reached the server. `newer` is true when later edits are still waiting: keep the local copy then
   * (it is written again right after this, against the new server copy).
   */
  onSaved?: (v: T, result: R, newer: boolean) => void;
};

/** Local copies are cheap: write them sooner than the network save. */
const LOCAL_DELAY_MS = 250;
const NOT_SAVED = Symbol('not-saved');

/**
 * Debounced autosave. `value` must change identity only when it really changed
 * (e.g. reducer state or a useMemo). Saves at most one request at a time, always
 * the latest value, and flushes on unmount. Call `flush()` on blur or before export.
 *
 * With `writeLocal`, every change is kept on the phone first. When the server can't be reached or is busy
 * the status is `offline` ("Saved on this phone") and the save is retried by itself: when the
 * browser comes back online, when the app returns to the foreground, and on a timer.
 */
export function useAutosave<T, R = unknown>(value: T, save: (v: T) => Promise<R>, options: AutosaveOptions<T, R> = {}) {
  const { delay = 800, dirty = false } = options;
  const [savedValue, setSavedValue] = useState<T | typeof NOT_SAVED>(dirty ? NOT_SAVED : value);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<'offline' | 'error' | null>(null);
  const latest = useRef(value);
  const saved = useRef<T | typeof NOT_SAVED>(dirty ? NOT_SAVED : value);
  const local = useRef<T | typeof NOT_SAVED>(NOT_SAVED);
  const localOk = useRef(true);
  const saveRef = useRef(save);
  const optsRef = useRef(options);
  const inFlight = useRef<Promise<R> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const localTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retries = useRef(0);
  const mounted = useRef(true);
  // The offline retry timer calls the latest flush through this ref.
  const flushRef = useRef<() => Promise<boolean>>(async () => true);

  useEffect(() => {
    saveRef.current = save;
    optsRef.current = options;
  });

  const writeLocal = useCallback(async (v: T) => {
    const write = optsRef.current.writeLocal;
    if (!write || v === saved.current || v === local.current) return;
    local.current = v;
    localOk.current = await write(v).catch(() => false);
  }, []);

  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (retryTimer.current) {
      clearTimeout(retryTimer.current);
      retryTimer.current = null;
    }
    while (inFlight.current) await inFlight.current.catch(() => {});
    const v = latest.current;
    if (v === saved.current) return true;
    // Write-ahead: the change is on the phone before it goes to the network.
    await writeLocal(v);
    setSaving(true);
    const p = saveRef.current(v);
    inFlight.current = p;
    try {
      const result = await p;
      saved.current = v;
      local.current = NOT_SAVED;
      retries.current = 0;
      setSavedValue(v);
      setFailure(null);
      const newer = latest.current !== v;
      optsRef.current.onSaved?.(v, result, newer);
      // Edits made during the save are written again, now against the new server copy.
      if (newer) writeLocal(latest.current);
      return true;
    } catch (err) {
      const offline = (isTemporary(err) || isKnownOffline()) && localOk.current && !!optsRef.current.writeLocal;
      setFailure(offline ? 'offline' : 'error');
      if (offline && mounted.current) {
        retryTimer.current = setTimeout(() => {
          retryTimer.current = null;
          flushRef.current();
        }, offlineRetryDelay(retries.current++));
      }
      return false;
    } finally {
      inFlight.current = null;
      setSaving(false);
    }
  }, [writeLocal]);

  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  useEffect(() => {
    latest.current = value;
    if (value === saved.current) return;
    localTimer.current = setTimeout(() => {
      localTimer.current = null;
      writeLocal(value);
    }, LOCAL_DELAY_MS);
    timer.current = setTimeout(() => {
      timer.current = null;
      flush();
    }, delay);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      if (localTimer.current) clearTimeout(localTimer.current);
    };
  }, [value, delay, flush, writeLocal]);

  // Back online or back in the app: send what's waiting.
  useEffect(
    () =>
      onMaybeOnline(() => {
        if (latest.current !== saved.current && !inFlight.current) flush();
      }),
    [flush],
  );

  // Never lose the last edits when the screen goes away.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (retryTimer.current) clearTimeout(retryTimer.current);
      flush();
    };
  }, [flush]);

  // While offline, further edits are kept on the phone too, so keep saying so instead of "Saving…".
  const status: SaveStatus =
    failure === 'offline' ? 'offline' : saving ? 'saving' : failure === 'error' ? 'error' : value !== savedValue ? 'pending' : 'saved';
  return { status, flush };
}

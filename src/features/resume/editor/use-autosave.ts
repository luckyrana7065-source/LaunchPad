import { useCallback, useEffect, useRef, useState } from 'react';

export type SaveStatus = 'saved' | 'pending' | 'saving' | 'error';

/**
 * Debounced autosave. `value` must change identity only when it really changed
 * (e.g. reducer state or a useMemo). Saves at most one request at a time, always
 * the latest value, and flushes on unmount. Call `flush()` on blur or before export.
 */
export function useAutosave<T>(value: T, save: (v: T) => Promise<void>, delay = 800) {
  const [savedValue, setSavedValue] = useState(value);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const latest = useRef(value);
  const saved = useRef(value);
  const saveRef = useRef(save);
  const inFlight = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    saveRef.current = save;
  });

  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    while (inFlight.current) await inFlight.current.catch(() => {});
    const v = latest.current;
    if (v === saved.current) return true;
    setSaving(true);
    const p = saveRef.current(v);
    inFlight.current = p;
    try {
      await p;
      saved.current = v;
      setSavedValue(v);
      setFailed(false);
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      inFlight.current = null;
      setSaving(false);
    }
  }, []);

  useEffect(() => {
    latest.current = value;
    if (value === saved.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      flush();
    }, delay);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [value, delay, flush]);

  // Never lose the last edits when the screen goes away.
  useEffect(
    () => () => {
      flush();
    },
    [flush],
  );

  const status: SaveStatus = saving ? 'saving' : failed ? 'error' : value !== savedValue ? 'pending' : 'saved';
  return { status, flush };
}

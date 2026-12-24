import { useEffect, useState } from 'react';
import { loadTargetKeywords, type TargetKeywords } from '../sources';

const EMPTY: TargetKeywords = { keywords: [], roleTitle: null, job: null };

/**
 * Keywords for the ATS check from a job (if given) or the résumé's target role. Best effort.
 * `ready` is false until the keywords for the current role/job have loaded (or failed),
 * so callers never show a score computed without them: that score jumps,
 * e.g. 89 "ATS-ready" then 73 a second later. `failed`: shown without them, but never saved.
 */
export function useTargetKeywords(roleId: string | null, jobId: string | null): TargetKeywords & { ready: boolean; failed: boolean } {
  const key = roleId || jobId ? `${roleId ?? ''}|${jobId ?? ''}` : null;
  const [loaded, setLoaded] = useState<{ key: string; value: TargetKeywords | null } | null>(null);
  useEffect(() => {
    if (!key) return;
    let active = true;
    loadTargetKeywords({ roleId, jobId })
      .then((value) => {
        if (active) setLoaded({ key, value });
      })
      .catch(() => {
        if (active) setLoaded({ key, value: null });
      });
    return () => {
      active = false;
    };
  }, [key, roleId, jobId]);
  const known = !key || loaded?.key === key;
  const value = key && known ? loaded?.value : EMPTY;
  return { ...(value ?? EMPTY), ready: known, failed: value === null };
}

import { useEffect, useState } from 'react';
import { loadTargetKeywords, type TargetKeywords } from '../sources';

const EMPTY: TargetKeywords = { keywords: [], roleTitle: null, job: null };

/** Keywords for the ATS check from a job (if given) or the résumé's target role. Best effort. */
export function useTargetKeywords(roleId: string | null, jobId: string | null): TargetKeywords {
  const [result, setResult] = useState<TargetKeywords>(EMPTY);
  useEffect(() => {
    if (!roleId && !jobId) return;
    let active = true;
    loadTargetKeywords({ roleId, jobId })
      .then((r) => {
        if (active) setResult(r);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [roleId, jobId]);
  return result;
}

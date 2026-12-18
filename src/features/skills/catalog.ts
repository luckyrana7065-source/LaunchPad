import { useCallback, useEffect, useState } from 'react';
import { toFriendlyError } from '@/lib/errors';
import { withRetry } from '@/lib/retry';
import { assertConfigured, supabase } from '@/lib/supabase';
import { createCatalogLoader, parseSkillRows } from './catalog-loader';
import type { SkillEntry } from './search';

const PAGE_SIZE = 1000; // PostgREST's default max rows per request

async function fetchPage(from: number): Promise<SkillEntry[]> {
  const { data, error, status } = await supabase
    .from('skills')
    .select('id, name, slug, category, aliases')
    .eq('approved', true)
    .order('name')
    .range(from, from + PAGE_SIZE - 1);
  if (error) throw Object.assign(new Error(error.message), { code: error.code, status });
  return parseSkillRows(data);
}

async function fetchApprovedSkills(): Promise<SkillEntry[]> {
  assertConfigured();
  const all: SkillEntry[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const page = await withRetry(() => fetchPage(from));
    all.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return all;
}

/** App-wide, in-memory skill catalog: fetched once per session. */
export const skillCatalog = createCatalogLoader(fetchApprovedSkills);

export function loadSkillCatalog(): Promise<SkillEntry[]> {
  return skillCatalog.load();
}

export type SkillCatalogState =
  | { status: 'loading'; skills: SkillEntry[]; error: null }
  | { status: 'ready'; skills: SkillEntry[]; error: null }
  | { status: 'error'; skills: SkillEntry[]; error: string };

/** Loads the catalog once and exposes a retry for the offline state. */
export function useSkillCatalog(): SkillCatalogState & { retry: () => void } {
  const [state, setState] = useState<SkillCatalogState>(() => {
    const cached = skillCatalog.peek();
    return cached ? { status: 'ready', skills: cached, error: null } : { status: 'loading', skills: [], error: null };
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    loadSkillCatalog().then(
      (skills) => alive && setState({ status: 'ready', skills, error: null }),
      (err: unknown) => alive && setState({ status: 'error', skills: [], error: toFriendlyError(err).message }),
    );
    return () => {
      alive = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading', skills: [], error: null });
    setAttempt((n) => n + 1);
  }, []);

  return { ...state, retry };
}

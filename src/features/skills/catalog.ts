import { z } from 'zod';
import { toFriendlyError } from '@/lib/errors';
import { runQuery } from '@/lib/query';
import { createCatalog } from '@/lib/store/catalog';
import { useResource } from '@/lib/store/use-resource';
import { assertConfigured, supabase } from '@/lib/supabase';
import type { SkillEntry } from './search';

const PAGE_SIZE = 1000; // PostgREST's default max rows per request
const COLUMNS = 'id, name, slug, category, aliases';

async function fetchApprovedSkills(): Promise<unknown[]> {
  assertConfigured();
  const all: unknown[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const page = await runQuery(() => supabase.from('skills').select(COLUMNS).eq('approved', true).order('name').range(from, from + PAGE_SIZE - 1));
    all.push(...(page ?? []));
    if ((page ?? []).length < PAGE_SIZE) return all;
  }
}

const skillRowSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1),
  slug: z.string().min(1),
  category: z.string().nullish().transform((c) => c || null),
  aliases: z.array(z.string()).nullish().transform((a) => (a ?? []).filter(Boolean)),
});

/** Keeps valid rows, drops malformed ones and duplicate slugs, so one bad row can't break the picker. */
export function parseSkillRows(rows: unknown[]): SkillEntry[] {
  const bySlug = new Map<string, SkillEntry>();
  for (const row of rows) {
    const { data } = skillRowSchema.safeParse(row);
    if (data && !bySlug.has(data.slug)) bySlug.set(data.slug, data);
  }
  return [...bySlug.values()];
}

/** Every approved skill, kept on the phone until the list changes. */
const skillCatalog = createCatalog<SkillEntry>('skills', { columns: COLUMNS, fetch: fetchApprovedSkills, parse: parseSkillRows });
export const loadSkillCatalog = () => skillCatalog.load();

const NONE: SkillEntry[] = [];

export type SkillCatalogState = { status: 'loading' | 'ready' | 'error'; skills: SkillEntry[]; error: string | null; retry: () => void };

/** The skills to search, with a retry for when they aren't on the phone yet and can't be downloaded. */
export function useSkillCatalog(): SkillCatalogState {
  const { data, error, loading, reload } = useResource(skillCatalog);
  if (data) return { status: 'ready', skills: data, error: null, retry: reload };
  const failed = error !== undefined && !loading;
  return { status: failed ? 'error' : 'loading', skills: NONE, error: failed ? toFriendlyError(error).message : null, retry: reload };
}

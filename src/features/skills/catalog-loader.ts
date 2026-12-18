import { z } from 'zod';
import type { SkillEntry } from './search';

export const skillRowSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1),
  slug: z.string().min(1),
  category: z.string().nullish().transform((c) => (c ? c : null)),
  aliases: z
    .array(z.string())
    .nullish()
    .transform((a) => (a ?? []).filter(Boolean)),
});

/** Keeps valid rows, drops malformed ones and duplicate slugs, so one bad row can't break the picker. */
export function parseSkillRows(rows: unknown): SkillEntry[] {
  if (!Array.isArray(rows)) throw Object.assign(new Error('Skill catalog response was not a list'), { code: 'bad_response' });
  const seen = new Set<string>();
  const out: SkillEntry[] = [];
  for (const row of rows) {
    const parsed = skillRowSchema.safeParse(row);
    if (!parsed.success || seen.has(parsed.data.slug)) continue;
    seen.add(parsed.data.slug);
    out.push(parsed.data);
  }
  return out;
}

export type CatalogLoader = {
  /** Resolves the cached catalog, or fetches it once. Concurrent callers share one request. */
  load: () => Promise<SkillEntry[]>;
  /** The cached catalog, if loaded. */
  peek: () => SkillEntry[] | null;
  /** Seeds the cache, e.g. from an offline snapshot or in tests. */
  prime: (entries: SkillEntry[]) => void;
  reset: () => void;
};

export function createCatalogLoader(fetchAll: () => Promise<SkillEntry[]>): CatalogLoader {
  let cache: SkillEntry[] | null = null;
  let inflight: Promise<SkillEntry[]> | null = null;
  let generation = 0;

  return {
    load() {
      if (cache) return Promise.resolve(cache);
      if (inflight) return inflight;
      const gen = generation;
      const p = fetchAll().then(
        (entries) => {
          if (gen === generation) {
            cache = entries;
            inflight = null;
          }
          return entries;
        },
        (err: unknown) => {
          // Failures aren't cached, so Retry makes a fresh request.
          if (gen === generation) inflight = null;
          throw err;
        },
      );
      inflight = p;
      return p;
    },
    peek: () => cache,
    prime(entries) {
      generation++;
      inflight = null;
      cache = entries;
    },
    reset() {
      generation++;
      inflight = null;
      cache = null;
    },
  };
}

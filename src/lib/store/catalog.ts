import AsyncStorage from '@react-native-async-storage/async-storage';
import { runQuery } from '../query';
import { supabase } from '../supabase';
import { createResource, type Resource } from './resource';
import { screenPart } from './screen';

/**
 * A list everyone shares (careers, skills). These are the largest things the app downloads and they
 * rarely change, so the rows stay on the phone, and are downloaded again only when the database says
 * they changed (`catalog_versions`) or the app asks for other columns.
 */
const PREFIX = 'launchpad.catalog.v1:';
const DAY_MS = 24 * 60 * 60_000;

type Copy = { columns: string; version: string | null; at: number; rows: unknown[] };
type Versions = Record<string, string | undefined>;

const catalogs: { key: string; list: Resource<unknown[]> }[] = [];

/** Drops them from memory and the phone, to be downloaded again. */
export async function forgetCatalogs(): Promise<void> {
  catalogs.forEach(({ list }) => list.clear());
  await AsyncStorage.multiRemove(catalogs.map(({ key }) => key)).catch(() => {});
}

export function createCatalog<T>(name: 'roles' | 'skills', opts: { columns: string; fetch: () => Promise<unknown[]>; parse: (rows: unknown[]) => T[] }): Resource<T[]> {
  const key = PREFIX + name;

  const list: Resource<T[]> = createResource<T[]>(
    async () => {
      // Asked before the rows: rows that change in between are then downloaded once more, never kept as the latest.
      const version = versionOf(name);
      const kept = await readCopy();
      if (!kept) return download(await version);
      void refresh(kept.copy, version);
      return kept.items;
    },
    {
      name,
      staleMs: Infinity,
      // An empty list is more likely a database that isn't filled yet than the truth: ask again next time.
      onLoaded: (items) => void (items.length === 0 && list.invalidate()),
    },
  );

  async function readCopy(): Promise<{ copy: Copy; items: T[] } | null> {
    try {
      const copy = JSON.parse((await AsyncStorage.getItem(key)) ?? 'null') as Copy | null;
      if (copy?.columns !== opts.columns || !Array.isArray(copy.rows)) return null;
      const items = opts.parse(copy.rows);
      return items.length > 0 ? { copy, items } : null;
    } catch {
      return null;
    }
  }

  async function download(version: string | null): Promise<T[]> {
    const rows = await opts.fetch();
    const copy: Copy = { columns: opts.columns, version, at: Date.now(), rows };
    if (rows.length > 0) AsyncStorage.setItem(key, JSON.stringify(copy)).catch(() => {});
    return opts.parse(rows);
  }

  /** In the background: a list that can't be checked now is checked next time. */
  async function refresh(copy: Copy, version: Promise<string | null>): Promise<void> {
    const latest = await version;
    const current = latest === null ? Date.now() - copy.at < DAY_MS : latest === copy.version;
    if (current) return;
    const items = await download(latest).catch(() => []);
    if (items.length > 0) list.update(() => items);
  }

  catalogs.push({ key, list: list as Resource<unknown[]> });
  return list;
}

/** When the list last changed; null when that isn't known (offline, or an older database). */
async function versionOf(name: string): Promise<string | null> {
  const readVersions = async () => {
    const rows = await runQuery(() => supabase.from('catalog_versions').select('name, changed_at'));
    return Object.fromEntries((rows ?? []).map((r) => [r.name, r.changed_at])) as Versions;
  };
  const versions = await screenPart<Versions | null>('catalog', readVersions).catch(() => null);
  return versions?.[name] ?? null;
}

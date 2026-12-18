import { createCatalogLoader, parseSkillRows } from './catalog-loader';
import { FIXTURE_CATALOG } from './test-fixtures';

describe('parseSkillRows', () => {
  it('keeps valid rows, normalizes nulls and drops bad rows and duplicates', () => {
    const rows = [
      { id: '1', name: 'Python', slug: 'python', category: 'Programming', aliases: ['py'] },
      { id: '2', name: 'Excel', slug: 'ms-excel', category: null, aliases: null },
      { id: '3', name: '', slug: 'blank' },
      { id: '4', name: 'Dup', slug: 'python', category: null, aliases: [] },
      null,
      'nope',
    ];
    expect(parseSkillRows(rows)).toEqual([
      { id: '1', name: 'Python', slug: 'python', category: 'Programming', aliases: ['py'] },
      { id: '2', name: 'Excel', slug: 'ms-excel', category: null, aliases: [] },
    ]);
  });
  it('throws on a non-list response', () => {
    expect(() => parseSkillRows({})).toThrow();
  });
});

describe('createCatalogLoader', () => {
  it('fetches once, shares concurrent calls and caches', async () => {
    const fetchAll = jest.fn().mockResolvedValue(FIXTURE_CATALOG);
    const loader = createCatalogLoader(fetchAll);
    const [a, b] = await Promise.all([loader.load(), loader.load()]);
    expect(a).toBe(b);
    await loader.load();
    expect(fetchAll).toHaveBeenCalledTimes(1);
    expect(loader.peek()).toBe(FIXTURE_CATALOG);
  });
  it('does not cache failures, so a retry refetches', async () => {
    const fetchAll = jest.fn().mockRejectedValueOnce(new Error('Network request failed')).mockResolvedValueOnce(FIXTURE_CATALOG);
    const loader = createCatalogLoader(fetchAll);
    await expect(loader.load()).rejects.toThrow('Network');
    expect(loader.peek()).toBeNull();
    await expect(loader.load()).resolves.toBe(FIXTURE_CATALOG);
    expect(fetchAll).toHaveBeenCalledTimes(2);
  });
  it('prime and reset win over a request in flight', async () => {
    let resolve!: (v: typeof FIXTURE_CATALOG) => void;
    const loader = createCatalogLoader(() => new Promise((r) => (resolve = r)));
    const pending = loader.load();
    loader.prime([FIXTURE_CATALOG[0]]);
    resolve(FIXTURE_CATALOG);
    await pending;
    expect(loader.peek()).toEqual([FIXTURE_CATALOG[0]]);
    loader.reset();
    expect(loader.peek()).toBeNull();
  });
});

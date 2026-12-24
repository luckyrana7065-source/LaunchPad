import { CLOSED_LIMIT, parseClosed, pickBanner, withClosed, type Banner } from './pick';

const banner = (id: string, over: Partial<Banner> = {}): Banner => ({
  id,
  kind: 'ad',
  title: id,
  body: null,
  sponsor: null,
  code: null,
  link: null,
  starts_at: '2026-12-20T00:00:00Z',
  priority: 0,
  ...over,
});

describe('pickBanner', () => {
  it('shows nothing when there is nothing to show', () => {
    expect(pickBanner([], [])).toBeNull();
  });

  it('shows the highest priority, then the newest', () => {
    const list = [banner('old'), banner('new', { starts_at: '2026-12-23T00:00:00Z' }), banner('top', { priority: 5 })];
    expect(pickBanner(list, [])?.id).toBe('top');
    expect(pickBanner(list, ['top'])?.id).toBe('new');
    expect(list.map((b) => b.id)).toEqual(['old', 'new', 'top']); // the shared list is not reordered
  });

  it('never brings back one the person closed', () => {
    expect(pickBanner([banner('a')], ['a'])).toBeNull();
  });
});

describe('closed banners', () => {
  it('remembers each once, and only the most recent', () => {
    expect(withClosed(['a', 'b'], 'a')).toEqual(['b', 'a']);
    const many = Array.from({ length: CLOSED_LIMIT }, (_, i) => `b${i}`);
    const next = withClosed(many, 'new');
    expect(next).toHaveLength(CLOSED_LIMIT);
    expect(next.at(-1)).toBe('new');
    expect(next).not.toContain('b0');
  });

  it('reads damaged storage as nothing closed', () => {
    for (const raw of [null, '', 'oops', '{}', 'null']) expect(parseClosed(raw)).toEqual([]);
    expect(parseClosed('["a", 1, null]')).toEqual(['a']);
  });
});

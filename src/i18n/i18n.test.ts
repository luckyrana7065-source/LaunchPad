import { i18n } from '.';
import { en } from './resources';

type Tree = { readonly [k: string]: string | Tree };

/** Every leaf as [path, value]. */
function leaves(tree: Tree, prefix = ''): [string, string][] {
  return Object.entries(tree).flatMap(([k, v]) => (typeof v === 'string' ? [[`${prefix}${k}`, v] as [string, string]] : leaves(v, `${prefix}${k}.`)));
}

const EN = new Map(leaves(en as unknown as Tree));

describe('app text', () => {
  it('has no empty strings', () => {
    for (const [k, v] of EN) expect([k, v.trim().length > 0]).toEqual([k, true]);
  });

  it('defines both plural forms whenever one is used', () => {
    for (const k of EN.keys()) {
      if (k.endsWith('_one')) expect([k, EN.has(k.replace(/_one$/, '_other'))]).toEqual([k, true]);
      if (k.endsWith('_other')) expect([k, EN.has(k.replace(/_other$/, '_one'))]).toEqual([k, true]);
    }
  });

  it('is English and ready at import', () => {
    expect(i18n.language).toBe('en');
    expect(i18n.t('actions.continue')).toBe('Continue');
  });
});

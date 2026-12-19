import { changeLanguage } from 'i18next';
import { currentLanguage, i18n, setLanguage } from '.';
import { en, hinglish } from './resources';

type Tree = { readonly [k: string]: string | Tree };

/** Every leaf as [path, value]. */
function leaves(tree: Tree, prefix = ''): [string, string][] {
  return Object.entries(tree).flatMap(([k, v]) => (typeof v === 'string' ? [[`${prefix}${k}`, v] as [string, string]] : leaves(v, `${prefix}${k}.`)));
}

const vars = (s: string) => [...s.matchAll(/\{\{\s*([\w.]+)[^}]*\}\}/g)].map((m) => m[1]).sort();

const EN = new Map(leaves(en as unknown as Tree));
const HI = new Map(leaves(hinglish as unknown as Tree));

describe('translations', () => {
  it('Hinglish has exactly the English keys', () => {
    expect([...HI.keys()].sort()).toEqual([...EN.keys()].sort());
  });

  it('has no empty strings', () => {
    for (const [k, v] of [...EN, ...HI]) expect([k, v.trim().length > 0]).toEqual([k, true]);
  });

  it('uses the same {{placeholders}} in both languages', () => {
    for (const [k, v] of EN) expect([k, vars(HI.get(k) ?? '')]).toEqual([k, vars(v)]);
  });

  it('defines both plural forms whenever one is used', () => {
    for (const k of EN.keys()) {
      if (k.endsWith('_one')) expect([k, EN.has(k.replace(/_one$/, '_other'))]).toEqual([k, true]);
      if (k.endsWith('_other')) expect([k, EN.has(k.replace(/_other$/, '_one'))]).toEqual([k, true]);
    }
  });
});

describe('switching language', () => {
  afterEach(() => changeLanguage('en'));

  it('starts in English and switches to Hinglish', async () => {
    expect(currentLanguage()).toBe('en');
    expect(i18n.t('actions.continue')).toBe('Continue');
    await setLanguage('hi-Latn');
    expect(currentLanguage()).toBe('hi-Latn');
    expect(i18n.t('actions.continue')).toBe('Aage badhein');
    expect(i18n.t('common:language.label')).toBe('Bhasha');
  });
});

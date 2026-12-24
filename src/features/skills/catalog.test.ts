import AsyncStorage from '@react-native-async-storage/async-storage';
import { answerWith, argsOf, requestsOn, resetFake } from '@/lib/testing/fake-supabase';
import { loadSkillCatalog, parseSkillRows } from './catalog';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));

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
});

it('loadSkillCatalog reads every page of the list', async () => {
  resetFake();
  await AsyncStorage.clear();
  const all = Array.from({ length: 1234 }, (_, i) => ({ id: String(i), name: `Skill ${i}`, slug: `skill-${i}`, category: null, aliases: [] }));
  answerWith((r) => {
    const [from, to] = (argsOf(r, 'range') ?? []) as number[];
    return r.on === 'skills' ? { data: all.slice(from, to + 1) } : undefined;
  });
  await expect(loadSkillCatalog()).resolves.toHaveLength(1234);
  expect(requestsOn('skills')).toHaveLength(2);
});

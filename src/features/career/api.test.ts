import { clearRolesCache, loadRoles, loadSkillNames } from './api';

const ROLE = {
  id: 'data-analyst',
  title: 'Data Analyst',
  family: 'data',
  summary: 'Turns data into decisions.',
  riasec: { R: 0.2, I: 0.9, A: 0.2, S: 0.2, E: 0.3, C: 0.85 },
  work_values: [],
  min_education: 3,
  entry_experience: 'none',
  demand_index: 0.8,
  salary_min_inr: null,
  salary_max_inr: null,
};

const mockSelects: string[] = [];
let mockRolesResponses: { data: unknown; error: { code: string; message: string } | null }[] = [];
const mockSkillsIn = jest.fn();

jest.mock('@/lib/supabase', () => ({
  assertConfigured: () => {},
  supabase: {
    from: (table: string) => ({
      select: (cols: string) => {
        mockSelects.push(`${table}:${cols}`);
        if (table === 'skills') return { in: (...a: unknown[]) => mockSkillsIn(...a) };
        return { eq: () => ({ order: () => Promise.resolve(mockRolesResponses.shift()) }) };
      },
    }),
  },
}));

beforeEach(() => {
  clearRolesCache();
  mockSelects.length = 0;
  mockSkillsIn.mockReset();
});

describe('loadRoles and loadSkillNames', () => {
  it('gets skill names with the roles, so names need no second request', async () => {
    mockRolesResponses = [{ data: [{ ...ROLE, role_skills: [{ skill_slug: 'sql', importance: 1, required: true, skills: { name: 'SQL' } }] }], error: null }];
    await loadRoles();
    expect(await loadSkillNames(['sql'])).toEqual({ sql: 'SQL' });
    expect(mockSkillsIn).not.toHaveBeenCalled();
    expect(mockSelects).toHaveLength(1);
  });

  it('falls back to roles without names on a database without the link, then fetches only missing names', async () => {
    mockRolesResponses = [
      { data: null, error: { code: 'PGRST200', message: 'no relationship' } },
      { data: [{ ...ROLE, role_skills: [{ skill_slug: 'sql', importance: 1, required: true }] }], error: null },
    ];
    const roles = await loadRoles();
    expect(roles).toHaveLength(1);
    expect(mockSelects[1]).not.toContain('skills(name)');
    mockSkillsIn.mockResolvedValue({ data: [{ slug: 'sql', name: 'SQL' }], error: null });
    expect(await loadSkillNames(['sql', 'sql'])).toEqual({ sql: 'SQL' });
    expect(mockSkillsIn).toHaveBeenCalledWith('slug', ['sql']);
    // Cached now: asking again makes no request.
    expect(await loadSkillNames(['sql'])).toEqual({ sql: 'SQL' });
    expect(mockSkillsIn).toHaveBeenCalledTimes(1);
  });
});

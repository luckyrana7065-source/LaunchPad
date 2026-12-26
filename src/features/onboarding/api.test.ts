import { hasSavedQuizAnswers, saveOnboardingAnswers, toOnboardingRow } from './api';
import { completeAnswers } from './quiz/fixtures';
import { submitAnswersSchema } from './quiz/schema';

const mockCalls: { table?: string; op: string; args: unknown[] }[] = [];
let mockFailNext: { message: string; code?: string } | null = null;
let mockSavedRow: { data: unknown; error: unknown } | Error = { data: null, error: null };
/** Errors for the next upserts, in order. */
const mockUpsertErrors: ({ message: string; code?: string } | null)[] = [];

function mockResult() {
  const error = mockFailNext;
  mockFailNext = null;
  return Promise.resolve({ error, status: error ? 400 : 200 });
}

jest.mock('@/lib/supabase', () => ({
  assertConfigured: () => {},
  supabase: {
    auth: { getSession: () => Promise.resolve({ data: { session: { user: { id: 'user-1' } } } }) },
    from: (table: string) => ({
      select: () => ({
        maybeSingle: () => (mockSavedRow instanceof Error ? Promise.reject(mockSavedRow) : Promise.resolve(mockSavedRow)),
      }),
      update: (...args: unknown[]) => ({
        eq: (...eqArgs: unknown[]) => {
          mockCalls.push({ table, op: 'update', args: [...args, ...eqArgs] });
          return mockResult();
        },
      }),
      upsert: (...args: unknown[]) => {
        mockCalls.push({ table, op: 'upsert', args });
        const error = mockUpsertErrors.shift();
        return error ? Promise.resolve({ error, status: 400 }) : mockResult();
      },
    }),
    rpc: (...args: unknown[]) => {
      mockCalls.push({ op: 'rpc', args });
      return mockResult();
    },
  },
}));

const RIASEC = { R: 0.1, I: 0.9, A: 0.4, S: 0.2, E: 0.5, C: 0.3 };

beforeEach(() => {
  mockCalls.length = 0;
  mockFailNext = null;
  mockUpsertErrors.length = 0;
});

describe('saveOnboardingAnswers', () => {
  it('saves the name, the onboarding row and each skill', async () => {
    await saveOnboardingAnswers(completeAnswers({ fullName: ' Asha Verma ' }), RIASEC);
    expect(mockCalls[0]).toEqual({ table: 'profiles', op: 'update', args: [{ full_name: 'Asha Verma' }, 'id', 'user-1'] });
    expect(mockCalls[1].table).toBe('onboarding_profiles');
    expect(mockCalls[1].op).toBe('upsert');
    const row = mockCalls[1].args[0] as Record<string, unknown>;
    expect(row).toMatchObject({ user_id: 'user-1', current_status: 'college_student', riasec_scores: RIASEC, daily_minutes: 10 });
    expect(row).not.toHaveProperty('completed_at');
    expect(row).not.toHaveProperty('target_role_id');
    expect(mockCalls.slice(2)).toEqual([
      { op: 'rpc', args: ['add_skill', { skill_name: 'Python' }] },
      { op: 'rpc', args: ['add_skill', { skill_name: 'Canva' }] },
    ]);
  });

  it('never sets onboarding_completed_at on profiles', async () => {
    await saveOnboardingAnswers(completeAnswers(), RIASEC);
    expect(mockCalls[0].args[0]).toEqual({ full_name: 'Asha Verma' });
  });

  it('de-duplicates skills by name', async () => {
    const skills = [
      { slug: 'python', name: 'Python', custom: false },
      { slug: 'custom-python', name: 'python', custom: true },
    ];
    await saveOnboardingAnswers(completeAnswers({ skills }), RIASEC);
    expect(mockCalls.filter((c) => c.op === 'rpc')).toHaveLength(1);
  });

  it('rejects invalid answers before sending anything', async () => {
    await expect(saveOnboardingAnswers(completeAnswers({ dailyMinutes: null }), RIASEC)).rejects.toMatchObject({
      code: 'validation_failed',
    });
    await expect(saveOnboardingAnswers(completeAnswers(), { ...RIASEC, R: 3 })).rejects.toMatchObject({ code: 'validation_failed' });
    expect(mockCalls).toHaveLength(0);
  });

  it('saves the exact experience, and still saves the rest on a database without that column yet', async () => {
    await saveOnboardingAnswers(completeAnswers({ experienceMonths: 54, experienceLevel: 'y3_plus' }), RIASEC);
    expect(mockCalls[1].args[0]).toMatchObject({ experience_months: 54, experience_level: 'y3_plus' });

    mockCalls.length = 0;
    mockUpsertErrors.push({ message: "Could not find the 'experience_months' column", code: 'PGRST204' });
    await saveOnboardingAnswers(completeAnswers({ experienceMonths: 54, experienceLevel: 'y3_plus' }), RIASEC);
    const upserts = mockCalls.filter((c) => c.op === 'upsert').map((c) => c.args[0] as Record<string, unknown>);
    expect(upserts).toHaveLength(2);
    expect(upserts[1]).not.toHaveProperty('experience_months');
    expect(upserts[1]).toMatchObject({ experience_level: 'y3_plus' });
    // Skills are still saved.
    expect(mockCalls.filter((c) => c.op === 'rpc')).toHaveLength(2);
  });

  it('does not retry other database errors', async () => {
    mockUpsertErrors.push({ message: 'check constraint', code: '23514' });
    await expect(saveOnboardingAnswers(completeAnswers(), RIASEC)).rejects.toMatchObject({ code: '23514' });
    expect(mockCalls.filter((c) => c.op === 'upsert')).toHaveLength(1);
  });

  it('throws database errors so the UI can show a friendly message', async () => {
    mockFailNext = { message: 'check constraint', code: '23514' };
    await expect(saveOnboardingAnswers(completeAnswers(), RIASEC)).rejects.toMatchObject({ code: '23514', status: 400 });
  });
});

describe('toOnboardingRow', () => {
  it('maps every column to snake_case', () => {
    const row = toOnboardingRow('u', submitAnswersSchema.parse(completeAnswers()), RIASEC);
    expect(Object.keys(row).sort()).toEqual(
      [
        'user_id', 'current_status', 'education_level', 'field_of_study', 'graduation_year', 'experience_level', 'experience_months',
        'riasec_swipes', 'riasec_scores', 'work_values', 'interested_role_ids', 'custom_roles', 'preferred_city', 'country_code',
        'open_to_relocate', 'remote_preferred', 'expected_salary', 'salary_currency', 'interview_confidence',
        'daily_minutes', 'resume_source',
      ].sort(),
    );
  });
});

describe('hasSavedQuizAnswers', () => {
  it('is true only when RIASEC scores were saved', async () => {
    mockSavedRow = { data: { riasec_scores: RIASEC }, error: null };
    await expect(hasSavedQuizAnswers()).resolves.toBe(true);
    mockSavedRow = { data: { riasec_scores: null }, error: null };
    await expect(hasSavedQuizAnswers()).resolves.toBe(false);
    mockSavedRow = { data: null, error: null };
    await expect(hasSavedQuizAnswers()).resolves.toBe(false);
  });

  it('never throws, so the quiz still shows when offline', async () => {
    mockSavedRow = { data: null, error: { message: 'boom' } };
    await expect(hasSavedQuizAnswers()).resolves.toBe(false);
    mockSavedRow = new Error('network');
    await expect(hasSavedQuizAnswers()).resolves.toBe(false);
  });
});

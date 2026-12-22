import { EMPTY_RESUME, LIMITS } from '@contracts/resume.ts';
import {
  cleanTitle,
  createResume,
  deleteResume,
  isResumeLimitError,
  listResumes,
  parseResumeRow,
  resumeLimitMessage,
  setPrimaryResume,
  TITLE_MAX,
  titleProblem,
  toFriendlyResumeError,
  updateResume,
} from './api';

type Call = { table: string; chain: [string, unknown[]][] };
const mockCalls: Call[] = [];
const mockResponses: unknown[] = [];

function mockBuilder(table: string) {
  const call: Call = { table, chain: [] };
  mockCalls.push(call);
  const builder: Record<string, unknown> = {};
  for (const m of ['select', 'insert', 'update', 'delete', 'eq', 'neq', 'order', 'limit', 'maybeSingle', 'single']) {
    builder[m] = (...args: unknown[]) => {
      call.chain.push([m, args]);
      return builder;
    };
  }
  builder.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
    Promise.resolve(mockResponses.shift() ?? { data: null, error: null, status: 200 }).then(resolve, reject);
  return builder;
}

jest.mock('@/lib/supabase', () => ({
  assertConfigured: () => {},
  supabase: {
    auth: { getSession: () => Promise.resolve({ data: { session: { user: { id: 'user-1' } } } }) },
    from: (table: string) => mockBuilder(table),
    rpc: (name: string, args: unknown) => {
      mockCalls.push({ table: `rpc:${name}`, chain: [['rpc', [args]]] });
      return Promise.resolve(mockResponses.shift() ?? { data: null, error: null, status: 200 });
    },
  },
}));

const ROW = {
  id: 'r1',
  user_id: 'user-1',
  title: 'Data résumé',
  template: 'modern',
  content: EMPTY_RESUME,
  target_role_id: null,
  target_job_id: null,
  ats_score: 72,
  is_primary: true,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-02T00:00:00Z',
};

const methods = (c: Call) => c.chain.map(([m]) => m);

beforeEach(() => {
  mockCalls.length = 0;
  mockResponses.length = 0;
});

describe('parseResumeRow', () => {
  it('fills defaults for broken rows instead of crashing', () => {
    const row = parseResumeRow({ id: 'x', title: '', template: 'fancy', content: { contact: null, experience: 'nope' } });
    expect(row).toMatchObject({ id: 'x', title: 'My résumé', template: 'classic', is_primary: false, ats_score: null });
    expect(row?.content).toEqual(EMPTY_RESUME);
    expect(parseResumeRow(null)).toBeNull();
  });

  it('clips oversized content to the limits', () => {
    const row = parseResumeRow({ ...ROW, content: { ...EMPTY_RESUME, summary: 'x'.repeat(5000), languages: Array(50).fill('Hindi') } });
    expect(row?.content.summary).toHaveLength(LIMITS.summary);
    expect(row?.content.languages).toHaveLength(LIMITS.languages);
  });
});

describe('validation', () => {
  it('rejects invalid content before any request', async () => {
    const bad = { ...EMPTY_RESUME, headline: 'x'.repeat(500) };
    await expect(createResume({ content: bad })).rejects.toMatchObject({ code: 'validation_failed' });
    await expect(updateResume('r1', { content: bad })).rejects.toMatchObject({ code: 'validation_failed' });
    expect(mockCalls).toHaveLength(0);
  });

  it('cleans titles', () => {
    expect(cleanTitle('  My   CV  ')).toBe('My CV');
    expect(cleanTitle('x'.repeat(200))).toHaveLength(80);
    expect(() => cleanTitle('   ')).toThrow();
  });

  it('gives friendly validation copy', () => {
    expect(toFriendlyResumeError({ code: 'validation_failed' }).message).toMatch(/too long or in the wrong format/);
  });
});

describe('resume_limit', () => {
  it('maps the database hint to the plan message', async () => {
    mockResponses.push({ count: 3, data: null, error: null, status: 200 });
    mockResponses.push({ data: null, error: { message: 'resume limit reached', code: 'P0001', hint: 'resume_limit' }, status: 400 });
    const err = await createResume({ content: EMPTY_RESUME }).catch((e: unknown) => e);
    expect(isResumeLimitError(err)).toBe(true);
    expect(toFriendlyResumeError(err)).toEqual({ message: resumeLimitMessage(), retryable: false });
    expect(resumeLimitMessage()).toBe(
      'You can keep 3 résumés on the free plan. Delete an old one to make room. Pro (₹499/month or ₹2,499 for 6 months) will let you keep up to 20. It’s coming soon.',
    );
  });
});

describe('CRUD', () => {
  it('lists primary first, then most recently edited', async () => {
    mockResponses.push({ data: [ROW, { id: 'bad' }, null], error: null, status: 200 });
    const rows = await listResumes();
    expect(rows.map((r) => r.id)).toEqual(['r1', 'bad']);
    expect(mockCalls[0].chain.filter(([m]) => m === 'order').map(([, a]) => a[0])).toEqual(['is_primary', 'updated_at']);
  });

  it('creates the first résumé as primary, with the user id', async () => {
    mockResponses.push({ count: 0, data: null, error: null, status: 200 });
    mockResponses.push({ data: ROW, error: null, status: 201 });
    const row = await createResume({ content: EMPTY_RESUME, title: ' Data résumé ', ats_score: 72.6 });
    expect(row.id).toBe('r1');
    const insert = mockCalls[1].chain.find(([m]) => m === 'insert')?.[1][0];
    expect(insert).toMatchObject({ user_id: 'user-1', title: 'Data résumé', template: 'classic', is_primary: true, ats_score: 73 });
  });

  it('updates only the provided fields', async () => {
    mockResponses.push({ data: { updated_at: 'now' }, error: null, status: 200 });
    await updateResume('r1', { title: 'New', ats_score: 150 });
    const update = mockCalls[0].chain.find(([m]) => m === 'update')?.[1][0];
    expect(update).toEqual({ title: 'New', ats_score: 100 });
    expect(mockCalls[0].chain).toContainEqual(['eq', ['id', 'r1']]);
  });

  it('setPrimary switches in one database call', async () => {
    await setPrimaryResume('r2');
    expect(mockCalls).toEqual([{ table: 'rpc:set_primary_resume', chain: [['rpc', [{ p_id: 'r2' }]]] }]);
  });

  it('setPrimary falls back to two updates before the migration is applied', async () => {
    mockResponses.push({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' }, status: 404 });
    await setPrimaryResume('r2');
    expect(mockCalls).toHaveLength(3);
    expect(mockCalls[1].chain[0]).toEqual(['update', [{ is_primary: false }]]);
    expect(mockCalls[1].chain).toContainEqual(['eq', ['is_primary', true]]);
    expect(mockCalls[2].chain[0]).toEqual(['update', [{ is_primary: true }]]);
    expect(mockCalls[2].chain).toContainEqual(['eq', ['id', 'r2']]);
  });

  it('setPrimary reports other errors without the fallback', async () => {
    mockResponses.push({ data: null, error: { code: 'P0002', message: 'resume_not_found' }, status: 400 });
    await expect(setPrimaryResume('nope')).rejects.toMatchObject({ code: 'P0002' });
    expect(mockCalls).toHaveLength(1);
  });

  it('promotes another résumé after deleting the primary', async () => {
    mockResponses.push({ data: [{ id: 'r1', is_primary: true }], error: null, status: 200 });
    mockResponses.push({ data: [{ id: 'r2' }], error: null, status: 200 });
    await deleteResume('r1');
    expect(methods(mockCalls[0])).toEqual(['delete', 'eq', 'select']);
    expect(mockCalls.at(-1)).toEqual({ table: 'rpc:set_primary_resume', chain: [['rpc', [{ p_id: 'r2' }]]] });
  });

  it('does not touch other rows when deleting a non-primary résumé', async () => {
    mockResponses.push({ data: [{ id: 'r3', is_primary: false }], error: null, status: 200 });
    await deleteResume('r3');
    expect(mockCalls).toHaveLength(1);
  });
});

describe('titleProblem', () => {
  it('accepts a normal name and flags empty or too-long ones', () => {
    expect(titleProblem('Data analyst – Flipkart')).toBeNull();
    expect(titleProblem('')).toBe('empty');
    expect(titleProblem('   \n ')).toBe('empty');
    expect(titleProblem('x'.repeat(TITLE_MAX))).toBeNull();
    expect(titleProblem('x'.repeat(TITLE_MAX + 1))).toBe('tooLong');
  });
  it('counts squashed spaces, as the saved title will', () => {
    expect(titleProblem(`  ${'x'.repeat(TITLE_MAX - 2)}    y  `)).toBeNull();
    expect(cleanTitle(`  a    b  `)).toBe('a b');
  });
});

describe('icon glyphs in titles', () => {
  it('strips private-use characters, e.g. an Ionicons pencil copied with the title', () => {
    expect(cleanTitle('Data Analyst \uf49c')).toBe('Data Analyst');
    expect(cleanTitle('\ue000Data\uf8ff Analyst')).toBe('Data Analyst');
    expect(cleanTitle('Data Analyst \u{F0001}\u{10FFFD}')).toBe('Data Analyst');
    expect(() => cleanTitle('\uf49c \uf49c')).toThrow();
    expect(titleProblem('\uf49c')).toBe('empty');
  });
  it('keeps real text around them: Hindi, ₹ and emoji', () => {
    expect(cleanTitle('डेटा एनालिस्ट ₹ 🚀\uf49c')).toBe('डेटा एनालिस्ट ₹ 🚀');
  });
  it('removes them before saving a rename', async () => {
    mockResponses.push({ data: { updated_at: '2026-12-19T00:00:00Z' }, error: null, status: 200 });
    await updateResume('r1', { title: 'Data Analyst \uf49c' });
    const call = mockCalls[mockCalls.length - 1];
    expect(call.chain.find(([m]) => m === 'update')?.[1][0]).toEqual({ title: 'Data Analyst' });
  });
});


import { EMPTY_RESUME, LIMITS } from '@contracts/resume.ts';
import { answerWith, argsOf, requests, resetFake, USER_ID } from '@/lib/testing/fake-supabase';
import {
  canCreateResume,
  cleanTitle,
  createResume,
  deleteResume,
  getResume,
  isResumeLimitError,
  myResumes,
  parseResumeRow,
  resumeLimitMessage,
  setPrimaryResume,
  TITLE_MAX,
  titleProblem,
  toFriendlyResumeError,
  updateResume,
} from './api';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));

/** Answers in the order requests are sent. */
const replies: unknown[] = [];

const ROW = {
  id: 'r1',
  user_id: USER_ID,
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

const LIST_ROW = { ...ROW, content: undefined, headline: 'Data analyst', full_name: 'Asha Verma' };

beforeEach(() => {
  resetFake();
  answerWith((r) => (r.on === 'rpc:my_screen' ? undefined : (replies.shift() as never)));
  myResumes.clear();
  replies.length = 0;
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
    expect(requests).toHaveLength(0);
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
    replies.push({ error: { message: 'resume limit reached', code: 'P0001', hint: 'resume_limit' } });
    const err = await createResume({ content: EMPTY_RESUME }).catch((e: unknown) => e);
    expect(isResumeLimitError(err)).toBe(true);
    expect(toFriendlyResumeError(err)).toEqual({ message: resumeLimitMessage(), retryable: false });
    expect(resumeLimitMessage()).toBe(
      'You can keep 3 résumés on the free plan. Delete an old one to make room. Pro (₹499/month or ₹2,499 for 6 months) will let you keep up to 20. It’s coming soon.',
    );
  });
});

describe('CRUD', () => {
  it('lists primary first, then most recently edited, without downloading what is in them', async () => {
    replies.push({ data: [LIST_ROW, { id: 'bad' }, null] });
    const rows = await myResumes.load();
    expect(rows.map((r) => [r.id, r.headline])).toEqual([['r1', 'Data analyst'], ['bad', '']]);
    expect(requests[0].calls.filter(([m]) => m === 'order').map(([, a]) => a[0])).toEqual(['is_primary', 'updated_at']);
    expect(String(argsOf(requests[0], 'select')?.[0]).split(', ')).not.toContain('content');
  });

  it('shows the name under a résumé that has no headline', async () => {
    replies.push({ data: [{ ...LIST_ROW, headline: '' }] });
    await expect(myResumes.load()).resolves.toMatchObject([{ headline: 'Asha Verma' }]);
  });

  it('reads a whole résumé when it is opened; one that is gone says so', async () => {
    replies.push({ data: ROW }, { data: null });
    await expect(getResume('r1')).resolves.toMatchObject({ id: 'r1', content: EMPTY_RESUME });
    await expect(getResume('r1')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('creates the first résumé as primary, with the user id, and puts it on the list', async () => {
    replies.push({ data: [] }, { data: ROW });
    await myResumes.load();
    const row = await createResume({ content: EMPTY_RESUME, title: ' Data résumé ', ats_score: 72.6 });
    expect(row.id).toBe('r1');
    expect(argsOf(requests[1], 'insert')?.[0]).toMatchObject({ user_id: USER_ID, title: 'Data résumé', template: 'classic', is_primary: true, ats_score: 73 });
    expect(requests).toHaveLength(2);
    expect(myResumes.snapshot().data).toMatchObject([{ id: 'r1', is_primary: true }]);
  });

  it('never sends a new résumé twice, even when the reply is lost', async () => {
    replies.push({ error: { message: 'Network request failed' }, status: 0 });
    await expect(createResume({ content: EMPTY_RESUME })).rejects.toThrow('Network');
    expect(requests).toHaveLength(1);
  });

  it('updates only the provided fields, on the server and on the list', async () => {
    replies.push({ data: [LIST_ROW] }, { data: { updated_at: 'now' } });
    await myResumes.load();
    await updateResume('r1', { title: 'New', ats_score: 150 });
    expect(argsOf(requests[1], 'update')?.[0]).toEqual({ title: 'New', ats_score: 100 });
    expect(requests[1].calls).toContainEqual(['eq', ['id', 'r1']]);
    expect(myResumes.snapshot().data).toMatchObject([{ title: 'New', ats_score: 100, updated_at: 'now', headline: 'Data analyst' }]);
  });

  it('an edited headline shows on the list', async () => {
    replies.push({ data: [LIST_ROW] }, { data: { updated_at: 'now' } });
    await myResumes.load();
    await updateResume('r1', { content: { ...EMPTY_RESUME, headline: 'Senior analyst' } });
    expect(myResumes.snapshot().data).toMatchObject([{ headline: 'Senior analyst' }]);
  });

  it('an edit to a résumé deleted elsewhere is reported', async () => {
    replies.push({ data: null });
    await expect(updateResume('r1', { title: 'New' })).rejects.toMatchObject({ code: 'not_found' });
  });

  it('setPrimary switches in one database call', async () => {
    await setPrimaryResume('r2');
    expect(requests).toEqual([{ on: 'rpc:set_primary_resume', calls: [['rpc', [{ p_id: 'r2' }]]] }]);
  });

  it('setPrimary falls back to two updates before the migration is applied', async () => {
    replies.push({ error: { code: 'PGRST202', message: 'Could not find the function' }, status: 404 });
    await setPrimaryResume('r2');
    expect(requests).toHaveLength(3);
    expect(requests[1].calls[0]).toEqual(['update', [{ is_primary: false }]]);
    expect(requests[1].calls).toContainEqual(['eq', ['is_primary', true]]);
    expect(requests[2].calls[0]).toEqual(['update', [{ is_primary: true }]]);
    expect(requests[2].calls).toContainEqual(['eq', ['id', 'r2']]);
  });

  it('setPrimary reports other errors without the fallback', async () => {
    replies.push({ error: { code: 'P0002', message: 'resume_not_found' } });
    await expect(setPrimaryResume('nope')).rejects.toMatchObject({ code: 'P0002' });
    expect(requests).toHaveLength(1);
  });

  it('promotes another résumé after deleting the primary', async () => {
    replies.push({ data: [{ id: 'r1', is_primary: true }] }, { data: [{ id: 'r2' }] });
    await deleteResume('r1');
    expect(requests[0].calls.map(([m]) => m)).toEqual(['delete', 'eq', 'select']);
    expect(requests.at(-1)).toEqual({ on: 'rpc:set_primary_resume', calls: [['rpc', [{ p_id: 'r2' }]]] });
  });

  it('does not touch other rows when deleting a non-primary résumé', async () => {
    replies.push({ data: [{ id: 'r3', is_primary: false }] });
    await deleteResume('r3');
    expect(requests).toHaveLength(1);
  });
});

describe('canCreateResume', () => {
  const have = (n: number) => replies.push({ data: Array.from({ length: n }, (_, i) => ({ ...LIST_ROW, id: `r${i}` })) });

  it('asks whether they are on Pro only between the two limits', async () => {
    have(2);
    await expect(canCreateResume()).resolves.toBe(true);
    myResumes.clear();
    have(20);
    await expect(canCreateResume()).resolves.toBe(false);
    expect(requests.filter((r) => r.on === 'rpc:is_pro')).toHaveLength(0);
    for (const pro of [true, false]) {
      myResumes.clear();
      have(3);
      replies.push({ data: pro });
      await expect(canCreateResume()).resolves.toBe(pro);
    }
  });

  it('says yes when it can’t tell: the database has the last word', async () => {
    replies.push({ error: { message: 'no', code: '42501' } });
    await expect(canCreateResume()).resolves.toBe(true);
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
    replies.push({ data: { updated_at: '2026-12-19T00:00:00Z' } });
    await updateResume('r1', { title: 'Data Analyst \uf49c' });
    expect(argsOf(requests[0], 'update')?.[0]).toEqual({ title: 'Data Analyst' });
  });
});


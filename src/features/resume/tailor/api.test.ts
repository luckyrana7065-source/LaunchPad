import { EMPTY_RESUME, type ResumeRow } from '@contracts/resume.ts';
import { loadTailorContext, saveTailoredResume } from './api';

const mockList = jest.fn();
const mockGet = jest.fn();
const mockCanCreate = jest.fn();
const mockSkills = jest.fn();
const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockRescore = jest.fn();
const mockClearDrafts = jest.fn();

jest.mock('../api', () => ({
  TITLE_MAX: 80,
  canCreateResume: () => mockCanCreate(),
  myResumes: { load: () => mockList() },
  getResume: (id: string) => mockGet(id),
  createResume: (...a: unknown[]) => mockCreate(...a),
  updateResume: (...a: unknown[]) => mockUpdate(...a),
}));
jest.mock('@/features/jobs/api', () => ({
  getMyJob: async (id: string) => ({ job: { id } }),
  peekJobDetail: () => null,
  rescoreJob: (...a: unknown[]) => mockRescore(...a),
  // These jobs were scanned: re-checking a tailored copy's fit is free.
  isFitUnlocked: () => true,
}));
jest.mock('@/lib/drafts', () => ({ clearDraftsForResume: (...a: unknown[]) => mockClearDrafts(...a) }));
jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));
jest.mock('../sources', () => ({ loadUserSkills: () => mockSkills() }));

const row = (over: Partial<ResumeRow>): ResumeRow => ({
  id: 'main',
  user_id: 'u',
  title: 'My résumé',
  template: 'modern',
  content: EMPTY_RESUME,
  target_role_id: 'data-analyst',
  target_job_id: null,
  ats_score: 70,
  is_primary: true,
  created_at: '',
  updated_at: '',
  ...over,
});
const JOB = { id: 'job-1', title: 'Junior Data Analyst', company_name: 'Kavya Retail' };
const CONTENT = { ...EMPTY_RESUME, summary: 'Tailored.' };

beforeEach(() => {
  [mockCreate, mockUpdate, mockRescore, mockClearDrafts].forEach((m) => m.mockReset());
  mockRescore.mockResolvedValue({ fit: null });
  mockClearDrafts.mockResolvedValue(undefined);
});

describe('loadTailorContext', () => {
  const main = row({});
  const copy = row({ id: 'copy-1', target_job_id: 'job-1', is_primary: false });
  beforeEach(() => {
    mockCanCreate.mockResolvedValue(true);
    mockSkills.mockResolvedValue([{ name: 'SQL', category: null }]);
    mockGet.mockReset().mockImplementation(async (id: string) => [main, copy].find((r) => r.id === id));
  });

  it('starts from the copy already made for this job, which can be saved even at the limit', async () => {
    mockList.mockResolvedValue([main, copy]);
    mockCanCreate.mockResolvedValue(false);
    await expect(loadTailorContext('job-1')).resolves.toMatchObject({ detail: { job: { id: 'job-1' } }, source: { id: 'copy-1' }, copy: { id: 'copy-1' }, canSave: true, skillNames: ['SQL'] });
    // Only the one it needs is downloaded.
    expect(mockGet).toHaveBeenCalledTimes(1);
  });

  it('else from the main résumé, as long as there is room for a copy', async () => {
    mockList.mockResolvedValue([main]);
    await expect(loadTailorContext('job-1')).resolves.toMatchObject({ source: { id: 'main' }, copy: null, canSave: true });
    mockCanCreate.mockResolvedValue(false);
    await expect(loadTailorContext('job-1')).resolves.toMatchObject({ source: { id: 'main' }, canSave: false });
  });

  it('someone without a résumé has nothing to tailor', async () => {
    mockList.mockResolvedValue([]);
    await expect(loadTailorContext('job-1')).resolves.toMatchObject({ source: null, copy: null, canSave: false });
  });

  it('works without the skills, which only sharpen the suggestions', async () => {
    mockList.mockResolvedValue([main]);
    mockSkills.mockRejectedValue(new Error('Network request failed'));
    await expect(loadTailorContext('job-1')).resolves.toMatchObject({ source: { id: 'main' }, skillNames: [] });
  });
});

describe('saveTailoredResume', () => {
  it('creates a separate copy for the job, leaving the main résumé alone', async () => {
    mockCreate.mockResolvedValue(row({ id: 'copy-1' }));
    const id = await saveTailoredResume({ ctx: { source: row({}), copy: null }, job: JOB, content: CONTENT, atsScore: 88 });
    expect(id).toBe('copy-1');
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockCreate).toHaveBeenCalledWith({
      content: CONTENT,
      title: 'Junior Data Analyst – Kavya Retail',
      template: 'modern',
      target_role_id: 'data-analyst',
      target_job_id: 'job-1',
      ats_score: 88,
    });
    expect(mockRescore).toHaveBeenCalledWith('job-1', 'copy-1');
  });

  it('updates the existing copy for the job and clears its stale draft', async () => {
    const copy = row({ id: 'copy-1', target_job_id: 'job-1', is_primary: false });
    mockUpdate.mockResolvedValue({ updated_at: 'now' });
    await saveTailoredResume({ ctx: { source: copy, copy }, job: JOB, content: CONTENT, atsScore: 90 });
    expect(mockCreate).not.toHaveBeenCalled();
    expect(mockUpdate).toHaveBeenCalledWith('copy-1', { content: CONTENT, ats_score: 90 });
    expect(mockClearDrafts).toHaveBeenCalledWith('copy-1');
  });

  it('still succeeds when the fit re-check fails', async () => {
    mockCreate.mockResolvedValue(row({ id: 'copy-2' }));
    mockRescore.mockRejectedValue(new Error('offline'));
    await expect(saveTailoredResume({ ctx: { source: row({}), copy: null }, job: JOB, content: CONTENT, atsScore: 80 })).resolves.toBe('copy-2');
  });
});

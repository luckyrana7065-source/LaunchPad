import { EMPTY_RESUME, type ResumeRow } from '@contracts/resume.ts';
import { saveTailoredResume } from './api';

const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockRescore = jest.fn();
const mockClearDrafts = jest.fn();

jest.mock('../api', () => ({
  TITLE_MAX: 80,
  canCreateResume: jest.fn(),
  listResumes: jest.fn(),
  createResume: (...a: unknown[]) => mockCreate(...a),
  updateResume: (...a: unknown[]) => mockUpdate(...a),
}));
jest.mock('@/features/jobs/api', () => ({
  getMyJob: jest.fn(),
  peekJobDetail: jest.fn(),
  rescoreJob: (...a: unknown[]) => mockRescore(...a),
}));
jest.mock('@/lib/drafts', () => ({ clearDraftsForResume: (...a: unknown[]) => mockClearDrafts(...a) }));
jest.mock('@/lib/supabase', () => ({ assertConfigured: () => {}, supabase: {} }));
jest.mock('../sources', () => ({ loadUserSkills: jest.fn() }));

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

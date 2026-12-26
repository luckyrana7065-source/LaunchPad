// Test doubles shared by the job function tests: an in-memory Store, a fake
// Claude (in place of the bridge) and tiny image fixtures. Never imported by index.ts.
import type { AiFeature } from '../_shared/contracts/ai-api.ts';
import type { ExtractedJob, JobFitResult, JobSummary } from '../_shared/contracts/job.ts';
import { setClaudeTransportForTests } from '../_shared/claude.ts';
import { BridgeFailure } from '../_shared/claude-bridge.ts';
import { HttpError } from '../_shared/http.ts';
import { isSharedRow } from './fingerprint.ts';
import type { NormalizedJob } from './normalize.ts';
import type { FitUnlock, JobInsert, OnboardingFitRow, ResumeFitRow, Store } from './store.ts';

export const USER = '11111111-1111-4111-8111-111111111111';
export const OTHER_USER = '22222222-2222-4222-8222-222222222222';
export const TOKEN = 'test-token';

export const toBase64 = (bytes: number[]) => btoa(String.fromCharCode(...bytes));
const pad = (head: number[], size = 64) => [...head, ...Array.from({ length: Math.max(0, size - head.length) }, (_, i) => i % 251)];

export const JPEG = toBase64(pad([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]));
export const PNG = toBase64(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
export const WEBP = toBase64(pad([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38]));

export const DESCRIPTION =
  'We are hiring a Data Analyst to join our Bengaluru team.\n\nResponsibilities:\n- Build dashboards in Power BI\n- Write SQL queries\n\nMust have: SQL, Excel. Good to have: Python.';

export function extracted(overrides: Partial<ExtractedJob> = {}): ExtractedJob {
  return {
    isJobPosting: true,
    title: 'Data Analyst',
    companyName: 'Acme Analytics',
    location: 'Bengaluru, Karnataka',
    workMode: 'hybrid',
    employmentType: 'full_time',
    requiredSkills: ['SQL', 'MS Excel', 'sql'],
    preferredSkills: ['Python', 'Excel'],
    experienceMin: 0,
    experienceMax: 2,
    education: 'Any graduate',
    salaryMin: 500000,
    salaryMax: 800000,
    salaryCurrency: 'inr',
    salaryPeriod: 'year',
    descriptionText: DESCRIPTION,
    applyUrl: 'https://acme.example.com/careers/123',
    deadline: null,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Fake Claude (in place of the bridge)
// ---------------------------------------------------------------------------

export type FakeClaude = { calls: Record<string, unknown>[] };

/**
 * Installs a fake Claude that answers `reply` (or throws it if it's an Error, e.g. a BridgeFailure).
 * stopReason 'max_tokens' or 'refusal' fails the call as the bridge reports them.
 */
export function installFakeClaude(
  reply: ExtractedJob | Error | ((params: Record<string, unknown>) => ExtractedJob),
  stopReason = 'end_turn',
): FakeClaude {
  const fake: FakeClaude = { calls: [] };
  setClaudeTransportForTests({
    json: (req) => {
      fake.calls.push(req);
      if (reply instanceof Error) return Promise.reject(reply);
      if (stopReason === 'max_tokens') return Promise.reject(new BridgeFailure('truncated'));
      if (stopReason === 'refusal') return Promise.reject(new BridgeFailure('refusal'));
      const output = typeof reply === 'function' ? reply(req) : reply;
      return Promise.resolve({
        output,
        servedModel: req.model,
        usage: { inputTokens: 1200, outputTokens: 300, cacheReadTokens: 0, cacheWriteTokens: 0 },
        costUsd: 0,
        stopReason,
      });
    },
    stream: () => Promise.reject(new Error('not used')),
  });
  return fake;
}

// ---------------------------------------------------------------------------
// In-memory store
// ---------------------------------------------------------------------------

type StoredJob = JobSummary & { fingerprint: string | null; source: string; submitted_by: string | null };
type UserJob = { user_id: string; job_id: string; fit_score: number | null; fit_breakdown: JobFitResult | null; tracker_status: string; fit_unlocked_at?: string | null };

export class FakeStore implements Store {
  jobs: StoredJob[] = [];
  userJobs: UserJob[] = [];
  resumes: (ResumeFitRow & { user_id: string; is_primary: boolean; updated_at: string; target_job_id?: string | null })[] = [];
  skills: Record<string, string[]> = {};
  /** Sprint progress by user: badge skills and practised ones (see listSkillProgress). */
  progress: Record<string, { verified: string[]; practised: string[] }> = {};
  onboarding: Record<string, OnboardingFitRow> = {};
  quotaLeft = 3;
  /** Jobs that are no longer live (employer jobs a check can't put on a list). */
  closedJobs = new Set<string>();
  consumed = 0;
  refunded = 0;
  inserts = 0;
  /** Simulates another request inserting the same fingerprint between our lookup and insert. */
  raceOnInsert = false;
  failUpsert = false;
  /** Writes of scores: one per request, however many jobs. */
  saves = 0;
  private seq = 0;

  private summary(j: StoredJob): JobSummary {
    const { fingerprint: _f, source: _s, submitted_by: _b, ...rest } = j;
    return { ...rest };
  }

  addJob(fields: Partial<StoredJob> & { fingerprint: string | null }): StoredJob {
    const job: StoredJob = {
      id: `00000000-0000-4000-8000-${String(++this.seq).padStart(12, '0')}`,
      title: 'Existing job',
      company_name: null,
      location: null,
      work_mode: 'unknown',
      employment_type: 'unknown',
      required_skills: [],
      preferred_skills: [],
      experience_min: null,
      experience_max: null,
      education: null,
      salary_min: null,
      salary_max: null,
      salary_currency: null,
      salary_period: null,
      description_text: null,
      apply_url: null,
      deadline: null,
      created_at: '2026-12-01T00:00:00Z',
      source: 'user_screenshot',
      submitted_by: OTHER_USER,
      ...fields,
    };
    this.jobs.push(job);
    return job;
  }

  findOwnJob(userId: string, fp: string) {
    const j = this.jobs.find((x) => x.fingerprint === fp && x.submitted_by === userId && x.source !== 'employer_posted');
    return Promise.resolve(j ? this.summary(j) : null);
  }

  async listOwnJobs(userId: string) {
    const own = [];
    for (const j of [...this.jobs].reverse()) {
      if (j.submitted_by === userId && j.source !== 'employer_posted' && !(await isSharedRow(j, j.fingerprint))) own.push(this.summary(j));
    }
    return own;
  }

  findLinkedJobByFingerprint(userId: string, fp: string) {
    const j = this.jobs.find(
      (x) => x.fingerprint === fp && x.source !== 'employer_posted' && this.userJobs.some((u) => u.user_id === userId && u.job_id === x.id),
    );
    return Promise.resolve(j ? this.summary(j) : null);
  }

  refreshOwnJob(userId: string, jobId: string, job: NormalizedJob) {
    const j = this.jobs.find((x) => x.id === jobId && x.submitted_by === userId);
    if (!j) return Promise.reject(new Error('not their job'));
    Object.assign(j, job);
    return Promise.resolve(this.summary(j));
  }

  insertJob(row: JobInsert) {
    this.inserts++;
    if (this.raceOnInsert && row.fingerprint) {
      this.raceOnInsert = false;
      this.addJob({ ...row, title: 'Winner of the race', fingerprint: row.fingerprint });
    }
    if (row.fingerprint && this.jobs.some((x) => x.fingerprint === row.fingerprint && x.source !== 'employer_posted')) {
      return Promise.resolve({ kind: 'conflict' as const });
    }
    const job = this.addJob({ ...row, created_at: '2026-12-18T10:00:00Z' });
    return Promise.resolve({ kind: 'inserted' as const, job: this.summary(job) });
  }

  async findLinkedJob(userId: string, jobId: string) {
    return (await this.findLinkedJobs(userId, [jobId]))[0] ?? null;
  }

  findLinkedJobs(userId: string, jobIds: string[]) {
    const linked = this.userJobs.filter((u) => u.user_id === userId && jobIds.includes(u.job_id)).map((u) => u.job_id);
    return Promise.resolve(this.jobs.filter((j) => linked.includes(j.id)).map((j) => this.summary(j)));
  }

  saveFits(userId: string, fits: { jobId: string; fit: JobFitResult | null }[], opts?: { unlock?: boolean }) {
    this.saves++;
    if (this.failUpsert) return Promise.reject(new Error('db down'));
    for (const { jobId, fit } of fits) {
      const existing = this.userJobs.find((u) => u.user_id === userId && u.job_id === jobId);
      const fit_score = fit ? Math.round(fit.score) : null;
      const unlocked = opts?.unlock ? { fit_unlocked_at: '2026-12-18T00:00:00Z' } : {};
      if (existing) Object.assign(existing, { fit_score, fit_breakdown: fit, ...unlocked });
      else this.userJobs.push({ user_id: userId, job_id: jobId, fit_score, fit_breakdown: fit, tracker_status: 'saved', ...unlocked });
    }
    return Promise.resolve();
  }

  /** The same rules as public.unlock_job_fit. */
  async unlockFit(userId: string, jobId: string, linkOpen: boolean): Promise<FitUnlock> {
    const link = this.userJobs.find((u) => u.user_id === userId && u.job_id === jobId);
    if (link?.fit_unlocked_at) return 'already';
    if (!link) {
      const job = this.jobs.find((j) => j.id === jobId);
      if (!linkOpen || !job || job.source !== 'employer_posted' || this.closedJobs.has(jobId)) return 'not_found';
    }
    if (!(await this.consume(userId, 'job_screenshot'))) return 'quota';
    if (link) link.fit_unlocked_at = '2026-12-18T00:00:00Z';
    else this.userJobs.push({ user_id: userId, job_id: jobId, fit_score: null, fit_breakdown: null, tracker_status: 'saved', fit_unlocked_at: '2026-12-18T00:00:00Z' });
    return 'unlocked';
  }

  unlockedJobIds(userId: string, jobIds: string[]) {
    return Promise.resolve(new Set(this.userJobs.filter((u) => u.user_id === userId && jobIds.includes(u.job_id) && u.fit_unlocked_at).map((u) => u.job_id)));
  }

  findResume(userId: string, resumeId?: string) {
    const mine = this.resumes.filter((r) => r.user_id === userId);
    const pick = resumeId
      ? mine.find((r) => r.id === resumeId)
      : [...mine].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || b.updated_at.localeCompare(a.updated_at))[0];
    return Promise.resolve(pick ? { id: pick.id, content: pick.content } : null);
  }

  listTailoredResumes(userId: string, jobIds: string[]) {
    return Promise.resolve(
      this.resumes
        .filter((r) => r.user_id === userId && r.target_job_id && jobIds.includes(r.target_job_id))
        .sort((a, b) => a.updated_at.localeCompare(b.updated_at))
        .map((r) => ({ id: r.id, content: r.content, jobId: r.target_job_id! })),
    );
  }

  listSkillNames(userId: string) {
    return Promise.resolve(this.skills[userId] ?? []);
  }

  listSkillProgress(userId: string) {
    return Promise.resolve(this.progress[userId] ?? { verified: [], practised: [] });
  }

  /** Newest link first, as user_jobs.created_at orders them (links here are added in order). */
  listOpenFitJobs(userId: string, limit: number) {
    const open = ['saved', 'applied', 'assessment', 'interview'];
    const ids = this.userJobs
      .filter((u) => u.user_id === userId && u.fit_unlocked_at && open.includes(u.tracker_status))
      .map((u) => u.job_id)
      .reverse()
      .slice(0, limit);
    return Promise.resolve(ids.flatMap((id) => this.jobs.filter((j) => j.id === id).map((j) => this.summary(j))));
  }

  findOnboarding(userId: string) {
    return Promise.resolve(this.onboarding[userId] ?? null);
  }

  consume(_userId: string, _feature: AiFeature) {
    if (this.quotaLeft <= 0) return Promise.resolve(false);
    this.quotaLeft--;
    this.consumed++;
    return Promise.resolve(true);
  }

  refund(_userId: string, _feature: AiFeature) {
    this.quotaLeft++;
    this.refunded++;
    return Promise.resolve();
  }
}

export const authenticate = (req: Request) => {
  if (req.headers.get('Authorization') !== `Bearer ${TOKEN}`) return Promise.reject(new HttpError(401, 'unauthorized'));
  return Promise.resolve(USER);
};

export function post(body: unknown, init: { token?: string | null; method?: string } = {}): Request {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (init.token !== null) headers.set('Authorization', `Bearer ${init.token ?? TOKEN}`);
  return new Request('http://localhost/job', {
    method: init.method ?? 'POST',
    headers,
    body: init.method === 'GET' || init.method === 'OPTIONS' ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
}

/** Captures console output during `fn`, so tests can assert what was (not) logged. */
export async function captureConsole<T>(fn: () => Promise<T>): Promise<{ result: T; output: string }> {
  const lines: string[] = [];
  const orig = { log: console.log, error: console.error, warn: console.warn };
  const sink = (...args: unknown[]) => lines.push(args.map(String).join(' '));
  console.log = sink;
  console.error = sink;
  console.warn = sink;
  try {
    const result = await fn();
    return { result, output: lines.join('\n') };
  } finally {
    Object.assign(console, orig);
  }
}

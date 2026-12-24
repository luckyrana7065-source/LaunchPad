// POST { jobId, resumeId? } → { fit: JobFitResult | null }
// POST { jobId, jobIds }    → { fit, fits: { jobId, fit }[] }
//
// Recomputes Job Fit for jobs the caller is already linked to, e.g. after they improve their résumé
// or the formula changes. No AI call and no quota.
import { JobRescoreRequestSchema, type JobRescoreResponse } from '../_shared/contracts/job.ts';
import { errorResponse, HttpError, json, preflight, readJsonBody } from '../_shared/http.ts';
import { loadCandidate, loadCandidates, scoreAndLink } from '../job-from-screenshot/candidate.ts';
import { groundJob } from '../job-from-screenshot/ground.ts';
import type { LogEntry } from '../job-from-screenshot/handler.ts';
import type { CandidateStore, JobStore } from '../job-from-screenshot/store.ts';

export { JobRescoreRequestSchema, type JobRescoreRequest, type JobRescoreResponse } from '../_shared/contracts/job.ts';

const MAX_BODY_BYTES = 4 * 1024;

export type RescoreDeps = {
  authenticate: (req: Request) => Promise<string>;
  store: JobStore & CandidateStore;
  now?: () => Date;
  log?: (entry: LogEntry) => void;
};

export function createRescoreHandler(deps: RescoreDeps): (req: Request) => Promise<Response> {
  const now = deps.now ?? (() => new Date());
  const log = deps.log ?? ((entry: LogEntry) => console.log(JSON.stringify(entry)));

  return async (req) => {
    const pre = preflight(req);
    if (pre) return pre;
    if (req.method !== 'POST') return json({ error: 'bad_request' }, 405);

    const entry: LogEntry = { fn: 'job-rescore', status: 0 };
    let response: Response;
    try {
      const userId = await deps.authenticate(req);
      const parsed = JobRescoreRequestSchema.safeParse(await readJsonBody(req, MAX_BODY_BYTES));
      if (!parsed.success) throw new HttpError(400, 'bad_request');
      const { jobId, jobIds, resumeId } = parsed.data;
      const ids = jobIds ? [...new Set([jobId, ...jobIds])] : [jobId];

      const [jobs, candidateFor] = await Promise.all([
        deps.store.findLinkedJobs(userId, ids),
        resumeId ? loadCandidate(deps.store, userId, resumeId, now()).then((c) => () => c) : loadCandidates(deps.store, userId, ids, now()),
      ]);
      if (!jobIds && !jobs.length) throw new HttpError(404, 'bad_request');

      const fits = await scoreAndLink(deps.store, userId, jobs.map(groundJob), candidateFor);
      const fit = fits.find((f) => f.jobId === jobId)?.fit ?? null;
      entry.jobs = jobs.length;
      if (!jobIds) entry.fit = fit ? fit.score : null;
      const result: JobRescoreResponse = { fit, ...(jobIds ? { fits } : {}) };
      response = json(result);
    } catch (err) {
      response = errorResponse(err);
      if (err instanceof HttpError) entry.error = err.code;
    }
    entry.status = response.status;
    log(entry);
    return response;
  };
}

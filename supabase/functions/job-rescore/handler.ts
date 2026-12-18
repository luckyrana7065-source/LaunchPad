// POST { jobId, resumeId? } → { fit: JobFitResult | null }
//
// Recomputes Job Fit for a job the caller is already linked to, e.g. after
// they improve their résumé. No AI call and no quota.
import { z } from 'zod';
import type { JobFitResult } from '../_shared/contracts/job.ts';
import { errorResponse, HttpError, json, preflight, readJsonBody } from '../_shared/http.ts';
import { loadCandidate, scoreAndLink } from '../job-from-screenshot/candidate.ts';
import type { LogEntry } from '../job-from-screenshot/handler.ts';
import type { CandidateStore, JobStore } from '../job-from-screenshot/store.ts';

export const JobRescoreRequestSchema = z.object({
  jobId: z.string().uuid(),
  resumeId: z.string().uuid().optional(),
});
export type JobRescoreRequest = z.infer<typeof JobRescoreRequestSchema>;
export type JobRescoreResponse = { fit: JobFitResult | null };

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
      const { jobId, resumeId } = parsed.data;

      const [job, candidate] = await Promise.all([
        deps.store.findLinkedJob(userId, jobId),
        loadCandidate(deps.store, userId, resumeId, now()),
      ]);
      if (!job) throw new HttpError(404, 'bad_request');

      const fit = await scoreAndLink(deps.store, userId, job, candidate);
      entry.fit = fit ? fit.score : null;
      const result: JobRescoreResponse = { fit };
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

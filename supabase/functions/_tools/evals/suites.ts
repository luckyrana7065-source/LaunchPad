// Every AI feature's test set, by feature. The runner (main.ts) uses all of a set; the weekly prompt
// improver only its core cases.
import type { AiFeature } from '../../_shared/contracts/ai-api.ts';
import type { Suite } from '../../_shared/evals/suite.ts';
import { INTERVIEW_SUITES } from '../../interview-ai/evals/suites.ts';
import { JOB_SUITES } from '../../job-from-screenshot/evals/suites.ts';
import { RESUME_SUITES } from '../../resume-ai/evals/suites.ts';
import { SPRINT_SUITES } from '../../sprint-ai/evals/suites.ts';

export const ALL_SUITES: readonly Suite[] = [...RESUME_SUITES, ...JOB_SUITES, ...INTERVIEW_SUITES, ...SPRINT_SUITES];

export const SUITES = Object.fromEntries(ALL_SUITES.map((s) => [s.feature, s])) as Record<AiFeature, Suite>;

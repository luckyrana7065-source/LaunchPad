// job-from-screenshot's test set: the same model call the Edge Function makes, without quota, sign-in,
// the database or Job Fit. The seven screenshots are also asked as "<id>-text", with the same posting
// pasted: both readings must meet the same expectations.
import { claudeJson } from '../../_shared/claude.ts';
import { type ExtractedJob, ExtractedJobSchema } from '../../_shared/contracts/job.ts';
import type { Suite, SuiteCase } from '../../_shared/evals/suite.ts';
import { EXTRACTION_CALL, extractionContent, extractionTextContent } from '../handler.ts';
import { EXTRACTION_SYSTEM_PROMPT, EXTRACTION_TEXT_SYSTEM_PROMPT } from '../prompts.ts';
import { EVAL_TODAY, type PastedCase, SCREENSHOT_EVAL_CASES, type ScreenshotCase } from './cases.ts';
import { PASTED_CASES } from './cases/pasted.ts';
import { checkScreenshot } from './checks.ts';
import { loadImage, postingText } from './screenshots.ts';

const range = (min: number | null, max: number | null) => (min === null && max === null ? '–' : `${min ?? '?'} to ${max ?? '?'}`);

function show(answer: unknown): string {
  const j = answer as ExtractedJob;
  if (!j.isJobPosting) return 'Not a job posting.';
  return [
    `Title: ${j.title}`,
    `Company: ${j.companyName ?? '–'}`,
    `Location: ${j.location ?? '–'} (${j.workMode}), ${j.employmentType}`,
    `Years: ${range(j.experienceMin, j.experienceMax)}`,
    `Pay: ${range(j.salaryMin, j.salaryMax)}${j.salaryCurrency ? ` ${j.salaryCurrency} a ${j.salaryPeriod}` : ''}`,
    `Education: ${j.education ?? '–'}`,
    `Required: ${j.requiredSkills.join(', ') || '–'}`,
    `Preferred: ${j.preferredSkills.join(', ') || '–'}`,
    `Apply: ${j.applyUrl ?? '–'}, by ${j.deadline ?? '–'}`,
    `Description:\n${j.descriptionText}`,
  ].join('\n');
}

/** The words behind each screenshot case, read once: the checks compare the answer with them. */
const PAGES = new Map(await Promise.all(SCREENSHOT_EVAL_CASES.map(async (c) => [c.id, await postingText(c)] as const)));

const askText = (text: string, system = EXTRACTION_TEXT_SYSTEM_PROMPT) =>
  claudeJson({ system, content: extractionTextContent(text, EVAL_TODAY), schema: ExtractedJobSchema, ...EXTRACTION_CALL });

const fromImages = (c: ScreenshotCase): SuiteCase => ({
  id: c.id,
  description: c.description,
  core: true,
  good: c.good,
  ask: async (system) =>
    claudeJson({ system: system ?? EXTRACTION_SYSTEM_PROMPT, content: extractionContent(await Promise.all(c.images.map(loadImage)), EVAL_TODAY), schema: ExtractedJobSchema, ...EXTRACTION_CALL }),
  check: (out) => checkScreenshot(c, out as ExtractedJob, { source: PAGES.get(c.id) }),
  show,
  attached: () => Promise.resolve(PAGES.get(c.id)!),
});

/** Not core: the text cases use another prompt than the one the weekly improver works on. */
const asText = (c: ScreenshotCase): SuiteCase => ({
  id: `${c.id}-text`,
  description: `${c.description} Pasted as text.`,
  core: false,
  good: c.good,
  ask: (system) => askText(PAGES.get(c.id)!, system),
  check: (out) => checkScreenshot(c, out as ExtractedJob, { source: PAGES.get(c.id) }),
  show,
});

const pasted = (c: PastedCase): SuiteCase => ({
  id: c.id,
  description: c.description,
  core: false,
  good: c.good,
  ask: (system) => askText(c.text, system),
  check: (out) => checkScreenshot(c, out as ExtractedJob, { source: c.text, posting: c.posting }),
  show,
});

export const JOB_SUITES: Suite[] = [
  {
    feature: 'job_screenshot',
    title: 'Reading a job post',
    goal: 'Every fact of the posting is in the right field and nothing else is: no guessed pay, years or skills, and nothing from the app or chat around it. After that: skills under the short names people use, and a description that keeps the wording of the posting.',
    cases: [...SCREENSHOT_EVAL_CASES.map(fromImages), ...SCREENSHOT_EVAL_CASES.map(asText), ...PASTED_CASES.map(pasted)],
  },
];

// Runs the job_screenshot eval cases against the real model. It spends real API credit (about
// $0.15 for all six cases on Opus, well under a cent on Haiku), so it never runs in CI.
//
//   cd supabase/functions
//   CLAUDE_BRIDGE_URL=http://127.0.0.1:8787 CLAUDE_BRIDGE_SECRET=... deno run --allow-env --allow-net --allow-read job-from-screenshot/evals/run-evals.ts [--only <id>] [--model <id>] [--verbose]
//
// It makes the same model call the Edge Function makes (no quota, auth, database or Job Fit).
// runScreenshotEvalCase is also used by the weekly prompt improver (_tools/prompt-improver).
import { claudeJson } from '../../_shared/claude.ts';
import { ExtractedJobSchema } from '../../_shared/contracts/job.ts';
import { type EvalRun, runCli } from '../../_shared/eval-cli.ts';
import type { CheckResult } from '../../resume-ai/evals/checks.ts';
import { EXTRACTION_CALL, extractionContent, extractionTextContent } from '../handler.ts';
import type { ImageMediaType, UploadedImage } from '../images.ts';
import { EXTRACTION_SYSTEM_PROMPT, EXTRACTION_TEXT_SYSTEM_PROMPT } from '../prompts.ts';
import { EVAL_TODAY, SCREENSHOT_EVAL_CASES, type ScreenshotCase } from './cases.ts';
import { checkScreenshot } from './checks.ts';

const MEDIA: Record<string, ImageMediaType> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

export function screenshotUrl(file: string): URL {
  return new URL(`./screenshots/${file}`, import.meta.url);
}

export async function loadImage(file: string): Promise<UploadedImage> {
  const mediaType = MEDIA[file.split('.').pop()!.toLowerCase()];
  if (!mediaType) throw new Error(`unknown image type: ${file}`);
  const bytes = await Deno.readFile(screenshotUrl(file));
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { mediaType, base64: btoa(bin) };
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', middot: '·', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', bull: '•' };

/** The case's posting as someone would copy it: the text of the page its screenshots were made from. */
export async function postingText(c: ScreenshotCase): Promise<string> {
  const page = c.images[0].replace(/(-1)?\.\w+$/, '');
  const html = await Deno.readTextFile(screenshotUrl(`src/${page}.html`));
  return html
    .replace(/<head>.*?<\/head>|<style.*?<\/style>/gs, '')
    .replace(/<li[^>]*>/g, '\n- ')
    .replace(/<\/?(div|p|h\d|ul|ol|br|tr)\b[^>]*>/g, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&(\w+);/g, (m, name: string) => ENTITIES[name] ?? m)
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/** Runs one case with its posting pasted as text: it must pass the same checks as its screenshots. */
export async function runTextEvalCase(c: ScreenshotCase): Promise<EvalRun> {
  return await runCase(c, async () => ({ system: EXTRACTION_TEXT_SYSTEM_PROMPT, content: extractionTextContent(await postingText(c), EVAL_TODAY) }));
}

/** Runs one case. `system` swaps in a different system prompt. */
export async function runScreenshotEvalCase(c: ScreenshotCase, system?: string): Promise<EvalRun> {
  return await runCase(c, async () => ({ system: system ?? EXTRACTION_SYSTEM_PROMPT, content: extractionContent(await Promise.all(c.images.map(loadImage)), EVAL_TODAY) }));
}

async function runCase(c: ScreenshotCase, call: () => Promise<Pick<Parameters<typeof claudeJson>[0], 'system' | 'content'>>): Promise<EvalRun> {
  const started = Date.now();
  let results: CheckResult[];
  let output: unknown;
  try {
    const out = await claudeJson({
      ...(await call()),
      schema: ExtractedJobSchema,
      ...EXTRACTION_CALL,
    });
    output = out;
    results = checkScreenshot(c, out);
  } catch (err) {
    results = [{ name: 'call succeeded', pass: false, detail: err instanceof Error ? err.message : String(err) }];
  }
  return { results, output, ok: results.every((r) => r.pass), ms: Date.now() - started };
}

/** Every case twice: from its screenshots, and as "<id>-text" from the same posting pasted. */
const TEXT = '-text';
if (import.meta.main) {
  const pasted = SCREENSHOT_EVAL_CASES.map((c) => ({ ...c, id: c.id + TEXT, description: `${c.description} (pasted as text)` }));
  await runCli([...SCREENSHOT_EVAL_CASES, ...pasted], (c) => (c.id.endsWith(TEXT) ? runTextEvalCase(c) : runScreenshotEvalCase(c)), (c) => c.feature);
}

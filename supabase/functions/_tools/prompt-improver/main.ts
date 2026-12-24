// The weekly prompt improver (docs/ai-feedback-loop.md, section 5). Run from supabase/functions:
//
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... CLAUDE_BRIDGE_URL=... CLAUDE_BRIDGE_SECRET=... \
//     deno run --allow-env --allow-net --allow-read --allow-write _tools/prompt-improver/main.ts [--dry-run] [--report <path>]
//
// Purges expired shared examples, picks the weakest feature, drafts a new prompt, checks it, runs the
// evals on the old and new prompt, and only if the new one is no worse writes it into the source file
// and the pull request body to --report. --dry-run does everything except the purge and the write
// to the source file. Exit code 0 when done or when there is nothing to do, 1 on error.
// Its AI calls (one draft plus two eval runs) go through the Claude bridge on the owner's Claude
// subscription (docs/claude-bridge.md), so it never runs in CI.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { AI_FEATURES, type AiFeature } from '../../_shared/contracts/ai-api.ts';
import { promptVersion } from '../../_shared/contracts/ai-feedback.ts';
import { bridgeConfig } from '../../_shared/claude-bridge.ts';
import { applyPrompt } from './apply.ts';
import { shortError, supabaseUrlProblem } from './env.ts';
import { unifiedDiff } from './diff.ts';
import { draftPrompt, MAX_EXAMPLES } from './draft.ts';
import { evaluate } from './evaluate.ts';
import { featuresWithoutEvals, PROMPTS } from './registry.ts';
import { summaryStreamSystem } from '../../resume-ai/prompts.ts';
import { assertReportSafe, buildReport } from './report.ts';
import { prepareExample, type SharedExample } from './scrub.ts';
import { describeScore, type ReasonRow, scoreFeatures, selectFeature, type WeeklyRow, windowStart } from './select.ts';
import { extractTemplate, placeholderValues, renderTemplate } from './template.ts';
import { validateDraft } from './validate.ts';

const FUNCTIONS_DIR = new URL('../../', import.meta.url);

type Args = { dryRun: boolean; report?: string };

export function parseArgs(argv: string[]): Args {
  const args: Args = { dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--dry-run') args.dryRun = true;
    else if (argv[i] === '--report' && argv[i + 1]) args.report = argv[++i];
    else throw new Error(`Unknown argument: ${argv[i]}. Usage: main.ts [--dry-run] [--report <path>]`);
  }
  return args;
}

function requireEnv(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`Set ${name}`);
  return v;
}

async function fetchRows<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>, what: string): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(`Reading ${what} failed: ${shortError(error.message)}`);
  return (data ?? []) as T[];
}

async function fetchExamples(admin: SupabaseClient, feature: AiFeature): Promise<SharedExample[]> {
  const rows = await fetchRows<{ example: { input?: unknown; output?: unknown } }>(
    admin
      .from('ai_feedback_examples')
      .select('example, ai_feedback!inner(feature)')
      .eq('ai_feedback.feature', feature)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(MAX_EXAMPLES),
    'shared examples',
  );
  return rows.map((r) => prepareExample(r.example ?? {}));
}

/** Tells the GitHub workflow what happened (no-op outside Actions). */
async function setOutput(values: Record<string, string>) {
  const path = Deno.env.get('GITHUB_OUTPUT');
  if (!path) return;
  await Deno.writeTextFile(path, Object.entries(values).map(([k, v]) => `${k}=${v}\n`).join(''), { append: true });
}

/**
 * The database tidies itself every hour (run_upkeep, started by pg_cron). This weekly run is the
 * spare, for a project where pg_cron isn't switched on. Never a reason to stop.
 */
async function upkeep(admin: SupabaseClient): Promise<void> {
  const { error } = await admin.rpc('run_upkeep');
  if (error && error.code !== 'PGRST202') console.warn(`Tidying the database failed: ${shortError(error.message)}`);
}

async function run(args: Args): Promise<void> {
  const urlProblem = supabaseUrlProblem(requireEnv('SUPABASE_URL'));
  if (urlProblem) throw new Error(urlProblem);
  const admin = createClient(requireEnv('SUPABASE_URL').trim(), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  if (!bridgeConfig()) throw new Error('Set CLAUDE_BRIDGE_URL and CLAUDE_BRIDGE_SECRET: AI calls go through the Claude bridge (docs/claude-bridge.md).');
  console.log('AI calls go through the Claude bridge (Claude subscription).');

  if (args.dryRun) {
    console.log('Dry run: not purging examples and not changing any file.');
  } else {
    const { data, error } = await admin.rpc('purge_expired_feedback_examples');
    if (error) throw new Error(`Purging expired examples failed: ${shortError(error.message)}`);
    console.log(`Purged ${data ?? 0} expired shared example(s).`);
    await upkeep(admin);
  }

  const since = windowStart(new Date());
  const currentVersions = Object.fromEntries(AI_FEATURES.map((f) => [f, promptVersion(PROMPTS[f].live)])) as Record<AiFeature, string>;
  // The streamed summary sends the same rules with a plain-text output section: count its ratings too.
  const alsoVersions: Partial<Record<AiFeature, string[]>> = { resume_summary: [promptVersion(summaryStreamSystem(PROMPTS.resume_summary.live))] };
  const weekly = await fetchRows<WeeklyRow>(admin.from('ai_quality_weekly').select('*').gte('week', since), 'ai_quality_weekly');
  const allVersions = [...Object.values(currentVersions), ...Object.values(alsoVersions).flat()];
  const reasons = await fetchRows<ReasonRow>(
    admin.from('ai_feedback_reasons').select('feature, prompt_version, reason, times').in('prompt_version', allVersions),
    'ai_feedback_reasons',
  );
  const input = { weekly, reasons, currentVersions, alsoVersions, since, skip: featuresWithoutEvals() };
  console.log(`Numbers since ${since}:`);
  for (const s of scoreFeatures(input)) console.log(`  ${describeScore(s)}`);

  const pick = selectFeature(input);
  if (!pick) {
    console.log('Nothing to improve this week: no feature with enough ratings scores below the bar.');
    return;
  }
  const entry = PROMPTS[pick.feature];
  if (!entry.evals) throw new Error(`${pick.feature} has no evals`); // select.ts already skips these
  console.log(`Improving ${pick.feature} (${entry.constName}), score ${Math.round(pick.score * 100)}%.`);

  const fileUrl = new URL(entry.file, FUNCTIONS_DIR);
  const template = extractTemplate(await Deno.readTextFile(fileUrl), entry.constName);
  const values = placeholderValues(template, entry.live);

  const examples = await fetchExamples(admin, pick.feature);
  const draft = await draftPrompt({
    feature: pick.feature,
    template,
    placeholderValues: values,
    topReasons: pick.topReasons,
    thumbsUpRate: pick.thumbsUpRate,
    acceptRate: pick.acceptRate,
    examples,
  });
  const problems = validateDraft(template, draft, examples);
  if (problems.length) {
    console.log(`Draft rejected, no change: ${problems.join('; ')}`);
    return;
  }

  const candidate = renderTemplate(draft.prompt, values);
  const comparison = await evaluate(entry.live, candidate, entry.evals.runner);
  console.log(`Evals: current ${comparison.baselinePasses}/${comparison.baseline.length}, draft ${comparison.candidatePasses}/${comparison.candidate.length}.`);
  if (!comparison.acceptable) {
    console.log(`Draft not accepted, no change: ${comparison.reasons.join('; ')}`);
    return;
  }

  const oldVersion = promptVersion(entry.live);
  const newVersion = promptVersion(candidate);
  const report = buildReport({
    selection: pick,
    file: entry.file,
    constName: entry.constName,
    oldVersion,
    newVersion,
    changeSummary: draft.changeSummary,
    comparison,
    diff: unifiedDiff(template, draft.prompt, { from: `${entry.constName} (${oldVersion})`, to: `${entry.constName} (${newVersion})` }),
  });
  assertReportSafe(report, examples, template);
  if (args.report) await Deno.writeTextFile(args.report, report);
  if (!args.dryRun) await applyPrompt(fileUrl, template, draft.prompt);
  await setOutput({ feature: pick.feature, changed: String(!args.dryRun) });

  console.log(
    `${args.dryRun ? 'Dry run: would update' : 'Updated'} ${pick.feature} prompt ${oldVersion} -> ${newVersion}; evals ${comparison.baselinePasses} -> ${comparison.candidatePasses}/${comparison.candidate.length}${args.report ? `; report at ${args.report}` : ''}.`,
  );
}

if (import.meta.main) {
  try {
    await run(parseArgs(Deno.args));
    Deno.exit(0);
  } catch (err) {
    console.error(`Prompt improver failed: ${err instanceof Error ? err.message : String(err)}`);
    Deno.exit(1);
  }
}

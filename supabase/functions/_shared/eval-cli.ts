// The command line shared by the eval runners: refuses to start without an API key (evals call the
// real model and cost money), runs every case or one (--only <id>), prints each check, and exits 1
// when any case fails.
export type EvalRun = { results: { name: string; pass: boolean; detail?: string }[]; output: unknown; ok: boolean; ms: number };

export async function runCli<C extends { id: string; description: string }>(cases: C[], run: (c: C) => Promise<EvalRun>, label: (c: C) => string) {
  if (!Deno.env.get('ANTHROPIC_API_KEY')) {
    console.error('Refusing to run: set ANTHROPIC_API_KEY (this calls the real API and costs money).');
    Deno.exit(2);
  }
  const args = [...Deno.args];
  const verbose = args.includes('--verbose');
  const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : undefined;
  const picked = cases.filter((c) => !only || c.id === only);
  if (!picked.length) {
    console.error(`No eval case with id "${only}". Ids: ${cases.map((c) => c.id).join(', ')}`);
    Deno.exit(2);
  }
  let failed = 0;
  for (const c of picked) {
    const { results, output, ok, ms } = await run(c);
    if (!ok) failed++;
    console.log(`\n${ok ? 'PASS' : 'FAIL'}  ${c.id}  (${label(c)}, ${(ms / 1000).toFixed(1)}s)`);
    console.log(`      ${c.description}`);
    for (const r of results) console.log(`      ${r.pass ? 'ok  ' : 'FAIL'} ${r.name}${r.detail ? `: ${r.detail}` : ''}`);
    if (verbose || !ok) console.log(JSON.stringify(output, null, 2));
  }
  console.log(`\n${picked.length - failed}/${picked.length} cases passed`);
  Deno.exit(failed ? 1 : 0);
}

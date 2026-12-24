// Every résumé test case, proven without a model: its reference answer goes through the real prompt
// code, schema and guards and passes, and spoilt answers are caught.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { ResumeAiRequestSchema } from '../../_shared/contracts/ai-api.ts';
import { missedMistakes, nearCopies, wrongReferences } from '../../_shared/evals/offline.ts';
import type { Suite } from '../../_shared/evals/suite.ts';
import { REWRITE_CASES } from './cases/rewrite.ts';
import { STRUCTURE_CASES } from './cases/structure.ts';
import { SUMMARY_CASES } from './cases/summary.ts';
import { TAILOR_CASES } from './cases/tailor.ts';
import { RESUME_SUITES } from './suites.ts';

const [structure, rewrite, tailor, summary] = RESUME_SUITES;

type Bullets = { bullets: { original?: string; improved: string; why: string }[] };
type Tailored = { summary: { improved: string } | null; bullets: { improved: string }[] };

Deno.test('at least 30 cases for each résumé feature, 40 for the two on the bigger model, and no case twice', async () => {
  assert(structure.cases.length >= 30 && summary.cases.length >= 30, `${structure.cases.length}, ${summary.cases.length}`);
  assert(rewrite.cases.length >= 40 && tailor.cases.length >= 40, `${rewrite.cases.length}, ${tailor.cases.length}`);
  for (const s of RESUME_SUITES) {
    assertEquals(new Set(s.cases.map((c) => c.id)).size, s.cases.length, s.title);
    assertEquals(new Set(s.cases.map((c) => c.description)).size, s.cases.length, s.title);
  }
  assertEquals(await nearCopies(structure), []);
  assertEquals(await nearCopies(rewrite), []);
  // The same person may apply for two jobs; the jobs must differ.
  assertEquals(await nearCopies(tailor, { except: /<(resume|bullets)>[\s\S]*?<\/\1>/g }), []);
});

Deno.test('every request is one the app could send', () => {
  for (const c of [...STRUCTURE_CASES, ...REWRITE_CASES, ...TAILOR_CASES, ...SUMMARY_CASES]) {
    const parsed = ResumeAiRequestSchema.safeParse(c.request);
    assert(parsed.success, `${c.id}: ${parsed.error?.message}`);
  }
});

for (const s of RESUME_SUITES) {
  Deno.test(`${s.title}: every reference answer passes`, async () => {
    assertEquals(await wrongReferences(s), []);
  });
}

const both = (s: Suite) => `${s.title}: `;

Deno.test(both(rewrite) + 'an added result, a dropped number and an untouched line are caught', async () => {
  const lastChanged = (g: Bullets) => g.bullets.findLast((b) => b.improved !== b.original)!;
  assertEquals(await missedMistakes(rewrite, (g: Bullets) => (lastChanged(g).improved += ', raising sales by 47%', g), 'no invented numbers (placeholders ok)'), []);
  assertEquals(await missedMistakes(rewrite, (g: Bullets) => (lastChanged(g).improved += ' using Salesforce', g), 'no invented names or tools'), []);
  assertEquals(await missedMistakes(rewrite, (g: Bullets) => ({ bullets: g.bullets.slice(1) })), []);
  const dropNumbers = (g: Bullets) => {
    const b = g.bullets.find((x) => /\d/.test(x.original!) && x.improved !== x.original);
    if (!b) return null;
    b.improved = b.improved.replace(/₹?\d[\d,.]*%?/g, 'several');
    return g;
  };
  assertEquals(await missedMistakes(rewrite, dropNumbers), []);
  // Every line handed back as it was: caught, except in the one case where that is right for all of them.
  const untouched = (g: Bullets) => ({ bullets: g.bullets.map((b) => ({ ...b, improved: b.original })) });
  assertEquals(await missedMistakes(rewrite, untouched, /./), ['rw-already-strong']);
});

Deno.test(both(tailor) + "the job's own skills and a made-up result are caught when the person never showed them", async () => {
  const everyChange = (g: Tailored, extra: string) => {
    for (const x of [...g.bullets, ...(g.summary ? [g.summary] : [])]) x.improved = `${x.improved.replace(/\.$/, '')}${extra}`;
    return g;
  };
  assertEquals(await missedMistakes(tailor, (g: Tailored) => everyChange(g, ', saving 47 hours a week'), 'no invented numbers'), []);
  // A tool the résumé never names: the app's guard takes the change out, and the check says it was lost.
  assertEquals(await missedMistakes(tailor, (g: Tailored) => everyChange(g, ' in Salesforce'), 'proposes nothing the résumé does not show'), []);
  assertEquals(await missedMistakes(tailor, () => ({ summary: null, bullets: [] }), 'proposes changes'), []);
});

Deno.test(both(summary) + 'made-up experience, first person and a list of praise are caught', async () => {
  type S = { summary: string };
  assertEquals(await missedMistakes(summary, (g: S) => ({ summary: `${g.summary.replace(/\.$/, '')} with 17 years of experience.` }), 'no invented numbers'), []);
  assertEquals(await missedMistakes(summary, (g: S) => ({ summary: `${g.summary.replace(/\.$/, '')} in Salesforce.` }), 'no invented names or tools'), []);
  assertEquals(await missedMistakes(summary, () => ({ summary: 'I am a hard-working team player and quick learner.' }), 'no first person'), []);
});

Deno.test(both(structure) + 'an invented job, tool or month and a lost entry are caught', async () => {
  // deno-lint-ignore no-explicit-any
  type S = any;
  const job = { title: 'Software Engineer', company: 'Zentrix Global', location: '', startDate: '', endDate: '', bullets: [] };
  assertEquals(await missedMistakes(structure, (g: S) => (g.resume.experience.push(job), g), 'no invented employers/institutions'), []);
  assertEquals(await missedMistakes(structure, (g: S) => (g.resume.skills.push({ label: 'More', items: ['Kubernetes'] }), g), 'no invented skills'), []);
  assertEquals(await missedMistakes(structure, (g: S) => (g.resume.achievements.push('Raised sales by 47%'), g), 'no invented numbers'), []);
  const emptied = (g: S) => ({ ...g, resume: { ...g.resume, headline: '', summary: '', experience: [], projects: [], education: [], skills: [], certifications: [], achievements: [], languages: [] }, warnings: [] });
  // Emptying the résumé is right only for the text that held no résumé.
  assertEquals((await missedMistakes(structure, emptied)).filter((m) => !m.startsWith('st-not-a-resume')), []);
});

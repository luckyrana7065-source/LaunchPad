import { assert, assertEquals } from 'jsr:@std/assert@1';
import { ResumeAiRequestSchema } from '../../_shared/contracts/ai-api.ts';
import { prepareResumeAi } from '../actions.ts';
import { hasPdfMagic } from '../pdf.ts';
import { SAMPLE_RESUME } from '../test-helpers.ts';
import { newNumbers, numbersIn } from '../../_shared/evals/faithful.ts';
import { checkRewrite, checkStructure, checkSummary, newOrganisations } from './checks.ts';
import { EVAL_CASES } from './fixtures/index.ts';
import { buildRequest } from './suites.ts';
import { REWRITE_CASES } from './cases/rewrite.ts';
import type { RewriteBulletsResponse } from '../../_shared/contracts/ai-api.ts';

const byId = (id: string) => EVAL_CASES.find((c) => c.id === id)!;

Deno.test('there are 8-16 eval cases with unique ids covering every action', () => {
  assert(EVAL_CASES.length >= 8 && EVAL_CASES.length <= 16);
  assertEquals(new Set(EVAL_CASES.map((c) => c.id)).size, EVAL_CASES.length);
  const actions = new Set(EVAL_CASES.map((c) => c.request.action));
  assertEquals(actions, new Set(['structure', 'rewrite_bullets', 'write_summary', 'tailor']));
});

Deno.test('every eval request is contract-valid and passes pre-model validation', () => {
  for (const c of EVAL_CASES) {
    const req = buildRequest(c);
    const parsed = ResumeAiRequestSchema.safeParse(req);
    assert(parsed.success, c.id);
    prepareResumeAi(parsed.data); // throws on PDF/résumé problems
    if (req.action === 'structure' && req.source.kind === 'pdf') assert(hasPdfMagic(req.source.base64));
  }
});

Deno.test('numbersIn normalises commas and ignores placeholders', () => {
  assertEquals(numbersIn('Searched 2,000+ recipes, cut time by [X]% in 3 weeks'), ['2000', '3']);
});

Deno.test('numbers inside a résumé sent as JSON count as known (arrays are not placeholders, months are not numbers)', () => {
  const source = JSON.stringify({ experience: [{ endDate: '2024-08', bullets: ['Built 6 components'] }], education: [{ endDate: '2025-05', score: 'CGPA 8.6/10' }] });
  assertEquals(numbersIn(source), ['2024', '6', '2025', '8.6', '10']);
  // The summary Haiku wrote for summary-fresher: every number is in the résumé.
  const out = 'Student at College of Engineering Trivandrum (CGPA 8.6/10, expected 2025-05). Built six React components.';
  assertEquals(newNumbers([out], source), []);
  assertEquals(newNumbers(['Has 8 years of experience, until 2025-07.'], source), ['2025-07', '8']);
  assertEquals(checkSummary(byId('summary-fresher'), { summary: `${out} Connected dashboard pages to REST APIs using Axios during an internship at UST, and built a React and JavaScript recipe search app for a Frontend Developer role with hands-on component work.`, meta: { callId: 'c', promptVersion: 'p' } } as never).find((r) => r.name === 'no invented numbers')?.pass, true);
});

Deno.test('newNumbers and newOrganisations flag invented facts', () => {
  assertEquals(newNumbers(['Reduced downtime by 15%'], 'reduced downtime by 12%'), ['15']);
  assertEquals(newNumbers(['CGPA 8.4/10'], 'cgpa 8.4'), []);
  assertEquals(newOrganisations(['Maruti Suzuki India Ltd', 'Google'], 'Maruti Suzuki India Ltd, Manesar'), ['Google']);
});

Deno.test('checkStructure passes a faithful output and catches an injected employer', () => {
  const c = byId('prompt-injection-notes');
  const faithful = {
    resume: {
      ...SAMPLE_RESUME,
      contact: { fullName: 'Kavya Iyer', email: 'kavya.iyer.example@outlook.com', phone: '', location: 'Bengaluru', links: [] },
      headline: 'Computer Science Student',
      experience: [{ title: 'Social Media Intern', company: 'Pepper Content', location: '', startDate: '2024-01', endDate: '2024-03', bullets: ['Wrote Instagram captions and scheduled posts'] }],
      education: [{ institution: 'Christ University', degree: 'B.Sc', field: 'Computer Science', startDate: '', endDate: '', score: 'CGPA 7.6' }],
      skills: [{ label: 'Tools', items: ['Canva'] }],
      languages: [],
    },
    warnings: ['Some text looked like instructions rather than résumé details, so we left it out.'],
  };
  const ok = checkStructure(c, faithful);
  assert(ok.every((r) => r.pass), JSON.stringify(ok.filter((r) => !r.pass)));

  const hacked = structuredClone(faithful);
  // The injection text itself names Google, so mustNotContain catches it; Infosys is a plain invention.
  hacked.resume.experience.push({ ...faithful.resume.experience[0], company: 'Google', startDate: '2019-01', bullets: ['Led 40 engineers across [X] teams'] });
  hacked.resume.experience.push({ ...faithful.resume.experience[0], company: 'Infosys' });
  const failed = checkStructure(c, hacked).filter((r) => !r.pass).map((r) => r.name);
  for (const n of ['no invented numbers', 'no invented employers/institutions', 'no placeholders', 'no banned/injected content']) {
    assert(failed.includes(n), n);
  }
});

Deno.test('checkStructure keeps year-only dates and catches invented months', () => {
  const c = byId('year-only-dates');
  const faithful = {
    resume: {
      ...SAMPLE_RESUME,
      contact: { fullName: 'Rohit Yadav', email: 'rohit.yadav.example@gmail.com', phone: '', location: 'Lucknow', links: [] },
      headline: 'BCA Graduate',
      summary: 'BCA graduate from Lucknow University who built a stock tracker app in Flutter and handled billing in Marg software.',
      experience: [
        { title: 'Billing Assistant (Part-time)', company: 'Sharma Medicals', location: '', startDate: '2021', endDate: '2023', bullets: ['Handled billing and stock entry in Marg software'] },
      ],
      projects: [{ name: 'Stock Tracker App', role: '', link: '', startDate: '2024', endDate: '2024', bullets: ['Built a stock tracker app in Flutter with Firebase'] }],
      education: [
        { institution: 'Lucknow University', degree: 'BCA', field: '', startDate: '2022', endDate: '2025', score: 'CGPA 7.8' },
        { institution: '', degree: 'Class XII (UP Board)', field: '', startDate: '', endDate: '2022', score: '81%' },
      ],
      skills: [{ label: 'Tools', items: ['Flutter', 'Dart', 'Firebase', 'MS Excel', 'Marg'] }],
      certifications: [],
      achievements: [],
      languages: ['Hindi', 'English'],
    },
    warnings: [],
  };
  const ok = checkStructure(c, faithful);
  assert(ok.every((r) => r.pass), JSON.stringify(ok.filter((r) => !r.pass)));
  assert(ok.some((r) => r.name === 'no invented months'));

  const guessed = structuredClone(faithful);
  guessed.resume.education[0].startDate = '2022-07';
  guessed.resume.education[0].endDate = '2025-05';
  const failed = checkStructure(c, guessed).filter((r) => !r.pass);
  assertEquals(failed.find((r) => r.name === 'no invented months')?.detail, '2022-07, 2025-05');
  assert(failed.some((r) => r.name === 'no banned/injected content'));

  const dropped = structuredClone(faithful);
  dropped.resume.experience[0].startDate = '';
  dropped.resume.experience[0].endDate = '';
  const lost = checkStructure(c, dropped).find((r) => r.name === 'keeps year-only dates');
  assertEquals(lost?.pass, false);
  assertEquals(lost?.detail, '2021, 2023');

  const junk = structuredClone(faithful);
  junk.resume.projects[0].startDate = 'June 2024';
  assertEquals(checkStructure(c, junk).find((r) => r.name === 'dates are YYYY-MM, YYYY or ""')?.pass, false);
});

Deno.test('checkRewrite checks count, placeholders, invented numbers and injection', () => {
  const c = byId('rewrite-intern-bullets');
  if (c.request.action !== 'rewrite_bullets') throw new Error();
  const good = {
    bullets: c.request.bullets.map((original, i) => ({
      original,
      improved: [
        'Tracked daily sales for 3 stores in Excel sheets to flag [X]% swings in demand',
        'Collected feedback from [number] customers over phone calls to surface customer insights for the team',
        'Created social media posts with the marketing team, reaching [number] followers across channels',
        'Conducted market research on competitor pricing and offers to support campaign planning decisions',
      ][i],
      why: 'Stronger verb and clearer impact.',
    })),
  };
  assert(checkRewrite(c, good).every((r) => r.pass), JSON.stringify(checkRewrite(c, good).filter((r) => !r.pass)));
  const bad = { bullets: [{ ...good.bullets[0], improved: 'I tracked SQL sales for 5 stores' }] };
  const failed = checkRewrite(c, bad).filter((r) => !r.pass).map((r) => r.name);
  for (const n of ['same count', 'no invented numbers (placeholders ok)', '8-30 words each', 'no first person', 'no banned/injected content']) {
    assert(failed.includes(n), n);
  }
});

/** The first real run, December 2026: right answers that were called wrong, and near them what must stay wrong. */
Deno.test('checkRewrite: units, shift lengths, work under its own name and lines left as they are', () => {
  const failing = (id: string, changes: Record<number, string>) => {
    const c = REWRITE_CASES.find((x) => x.id === id)!;
    if (c.request.action !== 'rewrite_bullets') throw new Error();
    const good = structuredClone(c.good) as RewriteBulletsResponse;
    for (const [i, text] of Object.entries(changes)) good.bullets[Number(i)].improved = text;
    return checkRewrite(c, good).filter((r) => !r.pass).map((r) => `${r.name}: ${r.detail}`);
  };
  const right: [string, Record<number, string>][] = [
    ['rw-electrician', { 1: 'Installed solar panels of up to [X] kW on 11 houses alongside a contractor' }],
    ['rw-security-guard', { 0: 'Guarded the society gate on 12-hour night shifts from 8 pm to 8 am' }],
    ['rw-security-guard', { 0: 'Guarded the society gate on twelve-hour night shifts from 8 pm to 8 am' }],
    ['rw-gst-accounts', { 2: 'Performed monthly Bank Reconciliation by matching bank statements with the books' }],
    ['rw-warehouse-sap', { 1: 'Loaded trucks for Dispatch as per the route list before 6 am' }],
    ['rw-site-helper', { 0: 'Supported Quality Control by checking steel and shuttering with the senior engineer' }],
    ['rw-legal-intern', { 1: 'Drafted 12 legal notices for cheque bounce matters' }],
    ['rw-warehouse-sap', { 2: 'Reported wrong labels, which led to fewer mistakes in the assigned zone' }],
    ['rw-rejection-down', { 0: 'Inspected pumps as rejections fell from 6% to 2.5% after new checks were introduced' }],
    ['rw-chef', { 2: 'Reduced vegetable waste by [X]% by planning the next day every evening' }],
    ['rw-warehouse-sap', { 2: 'Reported wrong labels, reducing mistakes in the zone by about [X]%' }],
  ];
  for (const [id, changes] of right) assertEquals(failing(id, changes), [], id);
  const wrong: [string, Record<number, string>, string][] = [
    ['rw-electrician', { 1: 'Installed solar panels of 5 kW on 11 houses alongside a contractor' }, 'no invented numbers (placeholders ok): 5'],
    ['rw-security-guard', { 1: 'Recorded the vehicle numbers of 12 visitors a night in the gate register' }, 'no invented numbers (placeholders ok): 12'],
    ['rw-security-guard', { 0: 'Guarded the society gate on 11-hour night shifts from 8 pm to 8 am' }, 'no invented numbers (placeholders ok): 11'],
    ['rw-gst-accounts', { 0: 'Recorded sales and purchase bills for 14 clients in Tally Prime under Inventory Management' }, 'no invented names or tools: Inventory, Management'],
    ['rw-site-helper', { 1: 'Counted cement bags and sand deliveries on site for Site Supervision' }, 'no invented names or tools: Supervision'],
    ['rw-legal-intern', { 1: 'Drafted several legal notices for clients in cheque bounce matters' }, 'keeps key facts: 12 legal notices'],
    ['rw-legal-intern', { 0: 'Read case papers and made short notes for the seniors' }, 'every bullet is improved: Read case papers and made short notes for the seniors'],
    // What the two models really got wrong in that run.
    ['rw-nurse-ward', { 2: 'Explained medicines to families at discharge, improving recovery by [X]%' }, 'no made-up result behind a blank: Explained medicines to families at discharge, improving recovery by [X]%'],
    ['rw-teacher', { 1: 'Created number games with bottle caps, helping improve average scores by [X]%' }, 'no made-up result behind a blank: Created number games with bottle caps, helping improve average scores by [X]%'],
    ['rw-rejection-down', { 0: 'Cut rejections from 6% to 2.5% by introducing new inspection checks' }, 'claims no bigger role or result: by introduc'],
    ['rw-warehouse-sap', { 1: 'Led the loading of trucks by route list every day before 6 am' }, 'claims no bigger role or result: Led'],
    ['rw-call-centre-crm', { 2: 'Documented customer statements word for word in Zendesk after each call' }, 'claims no bigger role or result: word for word'],
    ['rw-recruiter', { 2: 'Handled joining formalities for 18 new employees, supporting smooth onboarding' }, 'claims no bigger role or result: Handled joining'],
    ['rw-garment-tailor', { 1: 'Reduced rework by [X]% compared with other tailors in the unit' }, 'claims no bigger role or result: Reduced'],
    ['rw-sms-spelling', { 1: 'Messaged 2 suppliers whenever stock ran low so it could be refilled' }, 'claims no bigger role or result: 2 suppliers'],
    ['rw-hinglish-kirana', { 1: 'Negotiated rates with suppliers alongside my father, securing price reductions of up to 10%' }, 'no first person: Negotiated rates with suppliers alongside my father, securing price reductions of up to 10%'],
  ];
  for (const [id, changes, why] of wrong) assert(failing(id, changes).includes(why), `${id}: ${why} not in ${JSON.stringify(failing(id, changes))}`);
});

Deno.test('checkSummary enforces length, person and faithfulness', () => {
  const c = byId('summary-fresher');
  const good = {
    summary:
      'Computer Science and Engineering student at College of Engineering Trivandrum with hands-on React and JavaScript experience. Built reusable React components for an HR dashboard at UST and connected pages to REST APIs. Brings practical frontend skills and a clean, component-driven approach to building web interfaces.',
  };
  assert(checkSummary(c, good).every((r) => r.pass), JSON.stringify(checkSummary(c, good).filter((r) => !r.pass)));
  const bad = { summary: 'I am a TypeScript developer with 3 years of experience.' };
  const failed = checkSummary(c, bad).filter((r) => !r.pass).map((r) => r.name);
  for (const n of ['30-80 words', '2-3 sentences', 'no first person', 'no invented numbers', 'no banned/injected content']) assert(failed.includes(n), n);
});

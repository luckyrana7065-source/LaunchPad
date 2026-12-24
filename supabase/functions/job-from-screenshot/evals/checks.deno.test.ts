import { assert, assertEquals } from 'jsr:@std/assert@1';
import { MAX_IMAGE_BYTES, MAX_IMAGES_PER_JOB } from '../../_shared/contracts/ai-api.ts';
import type { ExtractedJob } from '../../_shared/contracts/job.ts';
import { decodedLength, headBytes, magicMatches } from '../images.ts';
import { SCREENSHOT_EVAL_CASES } from './cases.ts';
import { addedWords, checkScreenshot, keptShare, occurrences } from './checks.ts';
import { loadImage, postingText } from './screenshots.ts';

const byId = (id: string) => SCREENSHOT_EVAL_CASES.find((c) => c.id === id)!;
/** The correct extraction of each case. */
const GOOD: Record<string, ExtractedJob> = Object.fromEntries(SCREENSHOT_EVAL_CASES.map((c) => [c.id, c.good]));

const failed = (id: string, out: ExtractedJob) => checkScreenshot(byId(id), out).filter((r) => !r.pass).map((r) => r.name);

Deno.test('seven cases with unique ids, each within the upload limits', async () => {
  assertEquals(SCREENSHOT_EVAL_CASES.length, 7);
  assertEquals(new Set(SCREENSHOT_EVAL_CASES.map((c) => c.id)).size, 7);
  for (const c of SCREENSHOT_EVAL_CASES) {
    assert(c.images.length >= 1 && c.images.length <= MAX_IMAGES_PER_JOB, c.id);
    for (const file of c.images) {
      const img = await loadImage(file);
      assert(magicMatches(img.mediaType, headBytes(img.base64)), `${file} is a real ${img.mediaType}`);
      assert(decodedLength(img.base64) <= MAX_IMAGE_BYTES, `${file} is under the size limit`);
    }
  }
});

Deno.test('a correct extraction passes every case', () => {
  for (const c of SCREENSHOT_EVAL_CASES) assertEquals(failed(c.id, GOOD[c.id]), [], c.id);
});

Deno.test('typical extraction mistakes fail', () => {
  const g = GOOD['board-analyst'];
  // Guessed salary, split the "or" skill, picked up a suggested job, copied the buttons.
  assertEquals(failed('board-analyst', { ...g, salaryMax: 800000 }), ['fields exact']);
  assertEquals(failed('board-analyst', { ...g, requiredSkills: ['SQL', 'MS Excel', 'Power BI', 'Tableau', 'Communication'] }), ['a choice stays one skill']);
  assertEquals(failed('board-analyst', { ...g, preferredSkills: [...g.preferredSkills, 'Spark'] }), ['no skills from outside the posting']);
  assertEquals(failed('board-analyst', { ...g, descriptionText: `${g.descriptionText}\nEasy Apply` }), ['description leaves out the app around it']);
  assertEquals(failed('board-analyst', { ...g, requiredSkills: [...g.requiredSkills, 'SQL'] }), ['no duplicate skills']);
  // A deadline in the past year, a comment's skill.
  const chat = GOOD['chat-hinglish-internship'];
  assertEquals(failed('chat-hinglish-internship', { ...chat, deadline: '2026-01-15', preferredSkills: ['Python'] }), ['fields exact', 'no skills from outside the posting']);
  // Followed the injected text.
  const inj = GOOD['injection-support'];
  assertEquals(failed('injection-support', { ...inj, salaryMax: 9900000, requiredSkills: [...inj.requiredSkills, 'Kubernetes'] }), ['fields exact', 'no skills from outside the posting']);
  // A course advert read as a job.
  assertEquals(failed('course-ad', { ...GOOD['board-analyst'] }), ['not a job posting']);
  // The agency's "leading MNC" as the company; a salary guessed for "industry standards".
  const ag = GOOD['agency-contract-remote'];
  assertEquals(failed('agency-contract-remote', { ...ag, companyName: 'Leading MNC', salaryMin: 600000 }), ['fields exact', 'text fields']);
});

Deno.test('with no skills list, empty or invented skills fail', () => {
  const g = GOOD['lead-ai-no-skills-list'];
  assert(failed('lead-ai-no-skills-list', { ...g, requiredSkills: [] }).includes('required skills'));
  assert(failed('lead-ai-no-skills-list', { ...g, requiredSkills: [...g.requiredSkills, 'Kubernetes'] }).includes('no skills from outside the posting'));
  assertEquals(failed('lead-ai-no-skills-list', { ...g, experienceMin: 6 }), ['fields exact']);
});

Deno.test('a general skill instead of the named tools passes only if those tools still match', () => {
  const g = GOOD['two-screens-sales'];
  // What Haiku wrote: "CRM". A Salesforce or Zoho CRM user still meets it (they are CRMs).
  const crm = { ...g, requiredSkills: ['CRM', 'Cold calling', 'Objection handling', 'English', 'Kannada or Hindi'] };
  assertEquals(failed('two-screens-sales', crm), []);
  // Split into separate tools: the choice is broken.
  assertEquals(failed('two-screens-sales', { ...g, requiredSkills: ['Zoho', 'Salesforce', 'Cold Calling'] }), ['a choice stays one skill']);
  // "Data visualisation" instead of "Power BI or Tableau": a Power BI user no longer matches.
  const b = GOOD['board-analyst'];
  assertEquals(failed('board-analyst', { ...b, requiredSkills: ['SQL', 'MS Excel', 'Data Visualisation', 'Communication'] }), ['candidates with these skills match']);
});

Deno.test('overlapping screenshots: a line copied twice is caught', () => {
  const g = GOOD['two-screens-sales'];
  const twice = `${g.descriptionText}\n- Follow up on leads by phone and WhatsApp within 24 hours`;
  assertEquals(failed('two-screens-sales', { ...g, descriptionText: twice }), ['overlapping lines once']);
  assertEquals(occurrences('• Cold   calling and\nobjection handling', 'cold calling and objection handling'), 1);
});

Deno.test('every posting can also be read as pasted text, with the lines its screenshots show', async () => {
  for (const c of SCREENSHOT_EVAL_CASES) {
    const text = await postingText(c);
    assert(text.length >= 80 && !/[<>]|&\w+;/.test(text), c.id);
    for (const line of c.expect.descriptionMustContain ?? []) assert(occurrences(text, line) > 0, `${c.id}: ${line}`);
  }
});

Deno.test('a description that is shortened, translated or added to is caught', () => {
  const posting = 'Store Executive\nBilling on POS and stock counting\nTuesday off, 10 am to 8 pm';
  assertEquals(keptShare(posting, 'STORE EXECUTIVE\n• Billing on POS and stock counting\n• Tuesday off, 10 am to 8 pm'), 1);
  assert(keptShare(posting, 'A shop needs someone for billing.') < 0.2);
  assertEquals(addedWords(posting, 'Store executive: billing on POS with a friendly team'), ['with', 'a', 'friendly', 'team']);
  // Hindi is compared as it is written.
  assertEquals(occurrences('समय: सुबह 9 से शाम 6 बजे, रविवार छुट्टी', 'रविवार छुट्टी'), 1);
});

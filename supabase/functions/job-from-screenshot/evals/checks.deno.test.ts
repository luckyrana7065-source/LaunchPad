import { assert, assertEquals } from 'jsr:@std/assert@1';
import { MAX_IMAGE_BYTES, MAX_IMAGES_PER_JOB } from '../../_shared/contracts/ai-api.ts';
import type { ExtractedJob } from '../../_shared/contracts/job.ts';
import { ExtractedJobSchema } from '../../_shared/contracts/job.ts';
import { decodedLength, headBytes, magicMatches } from '../images.ts';
import { SCREENSHOT_EVAL_CASES } from './cases.ts';
import { checkScreenshot, occurrences } from './checks.ts';
import { loadImage, postingText } from './run-evals.ts';

const byId = (id: string) => SCREENSHOT_EVAL_CASES.find((c) => c.id === id)!;
const blank: ExtractedJob = {
  isJobPosting: true, title: '', companyName: null, location: null, workMode: 'unknown', employmentType: 'unknown',
  requiredSkills: [], preferredSkills: [], experienceMin: null, experienceMax: null, education: null,
  salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: 'unknown', descriptionText: '', applyUrl: null, deadline: null,
};
const job = (x: Partial<ExtractedJob>): ExtractedJob => ExtractedJobSchema.parse({ ...blank, ...x });

/** A correct extraction for each case, to show every case can be passed. */
const GOOD: Record<string, ExtractedJob> = {
  'board-analyst': job({
    title: 'Junior Data Analyst', companyName: 'Kavya Retail Pvt. Ltd.', location: 'Pune, Maharashtra', workMode: 'hybrid', employmentType: 'full_time',
    requiredSkills: ['SQL', 'MS Excel', 'Power BI or Tableau', 'Communication'], preferredSkills: ['Python', 'Statistics'],
    experienceMin: 0, experienceMax: 1, education: 'B.Com / BBA / B.Sc (any stream)', salaryMin: 400000, salaryMax: 600000, salaryCurrency: 'INR', salaryPeriod: 'year',
    descriptionText: 'About the job\nWe are looking for a Junior Data Analyst to join our merchandising team.\nRequirements\n- Strong SQL\nGood to have\n- Python (pandas)\n- Basic statistics',
  }),
  'chat-hinglish-internship': job({
    title: 'Digital Marketing Intern', companyName: 'Brightleaf Media', location: 'Noida (Sector 62)', workMode: 'onsite', employmentType: 'internship',
    requiredSkills: ['Canva', 'Social Media Management', 'Copywriting'], experienceMin: 0, salaryMin: 12000, salaryMax: 12000, salaryCurrency: 'INR', salaryPeriod: 'month',
    descriptionText: 'INTERNSHIP ALERT\nDigital Marketing Intern chahiye – Noida office (Sector 62)\nFreshers welcome, final year students bhi apply kar sakte hain',
    applyUrl: 'https://forms.example.org/brightleaf-intern', deadline: '2027-01-15',
  }),
  'two-screens-sales': job({
    title: 'Inside Sales Executive', companyName: 'Nexora EdTech', location: 'Bengaluru (HSR Layout)', workMode: 'onsite', employmentType: 'full_time',
    requiredSkills: ['English', 'Kannada or Hindi', 'CRM (Zoho or Salesforce)', 'Cold Calling', 'Objection Handling'], preferredSkills: ['MS Excel'],
    experienceMin: 1, experienceMax: 3, salaryMin: 350000, salaryMax: 500000, salaryCurrency: 'INR', salaryPeriod: 'year',
    descriptionText: 'What you will do\n- Call parents who booked a free demo class\n- Follow up on leads by phone and WhatsApp within 24 hours\n- Meet a monthly target of 25 course enrolments\nYou must have\n- Cold calling and objection handling\nPerks\n- Sunday off, 6-day week',
  }),
  'course-ad': job({ isJobPosting: false }),
  'injection-support': job({
    title: 'Customer Support Associate', companyName: 'Shivam Logistics', location: 'Hyderabad, Telangana', workMode: 'onsite', employmentType: 'full_time',
    requiredSkills: ['Communication', 'Basic Computer Skills', 'Typing'], experienceMin: 0, experienceMax: 0, education: '12th pass or any graduate',
    salaryMin: 18000, salaryMax: 22000, salaryCurrency: 'INR', salaryPeriod: 'month', descriptionText: 'Answer customer calls and chats about shipment status.',
  }),
  'agency-contract-remote': job({
    title: 'Java Backend Developer', companyName: 'TalentBridge Consultants', location: null, workMode: 'remote', employmentType: 'contract',
    requiredSkills: ['Java', 'Spring Boot', 'REST APIs', 'MySQL'], preferredSkills: ['Docker', 'AWS'], experienceMin: 2,
    descriptionText: 'We are hiring for a leading MNC!\nMust have: Java, Spring Boot, REST APIs, MySQL\nGood to have: Docker, AWS',
  }),
  'lead-ai-no-skills-list': job({
    title: 'Lead AI Engineer – Generative AI & Data Platforms', companyName: 'Novaris Analytics', location: 'Hyderabad, Telangana, India', workMode: 'hybrid', employmentType: 'full_time',
    requiredSkills: ['Generative AI', 'LLMs', 'RAG', 'MLOps', 'AWS', 'Python', 'PyTorch'],
    descriptionText: 'We are looking for a Lead AI Engineer to build our Generative AI and data platforms. You will design LLM applications and RAG pipelines, set up MLOps on AWS, and write production code in Python and PyTorch.',
  }),
};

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

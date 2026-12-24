// One post, read many ways: the AI words skills differently, misses the years or shortens the title,
// and a page pasted as text has parts a screenshot doesn't. The Job Fit must hardly move.
import { assert } from 'jsr:@std/assert@1';
import { buildCandidate } from '../_shared/contracts/candidate.ts';
import { computeJobFit } from '../_shared/contracts/job-fit.ts';
import { EMPTY_RESUME, type ResumeContent } from '../_shared/contracts/resume.ts';
import { groundJob } from './ground.ts';
import { type NormalizedJob, normalizeJob } from './normalize.ts';
import { samePosting } from './same-posting.ts';
import { extracted } from './testing.ts';

const NOW = new Date('2026-12-24T12:00:00Z');
/** The most two readings of one post may differ by, in points. */
const MAX_SPREAD = 5;

// A real, vague consulting post (company renamed) that gave 40% as text and 74% as screenshots.
const CONSULTING = `Job description
Requisition ID: 1000001
As a global leader in assurance, tax, transaction and advisory services, we hire and develop the most passionate people in their field to help build a better working world. This starts with a culture that believes in giving you the training, opportunities and creative freedom. At Norvane, we don't just focus on who you are now, but who you can become. We believe that it’s your career and ‘It’s yours to build’ which means potential here is limitless and we'll provide you with motivating and fulfilling experiences throughout your career to help you on the path to becoming your best professional self.

The opportunity : Senior Manager-National-Tech Consulting-CNS - TC - AI AND DATA - Gurgaon

National :
National comprises of sector agnostic teams working across industries for a well rounded experience.
CNS - TC - AI AND DATA :
Norvane Consulting is building a better working world by transforming businesses through the power of people, technology and innovation. Our client-centric approach focuses on driving long-term value for our clients by solving their most strategic problems. Norvane Consulting is made up of three sub-service lines: Business Consulting (including Performance Improvement and Risk Consulting), Technology Consulting and People Advisory Services.
In Tech Consulting, we are transforming businesses through the power of people, technology and innovation. It places humans@center, leverages technology@speed and enables innovation@scale.

Your key responsibilities

Technical Excellence

Demonstrated expertise in applying artificial intelligence techniques to solve complex business challenges. Strong foundation in AI-driven consulting with proven experience in delivering AI-centric solutions. Skilled in leveraging AI tools and frameworks to design scalable and innovative technical architectures. Proficient in collaborating with cross-functional teams to translate business requirements into AI-powered strategies. Hands-on experience in end-to-end AI project execution with a focus on operationalization and impact measurement.

Skills and attributes

To qualify for the role you must have
Qualification
- Bachelor of Technology in Computer Science
Experience
- Backend Development (3+ years)

What we look for

People with the ability to work in a collaborative manner to provide services across multiple client departments while following the commercial and legal requirements. You will need a practical approach to solving issues and complex problems with the ability to deliver insightful and practical solutions. We look for people who are agile, curious, mindful, and able to sustain positive energy, while being adaptable and creative in their approach.

What we offer

Fuelled by the brilliance of our people, Norvane has emerged as the strongest brand and the most attractive employer in our field, with market-leading growth over competitors. Our people work side-by-side with market-leading entrepreneurs, game-changers, disruptors, and visionaries. As an organization, we are investing more time, technology, and money than ever before in skills and learning for our people. At Norvane, you will have a personalized Career Journey and also the chance to tap into the resources of our career frameworks to better know about your roles, skills, and opportunities.

Norvane is equally committed to being an inclusive employer, and we strive to achieve the right balance for our people—enabling us to deliver excellent client service while allowing our people to build their careers as well as focus on their wellbeing.

If you can confidently demonstrate that you meet the criteria above, please contact us as soon as possible.
Join us in shaping the future with confidence. Apply Now`;
/** The three screenshots of it: no company introduction, and nothing after "What we offer". */
const CONSULTING_SHOT = CONSULTING.slice(CONSULTING.indexOf('The opportunity'), CONSULTING.indexOf('Fuelled by'));

const ANALYST = `About the job
We are looking for a Junior Data Analyst to join our merchandising team. You will build weekly sales reports for 120 stores.
Requirements
• Strong SQL (joins, GROUP BY, window functions)
• MS Excel: pivot tables, VLOOKUP/XLOOKUP
• Power BI or Tableau for dashboards
• Clear communication in English and Hindi
Good to have
• Python (pandas)
• Basic statistics`;

const LEAD = `Role: Lead AI Engineer
Key Responsibilities:
- Build RAG pipelines on AWS using Python
- Work with sales and marketing teams
Must-Have Skills:
- 8+ years of experience in software, 3+ years in machine learning
- Python, PyTorch, LangChain, and vector databases
- Hands-on with Docker/Kubernetes
Preferred Qualifications:
- Azure or GCP certification
Perks: health insurance, learning budget`;

const SALES = `What you will do
- Call parents who booked a free demo class and explain our courses
- Keep every call updated in the CRM
You must have
- Fluent English, and Kannada or Hindi
- Experience with a CRM (Zoho or Salesforce)
- Cold calling and objection handling
Nice to have
- MS Excel for tracking your pipeline
Perks
- Health insurance for you and your parents`;

/** Line breaks where a phone screen has them, as a transcription may keep them. */
const onPhone = (text: string) => text.split('\n').map((l) => l.replace(/(.{25,42})\s+(?=\S)/g, '$1\n')).join('\n');

type Readings = { texts: string[]; titles: string[]; min: (number | null)[]; required: string[]; preferred: string[] };
const POSTS: Record<string, Readings> = {
  consulting: {
    texts: [CONSULTING, CONSULTING_SHOT, onPhone(CONSULTING_SHOT)],
    titles: ['Senior Manager-National-Tech Consulting-CNS - TC - AI AND DATA', 'Senior Manager - Tech Consulting - National', 'Senior Manager'],
    min: [3, null],
    required: ['Artificial Intelligence', 'AI', 'Backend Development', 'AI tools and frameworks', 'AI-driven consulting', 'Technical architecture', 'AI project execution', 'Cross-functional collaboration', 'Problem Solving', 'Impact measurement', 'Operationalization', 'Consulting', 'Agile', 'Stakeholder Management'],
    preferred: ['Problem Solving', 'Adaptability'],
  },
  analyst: {
    texts: [ANALYST, onPhone(ANALYST)], titles: ['Junior Data Analyst'], min: [0, null],
    required: ['SQL', 'MS Excel', 'Pivot Tables', 'VLOOKUP or XLOOKUP', 'Power BI or Tableau', 'Power BI', 'Communication', 'English', 'Hindi', 'Window functions', 'Dashboards'],
    preferred: ['Python', 'Pandas', 'Statistics', 'Basic statistics'],
  },
  lead: {
    texts: [LEAD, onPhone(LEAD)], titles: ['Lead AI Engineer'], min: [8, 3, null],
    required: ['Python', 'PyTorch', 'LangChain', 'Vector Databases', 'Docker or Kubernetes', 'Docker', 'Kubernetes', 'Machine Learning', 'RAG', 'AWS', 'Generative AI', 'Software development'],
    preferred: ['Azure or GCP', 'Azure or GCP certification', 'AWS'],
  },
  sales: {
    texts: [SALES, onPhone(SALES)], titles: ['Inside Sales Executive'], min: [1],
    required: ['English', 'Kannada or Hindi', 'CRM (Zoho or Salesforce)', 'CRM', 'Cold Calling', 'Objection Handling', 'Communication', 'Customer engagement'],
    preferred: ['MS Excel', 'Pipeline tracking'],
  },
};

type Role = [title: string, start: string, end: string | null, bullet: string];
function person(skills: string[], roles: Role[]) {
  const resume: ResumeContent = {
    ...EMPTY_RESUME,
    skills: [{ label: 'Skills', items: skills }],
    experience: roles.map(([title, startDate, endDate, bullet]) => ({ title, company: 'Acme', location: '', startDate, endDate, bullets: [bullet] })),
    education: [{ institution: 'College', degree: 'B.Tech', field: 'Computer Science', startDate: '2012-07', endDate: '2016-05', score: '' }],
  };
  const onboarding = { education_level: null, experience_level: null, preferred_city: 'Gurgaon', open_to_relocate: true, remote_preferred: null };
  return buildCandidate({ resume, skillNames: [], onboarding }, NOW)!;
}
const PEOPLE = {
  'AI lead': person(['Python', 'Generative AI', 'LLMs', 'AWS'], [['Senior AI Engineer', '2020-01', null, 'Led a team of 5; built RAG in Python on AWS'], ['Software Engineer', '2017-01', '2019-12', 'Backend development in Java']]),
  'consulting manager': person(['Artificial Intelligence', 'Project Management', 'SQL'], [['Manager - Data & AI', '2021-01', null, 'Managed client AI programmes, team of 10'], ['Consultant', '2017-01', '2020-12', 'Analytics delivery']]),
  analyst: person(['SQL', 'Python', 'Power BI', 'MS Excel'], [['Data Analyst', '2022-12', null, 'SQL, Power BI dashboards and Excel reports']]),
  'sales executive': person(['Cold calling', 'Zoho CRM', 'MS Excel', 'English'], [['Sales Executive', '2023-01', null, 'Cold calling, CRM updates in Zoho']]),
};

/** The same readings on every run. */
function dice(seed: number) {
  let n = seed;
  const next = () => (n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  return { pick: <T>(a: T[]): T => a[Math.floor(next() * a.length)], some: <T>(a: T[], share: number): T[] => a.filter(() => next() < share), next };
}

function reading(p: Readings, d: ReturnType<typeof dice>): NormalizedJob {
  return normalizeJob(extracted({
    title: d.pick(p.titles), location: 'Gurgaon', workMode: 'unknown', education: null, experienceMin: d.pick(p.min), experienceMax: null,
    requiredSkills: d.some(p.required, 0.2 + d.next() * 0.6), preferredSkills: d.some(p.preferred, 0.6), descriptionText: d.pick(p.texts),
  }), NOW);
}

for (const [post, p] of Object.entries(POSTS)) {
  Deno.test(`${post}: 150 readings of one post give everyone nearly one score`, () => {
    const d = dice(11);
    const jobs = Array.from({ length: 150 }, () => groundJob(reading(p, d)));
    for (const [who, candidate] of Object.entries(PEOPLE)) {
      const scores = jobs.map((j) => computeJobFit(j, candidate).score);
      const [low, high] = [Math.min(...scores), Math.max(...scores)];
      assert(high - low <= MAX_SPREAD, `${who}: ${low}% to ${high}%`);
    }
  });
}

Deno.test('the consulting post as text and as screenshots is one job', () => {
  const at = (title: string, text: string, company: string | null) => groundJob(normalizeJob(extracted({ title, companyName: company, location: 'Gurgaon', experienceMin: null, experienceMax: null, descriptionText: text }), NOW));
  const pasted = at(POSTS.consulting.titles[0], CONSULTING, 'Norvane');
  for (const title of POSTS.consulting.titles) for (const company of ['Norvane', 'Norvane Consulting', null]) {
    assert(samePosting(at(title, CONSULTING_SHOT, company), pasted), `${title} / ${company}`);
  }
});

Deno.test('the score still tells people apart', () => {
  const job = groundJob(reading(POSTS.consulting, dice(3)));
  const score = (who: keyof typeof PEOPLE) => computeJobFit(job, PEOPLE[who]).score;
  assert(score('AI lead') >= 65 && score('consulting manager') >= 65);
  assert(score('sales executive') <= 20);
});

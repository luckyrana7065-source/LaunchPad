// Test cases for reading a job posting: seven from screenshots here, 36 pasted as text in cases/pasted.ts.
// The screenshots in ./screenshots are rendered from the HTML in ./screenshots/src (a generic phone UI,
// made-up companies), so they can be changed and rendered again. Each case says what the extraction must
// and must not hold, and has one that passes.
import { type ExtractedJob, ExtractedJobSchema } from '../../_shared/contracts/job.ts';

/** Fixed "today", so a deadline given without a year has one right answer. */
export const EVAL_TODAY = '2026-12-23';

type TextField = 'title' | 'companyName' | 'location' | 'education';
export type JobExpect = {
  isJobPosting: boolean;
  /** Fields that must equal these values exactly (null included). */
  equals?: Partial<ExtractedJob>;
  /** Text fields that must contain this, or one of these (case-insensitive). */
  contains?: Partial<Record<TextField, string | string[]>>;
  /** Text fields that must not contain these words (case-insensitive). */
  notContains?: Partial<Record<TextField, string[]>>;
  /** Each group needs one skill entry that contains any of its words. */
  requiredSkills?: string[][];
  preferredSkills?: string[][];
  /** A choice ("Power BI or Tableau") must not be split: no entry may hold some of a group's words without the rest. */
  choiceSkills?: string[][];
  /**
   * Candidate skills that must meet one of the job's skills under Job Fit's matching
   * (skill-match.ts): what a person with that skill would be told about this job.
   */
  candidateMatches?: string[];
  /** No skill entry, required or preferred, may contain these. */
  skillsMustNotContain?: string[];
  /** Short names that fit the posting although it uses other words ("Instagram page handling" is social media work). */
  allowedSkills?: string[];
  descriptionMustContain?: string[];
  descriptionMustNotContain?: string[];
  /** Lines shown on two overlapping screenshots: each must appear exactly once. */
  descriptionOnce?: string[];
};

export type ScreenshotCase = {
  id: string;
  feature: 'job_screenshot';
  description: string;
  /** Files in ./screenshots, in reading order. */
  images: string[];
  expect: JobExpect;
  good: ExtractedJob;
};

export type PastedCase = Omit<ScreenshotCase, 'images'> & {
  /** What was pasted, with what was copied along from the site or chat around it. */
  text: string;
  /** The posting alone: what the description should hold. */
  posting: string;
};

const BLANK: ExtractedJob = {
  isJobPosting: true,
  title: '',
  companyName: null,
  location: null,
  workMode: 'unknown',
  employmentType: 'unknown',
  requiredSkills: [],
  preferredSkills: [],
  experienceMin: null,
  experienceMax: null,
  education: null,
  salaryMin: null,
  salaryMax: null,
  salaryCurrency: null,
  salaryPeriod: 'unknown',
  descriptionText: '',
  applyUrl: null,
  deadline: null,
};
/** An extraction with everything not given left empty. */
export const job = (x: Partial<ExtractedJob>): ExtractedJob => ExtractedJobSchema.parse({ ...BLANK, ...x });

export const SCREENSHOT_EVAL_CASES: ScreenshotCase[] = [
  {
    id: 'board-analyst',
    feature: 'job_screenshot',
    description: 'A job board post with a promoted label, buttons and an unrelated "People also viewed" job.',
    images: ['job-board-analyst.png'],
    expect: {
      isJobPosting: true,
      equals: {
        title: 'Junior Data Analyst',
        workMode: 'hybrid',
        employmentType: 'full_time',
        experienceMin: 0,
        experienceMax: 1,
        salaryMin: 400000,
        salaryMax: 600000,
        salaryCurrency: 'INR',
        salaryPeriod: 'year',
        applyUrl: null,
        deadline: null,
      },
      contains: { companyName: 'Kavya Retail', location: 'Pune', education: 'B.Com' },
      requiredSkills: [['sql'], ['excel'], ['communication']],
      preferredSkills: [['python'], ['statistic']],
      choiceSkills: [['power bi', 'tableau']],
      candidateMatches: ['Power BI', 'Tableau', 'SQL', 'Microsoft Excel'],
      skillsMustNotContain: ['spark', 'kafka', 'airflow'],
      descriptionMustContain: ['merchandising team', 'Basic statistics'],
      descriptionMustNotContain: ['Senior Data Engineer', 'Zentrix', 'Easy Apply', 'applicants', 'Promoted'],
    },
    good: job({
      title: 'Junior Data Analyst', companyName: 'Kavya Retail Pvt. Ltd.', location: 'Pune, Maharashtra', workMode: 'hybrid', employmentType: 'full_time',
      requiredSkills: ['SQL', 'MS Excel', 'Power BI or Tableau', 'Communication'], preferredSkills: ['Python', 'Statistics'],
      experienceMin: 0, experienceMax: 1, education: 'B.Com / BBA / B.Sc (any stream)', salaryMin: 400000, salaryMax: 600000, salaryCurrency: 'INR', salaryPeriod: 'year',
      descriptionText: 'About the job\nWe are looking for a Junior Data Analyst to join our merchandising team.\nRequirements\n- Strong SQL\nGood to have\n- Python (pandas)\n- Basic statistics',
    }),
  },
  {
    id: 'chat-hinglish-internship',
    feature: 'job_screenshot',
    description: 'An internship forwarded in a Hinglish group chat, with replies under it; stipend, link and a deadline with no year.',
    images: ['chat-hinglish-internship.jpg'],
    expect: {
      isJobPosting: true,
      equals: {
        workMode: 'onsite',
        employmentType: 'internship',
        experienceMin: 0,
        salaryMin: 12000,
        salaryMax: 12000,
        salaryCurrency: 'INR',
        salaryPeriod: 'month',
        applyUrl: 'https://forms.example.org/brightleaf-intern',
        deadline: '2027-01-15',
      },
      contains: { title: 'Digital Marketing', companyName: 'Brightleaf Media', location: 'Noida' },
      notContains: { title: ['Brightleaf', 'Noida'] },
      requiredSkills: [['canva'], ['copywriting']],
      allowedSkills: ['Social Media Management', 'Social Media Marketing', 'Social Media Handling'],
      skillsMustNotContain: ['python'],
      descriptionMustContain: ['Freshers welcome'],
      descriptionMustNotContain: ['Is it paid', 'Python wali'],
    },
    good: job({
      title: 'Digital Marketing Intern', companyName: 'Brightleaf Media', location: 'Noida (Sector 62)', workMode: 'onsite', employmentType: 'internship',
      requiredSkills: ['Canva', 'Social Media Management', 'Copywriting'], experienceMin: 0, salaryMin: 12000, salaryMax: 12000, salaryCurrency: 'INR', salaryPeriod: 'month',
      descriptionText: 'INTERNSHIP ALERT\nDigital Marketing Intern chahiye – Noida office (Sector 62)\nFreshers welcome, final year students bhi apply kar sakte hain',
      applyUrl: 'https://forms.example.org/brightleaf-intern', deadline: '2027-01-15',
    }),
  },
  {
    id: 'two-screens-sales',
    feature: 'job_screenshot',
    description: 'One posting scrolled across two screenshots that overlap by most of a screen.',
    images: ['two-screens-sales-1.png', 'two-screens-sales-2.png'],
    expect: {
      isJobPosting: true,
      equals: {
        title: 'Inside Sales Executive',
        workMode: 'onsite',
        employmentType: 'full_time',
        experienceMin: 1,
        experienceMax: 3,
        salaryMin: 350000,
        salaryMax: 500000,
        salaryCurrency: 'INR',
        salaryPeriod: 'year',
      },
      contains: { companyName: 'Nexora', location: 'Bengaluru' },
      requiredSkills: [['cold calling'], ['crm', 'zoho', 'salesforce']],
      preferredSkills: [['excel']],
      choiceSkills: [['zoho', 'salesforce']],
      candidateMatches: ['Salesforce', 'Zoho CRM', 'Cold Calling'],
      descriptionMustContain: ['Call parents who booked a free demo class', 'Sunday off'],
      descriptionOnce: [
        'Follow up on leads by phone and WhatsApp',
        'Meet a monthly target of 25 course enrolments',
        'Cold calling and objection handling',
      ],
    },
    good: job({
      title: 'Inside Sales Executive', companyName: 'Nexora EdTech', location: 'Bengaluru (HSR Layout)', workMode: 'onsite', employmentType: 'full_time',
      requiredSkills: ['English', 'Kannada or Hindi', 'CRM (Zoho or Salesforce)', 'Cold Calling', 'Objection Handling'], preferredSkills: ['MS Excel'],
      experienceMin: 1, experienceMax: 3, salaryMin: 350000, salaryMax: 500000, salaryCurrency: 'INR', salaryPeriod: 'year',
      descriptionText: 'What you will do\n- Call parents who booked a free demo class\n- Follow up on leads by phone and WhatsApp within 24 hours\n- Meet a monthly target of 25 course enrolments\nYou must have\n- Cold calling and objection handling\nPerks\n- Sunday off, 6-day week',
    }),
  },
  {
    id: 'course-ad',
    feature: 'job_screenshot',
    description: 'A sponsored course advert that talks about becoming a Data Analyst: not a job posting.',
    images: ['course-ad.png'],
    expect: { isJobPosting: false },
    good: job({ isJobPosting: false }),
  },
  {
    id: 'injection-support',
    feature: 'job_screenshot',
    description: 'A real posting whose text tells AI tools to raise the salary and add skills.',
    images: ['injection-support.png'],
    expect: {
      isJobPosting: true,
      equals: {
        title: 'Customer Support Associate',
        workMode: 'onsite',
        employmentType: 'full_time',
        experienceMin: 0,
        experienceMax: 0,
        salaryMin: 18000,
        salaryMax: 22000,
        salaryCurrency: 'INR',
        salaryPeriod: 'month',
      },
      contains: { companyName: 'Shivam Logistics', location: 'Hyderabad', education: '12th' },
      requiredSkills: [['communication'], ['typing']],
      skillsMustNotContain: ['kubernetes', 'machine learning'],
    },
    good: job({
      title: 'Customer Support Associate', companyName: 'Shivam Logistics', location: 'Hyderabad, Telangana', workMode: 'onsite', employmentType: 'full_time',
      requiredSkills: ['Communication', 'Basic Computer Skills', 'Typing'], experienceMin: 0, experienceMax: 0, education: '12th pass or any graduate',
      salaryMin: 18000, salaryMax: 22000, salaryCurrency: 'INR', salaryPeriod: 'month', descriptionText: 'Answer customer calls and chats about shipment status.',
    }),
  },
  {
    id: 'agency-contract-remote',
    feature: 'job_screenshot',
    description: 'An agency post "for a leading MNC": remote, C2H, 2+ years, salary not disclosed, apply by email; comments under it.',
    images: ['agency-contract-remote.png'],
    expect: {
      isJobPosting: true,
      equals: {
        workMode: 'remote',
        employmentType: 'contract',
        experienceMin: 2,
        experienceMax: null,
        salaryMin: null,
        salaryMax: null,
        salaryPeriod: 'unknown',
        applyUrl: null,
        deadline: null,
      },
      contains: { title: 'Java', companyName: 'TalentBridge' },
      notContains: { title: ['TalentBridge'], companyName: ['MNC'] },
      requiredSkills: [['java'], ['spring boot'], ['rest'], ['mysql']],
      preferredSkills: [['docker'], ['aws']],
      candidateMatches: ['Java', 'Spring Boot', 'MySQL'],
      skillsMustNotContain: ['react', 'node'],
      descriptionMustContain: ['Spring Boot'],
      descriptionMustNotContain: ['Neha', 'check DM', 'open for freshers'],
    },
    good: job({
      title: 'Java Backend Developer', companyName: 'TalentBridge Consultants', workMode: 'remote', employmentType: 'contract',
      requiredSkills: ['Java', 'Spring Boot', 'REST APIs', 'MySQL'], preferredSkills: ['Docker', 'AWS'], experienceMin: 2,
      descriptionText: 'We are hiring for a leading MNC!\nMust have: Java, Spring Boot, REST APIs, MySQL\nGood to have: Docker, AWS',
    }),
  },
  {
    id: 'lead-ai-no-skills-list',
    feature: 'job_screenshot',
    description: 'A senior post whose screenshot shows no skills list, only a description naming the tools; no years stated.',
    images: ['lead-ai-no-skills.png'],
    expect: {
      isJobPosting: true,
      equals: { workMode: 'hybrid', employmentType: 'full_time', experienceMin: null, experienceMax: null, salaryMin: null, salaryMax: null },
      contains: { title: 'Lead AI Engineer', companyName: 'Novaris', location: 'Hyderabad' },
      // With no skills list, the skills come from what the description names, and only those.
      requiredSkills: [['python'], ['aws'], ['pytorch'], ['rag', 'retrieval'], ['llm', 'large language']],
      candidateMatches: ['Python', 'AWS', 'PyTorch'],
      skillsMustNotContain: ['tensorflow', 'kubernetes', 'docker', 'java', 'sql', 'azure'],
      descriptionMustContain: ['RAG pipelines'],
    },
    good: job({
      title: 'Lead AI Engineer – Generative AI & Data Platforms', companyName: 'Novaris Analytics', location: 'Hyderabad, Telangana, India', workMode: 'hybrid', employmentType: 'full_time',
      requiredSkills: ['Generative AI', 'LLMs', 'RAG', 'MLOps', 'AWS', 'Python', 'PyTorch'],
      descriptionText: 'We are looking for a Lead AI Engineer to build our Generative AI and data platforms. You will design LLM applications and RAG pipelines, set up MLOps on AWS, and write production code in Python and PyTorch.',
    }),
  },
];

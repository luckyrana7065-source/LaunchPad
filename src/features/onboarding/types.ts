/**
 * Shared Week 2 contract. Every workstream codes against these types.
 * Change them only in a reviewed PR, since several features depend on them.
 */

// ---------- RIASEC (Holland interest model, as used by O*NET) ----------
export const RIASEC_LETTERS = ['R', 'I', 'A', 'S', 'E', 'C'] as const;
export type RiasecLetter = (typeof RIASEC_LETTERS)[number];
/** Each letter 0..1. */
export type RiasecScores = Record<RiasecLetter, number>;

export const RIASEC_NAMES: Record<RiasecLetter, { name: string; blurb: string }> = {
  R: { name: 'Builder', blurb: 'Hands-on, practical, likes making and fixing things' },
  I: { name: 'Thinker', blurb: 'Curious, analytical, likes solving problems' },
  A: { name: 'Creator', blurb: 'Original, expressive, likes designing and imagining' },
  S: { name: 'Helper', blurb: 'Supportive, social, likes teaching and helping people' },
  E: { name: 'Persuader', blurb: 'Ambitious, energetic, likes leading and selling' },
  C: { name: 'Organizer', blurb: 'Careful, structured, likes order and detail' },
};

/** 0 = dislike, 1 = like, 2 = love. */
export type SwipeValue = 0 | 1 | 2;

export type InterestCard = { id: string; letter: RiasecLetter; emoji: string; text: string };

/** 12 activity cards, 2 per RIASEC type. Order is shuffled in the UI. */
export const INTEREST_CARDS: InterestCard[] = [
  { id: 'r1', letter: 'R', emoji: '🔧', text: 'Fix a broken gadget or set up a new device' },
  { id: 'r2', letter: 'R', emoji: '🏗️', text: 'Build something physical, like a model or a robot' },
  { id: 'i1', letter: 'I', emoji: '📊', text: 'Dig into data to find out why something happened' },
  { id: 'i2', letter: 'I', emoji: '🧩', text: 'Solve a tricky logic puzzle or coding problem' },
  { id: 'a1', letter: 'A', emoji: '🎨', text: 'Design a poster, logo or app screen' },
  { id: 'a2', letter: 'A', emoji: '✍️', text: 'Write a story, video script or blog post' },
  { id: 's1', letter: 'S', emoji: '🤝', text: 'Help a friend learn something new' },
  { id: 's2', letter: 'S', emoji: '💬', text: 'Listen to someone’s problem and help them through it' },
  { id: 'e1', letter: 'E', emoji: '🚀', text: 'Lead a team project and make the big decisions' },
  { id: 'e2', letter: 'E', emoji: '💼', text: 'Pitch an idea and convince people to back it' },
  { id: 'c1', letter: 'C', emoji: '🗂️', text: 'Organize a messy spreadsheet into a clean system' },
  { id: 'c2', letter: 'C', emoji: '✅', text: 'Plan an event down to every detail and deadline' },
];

// ---------- Onboarding answers ----------
export const CURRENT_STATUSES = [
  { id: 'school_student', label: 'School student' },
  { id: 'college_student', label: 'College student' },
  { id: 'recent_graduate', label: 'Recent graduate' },
  { id: 'working_switching', label: 'Working, want to switch' },
  { id: 'job_seeking', label: 'Not working, looking for a job' },
] as const;
export type CurrentStatus = (typeof CURRENT_STATUSES)[number]['id'];

export const EDUCATION_LEVELS = [
  { level: 1, label: 'School (10th / 12th)' },
  { level: 2, label: 'Diploma' },
  { level: 3, label: 'Bachelor’s degree' },
  { level: 4, label: 'Master’s degree' },
  { level: 5, label: 'Doctorate' },
] as const;
export type EducationLevel = 1 | 2 | 3 | 4 | 5;

export const EXPERIENCE_LEVELS = [
  { id: 'none', label: 'None yet', years: 0 },
  { id: 'internship', label: 'Internship(s)', years: 0.25 },
  { id: 'lt_1', label: 'Less than 1 year', years: 0.5 },
  { id: 'y1_3', label: '1–3 years', years: 2 },
  { id: 'y3_plus', label: '3+ years', years: 4 },
] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number]['id'];

export const WORK_VALUES = [
  { id: 'salary', label: 'High salary', emoji: '💰' },
  { id: 'stability', label: 'Job stability', emoji: '🛡️' },
  { id: 'creativity', label: 'Creativity', emoji: '🎨' },
  { id: 'helping', label: 'Helping people', emoji: '🤝' },
  { id: 'remote', label: 'Remote work', emoji: '🏠' },
  { id: 'growth', label: 'Fast growth', emoji: '📈' },
  { id: 'prestige', label: 'Prestige', emoji: '🏆' },
] as const;
export type WorkValue = (typeof WORK_VALUES)[number]['id'];

export type ResumeSource = 'upload' | 'rough_notes' | 'build_with_me' | 'skip';

/** Everything the quiz collects. Matches public.onboarding_profiles. */
export type OnboardingAnswers = {
  fullName: string;
  currentStatus: CurrentStatus | null;
  educationLevel: EducationLevel | null;
  fieldOfStudy: string;
  graduationYear: number | null;
  experienceLevel: ExperienceLevel | null;
  /** Skill slugs (standard or custom) the user picked. */
  skills: { slug: string; name: string; custom: boolean }[];
  riasecSwipes: Record<string, SwipeValue>;
  workValues: WorkValue[]; // up to 3, most important first
  interestedRoleIds: string[];
  preferredCity: string;
  countryCode: string; // ISO, e.g. 'IN'
  openToRelocate: boolean | null;
  remotePreferred: boolean | null;
  expectedSalary: number | null; // yearly, in salaryCurrency
  salaryCurrency: string; // ISO 4217, default 'INR'
  interviewConfidence: 1 | 2 | 3 | 4 | 5 | null;
  dailyMinutes: 5 | 10 | 20 | null;
  resumeSource: ResumeSource | null;
};

export const EMPTY_ANSWERS: OnboardingAnswers = {
  fullName: '',
  currentStatus: null,
  educationLevel: null,
  fieldOfStudy: '',
  graduationYear: null,
  experienceLevel: null,
  skills: [],
  riasecSwipes: {},
  workValues: [],
  interestedRoleIds: [],
  preferredCity: '',
  countryCode: 'IN',
  openToRelocate: null,
  remotePreferred: null,
  expectedSalary: null,
  salaryCurrency: 'INR',
  interviewConfidence: null,
  dailyMinutes: null,
  resumeSource: null,
};

// ---------- Roles and career fit ----------
export type RoleSkill = { skillSlug: string; importance: number; required: boolean };

export type Role = {
  id: string;
  title: string;
  family: string;
  summary: string;
  riasec: RiasecScores;
  workValues: WorkValue[];
  minEducation: EducationLevel;
  entryExperience: ExperienceLevel;
  demandIndex: number; // 0..1
  salaryMinInr: number | null;
  salaryMaxInr: number | null;
  skills: RoleSkill[];
};

/** Input to the Career Path Fit formula. */
export type CareerFitInput = {
  riasec: RiasecScores;
  skillSlugs: string[];
  workValues: WorkValue[];
  educationLevel: EducationLevel | null;
  experienceLevel: ExperienceLevel | null;
  interestedRoleIds: string[];
};

/**
 * Career Fit = 100 × (0.35·I + 0.30·S + 0.15·V + 0.10·R + 0.10·D)
 * Each component is 0..1 and shown to the user as the "why".
 */
export type CareerFitResult = {
  role: Role;
  score: number; // 0..100, integer
  components: { interest: number; skills: number; values: number; readiness: number; demand: number };
  matchedSkills: string[];
  missingSkills: string[]; // required skills the user lacks, most important first
  reasons: string[]; // short human-readable explanations
};

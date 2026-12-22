/**
 * Shared Week 2 contract. Every workstream codes against these types.
 * Change them only in a reviewed PR, since several features depend on them.
 */

// ---------- RIASEC (Holland interest model, as used by O*NET) ----------
export const RIASEC_LETTERS = ['R', 'I', 'A', 'S', 'E', 'C'] as const;
export type RiasecLetter = (typeof RIASEC_LETTERS)[number];
/** Each letter 0..1. */
export type RiasecScores = Record<RiasecLetter, number>;

// Type names and blurbs (Builder, Thinker, …) are translated: career:riasec.<letter>.

/** 0 = dislike, 1 = like, 2 = love. */
export type SwipeValue = 0 | 1 | 2;

export const INTEREST_CARD_IDS = ['r1', 'r2', 'i1', 'i2', 'a1', 'a2', 's1', 's2', 'e1', 'e2', 'c1', 'c2'] as const;
export type InterestCardId = (typeof INTEREST_CARD_IDS)[number];

/** The activity text is translated at render time: onboarding:interests.cards.<id>. */
export type InterestCard = { id: InterestCardId; letter: RiasecLetter; emoji: string };

/** 12 activity cards, 2 per RIASEC type. Order is shuffled in the UI. Ids are stored in the database. */
export const INTEREST_CARDS: InterestCard[] = [
  { id: 'r1', letter: 'R', emoji: '🔧' },
  { id: 'r2', letter: 'R', emoji: '🏗️' },
  { id: 'i1', letter: 'I', emoji: '📊' },
  { id: 'i2', letter: 'I', emoji: '🧩' },
  { id: 'a1', letter: 'A', emoji: '🎨' },
  { id: 'a2', letter: 'A', emoji: '✍️' },
  { id: 's1', letter: 'S', emoji: '🤝' },
  { id: 's2', letter: 'S', emoji: '💬' },
  { id: 'e1', letter: 'E', emoji: '🚀' },
  { id: 'e2', letter: 'E', emoji: '💼' },
  { id: 'c1', letter: 'C', emoji: '🗂️' },
  { id: 'c2', letter: 'C', emoji: '✅' },
];

// ---------- Onboarding answers ----------
// Option labels are translated at render time (onboarding:options.*). Ids and levels are stored in the database.
export const CURRENT_STATUSES = [
  { id: 'school_student' },
  { id: 'college_student' },
  { id: 'recent_graduate' },
  { id: 'working_switching' },
  { id: 'job_seeking' },
] as const;
export type CurrentStatus = (typeof CURRENT_STATUSES)[number]['id'];

export const EDUCATION_LEVELS = [{ level: 1 }, { level: 2 }, { level: 3 }, { level: 4 }, { level: 5 }] as const;
export type EducationLevel = 1 | 2 | 3 | 4 | 5;

export const EXPERIENCE_LEVELS = [
  { id: 'none', years: 0 },
  { id: 'internship', years: 0.25 },
  { id: 'lt_1', years: 0.5 },
  { id: 'y1_3', years: 2 },
  { id: 'y3_plus', years: 4 },
] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number]['id'];

export const WORK_VALUES = [
  { id: 'salary', emoji: '💰' },
  { id: 'stability', emoji: '🛡️' },
  { id: 'creativity', emoji: '🎨' },
  { id: 'helping', emoji: '🤝' },
  { id: 'remote', emoji: '🏠' },
  { id: 'growth', emoji: '📈' },
  { id: 'prestige', emoji: '🏆' },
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
  /** Roles they typed because they weren't in the list (up to 5, shared limit of 10 with interestedRoleIds). */
  customRoles: string[];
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
  customRoles: [],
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
/** `name` is the catalog display name, when the roles query brought it along. */
export type RoleSkill = { skillSlug: string; importance: number; required: boolean; name?: string };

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

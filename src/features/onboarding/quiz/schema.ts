import { z } from 'zod';
import { nameSchema } from '@/lib/validation';
import { MAX_EXPERIENCE_MONTHS } from './experience';
import {
  CURRENT_STATUSES,
  EXPERIENCE_LEVELS,
  INTEREST_CARDS,
  RIASEC_LETTERS,
  WORK_VALUES,
  type OnboardingAnswers,
  type RiasecScores,
} from '../types';

/** Limits shared by the UI, the draft check and the save. They mirror the database checks. */
export const LIMITS = {
  text: 120, // field_of_study, preferred_city
  skills: 30,
  skillName: 60,
  roles: 10,
  customRoles: 5,
  customRoleMin: 2,
  customRoleMax: 60,
  workValues: 3,
  minYear: 1970,
  maxYear: 2040,
  maxSalary: 9_999_999_999, // numeric(12,2)
} as const;

const ids = <T extends readonly { id: string }[]>(list: T) => list.map((x) => x.id) as [T[number]['id'], ...T[number]['id'][]];

export const nameField = nameSchema;
export const currentStatusField = z.enum(ids(CURRENT_STATUSES));
export const experienceLevelField = z.enum(ids(EXPERIENCE_LEVELS));
export const experienceMonthsField = z.number().int().min(0).max(MAX_EXPERIENCE_MONTHS);
export const workValueField = z.enum(ids(WORK_VALUES));
export const educationLevelField = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]);
export const resumeSourceField = z.enum(['upload', 'rough_notes', 'build_with_me', 'skip']);
export const swipeValueField = z.union([z.literal(0), z.literal(1), z.literal(2)]);
const cardIds = new Set<string>(INTEREST_CARDS.map((c) => c.id));

/** Same characters the add_skill RPC accepts: letters, digits, space and + # . / & ( ) ' - */
export const skillNameField = z
  .string()
  .trim()
  .transform((s) => s.replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(1)
      .max(LIMITS.skillName)
      .regex(/^[\p{L}\p{N} +#./&()'-]+$/u, 'Skill names can only use letters, numbers and + # . / & ( ) \' -'),
  );

const skillField = z.object({
  slug: z.string().trim().min(1).max(80),
  name: skillNameField,
  custom: z.boolean(),
});

const roleIdField = z.string().regex(/^[a-z0-9-]{1,80}$/);
/** Same rule as custom-role.ts; public.valid_custom_roles is a looser server-side backstop. */
const customRoleField = z
  .string()
  .min(LIMITS.customRoleMin)
  .max(LIMITS.customRoleMax)
  .regex(/^[\p{L}\p{M}\p{N} +#./&()'-]+$/u)
  .regex(/\p{L}/u)
  .refine((s) => s === s.trim() && !/\s\s/.test(s));

const swipesField = z
  .record(z.string(), swipeValueField)
  .refine((r) => Object.keys(r).every((k) => cardIds.has(k)), 'Unknown interest card');

const yearField = z.number().int().min(LIMITS.minYear).max(LIMITS.maxYear);

/** A typed year: null until it's 4 digits within the allowed range. */
export function parseTypedYear(text: string): number | null {
  if (!/^\d{4}$/.test(text)) return null;
  const y = Number(text);
  return y >= LIMITS.minYear && y <= LIMITS.maxYear ? y : null;
}

/**
 * Structural check for a draft restored from storage. It is deliberately
 * looser than the save schema (a half-typed name is fine) but every enum and
 * type must match, so a stale or tampered draft can't crash the quiz.
 */
export const draftAnswersSchema = z.object({
  fullName: z.string().max(200),
  currentStatus: currentStatusField.nullable(),
  educationLevel: educationLevelField.nullable(),
  fieldOfStudy: z.string().max(500),
  graduationYear: yearField.nullable(),
  experienceLevel: experienceLevelField.nullable(),
  // Drafts saved before the exact amount was asked have none.
  experienceMonths: experienceMonthsField.nullable().default(null),
  skills: z.array(z.object({ slug: z.string().max(80), name: z.string().max(80), custom: z.boolean() })).max(LIMITS.skills),
  riasecSwipes: swipesField,
  workValues: z.array(workValueField).max(LIMITS.workValues),
  interestedRoleIds: z.array(roleIdField).max(LIMITS.roles),
  // Drafts saved before typed roles existed have no customRoles.
  customRoles: z.array(z.string().max(LIMITS.customRoleMax)).max(LIMITS.customRoles).default([]),
  preferredCity: z.string().max(500),
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  openToRelocate: z.boolean().nullable(),
  remotePreferred: z.boolean().nullable(),
  expectedSalary: z.number().min(0).max(LIMITS.maxSalary).nullable(),
  salaryCurrency: z.string().regex(/^[A-Z]{3}$/),
  interviewConfidence: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).nullable(),
  dailyMinutes: z.union([z.literal(5), z.literal(10), z.literal(20)]).nullable(),
  resumeSource: resumeSourceField.nullable(),
}) satisfies z.ZodType<OnboardingAnswers>;

const optionalText = z
  .string()
  .trim()
  .max(LIMITS.text, `Keep it under ${LIMITS.text} characters`)
  .transform((s) => (s.length ? s : null));

/** Strict check run right before saving. Produces clean, trimmed values. */
export const submitAnswersSchema = z.object({
  fullName: nameField,
  currentStatus: currentStatusField,
  educationLevel: educationLevelField,
  fieldOfStudy: optionalText,
  graduationYear: yearField.nullable(),
  experienceLevel: experienceLevelField,
  experienceMonths: experienceMonthsField.nullable(),
  skills: z.array(skillField).max(LIMITS.skills),
  riasecSwipes: swipesField,
  workValues: z
    .array(workValueField)
    .min(1)
    .max(LIMITS.workValues)
    .refine((v) => new Set(v).size === v.length, 'Duplicate work value'),
  interestedRoleIds: z
    .array(roleIdField)
    .max(LIMITS.roles)
    .refine((v) => new Set(v).size === v.length, 'Duplicate role'),
  customRoles: z
    .array(customRoleField)
    .max(LIMITS.customRoles)
    .refine((v) => new Set(v.map((r) => r.toLowerCase())).size === v.length, 'Duplicate role'),
  preferredCity: optionalText,
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  openToRelocate: z.boolean().nullable(),
  remotePreferred: z.boolean().nullable(),
  expectedSalary: z.number().min(0).max(LIMITS.maxSalary).nullable(),
  salaryCurrency: z.string().regex(/^[A-Z]{3}$/),
  interviewConfidence: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).nullable(),
  dailyMinutes: z.union([z.literal(5), z.literal(10), z.literal(20)]),
  resumeSource: resumeSourceField,
});

export type SubmitAnswers = z.infer<typeof submitAnswersSchema>;

/** Picked and typed roles share one limit, as in the database. */
export const rolesWithinLimit = (a: { interestedRoleIds: string[]; customRoles: string[] }) =>
  a.interestedRoleIds.length + a.customRoles.length <= LIMITS.roles;

export const riasecScoresSchema = z.object(
  Object.fromEntries(RIASEC_LETTERS.map((l) => [l, z.number().min(0).max(1)])) as Record<
    (typeof RIASEC_LETTERS)[number],
    z.ZodNumber
  >,
) satisfies z.ZodType<RiasecScores>;

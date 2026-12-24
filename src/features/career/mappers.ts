import { z } from 'zod';
import {
  EXPERIENCE_LEVELS,
  WORK_VALUES,
  type CareerFitInput,
  type EducationLevel,
  type ExperienceLevel,
  type RiasecScores,
  type Role,
  type SwipeValue,
  type WorkValue,
} from '@/features/onboarding/types';
import { computeRiasecScores, normalizeSkillSlug } from './fit';

/** Pure DB-row → app-type mapping and validation for the career feature. No I/O. */

// ---------------------------------------------------------------------------
// Row schemas (snake_case, as PostgREST returns them)
// ---------------------------------------------------------------------------

const WORK_VALUE_IDS = WORK_VALUES.map((v) => v.id) as [WorkValue, ...WorkValue[]];
const EXPERIENCE_IDS = EXPERIENCE_LEVELS.map((e) => e.id) as [ExperienceLevel, ...ExperienceLevel[]];

/** numeric columns come back as numbers or strings depending on the driver. */
const num = z.union([z.number(), z.string().regex(/^-?\d+(\.\d+)?$/)]).transform(Number);
const unit = num.pipe(z.number().min(0).max(1));

const riasecSchema = z.object({ R: unit, I: unit, A: unit, S: unit, E: unit, C: unit });

const roleSkillRow = z.object({
  skill_slug: z.string().min(1),
  importance: num.pipe(z.number().gt(0).max(1)),
  required: z.boolean(),
  // Embedded through role_skills.skill_slug → skills.slug.
  skills: z.object({ name: z.string().min(1) }).nullable().optional(),
});

const roleRow = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  family: z.string(),
  summary: z.string(),
  riasec: riasecSchema,
  // Unknown value ids are dropped rather than failing the whole role.
  work_values: z.array(z.string()).transform((vs) => vs.filter((v): v is WorkValue => (WORK_VALUE_IDS as string[]).includes(v))),
  min_education: z.number().int().min(1).max(5),
  entry_experience: z.enum(EXPERIENCE_IDS),
  demand_index: unit,
  salary_min_inr: num.nullable(),
  salary_max_inr: num.nullable(),
  role_skills: z.array(z.unknown()).nullable().optional(),
});

/** With each skill's display name, so career paths need no second request for names. */
export const ROLE_SELECT =
  'id, title, family, summary, riasec, work_values, min_education, entry_experience, demand_index, salary_min_inr, salary_max_inr, role_skills(skill_slug, importance, required, skills(name))';
export const ROLE_SELECT_WITHOUT_NAMES = ROLE_SELECT.replace(', skills(name)', '');

/** Maps one row to a Role, or null (with a warning) if it doesn't validate. Invalid skills are skipped individually. */
export function parseRoleRow(raw: unknown): Role | null {
  const parsed = roleRow.safeParse(raw);
  if (!parsed.success) {
    const id = (raw as { id?: unknown } | null)?.id;
    console.warn(`[career] skipping invalid role ${String(id ?? '?')}:`, parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
    return null;
  }
  const r = parsed.data;
  const skills = (r.role_skills ?? []).flatMap((s) => {
    const sp = roleSkillRow.safeParse(s);
    if (!sp.success) {
      console.warn(`[career] skipping invalid skill on role ${r.id}`);
      return [];
    }
    const name = sp.data.skills?.name;
    return [{ skillSlug: sp.data.skill_slug, importance: sp.data.importance, required: sp.data.required, ...(name ? { name } : {}) }];
  });
  return {
    id: r.id,
    title: r.title,
    family: r.family,
    summary: r.summary,
    riasec: r.riasec as RiasecScores,
    workValues: r.work_values,
    minEducation: r.min_education as EducationLevel,
    entryExperience: r.entry_experience,
    demandIndex: r.demand_index,
    salaryMinInr: r.salary_min_inr,
    salaryMaxInr: r.salary_max_inr,
    skills,
  };
}

// ---------------------------------------------------------------------------
// Onboarding answers
// ---------------------------------------------------------------------------

const onboardingRow = z.object({
  riasec_scores: z.unknown().nullable().optional(),
  riasec_swipes: z.record(z.string(), z.unknown()).nullable().optional(),
  work_values: z.array(z.string()).nullable().optional(),
  education_level: z.number().int().min(1).max(5).nullable().optional(),
  experience_level: z.string().nullable().optional(),
  interested_role_ids: z.array(z.string()).nullable().optional(),
});

function toSwipes(raw: Record<string, unknown> | null | undefined): Record<string, SwipeValue> {
  const out: Record<string, SwipeValue> = {};
  for (const [k, v] of Object.entries(raw ?? {})) {
    if (v === 0 || v === 1 || v === 2) out[k] = v;
  }
  return out;
}

/** The answers as kept on the phone (lib/store/saved.ts). */
export const CareerFitInputSchema = z.object({
  riasec: riasecSchema,
  skillSlugs: z.array(z.string()),
  workValues: z.array(z.enum(WORK_VALUE_IDS)),
  educationLevel: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).nullable(),
  experienceLevel: z.enum(EXPERIENCE_IDS).nullable(),
  interestedRoleIds: z.array(z.string()),
}) satisfies z.ZodType<CareerFitInput>;

/** Pure mapping from DB rows to CareerFitInput (exported for tests). */
export function toCareerFitInput(row: unknown, skillSlugs: string[]): CareerFitInput {
  const parsed = onboardingRow.safeParse(row ?? {});
  const r = parsed.success ? parsed.data : {};
  const scores = riasecSchema.safeParse(r.riasec_scores);
  const experience = (EXPERIENCE_IDS as string[]).includes(r.experience_level ?? '') ? (r.experience_level as ExperienceLevel) : null;
  return {
    riasec: scores.success ? (scores.data as RiasecScores) : computeRiasecScores(toSwipes(r.riasec_swipes)),
    skillSlugs: [...new Set(skillSlugs.map(normalizeSkillSlug).filter(Boolean))],
    workValues: (r.work_values ?? []).filter((v): v is WorkValue => (WORK_VALUE_IDS as string[]).includes(v)).slice(0, 3),
    educationLevel: (r.education_level ?? null) as EducationLevel | null,
    experienceLevel: experience,
    interestedRoleIds: r.interested_role_ids ?? [],
  };
}

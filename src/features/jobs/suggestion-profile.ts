// What suggested jobs are matched against: the person's goal, liked roles, skills, experience and
// city, from their quiz answers, skills and main résumé. Read once and kept on the phone; asked
// for again when any of them changes here (or after five minutes, for changes made elsewhere).
import { buildCandidate, EXPERIENCE_LEVEL_YEARS, type OnboardingFitRow } from '@contracts/candidate.ts';
import type { ResumeContent } from '@contracts/resume.ts';
import { myGoal, roleCatalog } from '@/features/career/api';
import type { Role } from '@/features/onboarding/types';
import { getResume, myResumes } from '@/features/resume/api';
import { isMissingColumn, runQuery } from '@/lib/query';
import { requireUserId } from '@/lib/session';
import { createResource } from '@/lib/store/resource';
import { keepOnPhone } from '@/lib/store/saved';
import { assertConfigured, supabase } from '@/lib/supabase';
import { SuggestionProfileSchema, type SuggestionProfile } from './suggest';

/** The quiz answers suggestions read. */
export type SuggestionAnswers = OnboardingFitRow & {
  interested_role_ids?: string[] | null;
  /** Roles typed in the quiz that aren't in the list. */
  custom_roles?: string[] | null;
};

export type SuggestionSources = {
  goal: string | null;
  roles: readonly Role[];
  answers: SuggestionAnswers | null;
  skillNames: string[];
  resume: ResumeContent | null;
};

/** Enough for any profile; keeps the copy on the phone small. */
const MAX_ROLES = 12;
const MAX_SKILLS = 80;
/** The résumé's latest jobs that count as roles (the first ones are the most recent). */
const RESUME_JOBS = 2;

const key = (s: string) => s.trim().toLowerCase();

/** Pure: the profile from what was read. Years come from the résumé's dates, else the quiz answer, else unknown. */
export function toSuggestionProfile(src: SuggestionSources, now: Date): SuggestionProfile {
  const goal = src.goal?.trim() || null;
  const ob = src.answers;
  const seen = new Set(goal ? [key(goal)] : []);
  const roles: SuggestionProfile['roles'] = [];
  const add = (title: string | null | undefined, from: 'interest' | 'resume') => {
    const t = title?.trim();
    if (!t || seen.has(key(t)) || roles.length >= MAX_ROLES) return;
    seen.add(key(t));
    roles.push({ title: t, from });
  };
  const byId = new Map(src.roles.map((r) => [r.id, r.title]));
  for (const id of ob?.interested_role_ids ?? []) add(byId.get(id), 'interest');
  for (const custom of ob?.custom_roles ?? []) add(custom, 'interest');
  if (src.resume) {
    add(src.resume.headline, 'resume');
    for (const job of src.resume.experience.slice(0, RESUME_JOBS)) add(job.title, 'resume');
  }

  const candidate = buildCandidate({ resume: src.resume, skillNames: src.skillNames, onboarding: ob }, now);
  const months = ob?.experience_months;
  const answered =
    typeof months === 'number' && Number.isFinite(months) && months >= 0
      ? months / 12
      : ob?.experience_level && ob.experience_level in EXPERIENCE_LEVEL_YEARS
        ? EXPERIENCE_LEVEL_YEARS[ob.experience_level]!
        : null;
  const fromCandidate = candidate && candidate.yearsExperience > 0 ? candidate.yearsExperience : null;

  return {
    goal,
    roles,
    skills: (candidate?.skills ?? []).slice(0, MAX_SKILLS),
    years: fromCandidate ?? answered,
    city: ob?.preferred_city?.trim() || null,
    relocate: ob?.open_to_relocate ?? null,
    remote: ob?.remote_preferred ?? null,
  };
}

const ANSWERS = 'interested_role_ids, education_level, experience_level, preferred_city, open_to_relocate, remote_preferred';
/** Columns added later (20261228000001, 20270110000001): read without them on an older database. */
const NEWER_ANSWERS = 'custom_roles, experience_months';

async function readAnswers(userId: string): Promise<SuggestionAnswers | null> {
  const read = (columns: string) => runQuery<SuggestionAnswers | null>(() => supabase.from('onboarding_profiles').select(columns).eq('user_id', userId).maybeSingle());
  return read(`${ANSWERS}, ${NEWER_ANSWERS}`).catch((err: unknown) => {
    if (!isMissingColumn(err)) throw err;
    return read(ANSWERS);
  });
}

async function readSkillNames(userId: string): Promise<string[]> {
  type Name = { name: string };
  const rows = await runQuery<{ skills: Name | Name[] | null }[]>(() => supabase.from('user_skills').select('skills(name)').eq('user_id', userId));
  return (rows ?? []).flatMap((row) => (Array.isArray(row.skills) ? row.skills : row.skills ? [row.skills] : []).map((s) => s.name));
}

/** The main résumé's content: the primary one, else the newest that isn't a copy tailored to a job. */
async function readMainResume(): Promise<ResumeContent | null> {
  const list = await myResumes.load();
  const main = list.find((r) => r.is_primary) ?? list.find((r) => !r.target_job_id);
  return main ? (await getResume(main.id)).content : null;
}

async function loadSuggestionProfile(): Promise<SuggestionProfile> {
  assertConfigured();
  const userId = await requireUserId();
  // The goal, the roles and the résumé are nice to have: without one, the rest still suggest.
  const [goal, roles, answers, skillNames, resume] = await Promise.all([
    myGoal.load().then(
      (g) => g.title,
      () => null,
    ),
    roleCatalog.load().catch(() => [] as Role[]),
    readAnswers(userId),
    readSkillNames(userId),
    readMainResume().catch(() => null),
  ]);
  return toSuggestionProfile({ goal, roles, answers, skillNames, resume }, new Date());
}

/** The person's profile for suggested jobs, shared by the Jobs page. */
export const mySuggestionProfile = keepOnPhone(
  'suggest',
  createResource(loadSuggestionProfile, { name: 'suggestionProfile', from: ['answers', 'goal', 'skills'] }),
  SuggestionProfileSchema,
);

// A résumé saved or added on this phone: its headline, jobs and skills may have changed.
let seenResumes: unknown;
myResumes.subscribe(() => {
  const { data } = myResumes.snapshot();
  if (data === seenResumes) return;
  const changed = seenResumes !== undefined;
  seenResumes = data;
  if (changed) mySuggestionProfile.invalidate();
});

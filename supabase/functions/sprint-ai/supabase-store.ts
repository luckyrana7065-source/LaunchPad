// SprintStore on Supabase, with the service role. Every per-person query is scoped to the caller's id.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { Lesson, SprintMinutes, StreakState, TaskFeedback } from '../_shared/contracts/sprint.ts';
import { supabaseStore as jobStore } from '../job-from-screenshot/supabase-store.ts';
import type { SprintRow, SprintStore } from './store.ts';

type SprintDb = {
  id: string;
  user_id: string;
  level: number;
  minutes: SprintMinutes;
  status: 'in_progress' | 'completed';
  day: string;
  quiz_score: number | null;
  quiz_answers: number[] | null;
  task_attempts: number;
  task_feedback: TaskFeedback | null;
  task_passed: boolean | null;
  skills: { id: string; name: string } | { id: string; name: string }[] | null;
  skill_lessons: { content: Lesson } | { content: Lesson }[] | null;
};
const SPRINT_SELECT =
  'id, user_id, level, minutes, status, day, quiz_score, quiz_answers, task_attempts, task_feedback, task_passed, skills(id, name), skill_lessons(content)';
const one = <T>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

function toRow(d: SprintDb): SprintRow {
  const skill = one(d.skills);
  return {
    id: d.id,
    userId: d.user_id,
    skill: { id: skill?.id ?? '', name: skill?.name ?? '' },
    level: d.level,
    minutes: d.minutes,
    status: d.status,
    day: d.day,
    quizScore: d.quiz_score,
    quizAnswers: d.quiz_answers,
    taskAttempts: d.task_attempts,
    taskFeedback: d.task_feedback,
    taskPassed: d.task_passed,
    lesson: one(d.skill_lessons)?.content ?? null,
  };
}

export function supabaseSprintStore(admin: SupabaseClient): SprintStore {
  const quota = jobStore(admin);
  return {
    consume: (userId, feature) => quota.consume(userId, feature),
    refund: (userId, feature) => quota.refund(userId, feature),

    async findSkill(skillId) {
      const { data, error } = await admin.from('skills').select('id, name, category').eq('id', skillId).eq('approved', true).maybeSingle();
      if (error) throw error;
      return data ?? null;
    },

    async topGap(userId) {
      const { data, error } = await admin.rpc('skill_gaps', { uid: userId }).limit(1);
      if (error) throw error;
      const gap = (data as { skill_id: string; name: string }[] | null)?.[0];
      if (!gap) return null;
      const { data: skill } = await admin.from('skills').select('category').eq('id', gap.skill_id).maybeSingle();
      return { id: gap.skill_id, name: gap.name, category: skill?.category ?? null };
    },

    async completedLevels(userId, skillId) {
      const { data, error } = await admin.from('skill_sprints').select('level').eq('user_id', userId).eq('skill_id', skillId).eq('status', 'completed');
      if (error) throw error;
      return (data ?? []).map((r) => r.level as number);
    },

    async findOpenSprint(userId, skillId, level, minutes, day) {
      const { data, error } = await admin
        .from('skill_sprints')
        .select(SPRINT_SELECT)
        .eq('user_id', userId)
        .eq('skill_id', skillId)
        .eq('level', level)
        .eq('minutes', minutes)
        .eq('day', day)
        .eq('status', 'in_progress')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data ? toRow(data as unknown as SprintDb) : null;
    },

    async findLessons(skillId, level, minutes, promptVersion) {
      const { data, error } = await admin
        .from('skill_lessons')
        .select('id, variant, content')
        .eq('skill_id', skillId)
        .eq('level', level)
        .eq('minutes', minutes)
        .eq('prompt_version', promptVersion)
        .order('variant', { ascending: true });
      if (error) throw error;
      return (data ?? []).map((d) => ({ id: d.id as string, variant: d.variant as number, lesson: d.content as Lesson }));
    },

    async quizzedLessonIds(userId, skillId, level) {
      const { data, error } = await admin
        .from('skill_sprints')
        .select('lesson_id')
        .eq('user_id', userId)
        .eq('skill_id', skillId)
        .eq('level', level)
        .not('quiz_score', 'is', null)
        .not('lesson_id', 'is', null)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []).map((r) => r.lesson_id as string);
    },

    async insertLesson(row) {
      const { data, error } = await admin
        .from('skill_lessons')
        .upsert(
          { skill_id: row.skillId, level: row.level, minutes: row.minutes, prompt_version: row.promptVersion, variant: row.variant, content: row.lesson },
          { onConflict: 'skill_id,level,minutes,prompt_version,variant', ignoreDuplicates: true },
        )
        .select('id, variant, content');
      if (error) throw error;
      if (data?.[0]) return { id: data[0].id, variant: data[0].variant, lesson: data[0].content as Lesson };
      // Someone else saved this variant a moment earlier: use theirs, so everyone gets the same quiz.
      const existing = (await this.findLessons(row.skillId, row.level, row.minutes, row.promptVersion)).find((l) => l.variant === row.variant);
      if (!existing) throw new Error('lesson_insert_lost');
      return existing;
    },

    async insertSprint(row) {
      const { data, error } = await admin
        .from('skill_sprints')
        .insert({ user_id: row.userId, skill_id: row.skillId, lesson_id: row.lessonId, level: row.level, minutes: row.minutes, day: row.day })
        .select('id')
        .single();
      if (error) throw error;
      return data.id as string;
    },

    async findSprint(userId, sprintId) {
      const { data, error } = await admin.from('skill_sprints').select(SPRINT_SELECT).eq('id', sprintId).eq('user_id', userId).maybeSingle();
      if (error) throw error;
      return data ? toRow(data as unknown as SprintDb) : null;
    },

    async saveQuiz(sprintId, answers, score) {
      const { error } = await admin.from('skill_sprints').update({ quiz_answers: answers, quiz_score: score }).eq('id', sprintId);
      if (error) throw error;
    },

    async saveTask(sprintId, row) {
      const { error } = await admin
        .from('skill_sprints')
        .update({ task_answer: row.answer, task_feedback: row.feedback, task_attempts: row.attempts, task_passed: row.passed })
        .eq('id', sprintId);
      if (error) throw error;
    },

    async completeSprint(sprintId, userId) {
      const { data, error } = await admin.rpc('complete_sprint', { sid: sprintId, uid: userId });
      if (error) throw error;
      const r = data as { streak: StreakState; badge: boolean; level: number };
      return { streak: r.streak, badge: r.badge, level: r.level };
    },
  };
}

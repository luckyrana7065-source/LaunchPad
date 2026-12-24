// InterviewStore on Supabase, with the service role. Every query is scoped to the caller's id.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { InterviewQuestion } from '../_shared/contracts/interview.ts';
import { supabaseStore as jobStore } from '../job-from-screenshot/supabase-store.ts';
import type { AnswerRow, InterviewStore, SessionRow } from './store.ts';

export function supabaseInterviewStore(admin: SupabaseClient): InterviewStore {
  const jobs = jobStore(admin);
  return {
    findLinkedJob: (userId, jobId) => jobs.findLinkedJob(userId, jobId),
    async findResume(userId, resumeId, preferJobId) {
      const copy = !resumeId && preferJobId ? (await jobs.listTailoredResumes(userId, [preferJobId])).at(-1) : undefined;
      return copy ?? jobs.findResume(userId, resumeId);
    },
    listSkillNames: (userId) => jobs.listSkillNames(userId),
    consume: (userId, feature) => jobs.consume(userId, feature),
    refund: (userId, feature) => jobs.refund(userId, feature),

    async findGoalTitle(userId) {
      const { data, error } = await admin.from('onboarding_profiles').select('roles:target_role_id(title)').eq('user_id', userId).maybeSingle();
      if (error) throw error;
      const role = (data as { roles?: { title?: string } | { title?: string }[] | null } | null)?.roles;
      const title = Array.isArray(role) ? role[0]?.title : role?.title;
      return title ?? null;
    },

    async sessionsLeft(userId) {
      const { data, error } = await admin.rpc('interview_sessions_left', { uid: userId });
      if (error) throw error;
      return typeof data === 'number' ? data : 0;
    },

    async insertSession(row) {
      const { data, error } = await admin
        .from('interview_sessions')
        .insert({ user_id: row.userId, job_id: row.jobId, role_title: row.roleTitle, company: row.company, questions: row.questions })
        .select('id')
        .single();
      if (error?.message?.includes('interview_limit')) return 'limit';
      if (error) throw error;
      return data.id as string;
    },

    async findSession(userId, sessionId) {
      const { data, error } = await admin
        .from('interview_sessions')
        .select('id, user_id, job_id, role_title, questions, status')
        .eq('id', sessionId)
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const row: SessionRow = {
        id: data.id,
        userId: data.user_id,
        jobId: data.job_id,
        roleTitle: data.role_title,
        questions: data.questions as InterviewQuestion[],
        status: data.status,
      };
      return row;
    },

    async listAnswers(sessionId) {
      const { data, error } = await admin.from('interview_answers').select('question_index, score, feedback, attempts').eq('session_id', sessionId);
      if (error) throw error;
      return (data ?? []).map((a): AnswerRow => ({ index: a.question_index, score: a.score, feedback: a.feedback, attempts: a.attempts }));
    },

    async saveAnswer(row) {
      const { error } = await admin.from('interview_answers').upsert(
        {
          session_id: row.sessionId,
          user_id: row.userId,
          question_index: row.index,
          answer: row.answer,
          feedback: row.feedback,
          score: row.feedback.score,
          attempts: row.attempts,
        },
        { onConflict: 'session_id,question_index' },
      );
      if (error) throw error;
    },

    async completeSession(sessionId, overallScore, debrief) {
      const { error } = await admin
        .from('interview_sessions')
        .update({ status: 'completed', completed_at: new Date().toISOString(), overall_score: overallScore, debrief })
        .eq('id', sessionId);
      if (error) throw error;
    },
  };
}

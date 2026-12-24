import { type PublicJob, toPublicJobs } from './jobs.ts';
import { supabase } from './supabase.ts';

export async function listPublicJobs(max = 200): Promise<PublicJob[]> {
  const { data, error } = await supabase().rpc('public_jobs', { max_jobs: max });
  if (error) throw error;
  return toPublicJobs(data);
}

export async function getPublicJob(id: string): Promise<PublicJob | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await supabase().rpc('public_job', { job: id });
  if (error) throw error;
  return toPublicJobs(data)[0] ?? null;
}

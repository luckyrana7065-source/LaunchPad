-- Phase 2.4: application tracker.
-- Per application: interview dates, and the résumé the person applied with, frozen at that moment
-- (later edits to the résumé, or deleting it, don't change what was sent).

alter table public.user_jobs
  add column interview_dates timestamptz[] not null default '{}'
    constraint user_jobs_interview_dates_check check (cardinality(interview_dates) <= 10 and array_position(interview_dates, null) is null),
  -- Not a foreign key: the frozen copy below is what counts, and must outlive the résumé.
  add column applied_resume_id uuid,
  add column applied_resume_title text,
  add column applied_resume_template text,
  add column applied_resume_content jsonb;

alter table public.user_jobs
  add constraint user_jobs_followup_after_added check (next_followup_at is null or next_followup_at > created_at - interval '1 day');

-- When the app links a résumé, copy it here; unlinking clears the copy. The copy columns are not
-- writable by the app: only this trigger fills them, and only from the user's own résumé.
create or replace function public.user_jobs_freeze_resume()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if tg_op = 'UPDATE' and new.applied_resume_id is not distinct from old.applied_resume_id then
    new.applied_resume_title := old.applied_resume_title;
    new.applied_resume_template := old.applied_resume_template;
    new.applied_resume_content := old.applied_resume_content;
    return new;
  end if;
  if new.applied_resume_id is null then
    new.applied_resume_title := null;
    new.applied_resume_template := null;
    new.applied_resume_content := null;
    return new;
  end if;
  select title, template, content into r from public.resumes where id = new.applied_resume_id and user_id = new.user_id;
  if not found then
    raise exception 'résumé not found' using errcode = 'foreign_key_violation';
  end if;
  new.applied_resume_title := r.title;
  new.applied_resume_template := r.template;
  new.applied_resume_content := r.content;
  return new;
end;
$$;

revoke all on function public.user_jobs_freeze_resume() from public, anon, authenticated;

create trigger user_jobs_freeze_resume
  before insert or update of applied_resume_id, applied_resume_title, applied_resume_template, applied_resume_content on public.user_jobs
  for each row execute function public.user_jobs_freeze_resume();

grant update (interview_dates, applied_resume_id) on public.user_jobs to authenticated;

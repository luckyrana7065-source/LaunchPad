-- Main résumé, made safe.
-- 1. Switching the main résumé was two separate updates from the app: if the second failed, the
--    person had no main résumé. set_primary_resume does both in one transaction.
-- 2. The first résumé is the main one even when the app couldn't count the existing ones.

create or replace function public.set_primary_resume(p_id uuid)
returns void language plpgsql security invoker set search_path = public as $$
begin
  -- Row security limits both updates to the caller's own résumés.
  if not exists (select 1 from public.resumes where id = p_id) then
    raise exception 'resume_not_found' using errcode = 'P0002';
  end if;
  -- Clear first: the unique index allows one main résumé per person, checked row by row.
  update public.resumes set is_primary = false where is_primary and id <> p_id and user_id = auth.uid();
  update public.resumes set is_primary = true where id = p_id and not is_primary;
end;
$$;

revoke execute on function public.set_primary_resume(uuid) from public, anon;
grant execute on function public.set_primary_resume(uuid) to authenticated;

create or replace function public.resumes_first_is_primary()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if not new.is_primary and not exists (select 1 from public.resumes where user_id = new.user_id and is_primary) then
    new.is_primary := true;
  end if;
  return new;
end;
$$;

drop trigger if exists resumes_first_is_primary on public.resumes;
create trigger resumes_first_is_primary before insert on public.resumes
  for each row execute function public.resumes_first_is_primary();

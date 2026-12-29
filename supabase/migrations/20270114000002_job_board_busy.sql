-- Job boards: a board that says "too many requests" (429), still after the function asked again, is
-- noted as `busy` rather than `unreachable`, so `last_error` says why a read failed. Like
-- `unreachable`, it never switches a board off: it is read again within the hour.
alter table public.job_sources drop constraint if exists job_sources_last_error_check;
alter table public.job_sources add constraint job_sources_last_error_check
  check (last_error in ('not_found', 'unreachable', 'busy', 'bad_response'));

-- As in 20270113000001, with `busy` kept. A board that answers "no such company" three times in a
-- row is switched off.
create or replace function public.record_job_feed_error(source uuid, err text)
returns void language sql security definer set search_path = public as $$
  update public.job_sources
     set failures = least(failures + 1, 1000),
         last_error = case when err in ('not_found', 'unreachable', 'busy', 'bad_response') then err else 'bad_response' end,
         enabled = enabled and not (err = 'not_found' and failures + 1 >= 3)
   where id = source;
$$;
revoke all on function public.record_job_feed_error(uuid, text) from public, anon, authenticated;
grant execute on function public.record_job_feed_error(uuid, text) to service_role;

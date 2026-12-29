-- Job boards: reads spread over the hour, so a board's API isn't asked by many reads at once.
--
-- The first round read every company in the same few minutes: 16 calls at once, each reading its
-- boards one after another and up to 4 job pages at a time. Greenhouse answers "too many requests"
-- (429) when one address asks that fast, and Supabase's functions share addresses: 78 of the 308
-- boards failed. And as each board is read again an hour after its last read, every company came
-- due in the same minute again, hour after hour.
--
-- Now a 10-minute run reads at most a fifth of the list (one call per 10 companies, at most 16):
-- 7 calls for 308 companies. The first round takes 50 minutes and no longer comes due all at once;
-- each company is still read about once an hour. The function also asks a busy board again
-- (fetch-feed.ts).

-- Discover calls for one 10-minute run: one per 10 companies due, and at most a fifth of the
-- companies listed (`listed`, those switched on), at least 1 while any are due, never more than 16.
create or replace function public.found_jobs_discover_calls(due int, listed int)
returns int language sql immutable as $$
  select least(ceil(greatest(due, 0) / 10.0)::int, greatest(1, least(16, ceil(greatest(listed, 0) / 50.0)::int)))
$$;
revoke all on function public.found_jobs_discover_calls(int, int) from public, anon, authenticated;

-- The schedule (20270113000001), with the number of discover calls above; the rest is unchanged.
create or replace function public.run_found_jobs()
returns int language plpgsql security definer set search_path = public as $$
declare
  due int := public.job_sources_due();
  waiting int := (select count(*) from public.employer_job_links where status = 'waiting');
  discover int := public.found_jobs_discover_calls(due, (select count(*)::int from public.job_sources where enabled));
  process int := least(3, ceil(waiting / 6.0)::int);
  base text;
  secret text;
begin
  if discover + process = 0 then
    return 0;
  end if;
  begin
    select decrypted_secret into base from vault.decrypted_secrets where name = 'project_url';
    select decrypted_secret into secret from vault.decrypted_secrets where name = 'employer_jobs_cron_secret';
  exception when others then
    raise notice 'Found jobs: Vault is not available (%).', sqlerrm;
    return 0;
  end;
  if base is null or secret is null then
    raise notice 'Found jobs: add the project_url and employer_jobs_cron_secret Vault secrets (docs/employer-portal.md).';
    return 0;
  end if;
  for i in 1..discover + process loop
    perform net.http_post(
      url := rtrim(base, '/') || '/functions/v1/employer-jobs',
      body := case when i <= discover then '{"action":"discover"}' else '{"action":"process"}' end::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
      timeout_milliseconds := 300000
    );
  end loop;
  return discover + process;
end $$;
revoke all on function public.run_found_jobs() from public, anon, authenticated;

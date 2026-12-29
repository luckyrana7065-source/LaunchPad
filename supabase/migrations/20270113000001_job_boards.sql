-- ---------------------------------------------------------------------------
-- Jobs found on companies' own job boards (owner, 2026-12-29). docs/job-boards.md.
--
-- Every hour NaukriSwitch reads the public job feeds of a list of top companies (the top 500
-- worldwide and the top 300 in India that publish one) from the hiring software they post jobs
-- with: Greenhouse, Lever, Ashby and SmartRecruiters. Their newest jobs are listed on the Jobs page
-- and the website under the company's own name, marked "Found by NaukriSwitch", and Apply opens
-- the company's own page. At least 75% of the jobs listed this way are in India. A job that leaves
-- its company's feed closes.
--
-- How: Supabase Cron calls the employer-jobs function every 10 minutes: action "discover" for the
-- companies not read in the last hour (up to 10 feeds a call, one at a time), which records the jobs posted in
-- the last 30 days (found_job_items) and then runs queue_found_jobs(): the newest go on the usual
-- queue (employer_job_links, with the posting's text and the company's name), at most
-- found_jobs_per_day() a day (each costs one AI reading), keeping India's share. Action "process"
-- reads them with the AI job reader, as it does an employer's link. The calls use the same two
-- Vault secrets as the daily job check (docs/employer-portal.md).
-- ---------------------------------------------------------------------------

-- The hiring software a company's job board runs on. lever_eu: a Lever account hosted in Europe.
create type public.job_board as enum ('greenhouse', 'lever', 'lever_eu', 'ashby', 'smartrecruiters');

create table public.job_sources (
  id            uuid primary key default gen_random_uuid(),
  company_name  text not null check (char_length(company_name) between 2 and 120),
  board         public.job_board not null,
  -- The company's name on the board: boards.greenhouse.io/<token>, jobs.lever.co/<token>, ...
  board_token   text not null check (board_token ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$'),
  -- Which list the company is on, and its place there (1 = top).
  list_name     text not null check (list_name in ('top_global', 'top_india')),
  rank          int not null check (rank > 0),
  enabled       boolean not null default true,
  -- Last claimed for reading, and last read in full.
  tried_at      timestamptz,
  read_at       timestamptz,
  failures      smallint not null default 0,
  last_error    text check (last_error in ('not_found', 'unreachable', 'bad_response')),
  jobs_in_feed       int,
  india_jobs_in_feed int,
  created_at    timestamptz not null default now(),
  unique (board, board_token)
);
create index job_sources_due_idx on public.job_sources (tried_at nulls first, rank) where enabled;

-- The jobs in each feed posted in the last 30 days: what has been seen, and what was queued.
create table public.found_job_items (
  id           uuid primary key default gen_random_uuid(),
  source_id    uuid not null references public.job_sources (id) on delete cascade,
  external_id  text not null check (char_length(external_id) between 1 and 200),
  url          text not null check (url ~ '^https://[^\s/]+' and char_length(url) <= 2000),
  title        text not null check (char_length(title) between 1 and 300),
  location     text check (char_length(location) <= 300),
  in_india     boolean not null,
  remote       boolean not null default false,
  posted_at    timestamptz not null,
  posting_text text not null check (char_length(posting_text) between 1 and 20000),
  -- The last read whose feed had the job.
  seen_at      timestamptz not null default now(),
  link_id      uuid references public.employer_job_links (id) on delete set null,
  queued_at    timestamptz,
  created_at   timestamptz not null default now(),
  unique (source_id, external_id)
);
create index found_job_items_waiting_idx on public.found_job_items (in_india, remote desc, posted_at desc) where queued_at is null;
create index found_job_items_queued_idx on public.found_job_items (queued_at) where queued_at is not null;
create index found_job_items_link_idx on public.found_job_items (link_id) where link_id is not null;

alter table public.job_sources enable row level security;
alter table public.found_job_items enable row level security;
create policy "job sources: admins read" on public.job_sources for select to authenticated using ((select public.is_admin()));
create policy "found jobs: admins read" on public.found_job_items for select to authenticated using ((select public.is_admin()));
revoke all on public.job_sources, public.found_job_items from anon, authenticated;
grant select on public.job_sources, public.found_job_items to authenticated;
grant select, insert, update, delete on public.job_sources, public.found_job_items to service_role;

-- A queued job remembers its board and the company's name: the reader names the job after the
-- company, not after the board's site (boards.greenhouse.io is not a company).
alter table public.employer_job_links
  add column source_id    uuid references public.job_sources (id) on delete set null,
  add column company_name text check (char_length(company_name) between 2 and 120);
create index employer_job_links_source_idx on public.employer_job_links (source_id) where source_id is not null;

-- NaukriSwitch's own account, which the found jobs belong to (made by hand in production; made
-- here if it isn't there yet, so the schedule never has nowhere to put them).
insert into public.organizations (name, website_domain, verified_at, verification_method, jobs_need_review, finds_jobs)
values ('NaukriSwitch', 'naukriswitch.com', now(), 'manual', false, true)
on conflict (website_domain) do update set finds_jobs = true;

-- ---------------------------------------------------------------------------
-- The owner's numbers. Changed by a new migration.
-- ---------------------------------------------------------------------------
-- New found jobs read a day (India time): each is one AI reading, about ₹0.05-0.10.
create or replace function public.found_jobs_per_day() returns int language sql immutable as $$ select 300 $$;
-- The least share of found jobs listed that are in India.
create or replace function public.found_jobs_india_share() returns numeric language sql immutable as $$ select 0.75 $$;

-- ---------------------------------------------------------------------------
-- For the Edge Function (service role only).
-- ---------------------------------------------------------------------------

-- Companies not tried in the last hour (55 minutes, so an hourly round never slips a turn).
create or replace function public.job_sources_due()
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.job_sources
   where enabled and (tried_at is null or tried_at < now() - interval '55 minutes')
$$;
revoke all on function public.job_sources_due() from public, anon, authenticated;
grant execute on function public.job_sources_due() to service_role;

-- The ids of the jobs recorded for a company, as one array (no row limit through the API).
create or replace function public.found_job_ids(source uuid)
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(external_id), '{}') from public.found_job_items where source_id = source
$$;
revoke all on function public.found_job_ids(uuid) from public, anon, authenticated;
grant execute on function public.found_job_ids(uuid) to service_role;

-- Takes up to `max_sources` due companies, longest waiting first; two calls never take the same one.
create or replace function public.claim_job_sources(max_sources int default 10)
returns setof public.job_sources language sql security definer set search_path = public as $$
  update public.job_sources s
     set tried_at = now()
   where s.id in (
     select q.id from public.job_sources q
      where q.enabled and (q.tried_at is null or q.tried_at < now() - interval '55 minutes')
      order by q.tried_at nulls first, q.rank
      limit greatest(1, least(max_sources, 100))
      for update skip locked)
  returning s.*;
$$;
revoke all on function public.claim_job_sources(int) from public, anon, authenticated;
grant execute on function public.claim_job_sources(int) to service_role;

-- One read of a company's feed. `seen`: the ids of every job in the feed now; `items`: the jobs not
-- recorded before, with their text; `complete`: the whole feed was read (a feed cut short closes
-- nothing). A job missing from two reads in a row has left the feed: its job closes, and a link not
-- read yet is dropped. Returns the jobs added and closed.
create or replace function public.record_job_feed(source uuid, seen text[], items jsonb, complete boolean, in_feed int, india_in_feed int)
returns table (added int, closed int) language plpgsql security definer set search_path = public as $$
declare
  s public.job_sources;
  t timestamptz := now();
  gone uuid[];
  n_added int := 0;
  n_closed int := 0;
begin
  select * into s from public.job_sources where id = source for update;
  if not found then
    return query select 0, 0;
    return;
  end if;

  update public.found_job_items set seen_at = t where source_id = source and external_id = any(coalesce(seen, '{}'));

  with ins as (
    insert into public.found_job_items as f (source_id, external_id, url, title, location, in_india, remote, posted_at, posting_text, seen_at)
    select source, left(i.external_id, 200), i.url, left(btrim(i.title), 300), nullif(left(btrim(coalesce(i.location, '')), 300), ''),
           coalesce(i.in_india, false), coalesce(i.remote, false), least(coalesce(i.posted_at, t), t), left(i.posting_text, 20000), t
      from jsonb_to_recordset(case when jsonb_typeof(items) = 'array' then items else '[]'::jsonb end)
           as i (external_id text, url text, title text, location text, in_india boolean, remote boolean, posted_at timestamptz, posting_text text)
     where nullif(i.external_id, '') is not null
       and i.url ~ '^https://[^\s/]+' and char_length(i.url) <= 2000
       and nullif(btrim(coalesce(i.title, '')), '') is not null
       and nullif(i.posting_text, '') is not null
    on conflict (source_id, external_id) do update set seen_at = excluded.seen_at
    returning (xmax = 0) as inserted
  )
  select count(*) filter (where inserted) into n_added from ins;

  if complete and s.read_at is not null then
    with left_feed as (
      delete from public.found_job_items i
       where i.source_id = source and i.seen_at < s.read_at
         and not exists (select 1 from public.employer_job_links l where l.id = i.link_id and l.status = 'processing')
      returning i.link_id
    )
    select array_agg(link_id) filter (where link_id is not null) into gone from left_feed;

    update public.jobs j set status = 'closed'
      from public.employer_job_links l
     where l.id = any(coalesce(gone, '{}')) and j.id = l.job_id and j.source = 'employer_posted' and j.status = 'active';
    get diagnostics n_closed = row_count;
    delete from public.employer_job_links where id = any(coalesce(gone, '{}')) and status in ('waiting', 'failed');
  end if;

  -- Not queued within 30 days of being posted: no longer new.
  delete from public.found_job_items where source_id = source and queued_at is null and posted_at < t - interval '30 days';

  -- Only a complete read counts as one of the two a job must be missing from.
  update public.job_sources
     set read_at = case when complete then t else read_at end, failures = 0, last_error = null,
         jobs_in_feed = in_feed, india_jobs_in_feed = india_in_feed
   where id = source;
  return query select n_added, n_closed;
end $$;
revoke all on function public.record_job_feed(uuid, text[], jsonb, boolean, int, int) from public, anon, authenticated;
grant execute on function public.record_job_feed(uuid, text[], jsonb, boolean, int, int) to service_role;

-- A read that failed. A board that answers "no such company" three times in a row is switched off.
create or replace function public.record_job_feed_error(source uuid, err text)
returns void language sql security definer set search_path = public as $$
  update public.job_sources
     set failures = least(failures + 1, 1000),
         last_error = case when err in ('not_found', 'unreachable', 'bad_response') then err else 'bad_response' end,
         enabled = enabled and not (err = 'not_found' and failures + 1 >= 3)
   where id = source;
$$;
revoke all on function public.record_job_feed_error(uuid, text) from public, anon, authenticated;
grant execute on function public.record_job_feed_error(uuid, text) to service_role;

-- Puts the newest found jobs on the queue, within today's number. Found jobs outside India never
-- pass a quarter of those listed (live, or queued and not read yet); a quarter of the day's room is
-- kept for them while they have any, remote ones first. Returns how many were queued.
create or replace function public.queue_found_jobs()
returns int language plpgsql security definer set search_path = public as $$
declare
  org uuid;
  day_start timestamptz := (((now() at time zone 'Asia/Kolkata')::date)::timestamp) at time zone 'Asia/Kolkata';
  fresh timestamptz := now() - interval '30 days';
  share numeric := public.found_jobs_india_share();
  room int;
  listed_india int;
  listed_other int;
  avail_india int;
  avail_other int;
  n_india int;
  n_other int;
  item record;
  link uuid;
  queued int := 0;
begin
  -- One at a time, so two calls can't both use the day's last room.
  perform pg_advisory_xact_lock(hashtextextended('queue_found_jobs', 0));
  select id into org from public.organizations where finds_jobs order by created_at limit 1;
  if org is null then
    return 0;
  end if;
  room := public.found_jobs_per_day() - (select count(*) from public.found_job_items where queued_at >= day_start);
  if room <= 0 then
    return 0;
  end if;

  select count(*) filter (where i.in_india), count(*) filter (where not i.in_india) into listed_india, listed_other
    from public.found_job_items i
    join public.employer_job_links l on l.id = i.link_id
    left join public.jobs j on j.id = l.job_id
   where l.status in ('waiting', 'processing') or (l.status = 'done' and j.status = 'active');
  select count(*) filter (where in_india), count(*) filter (where not in_india) into avail_india, avail_other
    from public.found_job_items where queued_at is null and posted_at >= fresh;

  n_india := least(avail_india, room - least(avail_other, floor(room * (1 - share))::int));
  n_other := greatest(0, least(avail_other, room - n_india, floor((listed_india + n_india) * (1 - share) / share)::int - listed_other));

  for item in
    select i.id, i.url, i.posting_text, i.source_id, s.company_name
      from public.found_job_items i join public.job_sources s on s.id = i.source_id
     where i.id in (
       (select id from public.found_job_items where queued_at is null and in_india and posted_at >= fresh order by posted_at desc limit n_india)
       union all
       (select id from public.found_job_items where queued_at is null and not in_india and posted_at >= fresh order by remote desc, posted_at desc limit n_other))
  loop
    link := null;
    insert into public.employer_job_links (org_id, url, pasted_text, source_id, company_name)
    values (org, item.url, item.posting_text, item.source_id, item.company_name)
    on conflict (org_id, url) do nothing
    returning id into link;
    if link is null then
      -- Already on the queue (the same job added by hand, or on two boards).
      select id into link from public.employer_job_links where org_id = org and url = item.url;
    end if;
    update public.found_job_items set link_id = link, queued_at = now() where id = item.id;
    queued := queued + 1;
  end loop;
  return queued;
end $$;
revoke all on function public.queue_found_jobs() from public, anon, authenticated;
grant execute on function public.queue_found_jobs() to service_role;

-- ---------------------------------------------------------------------------
-- The queue, as before, with found jobs in their place.
-- ---------------------------------------------------------------------------

-- Employers' own links are read before jobs found on boards.
create or replace function public.claim_job_links(org uuid default null, max_links int default 10)
returns setof public.employer_job_links language sql security definer set search_path = public as $$
  update public.employer_job_links l
     set status = 'processing', attempts = l.attempts + 1, error = null
   where l.id in (
     select q.id from public.employer_job_links q
      where (q.status = 'waiting' or (q.status = 'processing' and q.updated_at < now() - interval '10 minutes'))
        and (org is null or q.org_id = org)
      order by (q.source_id is not null), q.created_at
      limit greatest(1, least(max_links, 50))
      for update skip locked)
  returning l.*;
$$;
revoke all on function public.claim_job_links(uuid, int) from public, anon, authenticated;
grant execute on function public.claim_job_links(uuid, int) to service_role;

-- A job found on a board closes when it leaves the board's feed, so the daily page check skips it.
create or replace function public.job_checks_due()
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.employer_job_links q
    join public.jobs j on j.id = q.job_id
   where q.status = 'done' and j.status = 'active' and q.source_id is null
     and (q.checked_at is null or q.checked_at < public.job_check_round_start())
$$;
revoke all on function public.job_checks_due() from public, anon, authenticated;
grant execute on function public.job_checks_due() to service_role;

create or replace function public.claim_job_link_checks(max_links int default 40)
returns setof public.employer_job_links language sql security definer set search_path = public as $$
  update public.employer_job_links l
     set checked_at = now()
   where l.id in (
     select q.id from public.employer_job_links q
       join public.jobs j on j.id = q.job_id
      where q.status = 'done' and j.status = 'active' and q.source_id is null
        and (q.checked_at is null or q.checked_at < public.job_check_round_start())
      order by q.checked_at nulls first
      limit greatest(1, least(max_links, 100))
      for update of q skip locked)
  returning l.*;
$$;
revoke all on function public.claim_job_link_checks(int) from public, anon, authenticated;
grant execute on function public.claim_job_link_checks(int) to service_role;

-- An employer's 50 links a day count only the links people add, not found jobs.
create or replace function public.add_job_link(org uuid, link text, posting_text text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  clean text := regexp_replace(btrim(coalesce(link, '')), '#.*$', '');
  body  text := nullif(btrim(coalesce(posting_text, '')), '');
  existing public.employer_job_links;
  added    int;
  new_id   uuid;
begin
  if public.employer_role(org) is null then
    raise exception 'not_a_member' using errcode = 'insufficient_privilege';
  end if;
  if clean !~ '^https://[^\s/]+\.[^\s/]+' or clean ~ '\s' or char_length(clean) > 2000 then
    raise exception 'invalid_link' using errcode = 'invalid_parameter_value';
  end if;
  if char_length(body) > 20000 then
    raise exception 'text_too_long' using errcode = 'invalid_parameter_value';
  end if;

  select * into existing from public.employer_job_links l where l.org_id = org and l.url = clean for update;
  if existing.id is not null then
    if existing.status = 'failed' then
      update public.employer_job_links
         set status = 'waiting', error = null, attempts = 0, pasted_text = coalesce(body, pasted_text)
       where employer_job_links.id = existing.id;
    end if;
    return existing.id;
  end if;

  -- Counted under a lock on the company, so links sent together can't pass the limit.
  perform 1 from public.organizations o where o.id = org for update;
  select count(*) into added from public.employer_job_links l
   where l.org_id = org and l.created_at > now() - interval '1 day' and l.source_id is null;
  if added >= public.job_links_per_day() then
    raise exception 'rate_limited' using errcode = 'program_limit_exceeded';
  end if;

  insert into public.employer_job_links (org_id, url, pasted_text, submitted_by)
  values (org, clean, body, auth.uid())
  returning employer_job_links.id into new_id;
  return new_id;
end;
$$;
revoke all on function public.add_job_link(uuid, text, text) from public, anon;
grant execute on function public.add_job_link(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- The schedule: every 10 minutes, one discover call per 10 due companies (at most 16 at once: 960
-- companies an hour) and one process call per 6 waiting links (at most 3). Nothing to do, or the Vault secrets not set: nothing.
-- ---------------------------------------------------------------------------
create or replace function public.run_found_jobs()
returns int language plpgsql security definer set search_path = public as $$
declare
  due int := public.job_sources_due();
  waiting int := (select count(*) from public.employer_job_links where status = 'waiting');
  discover int := least(16, ceil(due / 10.0)::int);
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

do $$ begin
  create extension if not exists pg_net;
  create extension if not exists pg_cron;
  perform cron.schedule('naukriswitch-found-jobs', '*/10 * * * *', 'select public.run_found_jobs()');
exception when others then
  raise notice 'Found jobs not scheduled (%). Switch on Cron and pg_net under Integrations in the Supabase dashboard, then run this block again.', sqlerrm;
end $$;

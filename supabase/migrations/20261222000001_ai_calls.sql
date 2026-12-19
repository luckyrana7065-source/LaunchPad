-- One row per AI request, for cost and reliability dashboards.
-- Holds counts only: no prompts, outputs or anything the user wrote.
-- Written by Edge Functions with the service role; the app cannot read or write it.
create table public.ai_calls (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  -- Set to null when the account is deleted: the row then holds nothing personal,
  -- and monthly cost totals stay correct.
  user_id uuid references auth.users (id) on delete set null,
  feature text not null check (length(feature) between 1 and 64),
  requested_model text not null check (length(requested_model) between 1 and 100),
  served_model text check (length(served_model) between 1 and 100),
  fell_back boolean not null default false,
  outcome text not null check (
    outcome in ('ok', 'refusal', 'truncated', 'invalid_output', 'bad_input', 'provider_error')
  ),
  stop_reason text check (length(stop_reason) <= 40),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  cache_read_tokens integer not null default 0 check (cache_read_tokens >= 0),
  cache_write_tokens integer not null default 0 check (cache_write_tokens >= 0),
  -- Estimated, in millionths of a US dollar; null when the model has no known price.
  cost_usd_micros bigint check (cost_usd_micros >= 0),
  latency_ms integer not null check (latency_ms >= 0),
  provider_status smallint
);

comment on table public.ai_calls is
  'One row per AI request: feature, model, tokens, estimated cost, latency, outcome. No user content.';

create index ai_calls_created_at_idx on public.ai_calls (created_at);
create index ai_calls_user_created_idx on public.ai_calls (user_id, created_at) where user_id is not null;

alter table public.ai_calls enable row level security;
-- No policies: only the service role (which bypasses RLS) touches this table.
revoke all on public.ai_calls from anon, authenticated;
grant select, insert, update, delete on public.ai_calls to service_role;

-- Daily totals per feature and model, for the owner's dashboard (SQL editor or a BI tool).
create view public.ai_cost_daily
with (security_invoker = true) as
select
  date_trunc('day', created_at)::date as day,
  feature,
  coalesce(served_model, requested_model) as model,
  count(*) as calls,
  count(*) filter (where outcome <> 'ok') as failed_calls,
  count(*) filter (where fell_back) as fallback_calls,
  sum(input_tokens) as input_tokens,
  sum(output_tokens) as output_tokens,
  sum(cache_read_tokens) as cache_read_tokens,
  round(sum(cost_usd_micros) / 1e6, 4) as est_cost_usd,
  count(*) filter (where cost_usd_micros is null) as unpriced_calls,
  percentile_cont(0.5) within group (order by latency_ms) as p50_latency_ms,
  percentile_cont(0.9) within group (order by latency_ms) as p90_latency_ms
from public.ai_calls
group by 1, 2, 3;

comment on view public.ai_cost_daily is
  'Daily AI cost and latency per feature and model. Costs are estimates from token counts.';

revoke all on public.ai_cost_daily from anon, authenticated;
grant select on public.ai_cost_daily to service_role;

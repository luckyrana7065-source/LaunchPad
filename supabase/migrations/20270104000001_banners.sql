-- The banner at the top of the app's tabs: an advertisement or a coupon code.
-- The owner adds and edits rows in the Supabase dashboard (docs/banners.md); the app only reads
-- the ones running now. Everyone sees the same banner: nothing about a person decides which one,
-- because the privacy notice promises their data is not used for advertising.
--
-- Safe to run again: a table made by hand keeps its banners and gets the access rules below.
create table if not exists public.banners (
  id         uuid primary key default gen_random_uuid(),
  -- 'ad' is labelled "Ad" in the app, 'offer' (a coupon or deal) is labelled "Offer".
  kind       text not null check (kind in ('ad', 'offer')),
  title      text not null check (char_length(btrim(title)) between 1 and 60),
  body       text check (char_length(body) <= 140),
  -- Who is advertising, shown next to the label: "Ad · Acme Academy".
  sponsor    text check (char_length(btrim(sponsor)) between 1 and 40),
  -- A coupon code people can copy.
  code       text check (code ~ '^[A-Za-z0-9_-]{3,24}$'),
  -- Opened when the banner is tapped.
  link       text check (link ~ '^https://[^\s]+$' and char_length(link) <= 500),
  active     boolean not null default true,
  starts_at  timestamptz not null default now(),
  -- Empty: runs until it is switched off.
  ends_at    timestamptz,
  -- The highest shows first.
  priority   smallint not null default 0,
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);

alter table public.banners enable row level security;
drop policy if exists "read running banners" on public.banners;
create policy "read running banners" on public.banners for select to authenticated
  using (active and starts_at <= now() and (ends_at is null or ends_at > now()));

revoke all on public.banners from anon, authenticated;
grant select on public.banners to authenticated;
grant select, insert, update, delete on public.banners to service_role;

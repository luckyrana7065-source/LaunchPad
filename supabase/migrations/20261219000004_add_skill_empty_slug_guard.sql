-- Guard add_skill against names whose slug is empty (see workstream D note).
create or replace function public.add_skill(skill_name text, level smallint default null)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  clean text := regexp_replace(trim(coalesce(skill_name, '')), '\s+', ' ', 'g');
  s     text;
  sid   uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if char_length(clean) < 1 or char_length(clean) > 60
     or clean !~ '^[[:alnum:] +#./&()''-]+$' then
    raise exception 'invalid skill name' using errcode = '22023';
  end if;
  if (select count(*) from public.skills where created_by = auth.uid() and source = 'custom') >= 100 then
    raise exception 'custom skill limit reached' using errcode = '54000';
  end if;

  s := public.skill_slug(clean);
  -- Names with no ASCII letters or digits (e.g. only Devanagari) would all get
  -- the same empty slug and collide; reject until slugs support other scripts.
  if s = '' then
    raise exception 'skill name needs an English letter or number' using errcode = '22023';
  end if;

  select id into sid from public.skills
   where (slug = s or s = any (aliases) or slug = s || '~' || auth.uid()::text)
     and (approved or created_by = auth.uid())
   order by approved desc
   limit 1;

  if sid is null then
    insert into public.skills (name, slug, source, approved, created_by)
    values (clean, s || '~' || auth.uid()::text, 'custom', false, auth.uid())  -- per-user slug until approved
    returning id into sid;
  end if;

  insert into public.user_skills (user_id, skill_id, proficiency)
  values (auth.uid(), sid, level)
  on conflict (user_id, skill_id) do update set proficiency = excluded.proficiency;

  return sid;
end;
$$;

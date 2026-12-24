-- Words and texts the benchmark's fake people are made of. No real data: names come from the skills list.
create schema bench;
create table bench.words as select row_number() over (order by slug) as i, name, slug from public.skills where source = 'standard';
create table bench.texts as
  select t.i, (select string_agg(w.name || case w.i % 4 when 0 then ' and work with the team on' when 1 then ', build reports for' when 2 then '. You will use' else ' to help customers with' end, ' ' order by md5(w.name || t.i))
                 from bench.words w where (w.i * 31 + t.i * 17) % 5 < 2) as body
    from generate_series(0, 499) t(i);
create unique index on bench.texts (i);
create table bench.roles as select row_number() over (order by id) - 1 as i, id from public.roles where active;
create table bench.standard as select row_number() over (order by slug) - 1 as i, id, name, slug from public.skills where source = 'standard';
create unique index on bench.standard (i);
analyze bench.words; analyze bench.texts; analyze bench.roles; analyze bench.standard;
-- The same person always gets the same id, so a script can pick one by number.
create function bench.person(n bigint) returns uuid language sql immutable as $$ select md5('person' || n)::uuid $$;
create function bench.job(n bigint, k int) returns uuid language sql immutable as $$ select md5('job' || n || '-' || k)::uuid $$;
-- How many of something person n has: a few people have many, some have none.
create function bench.pick(n bigint, counts int[]) returns int language sql immutable as $$ select counts[1 + (n % cardinality(counts))::int] $$;
grant usage on schema bench to public;
grant execute on all functions in schema bench to public;
insert into public.banners (kind, title, code, priority) values ('offer', 'Half price for students', 'LAUNCH50', 2), ('ad', 'Learn SQL free', null, 1);

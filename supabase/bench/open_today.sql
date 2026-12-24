-- Opening Home the way the app did before: eleven requests, each its own transaction, as the API makes them.
\set n random(1, :people)
select bench.person(:n)::text as uid \gset
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :uid, true);
select id, full_name, email, email_verified, phone, phone_verified, auth_providers, onboarding_completed_at, policy_version from public.profiles where id = :uid::uuid;
commit;
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :uid, true);
select json_agg(x) from (select id, kind, title, body, sponsor, code, link, starts_at, priority from public.banners order by priority desc limit 20) x;
commit;
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :uid, true);
select json_agg(x) from (select u.job_id, u.fit_score, u.fit_breakdown ->> 'formulaVersion' as fit_version, u.tracker_status, u.created_at, u.applied_at, u.next_followup_at, u.interview_dates, u.applied_resume_id, row_to_json(j) as jobs from public.user_jobs u left join lateral (select id, title, company_name, location, deadline, created_at from public.jobs where id = u.job_id) j on true where u.user_id = :uid::uuid order by u.created_at desc limit 200) x;
commit;
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :uid, true);
select json_agg(x) from (select id, user_id, title, template, content, target_role_id, target_job_id, ats_score, is_primary, created_at, updated_at from public.resumes order by is_primary desc, updated_at desc) x;
commit;
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :uid, true);
select public.my_streak();
commit;
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :uid, true);
select json_agg(x) from public.my_skill_gaps() x;
commit;
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :uid, true);
select json_agg(x) from (select b.skill_id, b.earned_at, row_to_json(s) as skills from public.skill_badges b left join lateral (select name from public.skills where id = b.skill_id) s on true order by b.earned_at desc) x;
commit;
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :uid, true);
select json_agg(x) from (select p.id, p.skill_id, p.level, p.minutes, p.status, p.day, row_to_json(s) as skills from public.skill_sprints p left join lateral (select name from public.skills where id = p.skill_id) s on true order by p.created_at desc limit 100) x;
commit;
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :uid, true);
select json_agg(x) from (select daily_minutes from public.onboarding_profiles) x;
commit;
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :uid, true);
select json_agg(x) from (select target_role_id from public.onboarding_profiles where user_id = :uid::uuid) x;
commit;
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :uid, true);
select json_agg(x) from (select r.id, r.title, r.family, r.summary, r.riasec, r.work_values, r.min_education, r.entry_experience, r.demand_index, r.salary_min_inr, r.salary_max_inr, rs.list as role_skills from public.roles r left join lateral (select json_agg(q) as list from (select k.skill_slug, k.importance, k.required, row_to_json(s) as skills from public.role_skills k left join lateral (select name from public.skills where slug = k.skill_slug) s on true where k.role_id = r.id) q) rs on true where r.active order by r.title) x;
commit;

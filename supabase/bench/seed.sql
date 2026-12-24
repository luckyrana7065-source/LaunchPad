-- People number :from to :to, with the amounts of data we expect a year in: 4–5 saved jobs,
-- 1–2 résumés, 4 sprints and 10 AI requests each, and a custom skill for every second person.
set session_replication_role = replica;  -- no triggers or foreign-key checks: the data is consistent by construction
set synchronous_commit = off;
create temp table p as select n, bench.person(n) as id from generate_series(:from::bigint, :to::bigint) n;
analyze p;
insert into auth.users (id, email, email_confirmed_at) select id, 'person' || n || '@example.com', now() from p;
insert into public.profiles (id, full_name, email, email_verified, onboarding_completed_at, policy_version)
  select id, 'Person ' || n, 'person' || n || '@example.com', true, now() - interval '30 days', 'bench' from p;
insert into public.onboarding_profiles (user_id, current_status, education_level, experience_level, riasec_scores, work_values, target_role_id, daily_minutes, completed_at)
  select p.id, 'recent_graduate', 3, 'none', '{"R":0.3,"I":0.6,"A":0.4,"S":0.4,"E":0.4,"C":0.5}', '{growth,remote}', r.id, 10, now()
    from p join bench.roles r on r.i = p.n % (select count(*) from bench.roles);
insert into public.resumes (user_id, title, content, target_role_id, ats_score, is_primary, updated_at)
  select p.id, 'Résumé ' || k, jsonb_build_object(
           'contact', jsonb_build_object('fullName', 'Person ' || p.n, 'email', 'person' || p.n || '@example.com'),
           'headline', 'Graduate looking for a first job', 'summary', left(t.body, 500),
           'experience', jsonb_build_array(
             jsonb_build_object('title', 'Intern', 'company', 'Acme ' || p.n % 900, 'bullets', jsonb_build_array(substr(t.body, 500, 160), substr(t.body, 700, 150), substr(t.body, 900, 170))),
             jsonb_build_object('title', 'Volunteer', 'company', 'NGO', 'bullets', jsonb_build_array(substr(t.body, 1100, 140), substr(t.body, 1300, 160)))),
           'projects', jsonb_build_array(jsonb_build_object('name', 'Final year project', 'bullets', jsonb_build_array(substr(t.body, 1500, 180), substr(t.body, 1700, 170)))),
           'skills', jsonb_build_array(jsonb_build_object('label', 'Tools', 'items', to_jsonb(string_to_array(left(t.body, 240), ' '))))),
         null, 60 + (p.n % 35)::int, k = 1, now() - make_interval(hours => (p.n % 700)::int)
    from p cross join lateral generate_series(1, bench.pick(p.n, '{1,1,2,1,3}')) k join bench.texts t on t.i = (p.n + k * 7) % 500;
insert into public.jobs (id, source, title, company_name, location, description_text, required_skills, preferred_skills, fingerprint, submitted_by, created_at)
  select bench.job(p.n, k), 'user_screenshot', a.name || ' Associate', 'Acme ' || (p.n * k) % 5000, 'Pune', left(t.body, 2200), array[a.name, b.name, c.name], array[d.name],
         md5('fp' || p.n || '-' || k), p.id, now() - make_interval(hours => ((p.n * 13 + k * 97) % 2000)::int)
    from p cross join lateral generate_series(1, bench.pick(p.n, '{0,1,2,3,4,4,5,6,8,12}')) k
    join bench.texts t on t.i = (p.n * 3 + k) % 500
    join bench.standard a on a.i = (p.n + k * 11) % 500 join bench.standard b on b.i = (p.n + k * 29) % 500
    join bench.standard c on c.i = (p.n * 7 + k * 41) % 500 join bench.standard d on d.i = (p.n * 3 + k * 5) % 500;
insert into public.user_jobs (user_id, job_id, fit_score, fit_breakdown, tracker_status, created_at)
  select j.submitted_by, j.id, 30 + (extract(epoch from j.created_at)::bigint % 60)::int,
         jsonb_build_object('formulaVersion', 3, 'score', 60, 'matchedSkills', j.preferred_skills, 'missingRequiredSkills', to_jsonb(j.required_skills),
           'components', '{"requiredSkills":0.4,"preferredSkills":0.5,"experience":1,"role":0.6,"education":1,"keywords":0.4,"location":1}'::jsonb,
           'skills', (select jsonb_agg(jsonb_build_object('name', s, 'required', true, 'where', 'none', 'strength', 0)) from unnest(j.required_skills) s),
           'suggestions', jsonb_build_array(left(j.description_text, 180), substr(j.description_text, 300, 160))),
         (array['saved', 'saved', 'applied', 'interview', 'rejected']::public.tracker_status[])[1 + extract(epoch from j.created_at)::bigint % 5], j.created_at
    from public.jobs j join p on p.id = j.submitted_by;
insert into public.user_skills (user_id, skill_id)
  select distinct p.id, s.id from p cross join lateral generate_series(1, bench.pick(p.n, '{5,8,11,7}')) k join bench.standard s on s.i = (p.n * 5 + k * 37) % 500;
insert into public.skills (name, slug, source, approved, created_by)
  select 'Own skill ' || p.n % 50000, 'own-skill-' || p.n % 50000 || '~' || p.id, 'custom', false, p.id from p where p.n % 2 = 0;
insert into public.interview_sessions (user_id, role_title, company, questions, status, overall_score, debrief, completed_at, created_at)
  select p.id, 'Data Analyst', 'Acme', (select jsonb_agg(jsonb_build_object('category', 'role', 'text', substr(t.body, q * 150, 140), 'lookingFor', substr(t.body, q * 170, 160))) from generate_series(1, 5) q),
         'completed', 70, jsonb_build_object('strengths', jsonb_build_array(left(t.body, 200)), 'improve', jsonb_build_array(substr(t.body, 300, 250), substr(t.body, 700, 250))),
         now(), now() - make_interval(days => 8 + k * 3)
    from p cross join lateral generate_series(1, bench.pick(p.n, '{0,1,1,2,2}')) k join bench.texts t on t.i = (p.n * 11 + k) % 500;
insert into public.skill_sprints (user_id, skill_id, level, minutes, status, completed_at, quiz_score, task_answer, day, created_at)
  select p.id, s.id, k % 3, 10, 'completed', now(), 80, left(t.body, 300), current_date - k, now() - make_interval(days => k)
    from p cross join lateral generate_series(1, bench.pick(p.n, '{0,2,3,5,10}')) k join bench.standard s on s.i = (p.n + k) % 500 join bench.texts t on t.i = (p.n + k) % 500;
insert into public.user_streaks (user_id, current, longest, last_day) select id, 3, 5, current_date - 1 from p where n % 5 < 3;
insert into public.skill_badges (user_id, skill_id, quiz_score) select p.id, s.id, 90 from p join bench.standard s on s.i = p.n % 500 where p.n % 10 = 0;
insert into public.ai_calls (created_at, user_id, call_id, prompt_version, feature, requested_model, served_model, outcome, input_tokens, output_tokens, latency_ms)
  select now() - make_interval(secs => ((p.n * 7919 + k * 104729) % 2592000)::int), p.id, gen_random_uuid(), 'v1',
         (array['job_screenshot', 'resume_rewrite', 'interview_feedback', 'sprint_task'])[1 + (p.n + k) % 4], 'sonnet', 'sonnet', 'ok', 3000, 900, 4000 + ((p.n + k) % 9000)::int
    from p cross join generate_series(1, 10) k;
insert into public.ai_usage (user_id, feature, used_on, count)
  select p.id, f, current_date - (p.n % 30)::int, 2 from p cross join unnest(array['job_screenshot', 'interview_feedback', 'sprint_task']) f;

-- Opening Home now: the profile, then one request for everything else. The careers list is kept on the phone.
\set n random(1, :people)
select bench.person(:n)::text as uid \gset
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :uid, true);
select id, full_name, email, email_verified, phone, phone_verified, auth_providers, onboarding_completed_at, policy_version from public.profiles where id = :uid::uuid;
commit;
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :uid, true);
select public.my_screen('{profile,goal,jobs,resumes,streak,gaps,badges,sprints,banners,catalog}');
commit;

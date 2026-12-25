-- Launch checks (2026-12-25): a signed-out caller has no reason to ask whether an account has Pro.
-- (Signed-in people and the server keep is_pro; the database's own functions run as their owner.)
revoke execute on function public.is_pro(uuid) from public, anon;
grant execute on function public.is_pro(uuid) to authenticated, service_role;

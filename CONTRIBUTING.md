# Working on LaunchPad

Built so many people can work in parallel without breaking each other.

## Rules
1. **Branch per feature**, merge to `main` only through a pull request that passes CI.
2. **CI must be green:** typecheck, lint (zero warnings), unit tests, web build, database security tests, Edge Function typecheck, secret scan.
3. **Database changes = new migration file** in `supabase/migrations/` (never edit an applied one). Every new table needs RLS **and** explicit grants, plus a test in `supabase/tests/rls_test.sql`.
4. **Secrets never go in the repo.** App config is public by design (publishable key); server secrets live in Supabase Edge Function secrets.
5. **Features ship behind flags** (`feature_flags` table) so unfinished work can merge safely.

## Layout
| Path | What lives there |
|---|---|
| `src/app/` | Screens (Expo Router). Route groups: `(auth)` signed out, `(setup)` needs phone, `(app)` signed in |
| `src/features/<feature>/` | Feature UI and logic, one folder per workstream |
| `src/components/ui/` | Shared design system |
| `src/lib/` | Supabase client, validation, errors, retry |
| `supabase/migrations/` | Database schema, in order |
| `supabase/functions/` | Server code (Deno Edge Functions) |
| `supabase/tests/` | Database security tests |

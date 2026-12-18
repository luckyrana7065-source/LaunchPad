# Seed data: skills and career roles

Reference data ships as ordinary migrations, so every environment gets the same data:

| File | What it holds |
|---|---|
| `migrations/20261219000002_seed_skills.sql` | ~536 standard skills (`source='standard'`, `approved=true`) in 17 categories, each with `name`, `slug`, `category` and `aliases` |
| `migrations/20261219000003_seed_roles.sql` | 41 entry-level-friendly roles in 9 families (`ai`, `software`, `data`, `design`, `business`, `marketing`, `finance`, `people`, `operations`) and 8–12 `role_skills` per role |
| `tests/seed_test.sql` | Data checks, run by `tests/run.sh` |

## Sources and caveats (read before launch)

- **RIASEC profiles are approximations.** They were written from knowledge of O*NET interest
  profiles (O*NET's 1–7 scale normalized as `(x-1)/6`) without access to onetcenter.org, and
  have not been checked against the current O*NET database.
  - `data_source = 'onet-approx-2026'`: approximated from the single closest O*NET occupation (`onet_soc_code`).
  - `data_source = 'onet-derived-approx-2026'`: O*NET has no matching occupation (for example AI Agent Engineer),
    so the profile is a blend of the closest occupations. The SQL comment above each such row names them.
- **Salaries (`salary_min_inr`, `salary_max_inr`) and `demand_index` are estimates**, not taken from any dataset.
  They are indicative entry-level yearly CTC in India. Verify them against current market data
  (job portals, salary surveys, placement reports) before showing them to users as facts.
- `role_skills.importance` and `required` are editorial judgments.

To check the RIASEC values, download the O*NET "Interests" file (onetcenter.org, database
download) and compare each `onet_soc_code` row's RIASEC scores against the seed.

## Rules the tests enforce

- `skills.slug = public.skill_slug(name)`. Aliases are written in `skill_slug` form too.
  No alias may equal any skill's slug or any other alias. This is how `add_skill('JS')` finds JavaScript.
- Every `role_skills.skill_slug` exists in `skills`. Each role has 6–12 skills, at least 3 of them required.
- `riasec` has exactly the keys `R, I, A, S, E, C`, each a number in [0, 1].
- `work_values` has 2–4 ids from `WORK_VALUES` in `src/features/onboarding/types.ts`.
- `salary_min_inr <= salary_max_inr`, `demand_index` is in [0, 1], and the founder's priority roles exist.

## Adding or changing a skill or role

Never edit an applied migration. Write a new one, for example `supabase/migrations/2027MMDD000001_more_skills.sql`:

```sql
insert into public.skills (name, slug, category, source, approved, aliases)
select v.name, public.skill_slug(v.name), v.category, 'standard', true, v.aliases::text[]
from (values ('Svelte 5', 'Web & Mobile', '{svelte5}')) as v(name, category, aliases)
on conflict (slug) do nothing;

insert into public.role_skills (role_id, skill_slug, importance, required)
values ('frontend-developer', 'svelte-5', 0.40, false)
on conflict (role_id, skill_slug) do update set importance = excluded.importance, required = excluded.required;
```

For a new role, copy a row from the roles seed. Set `data_source` honestly, and add a comment
naming the O*NET occupations used if the profile is derived.

If a user-created custom skill should become standard, update that row instead of inserting a
duplicate. Set `approved = true`, `source = 'standard'`, `created_by = null`, and set `slug` to
`skill_slug(name)`. Then point any other custom duplicates at it through `mapped_to`.

Then run the database tests:

```bash
bash supabase/tests/run.sh   # must print ALL_RLS_TESTS_PASSED and ALL_SEED_TESTS_PASSED
```

-- Phase 4 wrap-up: more than one cached lesson per skill, level and length.
--
-- A "Prove it" sprint earns a verified badge. Taking it again used to give the same cached quiz, so
-- its answers could simply be remembered. Now each cached lesson has a variant number, and a person
-- who has already taken a prove-level quiz gets a variant they haven't seen (written on first need,
-- then shared like any lesson). Existing lessons become variant 0.

alter table public.skill_lessons
  add column variant smallint not null default 0 check (variant between 0 and 9);

alter table public.skill_lessons
  drop constraint skill_lessons_skill_id_level_minutes_prompt_version_key;

alter table public.skill_lessons
  add constraint skill_lessons_variant_key unique (skill_id, level, minutes, prompt_version, variant);

-- A job's description is its posting's own text. On 2027-01-01 a job found on InMobi's board showed
-- the single word "placeholder" instead: the reading model had skipped copying a long post, and the
-- job was saved with its stand-in. New reads keep the post's own text
-- (employer-jobs/handler.ts, job-from-screenshot/transcript.ts); this puts right the jobs already saved.
-- Safe to run again: the second time it changes nothing.

-- 1. A job found on a company's board takes its post from the board text its link was read from, as
--    new reads do. That text is the reader's labelled lines ("Job title: …"), a blank line, then the
--    post (employer-jobs/feeds.ts, postingText and postingBody).
update public.jobs j
   set description_text = b.post
  from (
    select l.job_id, left(btrim(substr(l.pasted_text, strpos(l.pasted_text, E'\n\n') + 2)), 20000) as post
      from public.employer_job_links l
     where l.source_id is not null
       and l.job_id is not null
       and strpos(l.pasted_text, E'\n\n') > 0
  ) b
 where b.job_id = j.id
   and j.found_by_naukriswitch
   and char_length(b.post) >= 150
   and j.description_text is distinct from b.post;

-- 2. Any other job whose description only stands in for one ("placeholder", "[Job description]",
--    "N/A", "…") has none: its page then shows no description rather than a wrong one. A job read from
--    screenshots has no text to take instead. The same stand-ins as transcript.ts's STAND_IN and LOREM.
update public.jobs
   set description_text = null
 where description_text ~* '^[[:space:][:punct:]…]*(placeholder|((the|full) )?(job )?description( text)?|n/?a|none|null|tbd)?[[:space:][:punct:]…]*$'
    or description_text ~* '^[[:space:][:punct:]]*lorem ipsum';

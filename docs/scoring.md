# How LaunchPad scores résumés and job fit

This page explains the two scores users see:

- **ATS score** (0–100): how well a résumé will survive an Applicant Tracking System and a recruiter’s first skim.
- **Job Fit %** (0–100): how well a candidate matches one specific job.

Both are deterministic. The same résumé and job always give the same number, and every point comes from a named check that the user can see and fix. Nothing is random and nothing is decided by an AI model. The code lives in:

| What | Where |
| --- | --- |
| ATS engine | `src/features/resume/ats/score.ts` (word lists in `rules.ts`) |
| ATS panel UI | `src/features/resume/ats/ats-panel.tsx` |
| Job Fit engine | `supabase/functions/_shared/contracts/job-fit.ts` |
| Skill matching (shared) | `supabase/functions/_shared/contracts/skill-match.ts`, `skill-aliases.ts` |
| Job-description keywords (shared) | `supabase/functions/_shared/contracts/jd-keywords.ts` |
| Résumé text helpers (shared) | `supabase/functions/_shared/contracts/resume-text.ts` |

If you change a number on this page, change it in the code too (and the other way round). The tests in `score.test.ts` and `job-fit.test.ts` check the fixture résumés below, so they will tell you if a change breaks the product promise.

---

## Part 1: ATS score

### What it promises

A résumé built well in LaunchPad should score **85 or higher** (“ATS-ready”). A weak résumé should not. The test fixtures prove this every build:

| Fixture | Score | Rule |
| --- | --- | --- |
| Strong fresher (B.Tech, one internship, two projects, every bullet with a number) | 100 | must be ≥ 85 |
| Strong data analyst, ~4 years, scored against data-analyst keywords | 100 | must be ≥ 85 |
| Same analyst, scored against an Android developer job | 75 | keywords must move the score |
| Weak résumé (no summary, vague bullets, no numbers, broken email, no phone) | 27 | must be < 60 |
| Empty résumé | 0 | must be < 15 |

### Grades

| Score | Grade | Colour |
| --- | --- | --- |
| 85–100 | ATS-ready | green |
| 70–84 | Good | brand indigo |
| 0–69 | Needs work | orange |

### How points are given

There are 23 checks. Their maximum points (weights) add up to exactly 100. The score is the sum of the points earned, rounded.

- **Partial credit.** Most checks give points in proportion to how much is right. If 7 of 10 bullets have a number, the “Bullets show numbers” check gives 70% of its 7 points.
- **Passed** means a check earned at least 80% of its points. Passed checks show a green tick and no tip.
- **Tips and Fix buttons.** Every check that is not passed has a plain-English tip. Where the app can help, it also has a fix action: open a section, rewrite the bullets of the worst role or project (the one with the most failing bullets), write a summary, or add missing keywords.
- **Nothing to check means no points.** An empty résumé does not get “free” points for having no clichés or no emoji. Checks on writing only award points once there are at least 30 words of summary, bullets and skills.

### Where the rules come from

The checks follow guidance that is widely published and consistent across sources:

- How ATS parsers read résumés: Jobscan’s ATS guides and parsing tests; the public help pages of Workday, Greenhouse and Lever on résumé parsing (they extract contact fields, job titles, dates and skills, and rank or filter by keywords); Naukri RMS, which Indian employers use the same way.
- How recruiters read résumés: résumé guides from Harvard’s Mignone Center for Career Success, Indeed Career Guide, and TopResume (action verbs, quantified results, no “responsible for”, no first person, about one page early in a career); LinkedIn’s published lists of overused profile buzzwords.
- Recruiter eye-tracking research (Ladders, 2018), which found recruiters spend seconds on a first pass, so short summaries and scannable bullets matter.

### The 23 checks

#### Keywords (25 points)

| Check | Points | Rule | Why it matters |
| --- | --- | --- | --- |
| Keywords recruiters search for | 25 | See below. | Most ATSs rank or filter candidates by how many of the job’s terms appear in the résumé. This is the single biggest factor. |

**With a target job or role** (the app passes the job’s skills plus keywords from its description):

- Each target keyword is matched against the résumé’s skills list and its full text, using the same skill matcher as Job Fit (see “How skills are matched” below). So “JS” matches “JavaScript” and “PowerBI” matches “Power BI”.
- Coverage = keywords found ÷ target keywords.
- Credit = (coverage ÷ 0.8)<sup>1.5</sup>, capped at 100%. Full credit at 80% coverage, because no real résumé repeats every phrase of a job post (Jobscan suggests aiming for roughly 75–80%). The 1.5 power makes low coverage cost a bit more than linear: 50% coverage earns 49% of the points, 70% earns 82%. This is what stops a well-written but untailored résumé from showing as ATS-ready for a job it barely matches.
- The panel shows found keywords as green chips and missing ones as dashed chips. Tapping a missing chip asks the editor to add it. The tip says to add only keywords the user genuinely has.

**Without a target:** the check counts distinct, specific skills and tools the résumé names (from the skills list and from the text, using the skills catalog). Full credit at 12. Buzzwords listed as skills (“Hardworking”, “Team player”) do not count. The tip suggests picking a target job for a real keyword check.

#### Bullets and wording (28 points)

Bullets are the lines under each experience entry and project.

| Check | Points | Rule | Why it matters |
| --- | --- | --- | --- |
| 2–6 bullets per role | 4 | Each role/project with 2–6 bullets scores fully, 1 bullet scores half, 7–8 score 70%, none scores 0. Averaged over entries. | Enough detail to show impact, few enough to skim. |
| Bullets start with action verbs | 6 | Share of bullets whose first word is a strong action verb (about 250 verbs, any tense, British or American spelling: “Built”, “Analysed”, “Leads”). | Shows what *you* did. Recommended by every major résumé guide. |
| Bullets show numbers | 7 | Share of bullets with a digit, %, ₹/Rs/INR/$, or a number word (“doubled”, “two”, “lakh”). | Numbers prove impact. The most repeated recruiter advice. |
| Bullets are 8–35 words | 3 | Share of bullets in that range. | One idea per bullet, one or two lines on the page. |
| No “I” or “my” | 3 | Share of bullets without I, me, my, mine, myself (“I/O” is fine). | Résumés are conventionally written without first person. |
| No “responsible for” | 3 | Share of bullets without duty phrases: responsible for, worked on, helped with, assisted with, involved in, participated in, tasked with, in charge of, part of a team, various tasks, etc. | These describe duties, not results. |
| No empty buzzwords | 2 | Clichés without proof: hardworking, team player, go-getter, detail-oriented, results-driven, self-motivated, quick learner, think outside the box, and similar. A cliché in a sentence that also has a number counts as proven and is not penalised. Each distinct unproven cliché costs half the points. | Recruiters skip claims anyone can make. |

#### Sections (20 points)

| Check | Points | Rule | Why it matters |
| --- | --- | --- | --- |
| Target job title | 3 | A headline of 10 words or fewer. Longer gets half. | ATS searches match on job titles. |
| Short summary | 5 | 30–90 words and 2–4 sentences. Shorter or longer earns proportionally less; the wrong sentence count earns 70%. | The first thing a recruiter reads, and a natural home for keywords. |
| Experience or projects | 5 | Any job with bullets gets full points. With no jobs: two projects with bullets get full points for freshers (under 1 year) and 80% otherwise; one project gets 60%. | Freshers can show work through projects. |
| Education | 3 | At least one entry with both degree and institution. Half if one is missing. | Indian employers often filter on degree. |
| Skills list | 4 | At least 6 distinct skills (fewer earns proportionally). Over 8 skills in one ungrouped list earns 70%; unlabelled groups earn 85%. | A grouped skills list is the easiest place for an ATS to find keywords. |

#### Contact details (12 points)

| Check | Points | Rule | Why it matters |
| --- | --- | --- | --- |
| Full name | 2 | At least 3 characters including letters. | Parsers put it in the candidate name field. |
| Valid email | 3 | Looks like name@domain.tld. | Parsers and recruiters need it; a typo loses the candidate. |
| Phone number | 3 | 10–13 digits, only digits, spaces, +, -, ( ). Indian mobiles with or without +91 pass. | Indian recruiters usually call first. |
| City | 2 | Any city text. | Recruiters filter by current location. |
| LinkedIn or portfolio | 2 | At least one link. | Most recruiters check a profile before calling. |

#### Length (5 points)

| Check | Points | Rule | Why it matters |
| --- | --- | --- | --- |
| Right length | 5 | Word count of the whole résumé, by years of experience: under 3 years 300–700 (about one page); 3–8 years 400–1,000; 8+ years 500–1,300. Below the range earns words ÷ minimum; above earns maximum ÷ words. | One page is the norm early in a career; too little content looks thin. |

Years of experience come from the experience dates (see “Years of experience” below) unless the app passes a value.

#### Parsing and dates (10 points)

| Check | Points | Rule | Why it matters |
| --- | --- | --- | --- |
| No emoji or icon symbols | 3 | Each field (contact, headline, summary, each bullet, skills, education) with emoji, arrows, stars, check marks, dingbats or icon-font characters costs a third. ₹, ©, dashes and ordinary bullets are fine. | Some parsers turn these into “?” or drop the line. Our PDF templates are always ATS-safe, but text typed into them may not be. |
| No ALL-CAPS paragraphs | 2 | Each summary, bullet or achievement of 4+ words that is at least 70% capitals costs a third. | Hard to read and can confuse section detection. |
| Dates are complete | 3 | Share of entries with valid dates. A date is a month (YYYY-MM) or a year alone (YYYY); a year alone is not penalised, because most freshers only know years. Jobs need a start date and an end date or “Present”, with start before end. Education needs at least a graduation year. Projects are only checked if they have any date. | Parsers calculate experience from dates; a missing date can mean zero experience. |
| Newest first | 2 | Share of neighbouring experience and education entries in reverse-chronological order (“Present” first). | What parsers and recruiters expect. |

### Compact view and celebration

- The compact panel (editor header) shows the ring, grade, and the **three checks with the most points to gain**, each with its Fix button.
- When a score goes from below 85 to 85 or above, the panel plays a short confetti burst and ring pulse with a success haptic. Users with Reduce Motion get the haptic only.

---

## Part 2: Job Fit %

### The formula

```
Job Fit = 100 × Σ (weight × component) − knockout penalties
```

The result is clamped to 0–100 and rounded. Each component is between 0 and 1, and the app shows each one, with its weight for this job, as part of the “why”. Some deal-breakers also cap the score (see Knockouts). Scoring is deterministic code, never the AI: the same résumé and post always get the same number, and every point can be explained.

This is formula version 6 (`JOB_FIT_FORMULA_VERSION`, saved in `fit_breakdown.formulaVersion`). The app quietly re-checks scores saved under an older version the first time the job list loads.

- **Version 1** treated a post with no skills or years as a perfect match, so a post scanned without its requirements gave everyone 86–87%.
- **Version 2** read the missing requirements from the post, screened professional qualifications and added the overqualified and severe-gap knockouts.
- **Version 3** scores the way HR matching engines do (see “Where version 3 comes from”). It asks *where* a skill is shown and how recently, counts close substitutes, counts only *relevant* years, compares the job titles and level someone has held, checks leadership, field of study and industry, and changes the weights with the job’s level.
- **Version 4** makes two readings of one post score alike: only the part of the post about the job is read, soft skills and phrases our catalog doesn’t know weigh half, and the missing-skills penalty grows with the gap (see “The same post, pasted or scanned”).
- **Version 5** no longer reads ordinary words as skills: a post that said “in a short time” asked for Short-Form Video, and “excel in your role” for Microsoft Excel (see “Found in text” below).
- **Version 6** counts skills tested in the app: a skill verified in a skill sprint (its “Prove it” level passed) counts like a certification, and a listed skill practised in sprints a little more than one only listed (see “Skills tested in the app” below).

#### Weights by the job’s level

| Component | Entry (trainee, 0–2 yrs) | Mid | Senior (5+ yrs) | Meaning |
| --- | --- | --- | --- | --- |
| Rq: required skills | 38% | 34% | 28% | Must-have skills, weighted by how the résumé proves them |
| Pf: preferred skills | 12% | 12% | 10% | Nice-to-have skills, the same way |
| Ex: relevant experience | 8% | 16% | 20% | Years in relevant roles against the job’s range |
| Ro: role fit | 7% | 12% | 20% | Past job titles, level and (for lead roles) leadership |
| Ed: education | 15% | 7% | 5% | Level, field of study, professional qualifications |
| Kw: keywords and industry | 10% | 9% | 7% | The post’s key terms in the résumé, plus its industry |
| Lo: location | 10% | 10% | 10% | Whether the candidate can work where the job is |

Recruiters judge freshers mostly on skills and education, and senior people mostly on what they have done and at what level, so the weights follow the job. The level is **entry** if the title is entry-level (Intern, Trainee, Fresher…), the maximum is 2 years or less, or the minimum is 0 with no maximum; **senior** if the minimum (stated or set by the title) is 5+ years; otherwise **mid**. Each set adds up to 1 (a test checks it). The score saves the weights it used, so the breakdown always shows the right ones.

### Rq and Pf: skills

**Which skills.** The post’s must-haves and nice-to-haves, as listed.

- **No skills listed at all:** the must-haves are read from the skills catalog terms that the title and description name (up to 10, most-mentioned first; soft skills left out), with a note that the post didn’t list its skills.
- **Nothing to go on** (no skills listed and none named): Rq and Pf are **0.5**, never a free pass, with a note that the score is a rough guess.
- **No preferred skills:** Pf follows Rq. A skill listed as both counts once, as required. Duplicates like “JS” and “JavaScript” count once.

**How each skill is proven.** A recruiter trusts a skill they can see someone use more than one in a list. Each job skill gets the credit of the best evidence the résumé has for it:

| Evidence | Credit | Example |
| --- | --- | --- |
| Used in a job (named in that role’s title or bullets) | 1 | “Built Power BI dashboards for 40 stores” under Data Analyst |
| … last used 3–6 years ago | 0.9 | |
| … last used 6+ years ago | 0.8 | |
| … used for under 12 months in all | × 0.9 | never below 0.8 |
| A project, a certification, or verified in a skill sprint | 0.9 (0.8 for mid and senior posts) | A Power BI capstone; AWS ML Specialty; the SQL badge |
| Listed, and practised in skill sprints | 0.8 | Excel on the résumé, with its “Practice” sprint done |
| Only listed (skills section, summary, onboarding) | 0.75 | |
| A close substitute (related skill) | 0.5 | Tableau for a Power BI job |
| Missing | 0 | |

- Months used and last used are worked out from the roles’ dates, as a CV parser would: each month is counted once, however many roles name the skill. The app shows a skill listed but never shown in use under “Listed, not shown”, with a tip to add a line that shows it.
- **Close substitutes** come from a short table of tools that do the same job (Power BI / Tableau / Looker / Qlik; AWS / Azure / GCP; PyTorch / TensorFlow / Keras; MySQL / PostgreSQL / SQL Server; React / Angular / Vue; Tally / Zoho Books / QuickBooks; and others, in `RELATED_SKILLS`). They earn half credit, still count as missing, and are shown as “Power BI (you have Tableau)”.
- **Importance.** A skill named in the job title counts double (a Python Developer without Python is a bigger gap than one without Docker); one the description mentions twice or more counts 1.5×. Soft skills, languages and phrases our catalog doesn’t know count half: filters rarely key on them, and people word them in many ways. Rq = Σ(importance × credit) ÷ Σ importance.
- A candidate “has” a skill if it is in their skills (résumé + profile), implied by one of their skills, or named as a whole phrase anywhere in their résumé text (see “How skills are matched”).
- Matched and missing skills are shown using the job’s own wording.
- An onboarding-only profile (no résumé) has no evidence to read: skills it has count 1, as before.

**Skills tested in the app** (version 6). A skill sprint goes Basics → Practice → Prove it, and the app shows each skill as *Learning* (Basics done), *Practised* (Practice done, or Prove it taken but not passed) or *Verified* (Prove it passed: a quiz of 80 or more and the task, both checked on the server; this earns the badge).

- **Verified** counts like a certification: 0.9, or 0.8 for mid and senior posts. It is proof made by a test rather than by work, so work in the last 3 years still counts more. The badge also puts the skill on the profile, so it is never missing, even if it was taken off the skills list later.
- **Practised** adds a little to a skill the person already lists: 0.8 instead of 0.75. Practising a skill they don't list adds nothing: a lesson and a quiz aren't proof of a skill, and a recruiter wouldn't know about it.
- **Learning** changes nothing.
- Shown in the app as “Verified in a skill sprint” on a job's details. A practised skill still shows under “Listed, not shown”, with the same tip.

**After a sprint.** When finishing a sprint changes how Job Fit sees its skill (Practised or Verified for the first time), the sprint function re-scores the person's open jobs that name the skill (the 25 newest of their 50 newest open, checked jobs), saves the new scores, and the “Sprint done” screen shows the biggest gains (“Data Analyst · Zomato: 62% → 68%”). Before and after differ only in that skill, so the gain is the sprint's own. When nothing went up yet (a skill the person doesn't list, still at Basics or Practice), the screen shows what verifying it would do instead, and saves nothing.

### Ex: relevant experience

**Relevant years, not total years.** Seven years in sales are not seven years as a data analyst. Each role is weighted by how relevant it is to this job, and each month counts once, at the weight of the most relevant role held that month:

- **Relevance** of a role = the better of (a) how alike its title is to the job’s title (see Ro) and (b) how many of the job’s skills its bullets show: 4 or more is plenty, but one skill in passing (“kept the sales tracker in Excel”) doesn’t count, it takes two (one is enough, at 0.45, when the post names only one or two skills). Soft skills are left out here. (b) is capped at 0.9 so the title still matters.
- **Weight** = 0.2 + 0.8 × min(1, relevance ÷ 0.6). A clearly relevant role counts in full; an unrelated one still counts a fifth (work habits, communication). Internships and traineeships count half on top of that.
- The app explains it: “We count about 1.4 years of your experience as relevant to this job”, and the gap message says “about 1.4 years of relevant experience (7.1 in all)”.

**Score.** Relevant years against the job’s range:

- Meets the minimum: **1**.
- **No years stated:** the title sets them, as a recruiter would read it. Lead → 6 years; Principal, Staff, Architect → 8; Head, Director, VP, Chief → 10; Senior, Manager → 3. An entry-level title (Intern, Trainee, Apprentice, Fresher, Junior, Entry level) means a maximum of 2. “Lead generation” is sales work, not a lead role. Stated years always win over the title.
- **No years stated and no seniority in the title: 0.85**, the same “unknown” as education.
- Below the minimum: **((years + 1) ÷ (minimum + 1))<sup>1.5</sup>**. The +1 keeps freshers from scoring a flat zero against “1+ years” posts, which in India are often open to strong freshers. Examples: fresher vs 0–1 years = 1; fresher vs 1 year = 0.35; 1 year vs 3 = 0.35; fresher vs 2 = 0.19; 6 years vs 8 = 0.69.
- Above the maximum: no change for the first extra year. After that, minus 0.1 per year, never below 0.4. Far above it is a knockout (overqualified). Because this uses relevant years too, a sales professional switching to data is not “overqualified” for a data trainee post.

### Ro: role fit

What recruiters read first on a CV: has this person done this kind of job, at this level?

- **Title match.** Job titles are compared on their role words, ignoring level words (Senior, Junior, II, Lead…) and decoration after a dash, bar or bracket (“Lead AI Engineer – Generative AI & Data Platforms” → *ai, engineer*), unless that leaves nothing (“Graduate Trainee - Analytics” → *analyst*). Synonyms are merged (developer = engineer, analytics = analyst, accounts = accountant, telecaller / lead generation = sales…), and near words count 0.6 (ML ≈ AI, data scientist ≈ analyst). The similarity is a weighted overlap of those words.
- The best title held counts: in full if held in the last 2 years, × 0.85 if 2–5 years ago, × 0.7 if older. The résumé headline is a stated target, not a job held: × 0.9 for someone with no roles yet, × 0.5 next to roles in other fields.
- **Nobody is expected to have held the title of an entry-level post:** title match is at least 0.7 there. For other posts, a résumé with no roles gets 0.35.
- **Level.** The candidate’s level (0 fresher, 1 under 5 years, 2 under 8, 3 under 12, 4 more), raised to match a senior title they held for a year or more, against the job’s level (from its title, else its minimum years). Same level **1**; one above **0.8**; one below **0.7**; two apart **0.4**; more **0.15**; job level unknown **0.85**.
- **Leadership**, only when the job leads people (a Lead / Manager / Head / Director / VP / Chief / Supervisor title, not “lead generation”, or a description that says lead / manage / mentor a team). **1** if a role shows it (a team-lead title, or “led a team of 4”, “mentored 3 analysts”); **0.6** if only a project, the summary or achievements show it (a club, a college fest); **0.2** if nothing does.
- Ro = 0.7 × title + 0.3 × level, or 0.5 × title + 0.2 × level + 0.3 × leadership when the job leads people. A post with no title scores 0.5. An onboarding-only profile gets the “no roles” value.

### Ed: education

The job’s education text is read into the same 1–5 scale as onboarding:

| Level | Examples recognised |
| --- | --- |
| 1 School | 10th, 12th, Class X / XII, 10+2, SSC, HSC, SSLC, PUC, higher secondary, intermediate, matric |
| 2 Diploma | Diploma, ITI, polytechnic |
| 3 Bachelor’s | B.Tech, B.E., BCA, BBA, B.Com, B.Sc, BA, BMS, LLB, MBBS, CA, graduate, any graduate, graduation, degree |
| 4 Master’s | MBA, PGDM, M.Tech, M.E., MCA, M.Sc, M.Com, MA, MS, post graduate, PG |
| 5 Doctorate | PhD, doctorate |

- Dots and spaces in abbreviations are ignored (“B. Tech”, “B.E.”, “M.C.A” all work).
- If several are listed (“B.Tech / Diploma”), the lowest one is the minimum.
- Short codes that are also English words (BE, ME, MA, MS, BA, CA) only count when written in capitals.
- Level: meets or exceeds = **1**; one level below = **0.5** (a diploma holder for a graduate job is often still considered); two or more below = **0.2**.
- **Field of study.** When the post asks for one (“B.Tech in CS or IT”, “graduate in Commerce”), the level is multiplied by a field score: the same field **1**, a neighbouring one **0.75**, another field **0.45**, flagged as a knockout. Fields: computing, engineering (electronics included), maths and statistics, science, commerce (finance and economics included), business and management, design, arts and humanities, law, health. Neighbours: computing–engineering, computing–maths, engineering–science, maths–science, maths–commerce, commerce–business, design–arts. BCA and MCA count as computing, B.Tech and B.E. with no branch as engineering, B.Com as commerce, BBA and MBA as business. “Any stream”, “any discipline” and “any graduate” ask for no field. A degree name alone (“B.Tech / B.E.”) asks for no field either, and codes like IT, CS and AI only count in capitals (“it is good to have” is not IT).
- **The candidate’s level** is the higher of their onboarding answer and the degrees in their résumé’s Education section. A degree still in progress counts once it ends within 12 months (fresher posts take final-year students); before that it counts one level lower.
- **Professional qualifications** (CA, CMA, CS, CFA, ACCA, CPA, FRM, PMP, CFP) are screened on their own, as recruiters do: a B.Com does not meet “CA required”. If the post requires one (not “preferred”, “a plus”, “good to have”), Ed is **1** when the résumé or skills show it (the certifications section counts) and **0.2** when not. Stages on the way don’t count: “CA Inter”, “CA Foundation”, “CFA Level 1”. Acronyms only match in capitals.
- **Unknown on either side = 0.85.** Most entry-level Indian posts accept any graduate, so not knowing is mildly reassuring, but it should not beat a confirmed match.

### Kw: keywords

- Up to **25 keywords** are pulled from the job description:
  1. Every skill from the skills catalog that the description names (aliases resolved, so “MS Excel” becomes “Microsoft Excel”).
  2. Other one- to three-word phrases with no filler words, kept if they repeat, or (single words only) if they look like a tool name: an acronym like KYC, a MixedCase name like HubSpot, or a name with + or #.
  3. Ranked by: +3 for catalog skills, +1 per mention, +1.5 for tool-like words, +0.5 per extra word in a phrase, −1.5 for soft skills and spoken languages (real requirements, but ATS filters rarely key on them). Ties go to whichever appears first.
- Filler words include common English words, words every job post uses (experience, candidate, role, strong, required, salary, CTC…), generic verbs (develop, manage, support…) and Indian city names.
- Coverage = keywords found in the résumé (text or skills) ÷ keywords extracted. **Full credit at 80% coverage.**
- **Company talk.** The introduction of the company, “What we offer”, benefits and character traits (“agile, curious, mindful”) are left out before keywords and industry are read.
- **Industry.** When the post names an industry (banking and finance, healthcare, retail and e-commerce, education, logistics, manufacturing, telecom, real estate, media and advertising, travel and hospitality, energy), Kw = 0.85 × coverage + 0.15 × (1 if the résumé shows work in that industry, else 0). Domain experience is a plus recruiters look for, but rarely a must.
- **No description = 0.7**: we cannot check, so we neither reward nor punish much.

The ATS score uses the same keyword list when a résumé is tailored to a job. The tailor screen computes both Job Fit and ATS on the phone with the same shared code the server uses, so the live "75% → 84%" is the number saved.

### Lo: location

Checked in this order:

1. Remote job (or a location that says remote / work from home): **1**.
2. Job city or candidate city unknown, or the job says only “India” / “multiple locations”: **0.8**.
3. Same city, same metro area, or “Pan India”: **1**. Metro areas that count as one place include Delhi NCR (Delhi, Gurugram/Gurgaon, Noida, Ghaziabad, Faridabad), Mumbai region (Mumbai, Navi Mumbai, Thane), Pune (with Pimpri-Chinchwad, Hinjewadi), Hyderabad/Secunderabad, and old and new city names (Bangalore/Bengaluru, Madras/Chennai, Calcutta/Kolkata, and others).
4. Different city: **1** if the candidate is open to relocating, **0.3** if not, **0.6** if we don’t know.
5. Then, if the candidate prefers remote work: an onsite job is capped at **0.5** and a hybrid job at **0.8**.

### Knockouts

Knockouts are deal-breakers a recruiter or ATS filter would often reject on. They subtract points after the weighted sum and come with a message the user sees. Most penalties are moderate (5–15 points) so one gap flags the risk without hiding everything else that fits. Three are outright rejections for most recruiters, so they also **cap** the score however well the rest fits.

| Knockout | Penalty | When | Message shown (example) |
| --- | --- | --- | --- |
| Missing core skills | up to 12 | The candidate has fewer than 40% of the required skills (and the job lists some). It grows with the gap, to 12 at 10% or less, so one skill more or less never moves the score by 12. | “You have 1 of the 4 must-have skills. Recruiters usually filter on these first.” |
| Experience gap | 10–25 | The job’s minimum (stated, or set by the title) is 2+ years and the candidate has less than half of it in relevant roles; for 5+ year minimums, less than three quarters. 10 points plus up to 15 more in proportion to the share missing. **Capped at 20%** when the candidate has under a third of a 5+ year minimum. Freshers are never hit for 0–1-year jobs. | “This job asks for at least 4 years of experience; your résumé shows about 1.” / “This is a lead role, which usually needs about 6+ years of experience; your résumé shows about 0.” |
| Missing qualification | 12 | The post requires a professional qualification and the résumé doesn’t show it. **Capped at 40%.** | “This job asks for CA (Chartered Accountant), and your résumé doesn’t show it.” |
| Overqualified | 6 | More than 5 *relevant* years beyond the job’s maximum (stated, or 2 for an entry-level title). **Capped at 55%.** | “This job is for up to 1 years of experience; with about 16 in this kind of work, recruiters may see you as overqualified.” |
| Leadership gap | 10 | The title leads people (Lead, Manager, Head, Director, VP, Chief, Supervisor, Team Leader; not “lead generation”) and the résumé shows leadership only outside work, or not at all. | “This role leads a team, and your résumé doesn’t show you leading or mentoring people yet. Add it if you have.” |
| Field mismatch | 4 | The post asks for a field of study and the candidate’s degrees are all in unrelated fields. | “This job asks for a degree in computer science or IT, and yours is in a different field.” |
| Requirements unclear | 0 | A note, not a penalty: the post lists no skills. | “This post doesn’t list its skills, so we checked you against the skills its title and description name.” |
| Education below minimum | 8 | Both levels are known and the candidate’s is below the job’s minimum (not used when the post asks for a qualification instead). | “This job asks for a master’s degree or higher.” |
| Location mismatch | 8 | Onsite job in a different city, and the candidate said they will not relocate. | “This job is onsite in Chennai, and you said you’d rather not relocate.” |

### What is never read: fairness

A score that a recruiter might lean on must not reward who someone is rather than what they can do. The formula never reads:

- **Name, email, phone, links or photo.** The résumé text that keywords are matched against is built without the contact block.
- **Which college.** Only the degree’s level and field count, never the institution.
- **Career gaps.** Only the months worked count, never the months between, so time off for study, health or caring for family costs nothing.
- **Age, gender, religion, caste, marital status**, and anything else a person can’t change. None of them are in the inputs.

Tests in `fit-evidence.test.ts` hold these: changing the name, email or college changes nothing; the same work with a two-year gap scores the same; adding a skill the job asks for never lowers a score. This follows the spirit of bias audits for automated hiring tools (New York City Local Law 144), which ask that scores not differ across groups for reasons unrelated to the job.

### Where version 3 comes from

Commercial matching engines don’t publish their exact formulas, but they describe what they weigh, and version 3 follows that:

- **Per-concept scores, weights that change with the job** (Textkernel’s “bi-metric” search and match scoring): skills, job titles, experience, education, industry and location are scored separately and combined with weights set for the job.
- **What CV parsers extract per skill**: where it was used, months of use and when it was last used (Textkernel, Phenom). We work these out from the roles’ dates.
- **Skill taxonomies with related skills**: a close substitute counts partly, not as an exact match.
- **Title normalisation**: “Software Developer” and “Software Engineer II” are the same role at different levels.
- **Relevant, not total, experience**, and seniority judged from the titles held: the long-standing approach in candidate-matching patents (for example US 7,711,573 on résumé-to-job matching).

---

## How skills are matched

Used by both scores, so they always agree on what “has this skill” means.

1. **Normalise:** lowercase, remove accents, “&” becomes “and”, “.NET” becomes “dotnet”, dots inside words are removed (“Node.js” → “nodejs”, “B.Tech” → “btech”), all other punctuation becomes a space.
2. **Simple plurals:** “dashboards” → “dashboard”, “technologies” → “technology”. Applied the same way to both sides.
3. **Spaces don’t matter:** “Power BI” and “PowerBI” are the same.
4. **Aliases:** a table built from the app’s skills catalog (every catalog skill and its aliases: JS/JavaScript, ML/Machine Learning, MS Excel/Excel/Microsoft Excel, React.js/React, Node/Node.js, k8s/Kubernetes, GCP/Google Cloud Platform…) plus common Indian spellings (“ms office suite”, “pbi”…).
5. **Filler words:** if a term isn’t a known skill, words like “knowledge of”, “proficiency in”, “strong”, “skills”, “programming” are dropped and it is looked up again. “Proficiency in MS Excel” matches Excel.
6. **Implied skills:** a short list where one skill clearly includes another, e.g. Advanced Excel, Pivot Tables, VBA or Power Query → Excel; PostgreSQL, MySQL, BigQuery → SQL; Pandas, NumPy, Django → Python; Next.js → React; MERN → MongoDB, Express, React, Node.
7. **Found in text:** a skill also counts if it, or one of its aliases, appears as a whole phrase in the résumé text (“Java” does not match “JavaScript” or “Javanese”). Skills that are also everyday words (Go, R, C, Swift, Rust, Express, Rest, Spring, Notion, Slack, Word…) are never matched from free text; they only match when listed as skills. A name typed as two words counts (“Java Script”, “Photo Shop”), but not where everyday wording only joins up into one by accident: “I am” is not IAM, “solid work experience” is not SolidWorks (`EVERYDAY_PHRASES`). A one-word name doesn’t count where it is used as an ordinary word: “tally the cash”, “eager to excel”, “bi-weekly”, “5th sem”, “an Android phone” (`EVERYDAY_USES`); elsewhere in the same text it still does. The same rules read the job’s post.
8. **Choices in a job post:** “Power BI or Tableau” and “VLOOKUP/XLOOKUP” are met by any one option. A slash only splits when every side has 3+ characters, so “A/B Testing”, “CI/CD” and “UI/UX” stay whole. (“HTML/CSS” is read as a choice too: a little lenient, accepted.) The extractor is told to keep such choices as one skill.
9. **Bracketed parts:** a listed skill like “MS Excel (Pivot Tables, VLOOKUP)” counts as each of its parts as well as the whole.

## Years of experience

Calculated from the Experience section (projects and education don’t count):

- **Internships and traineeships count at half**, as recruiters weigh them: a role titled Intern, Internship, Trainee, Apprentice or Apprenticeship. A year as a Graduate Trainee is 6 months. “Internal Auditor” is a job, not an internship.

- Both ends count: January to June is 6 months.
- A year alone counts from January when it is a start date and to December when it is an end date (to the current month if it is this year). So “2022 – 2024” is 3 years, “2024 – 2024” is 1 year and “Jun 2024 – 2024” is 7 months. We never guess a month for display or storage; this rule is only for counting.
- “Present” counts up to today.
- Overlapping or back-to-back roles are merged, so no month is counted twice.
- Roles without a valid start date, or with a blank end that isn’t “Present”, are ignored.
- Future months are cut off.

## Tested like a recruiter would judge it

`_shared/contracts/job-fit.levels.test.ts` builds 15 candidates from real-shaped résumés, with bullets and projects (fresher B.Com, final-year B.Tech with an internship, 2nd-year student, graduate trainee, 3-year analyst, 5-year data engineer, two 8-year GenAI engineers, one who has led a team and one who hasn’t, 16-year data leader, a 7-year sales professional who learnt SQL and Power BI, CA, CA Inter, PMP and no-PMP project managers, onboarding-only) and scores them against 8 posts (trainee analyst, 2–4-year analyst, senior remote data engineer, the Lead AI post scanned without skills, head of data, CA required, PMP required, lead generation executive). Each of the 43 cases is a score band and the flags that must or must not show, plus checks that each post ranks the right person first. When you change a weight, these say whether a recruiter’s judgement changed, not just a number.

`_shared/contracts/fit-evidence.test.ts` tests each version 3 rule on its own, changing one thing at a time: work beats a list, recent beats old, projects for entry vs mid posts, Tableau for Power BI, a title-named skill, relevant years and the “(7.1 in all)” message, title matching, the weights per level, leadership, field of study, industry, and the fairness rules above.

## The same post, pasted or scanned

The formula always gives one answer for one job, but the job itself is read by AI, which words things differently each time. So the post’s own text decides what it asks for, by rules (`_shared/contracts/job-text.ts`, `job-from-screenshot/ground.ts`):

- **Sections.** Headings split the post into requirements, nice-to-haves, experience, duties and company talk. Lines cut by a phone screen are joined again.
- **Skills.** Every skill the requirements name is on the list, with “X or Y” as one. Skills named only in the duties are nice-to-haves, or must-haves when the requirements name fewer than 3. What the AI adds counts only if a requirement says it and we know no skill for that requirement (“objection handling”). Its summaries (“AI-driven consulting”) and details of a listed skill (“pivot tables” under MS Excel) are left out.
- **Years.** The figure for the whole job wins, then the highest one required.
- **One job.** Readings of the same post are kept as one job.

`readings.deno.test.ts` scores 150 different readings of each of 4 posts for 4 people: the results may differ by at most 5 points. Before version 4 they differed by up to 42.

## Changing the scoring

- Keep ATS weights summing to 100 and each Job Fit weight set summing to 1 (tests enforce both).
- Never add an input from the “What is never read” list.
- If you change a threshold, re-run `npx jest` and check the fixture scores above still meet their rules, then update this page.
- Job Fit results carry `formulaVersion` (now 6). Bump it if a change would make stored scores misleading; the app re-checks older scores on its own.

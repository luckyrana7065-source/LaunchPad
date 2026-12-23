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
Job Fit = 100 × (0.40·Rq + 0.15·Pf + 0.15·Ex + 0.10·Ed + 0.10·Kw + 0.10·Lo) − knockout penalties
```

The result is clamped to 0–100 and rounded. Each letter is a component between 0 and 1, and the app shows each one as part of the “why”. Some deal-breakers also cap the score (see Knockouts).

This is formula version 2 (`JOB_FIT_FORMULA_VERSION`, saved in `fit_breakdown.formulaVersion`). Version 1 treated a post with no skills or years as a perfect match, so a post scanned without its requirements gave everyone 86–87%. The app quietly re-checks scores saved under version 1 the first time the job list loads.

| Component | Weight | Meaning |
| --- | --- | --- |
| Rq: required skills | 40% | Share of the job’s must-have skills the candidate has |
| Pf: preferred skills | 15% | Share of the nice-to-have skills the candidate has |
| Ex: experience | 15% | Years of experience against the job’s range |
| Ed: education | 10% | Highest education against the job’s minimum |
| Kw: keywords | 10% | Share of the job description’s key terms found in the résumé |
| Lo: location | 10% | Whether the candidate can work where the job is |

### Rq and Pf: skills

- Share = job skills the candidate has ÷ job skills listed.
- **No skills listed at all:** the must-haves are read from the skills catalog terms that the title and description name (up to 10, most-mentioned first; soft skills left out). A “Lead AI Engineer” post that mentions LLMs, RAG, MLOps, AWS, Python and PyTorch is scored on those, with a note that the post didn’t list its skills.
- **Nothing to go on** (no skills listed and none named): Rq and Pf are **0.5**, never a free pass, with a note that the score is a rough guess.
- **No preferred skills:** Pf follows Rq. A post without nice-to-haves neither helps nor hides a missing must-have.
- A skill listed as both required and preferred counts once, as required. Duplicates like “JS” and “JavaScript” count once.
- A candidate “has” a skill if it is in their skills (résumé + profile), implied by one of their skills, or named as a whole phrase anywhere in their résumé text.
- Matched and missing skills are shown using the job’s own wording.

### Ex: experience

- Candidate meets the minimum: **1**.
- **No years stated:** the title sets them, as a recruiter would read it. Lead → 6 years; Principal, Staff, Architect → 8; Head, Director, VP, Chief → 10; Senior, Manager → 3. An entry-level title (Intern, Trainee, Apprentice, Fresher, Junior, Entry level) means a maximum of 2. “Lead generation” is sales work, not a lead role. Stated years always win over the title.
- **No years stated and no seniority in the title: 0.85**, the same “unknown” as education.
- Below the minimum: **((years + 1) ÷ (minimum + 1))<sup>1.5</sup>**. The +1 keeps freshers from scoring a flat zero against “1+ years” posts, which in India are often open to strong freshers. Examples: fresher vs 0–1 years = 1; fresher vs 1 year = 0.35; 1 year vs 3 = 0.35; fresher vs 2 = 0.19; 6 years vs 8 = 0.69.
- Above the maximum: no change for the first extra year. After that, minus 0.1 per year, never below 0.4. Far above it is a knockout (overqualified).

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
- Scoring: meets or exceeds = **1**; one level below = **0.5** (a diploma holder for a graduate job is often still considered); two or more below = **0.2**.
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
| Missing core skills | 12 | The candidate has fewer than 40% of the required skills (and the job lists some). | “You have 1 of the 4 must-have skills. Recruiters usually filter on these first.” |
| Experience gap | 10–25 | The job’s minimum (stated, or set by the title) is 2+ years and the candidate has less than half of it; for 5+ year minimums, less than three quarters. 10 points plus up to 15 more in proportion to the share missing. **Capped at 20%** when the candidate has under a third of a 5+ year minimum. Freshers are never hit for 0–1-year jobs. | “This job asks for at least 4 years of experience; your résumé shows about 1.” / “This is a lead role, which usually needs about 6+ years of experience; your résumé shows about 0.” |
| Missing qualification | 12 | The post requires a professional qualification and the résumé doesn’t show it. **Capped at 40%.** | “This job asks for CA (Chartered Accountant), and your résumé doesn’t show it.” |
| Overqualified | 6 | More than 5 years beyond the job’s maximum (stated, or 2 for an entry-level title). **Capped at 55%.** | “This job is for up to 1 years of experience; with about 16, recruiters may see you as overqualified.” |
| Requirements unclear | 0 | A note, not a penalty: the post lists no skills. | “This post doesn’t list its skills, so we checked you against the skills its title and description name.” |
| Education below minimum | 8 | Both levels are known and the candidate’s is below the job’s minimum (not used when the post asks for a qualification instead). | “This job asks for a master’s degree or higher.” |
| Location mismatch | 8 | Onsite job in a different city, and the candidate said they will not relocate. | “This job is onsite in Chennai, and you said you’d rather not relocate.” |

---

## How skills are matched

Used by both scores, so they always agree on what “has this skill” means.

1. **Normalise:** lowercase, remove accents, “&” becomes “and”, “.NET” becomes “dotnet”, dots inside words are removed (“Node.js” → “nodejs”, “B.Tech” → “btech”), all other punctuation becomes a space.
2. **Simple plurals:** “dashboards” → “dashboard”, “technologies” → “technology”. Applied the same way to both sides.
3. **Spaces don’t matter:** “Power BI” and “PowerBI” are the same.
4. **Aliases:** a table built from the app’s skills catalog (every catalog skill and its aliases: JS/JavaScript, ML/Machine Learning, MS Excel/Excel/Microsoft Excel, React.js/React, Node/Node.js, k8s/Kubernetes, GCP/Google Cloud Platform…) plus common Indian spellings (“ms office suite”, “pbi”…).
5. **Filler words:** if a term isn’t a known skill, words like “knowledge of”, “proficiency in”, “strong”, “skills”, “programming” are dropped and it is looked up again. “Proficiency in MS Excel” matches Excel.
6. **Implied skills:** a short list where one skill clearly includes another, e.g. Advanced Excel, Pivot Tables, VBA or Power Query → Excel; PostgreSQL, MySQL, BigQuery → SQL; Pandas, NumPy, Django → Python; Next.js → React; MERN → MongoDB, Express, React, Node.
7. **Found in text:** a skill also counts if it, or one of its aliases, appears as a whole phrase in the résumé text (“Java” does not match “JavaScript” or “Javanese”). Skills that are also everyday words (Go, R, C, Swift, Rust, Express, Rest, Spring, Notion, Slack, Word…) are never matched from free text; they only match when listed as skills.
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

`_shared/contracts/job-fit.levels.test.ts` builds 13 candidates from real-shaped résumés (fresher B.Com, final-year B.Tech with an internship, 2nd-year student, graduate trainee, 3-year analyst, 5-year data engineer, 8-year GenAI engineer with an AWS certification, 16-year data leader, CA, CA Inter, PMP and no-PMP project managers, onboarding-only) and scores them against 8 posts (trainee analyst, 2–4-year analyst, senior remote data engineer, the Lead AI post scanned without skills, head of data, CA required, PMP required, lead generation executive). Each of the 38 cases is a score band and the flags that must or must not show, plus checks that each post ranks the right person first. When you change a weight, these say whether a recruiter’s judgement changed, not just a number.

## Changing the scoring

- Keep ATS weights summing to 100 and Job Fit weights summing to 1 (tests enforce both).
- If you change a threshold, re-run `npx jest` and check the fixture scores above still meet their rules, then update this page.
- Job Fit results carry `formulaVersion: 1`. Bump it if a change would make stored scores misleading.

import { supabase } from './supabase.ts';

/** The admin dashboard's numbers (public.admin_insights): totals only, nothing about any one person. */
export type Insights = {
  generated_at: string;
  today: string;
  since: string;
  days: number;
  /** False for "all time": there is no earlier period to compare with. */
  compares: boolean;
  people: { total: number; new: number; new_before: number; active: number; active_before: number; today: number; dau: number; wau: number; mau: number };
  daily: { day: string; new: number; active: number; returning: number; next_day: number }[];
  retention: { next_day: Came; week_1: Came; week_4: Came };
  activated: { of: number; did: number };
  cohorts: { week: string; size: number; active: number[] }[];
  journey: { key: StepKey; reached: number; from: number; continued: number; median_hours: number | null }[];
  features: { key: string; people: number; uses: number; repeat: number; people_before: number }[];
  finishing: Record<'interview' | 'sprints' | 'skill_tests', { started: number; finished: number }>;
  fit: { low: number; mid: number; high: number };
  applications: { sent: number; people: number; interviews: number; offers: number; rejected: number; sent_before: number };
  problems: { key: string; people: number; times: number }[];
  ai: { key: string; calls: number; failed: number; p50_ms: number; p90_ms: number; cost_inr: number; up: number; down: number }[];
  money: { pro: number; checkouts: number; buyers: number; revenue_inr: number; at_limit: number; at_limit_by: { key: string; people: number }[] };
  roles: { title: string; people: number }[];
};
export type Came = { of: number; came: number };
export type StepKey = 'signed_up' | 'agreed' | 'onboarded' | 'resume' | 'job' | 'fit' | 'improved' | 'applied' | 'interview';

/** `days`: how far back to look; null = since the first person. */
export async function loadInsights(days: number | null): Promise<Insights> {
  const { data, error } = await supabase().rpc('admin_insights', { p_days: days });
  if (error) throw error;
  return data as Insights;
}

/**
 * What good looks like. The first four are the targets in our pitch decks; the rest are our own
 * starting points. Change them here as we learn.
 */
export const GOALS = {
  /** Made a résumé or added a job within 7 days of joining. */
  activated: 0.6,
  week4: 0.3,
  pro: 0.05,
  callsPerTen: 1,
  nextDay: 0.3,
  week1: 0.4,
  stickiness: 0.2,
};

type Step = { label: string; does: string; goal: number; fixes: string[]; title: string };
/** Each step of the journey: the share of people who should go on to it, and what to try when they don't. */
export const STEPS: Record<StepKey, Step> = {
  signed_up: { label: 'Signed up', does: 'signed up', goal: 1, title: '', fixes: [] },
  agreed: {
    label: 'Agreed to the privacy notice',
    does: 'agreed to the privacy notice',
    goal: 0.95,
    title: 'People leave at the privacy screen',
    fixes: ['Shorten the screen to three plain lines and one button.', 'Say up front that résumés are never shown to employers without permission.'],
  },
  onboarded: {
    label: 'Finished the career quiz',
    does: 'finished the career quiz',
    goal: 0.8,
    title: 'The career quiz is losing people',
    fixes: ['Cut the quiz to the questions we need for a first result; ask the rest later.', 'Add “Skip for now” and show how many questions are left.', 'Show a first career match halfway through, as a reason to finish.'],
  },
  resume: {
    label: 'Made a résumé',
    does: 'made a résumé',
    goal: 0.7,
    title: 'People finish the quiz but don’t make a résumé',
    fixes: ['Open the résumé builder straight after the quiz, with the quiz answers filled in.', 'Put “Upload the résumé you have” first: it is the quickest way in.', 'Send one reminder the next day to people without a résumé.'],
  },
  job: {
    label: 'Added a job',
    does: 'added a job',
    goal: 0.7,
    title: 'People make a résumé but don’t add a job',
    fixes: ['After saving a résumé, ask “Which job is this for?” with a scan button.', 'Show three open jobs that suit their role on the home screen.', 'Show a 10-second example of scanning a job screenshot.'],
  },
  fit: {
    label: 'Checked their Job Fit',
    does: 'checked their Job Fit',
    goal: 0.9,
    title: 'People save jobs without checking their Job Fit',
    fixes: ['Make “Check your Job Fit” the main button on a job they haven’t checked.', 'Say on the button how many free checks they have left.'],
  },
  improved: {
    label: 'Improved their chances',
    does: 'tailored a résumé, practised an interview or built a skill',
    goal: 0.4,
    title: 'People see their Job Fit but don’t act on it',
    fixes: ['Put one next step under the score: “Tailor my résumé for this job”.', 'Show how many points tailoring could add before asking them to start.', 'Offer a 5-minute skill sprint for the biggest gap.'],
  },
  applied: {
    label: 'Applied to a job',
    does: 'applied to a job',
    goal: 0.5,
    title: 'People prepare but don’t apply',
    fixes: ['Finish tailoring with an “Apply now” button and the résumé ready to share.', 'Ask “Did you apply?” when they come back, with a one-tap Yes. Some may be applying without telling us.', 'Remind them about saved jobs that close soon.'],
  },
  interview: {
    label: 'Got an interview call',
    does: 'got an interview call',
    goal: 0.15,
    title: 'Applications aren’t turning into interviews yet',
    fixes: ['Steer people to jobs with a Job Fit of 70 or more.', 'Ask everyone who applied a week ago whether they heard back: calls may be going unrecorded.', 'Compare tailored and untailored applications by talking to five people who applied.'],
  },
};

const FEATURES: Record<string, string> = {
  resume_builder: 'Résumé builder',
  resume_tailor: 'Tailored résumé for a job',
  resume_ai: 'AI résumé writing help',
  resume_export: 'Résumé download or share',
  job_scan: 'Job scan',
  job_fit: 'Job Fit check',
  open_jobs: 'Open jobs from employers',
  tracker: 'Application tracker',
  interview: 'Mock interview',
  sprints: 'Skill sprints',
  skill_tests: 'Skill tests',
  career: 'Career goal and quiz',
};
const AI: Record<string, string> = {
  job_screenshot: 'Reading jobs and Job Fit',
  resume_rewrite: 'Rewriting résumé lines',
  resume_summary: 'Writing a résumé summary',
  resume_structure: 'Reading an uploaded résumé',
  resume_tailor: 'Tailoring a résumé',
  interview_questions: 'Interview questions',
  interview_feedback: 'Interview feedback',
  sprint_lesson: 'Skill sprint lessons',
  sprint_task: 'Checking sprint tasks',
  skill_check: 'Skill tests',
};
const PROBLEMS: Record<string, string> = { job_scan_failed: 'A job scan failed', fit_check_failed: 'A Job Fit check failed' };
const tidy = (key: string) => (key.charAt(0).toUpperCase() + key.slice(1)).replaceAll('_', ' ');
export const featureName = (key: string) => FEATURES[key] ?? tidy(key);
export const aiName = (key: string) => AI[key] ?? tidy(key);
export const problemName = (key: string) => PROBLEMS[key] ?? tidy(key);
export const FEATURE_KEYS = Object.keys(FEATURES);

export const rate = (part: number, whole: number): number | null => (whole > 0 ? part / whole : null);
export const pct = (r: number | null) => (r === null ? '–' : `${Math.round(r * 100)}%`);
export const count = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: n < 10 ? 1 : 0 });
export const people = (n: number) => `${count(n)} ${n === 1 ? 'person' : 'people'}`;
export const rupees = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: n < 100 ? 2 : 0 })}`;
/** Against the period before: null when there is nothing to compare with. */
export const change = (now: number, before: number, compares: boolean) => (compares && before > 0 ? (now - before) / before : null);
export function duration(hours: number | null): string | null {
  if (hours === null) return null;
  if (hours < 1) return 'within an hour';
  if (hours < 36) return `about ${Math.round(hours)} ${Math.round(hours) === 1 ? 'hour' : 'hours'}`;
  return `about ${Math.round(hours / 24)} days`;
}

export type Tone = 'fix' | 'watch' | 'good' | 'start';
export type Suggestion = {
  id: string;
  tone: Tone;
  title: string;
  /** The numbers behind it, in a sentence. */
  why: string;
  /** Product changes to try, the most promising first. */
  tries: string[];
  /** How many people or items the numbers come from: decides how sure we can be. */
  basis: number;
};

/** Below this, a percentage says nothing. */
const ENOUGH = 5;
export function sureness(basis: number): { label: string; note: string } {
  if (basis < 20) return { label: 'Early sign', note: 'Few people so far: talk to them before changing much.' };
  if (basis < 100) return { label: 'Fairly sure', note: 'Enough people to act on; keep watching.' };
  return { label: 'Clear pattern', note: 'Many people behind this.' };
}

/** The numbers as things to do: problems first, the ones touching most people on top. */
export function suggestions(d: Insights): Suggestion[] {
  const out: { weight: number; s: Suggestion }[] = [];
  const add = (weight: number, s: Suggestion) => out.push({ weight, s });

  if (d.people.total === 0) {
    return [
      {
        id: 'start',
        tone: 'start',
        title: 'Get your first beta users into the app',
        why: 'Nobody has signed up yet, so there is nothing to measure.',
        tries: ['Send your beta users the install link and one clear first task: “Scan a job you like”.', 'Sit with two or three of them, in person or on a call, while they try it.', 'Come back here the next day: the journey and return numbers start with the first sign-up.'],
        basis: 0,
      },
    ];
  }

  // The journey: how many more people would have gone on, had the step met its goal.
  for (const s of d.journey) {
    const step = STEPS[s.key];
    if (!step || s.key === 'signed_up' || s.from < ENOUGH) continue;
    const went = s.continued / s.from;
    if (went >= step.goal) continue;
    const missed = (step.goal - went) * s.from;
    add(100 * (missed / Math.max(d.people.new, 1)) + 10, {
      id: `step-${s.key}`,
      // Urgent when it costs 1 in 10 of everyone who joined, or falls far short.
      tone: missed >= d.people.new / 10 || went < step.goal * 0.7 ? 'fix' : 'watch',
      title: step.title,
      why: `${count(s.continued)} of ${people(s.from)} who got this far ${step.does} (${pct(went)}). Our goal is ${pct(step.goal)}.`,
      tries: step.fixes,
      basis: s.from,
    });
  }

  const next = rate(d.retention.next_day.came, d.retention.next_day.of);
  if (next !== null && d.retention.next_day.of >= ENOUGH) {
    const why = `${count(d.retention.next_day.came)} of ${count(d.retention.next_day.of)} new people came back the day after joining (${pct(next)}). Our goal is ${pct(GOALS.nextDay)}.`;
    if (next < GOALS.nextDay)
      add(40 * (1 - next / GOALS.nextDay) + 15, {
        id: 'next-day',
        tone: next < GOALS.nextDay * 0.6 ? 'fix' : 'watch',
        title: 'Give people a reason to come back tomorrow',
        why,
        tries: ['End the first visit with one thing for tomorrow: “Your next sprint is ready”.', 'Send one useful reminder the next morning, such as new jobs that suit their role.', 'Show progress on the home screen: résumé score, jobs saved, streak.'],
        basis: d.retention.next_day.of,
      });
    else add(5, { id: 'next-day-good', tone: 'good', title: 'People come back the next day', why, tries: ['Ask the ones who came back what brought them, and make that part easier to find.'], basis: d.retention.next_day.of });
  }

  const week4 = rate(d.retention.week_4.came, d.retention.week_4.of);
  if (week4 !== null && d.retention.week_4.of >= ENOUGH && week4 < GOALS.week4)
    add(30 * (1 - week4 / GOALS.week4) + 8, {
      id: 'week-4',
      tone: 'watch',
      title: 'People fade away after the first weeks',
      why: `${count(d.retention.week_4.came)} of ${count(d.retention.week_4.of)} people were still here in their fourth week (${pct(week4)}). Our goal is ${pct(GOALS.week4)}.`,
      tries: ['Send a weekly summary: jobs that fit, applications to follow up, one skill to build.', 'Ask people who stopped whether they found a job. That is a good reason to leave, and worth knowing.'],
      basis: d.retention.week_4.of,
    });

  // Features, among the people who were here.
  const top = d.features[0];
  if (top && d.people.active >= ENOUGH)
    add(4, {
      id: 'top-feature',
      tone: 'good',
      title: `Lead with ${lower(featureName(top.key))}`,
      why: `It is the most used feature: ${count(top.people)} of ${people(d.people.active)} used it, ${count(top.uses)} times in all.`,
      tries: ['Show it first in the app, the store screenshots and the reels.', 'Link from it to the feature you most want people to try next.'],
      basis: d.people.active,
    });
  if (d.people.active >= 20) {
    const used = new Map(d.features.map((f) => [f.key, f.people]));
    const quiet = FEATURE_KEYS.filter((k) => k !== 'career' && (used.get(k) ?? 0) / d.people.active < 0.1);
    if (quiet.length)
      add(12, {
        id: 'quiet-features',
        tone: 'watch',
        title: `Few people find ${list(quiet.slice(0, 3).map((k) => lower(featureName(k))))}`,
        why: `Fewer than 1 in 10 active people used ${quiet.length === 1 ? 'it' : 'each of them'} in this period.`,
        tries: ['Offer it at the moment it helps, not only in a menu.', 'If people still pass it by after a month, stop building on it and put the time into what they do use.'],
        basis: d.people.active,
      });
  }

  const FINISH = {
    interview: { name: 'mock interviews', tries: ['Make 3 questions the default, and say how long it takes.', 'Let people stop halfway and still get feedback.'] },
    sprints: { name: 'skill sprints', tries: ['Start with the 5-minute sprint.', 'Let people pick up where they stopped, from the home screen.'] },
    skill_tests: { name: 'skill tests', tries: ['Show how many questions are left.', 'Check whether the questions are too hard for beginners.'] },
  } as const;
  for (const [key, f] of Object.entries(FINISH) as [keyof typeof FINISH, (typeof FINISH)[keyof typeof FINISH]][]) {
    const { started, finished } = d.finishing[key];
    if (started >= ENOUGH && finished / started < 0.6)
      add(14, { id: `finish-${key}`, tone: 'watch', title: `Many ${f.name} are left unfinished`, why: `${count(finished)} of ${count(started)} started were finished (${pct(finished / started)}).`, tries: [...f.tries], basis: started });
  }

  const checked = d.fit.low + d.fit.mid + d.fit.high;
  if (checked >= 10 && d.fit.low / checked > 0.4)
    add(16, {
      id: 'low-fit',
      tone: 'watch',
      title: 'People are looking at jobs that don’t suit them',
      why: `${count(d.fit.low)} of ${count(checked)} Job Fit checks scored under 40.`,
      tries: ['After a low score, suggest similar jobs that fit better.', 'Suggest a nearby role from their career matches.', 'Check a few low scores by hand: the scoring may be too strict for freshers.'],
      basis: checked,
    });

  // Things going wrong.
  for (const p of d.problems)
    if (p.people >= 2)
      add(18 + 60 * (p.people / Math.max(d.people.active, 1)), {
        id: `problem-${p.key}`,
        tone: 'fix',
        title: p.key === 'job_scan_failed' ? 'Job scans are failing for some people' : 'Job Fit checks are failing for some people',
        why: `It happened ${count(p.times)} times to ${people(p.people)}.`,
        tries: ['Ask one of them for the screenshot or job link that failed.', 'When it fails, offer to paste the job’s text instead.'],
        basis: p.people,
      });
  for (const a of d.ai) {
    if (a.calls >= 20 && a.failed / a.calls > 0.05)
      add(25 + 50 * (a.failed / a.calls), { id: `ai-failed-${a.key}`, tone: 'fix', title: `AI errors: ${lower(aiName(a.key))}`, why: `${count(a.failed)} of ${count(a.calls)} requests failed (${pct(a.failed / a.calls)}).`, tries: ['Look at the outcome column in the ai_calls table for the cause.', 'Check the AI account’s limits and balance.'], basis: a.calls });
    if (a.calls >= 20 && a.p90_ms > 20_000)
      add(11, { id: `ai-slow-${a.key}`, tone: 'watch', title: `Slow: ${lower(aiName(a.key))}`, why: `1 in 10 requests takes ${Math.round(a.p90_ms / 1000)} seconds or more.`, tries: ['Show what is happening while people wait.', 'Try a faster model or a shorter request for this step.'], basis: a.calls });
    const rated = a.up + a.down;
    if (rated >= ENOUGH && a.down / rated > 0.3)
      add(20, { id: `ai-quality-${a.key}`, tone: 'watch', title: `People don’t like the AI’s work: ${lower(aiName(a.key))}`, why: `${count(a.down)} of ${count(rated)} ratings were a thumbs down.`, tries: ['Read the reasons people gave and the examples they shared.', 'Improve the prompt with those examples, then compare ratings.'], basis: rated });
  }

  // Money.
  if (d.money.checkouts >= 3 && d.money.buyers / d.money.checkouts < 0.5)
    add(28, { id: 'checkout', tone: 'fix', title: 'People start paying for Pro but don’t finish', why: `${count(d.money.buyers)} of ${people(d.money.checkouts)} who opened the payment page paid.`, tries: ['Try a payment yourself with UPI on a cheap Android phone.', 'Ask one person who stopped what happened.'], basis: d.money.checkouts });
  if (d.money.at_limit >= 2) {
    const which = d.money.at_limit_by[0];
    add(13, {
      id: 'at-limit',
      tone: 'good',
      title: 'Some people want more than the free plan gives',
      why: `${people(d.money.at_limit)} used up a free limit this month${which ? `, most often for ${lower(aiName(which.key))}` : ''}. Pro accounts now: ${count(d.money.pro)}.`,
      tries: ['Ask them whether they would pay ₹499 a month, and what for.', 'Mention Pro at the moment a limit is reached, in one friendly line.'],
      basis: d.money.at_limit,
    });
  }

  const growth = change(d.people.new, d.people.new_before, d.compares);
  if (growth !== null && d.people.new_before >= 10 && growth < -0.3)
    add(17, { id: 'growth', tone: 'watch', title: 'Fewer new people than before', why: `${people(d.people.new)} joined, against ${count(d.people.new_before)} in the period before.`, tries: ['Post again in the channel that brought most people last time.', 'Ask happy users to invite one friend who is job hunting.'], basis: d.people.new_before });

  if (d.people.total < 20)
    add(6, { id: 'more-people', tone: 'start', title: 'Bring in more beta users', why: `${people(d.people.total)} so far. With 20 or more, these percentages start to mean something.`, tries: ['Ask each beta user to bring one friend who is job hunting.', 'Until then, a 15-minute call with each person will teach you more than the charts.'], basis: d.people.total });

  const order: Record<Tone, number> = { fix: 0, watch: 1, start: 2, good: 3 };
  return out.sort((a, b) => order[a.s.tone] - order[b.s.tone] || b.weight - a.weight).map((x) => x.s);
}

/** The step that loses most people, for the line on top. */
export function biggestDrop(d: Insights): { key: StepKey; lost: number; from: number } | null {
  let worst: { key: StepKey; lost: number; from: number } | null = null;
  for (const s of d.journey) {
    // Improving is optional, and most applications never get a call: neither is people giving up.
    if (s.key === 'signed_up' || s.key === 'improved' || s.key === 'interview') continue;
    const lost = s.from - s.continued;
    if (lost > (worst?.lost ?? 0)) worst = { key: s.key, lost, from: s.from };
  }
  return worst;
}

const lower = (s: string) => (/^(AI|Pro|Job Fit)\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const list = (items: string[]) => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

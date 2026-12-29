// Finds the job boards of the companies in candidates.txt and writes the list the hourly job
// reading uses (docs/job-boards.md):
//
//   npm run job-boards
//
// For each company, in order, it tries the names a board might know it by on Greenhouse, Lever,
// Ashby and SmartRecruiters (each board's public API, no key), and keeps a board only when it is
// that company: Greenhouse and SmartRecruiters give the company's name; on Lever and Ashby its posts
// must name it. It counts each board's open jobs and those in India, keeps the top 500 worldwide
// and the top 300 in India whose boards are worth reading (notWorthReading in match.ts), and writes
//   supabase/migrations/20270113000002_seed_job_sources.sql   the list, for the database
//   docs/job-board-companies.md                              the list, for people
import { type Board, type FeedEntry, parseFeed, type Source } from '../../employer-jobs/feeds.ts';
import { type Candidate, type Found, notWorthReading, parseCandidates, pickTop, postsNameCompany, sameCompany, seedSql, slugVariants, smartRecruitersVariants } from './match.ts';

const HERE = new URL('.', import.meta.url);
const ROOT = new URL('../../../../', HERE);
const LIMITS = { top_global: 500, top_india: 300 } as const;
const AT_ONCE = 12;
const USER_AGENT = 'Mozilla/5.0 (compatible; NaukriSwitchBot/1.0; +https://naukriswitch.com/bot)';

type Answer = { status: number; data: unknown };

/** A GET with a timeout; asked again after a pause when the board is busy. */
async function get(url: string): Promise<Answer | null> {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }, signal: AbortSignal.timeout(60_000) });
      if (res.status === 429 || res.status >= 500) {
        await res.body?.cancel();
        await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
        continue;
      }
      const text = await res.text();
      let data: unknown = null;
      try {
        data = JSON.parse(text);
      } catch {
        // Not JSON (Ashby says "Not Found" in plain text).
      }
      return { status: res.status, data };
    } catch {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  return null;
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const counts = (jobs: FeedEntry[]) => ({ jobs: jobs.length, indiaJobs: jobs.filter((j) => j.in_india).length });
const postsOf = (jobs: FeedEntry[]) => jobs.slice(0, 12).map((j) => j.body?.() ?? '');
const src = (c: Candidate, board: Board, token: string): Source => ({ id: '', company_name: c.name, board, board_token: token });

async function tryBoard(c: Candidate, board: Board, token: string): Promise<Omit<Found, 'name' | 'list' | 'rank'> | null> {
  const t = encodeURIComponent(token);
  if (board === 'greenhouse') {
    const about = await get(`https://boards-api.greenhouse.io/v1/boards/${t}`);
    if (about?.status !== 200 || !sameCompany(c.name, String(obj(about.data).name ?? ''))) return null;
    const list = await get(`https://boards-api.greenhouse.io/v1/boards/${t}/jobs`);
    const jobs = list?.status === 200 ? parseFeed(src(c, board, token), list.data) : null;
    return jobs ? { board, token, ...counts(jobs) } : null;
  }
  if (board === 'lever' || board === 'lever_eu' || board === 'ashby') {
    const s = src(c, board, token);
    const res = await get(board === 'ashby' ? `https://api.ashbyhq.com/posting-api/job-board/${t}` : `https://${board === 'lever' ? 'api' : 'api.eu'}.lever.co/v0/postings/${t}?mode=json`);
    const jobs = res?.status === 200 ? parseFeed(s, res.data) : null;
    if (!jobs?.length || !postsNameCompany(c.name, postsOf(jobs))) return null;
    return { board, token, ...counts(jobs) };
  }
  // SmartRecruiters answers every name, with no jobs for a company it doesn't have.
  const res = await get(`https://api.smartrecruiters.com/v1/companies/${t}/postings?limit=10`);
  const d = obj(res?.data);
  const first = Array.isArray(d.content) ? obj(d.content[0]) : {};
  if (res?.status !== 200 || !(Number(d.totalFound) > 0) || !sameCompany(c.name, String(obj(first.company).name ?? ''))) return null;
  const india = await get(`https://api.smartrecruiters.com/v1/companies/${t}/postings?limit=1&country=in`);
  return { board, token, jobs: Number(d.totalFound), indiaJobs: Number(obj(india?.data).totalFound) || 0 };
}

/** The company's board: the names it is given first, then the likely ones; the first that is really it. */
async function findBoard(c: Candidate): Promise<Found | null> {
  const tries: [Board, string][] = [];
  for (const [board, tokens] of Object.entries(c.hints) as [Board, string[]][]) for (const token of tokens) tries.push([board, token]);
  const slugs = slugVariants(c.name);
  for (const board of ['greenhouse', 'lever', 'ashby'] as const) for (const slug of slugs) tries.push([board, slug]);
  for (const id of smartRecruitersVariants(c.name)) tries.push(['smartrecruiters', id]);
  for (const [board, token] of tries) {
    const hit = await tryBoard(c, board, token);
    if (hit) return { name: c.name, list: c.list, rank: c.rank, ...hit };
  }
  return null;
}

if (import.meta.main) {
  const candidates = parseCandidates(await Deno.readTextFile(new URL('candidates.txt', HERE)));
  console.log(`${candidates.length} companies to look for`);
  const found: Found[] = [];
  let next = 0;
  let done = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (next < candidates.length) {
      const c = candidates[next++];
      const hit = await findBoard(c);
      if (hit) found.push(hit);
      if (++done % 50 === 0) console.log(`  ${done}/${candidates.length} looked at, ${found.length} boards found`);
    }
  }));

  const kept = pickTop(found, LIMITS);
  const when = new Date().toISOString().slice(0, 10);
  await Deno.writeTextFile(new URL('supabase/migrations/20270113000002_seed_job_sources.sql', ROOT), seedSql(kept, when));
  await Deno.writeTextFile(new URL('docs/job-board-companies.md', ROOT), companiesDoc(kept, found, candidates, when));
  for (const l of ['top_global', 'top_india'] as const) {
    const k = kept.filter((f) => f.list === l);
    console.log(`${l}: ${k.length} kept of ${candidates.filter((c) => c.list === l).length} looked for; ${k.reduce((n, f) => n + f.jobs, 0)} open jobs, ${k.reduce((n, f) => n + f.indiaJobs, 0)} in India`);
  }
}

function companiesDoc(kept: Found[], found: Found[], candidates: Candidate[], when: string): string {
  const table = (l: 'top_global' | 'top_india') =>
    kept
      .filter((f) => f.list === l)
      .map((f, i) => `| ${i + 1} | ${f.name} | ${f.board} \`${f.token}\` | ${f.jobs} | ${f.indiaJobs} |`)
      .join('\n');
  const notFound = candidates.filter((c) => !found.some((f) => f.name === c.name)).length;
  const reasons = new Map<string, string[]>();
  for (const f of found) {
    const why = notWorthReading(f);
    if (why) reasons.set(why, [...(reasons.get(why) ?? []), f.name]);
  }
  const left = [...reasons].map(([why, names]) => `- ${names.length} ${why}: ${names.slice(0, 12).join(', ')}${names.length > 12 ? '…' : ''}`).join('\n');
  const sum = (l: 'top_global' | 'top_india', k: 'jobs' | 'indiaJobs') => kept.filter((f) => f.list === l).reduce((n, f) => n + f[k], 0);
  return `# Companies whose job boards NaukriSwitch reads

Made by \`npm run job-boards\` on ${when} (docs/job-boards.md). Each board was checked to be the
company's own and to have open jobs that day; the numbers are that day's. On SmartRecruiters only
the jobs in India are read. Of ${candidates.length} companies looked for, ${notFound} post their jobs elsewhere
(Workday, SuccessFactors, Darwinbox, their own careers site…), whose jobs can't be read this way.
Boards found but not read:

${left}

## Top companies worldwide (${kept.filter((f) => f.list === 'top_global').length}): ${sum('top_global', 'jobs')} open jobs, ${sum('top_global', 'indiaJobs')} in India

| # | Company | Board | Open jobs | In India |
| -: | :-- | :-- | -: | -: |
${table('top_global')}

## Top companies in India (${kept.filter((f) => f.list === 'top_india').length}): ${sum('top_india', 'jobs')} open jobs, ${sum('top_india', 'indiaJobs')} in India

| # | Company | Board | Open jobs | In India |
| -: | :-- | :-- | -: | -: |
${table('top_india')}
`;
}

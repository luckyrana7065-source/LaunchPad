// Finding a company's job board: the names a board might know it by, whether a board found is
// really that company, and the seed migration for the list. Pure functions (tested in
// match.deno.test.ts); main.ts does the reading.
import type { Board } from '../../employer-jobs/feeds.ts';

export type ListName = 'top_global' | 'top_india';
export type Candidate = { name: string; list: ListName; rank: number; hints: Partial<Record<Board, string[]>> };
export type Found = { name: string; list: ListName; rank: number; board: Board; token: string; jobs: number; indiaJobs: number };

const BOARDS: Board[] = ['greenhouse', 'lever', 'lever_eu', 'ashby', 'smartrecruiters'];

/**
 * The candidates file: "# top_global" or "# top_india" starts a list; then one company a line, in
 * order (the first is the top), or several on a line separated by " · ". A company may name its board:
 * "Visa [smartrecruiters:Visa]". Blank lines and "//" comments are skipped. Repeats keep the first.
 */
export function parseCandidates(text: string): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  let list: ListName | null = null;
  const ranks: Record<ListName, number> = { top_global: 0, top_india: 0 };
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\/\/.*$/, '').trim();
    if (!line) continue;
    const head = line.match(/^#\s*(top_global|top_india)\s*$/);
    if (head) {
      list = head[1] as ListName;
      continue;
    }
    if (!list) throw new Error(`a company before any list: ${line}`);
    for (const part of line.split(' · ')) {
      const m = part.trim().match(/^(.+?)\s*(?:\[([^\]]+)\])?$/);
      if (!m) continue;
      const name = m[1].trim();
      const key = name.toLowerCase().replace(/[^a-z0-9]+/g, '');
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const hints: Candidate['hints'] = {};
      for (const h of (m[2] ?? '').split(',').map((s) => s.trim()).filter(Boolean)) {
        const [board, token] = h.split(':') as [Board, string];
        if (!BOARDS.includes(board) || !token) throw new Error(`bad hint "${h}" for ${name}`);
        (hints[board] ??= []).push(token);
      }
      out.push({ name, list, rank: ++ranks[list], hints });
    }
  }
  return out;
}

/** Words a company's name carries that its board's name often leaves out: dropped only to guess names to try. */
const GUESS_DROP = ['inc', 'incorporated', 'ltd', 'limited', 'llc', 'plc', 'pvt', 'private', 'corp', 'corporation', 'co', 'company', 'group', 'holdings', 'technologies', 'technology', 'tech', 'labs', 'software', 'systems', 'solutions', 'services', 'global', 'india', 'international', 'the'];
/** Words that say what kind of company it is in law, never which: left out when names are compared. */
const LEGAL_WORDS = ['inc', 'incorporated', 'ltd', 'limited', 'llc', 'llp', 'plc', 'pvt', 'private', 'corp', 'corporation', 'co', 'company', 'the', 'gmbh', 'ag', 'sa', 'bv', 'nv'];
/** Words a board's name may add to the company's: "Bosch Group", "Razorpay Software", "Stripe India". */
const ADDED_WORDS = ['group', 'global', 'india', 'international', 'holdings', 'technologies', 'technology', 'tech', 'labs', 'software', 'systems', 'solutions', 'services', 'careers', 'jobs', 'hq'];

/** The name's words in lower case, "&" as "and", without words of law ("Inc", "Pvt Ltd") or ".com". */
export function nameWords(name: string): string[] {
  const words = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/\.(com|io|ai|co|in)\b/g, ' ')
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !LEGAL_WORDS.includes(w));
  while (words.at(-1) === 'and') words.pop(); // "Goldman Sachs & Co."
  return words;
}

/** The name in lower case, letters and digits only, without words of law. */
export function normalName(name: string): string {
  return nameWords(name).join('');
}

/** The board names to try for Greenhouse, Lever and Ashby: "goldmansachs", "goldman-sachs", "goldman". */
export function slugVariants(name: string): string[] {
  const words = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9.]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const bare = words.join(' ').replace(/\.(com|io|ai|co|in)\b/g, '').replace(/\./g, '').split(' ').filter(Boolean);
  const core = bare.filter((w) => !GUESS_DROP.includes(w));
  const first = core.length > 1 && core[0].length >= 4 ? [core[0]] : [];
  // Boards' names often add "inc" or "hq" when the plain name was taken.
  const variants = [bare.join(''), bare.join('-'), core.join(''), core.join('-'), ...first, `${core.join('')}inc`, `${core.join('')}hq`];
  return [...new Set(variants.filter((v) => v.length >= 2))];
}

/** SmartRecruiters' company names are their own ("McDonaldsCorporation", "Ubisoft2"): the likely ones. */
export function smartRecruitersVariants(name: string): string[] {
  const words = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'And').replace(/['’.]/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean);
  const pascal = words.map((w) => w[0].toUpperCase() + w.slice(1)).join('');
  const joined = words.join('');
  return [...new Set([joined, pascal, `${pascal}Group`, `${pascal}Inc`, `${pascal}1`, `${pascal}2`, `${pascal}Corporation`, `${pascal}Global`])];
}

/**
 * The name a board gives (Greenhouse, SmartRecruiters) is the candidate's: the same, give or take
 * words of law ("Pvt Ltd", "Inc"), or the company's name followed by words that only say what kind
 * of company it is ("Bosch Group", "Razorpay Software"). A board's name that is shorter is another
 * company: "Scale" is not Scale AI, nor "Air" Air India, nor "Pine" Pine Labs.
 */
export function sameCompany(expected: string, found: string): boolean {
  const a = nameWords(expected);
  const b = nameWords(found);
  if (!a.length || !b.length) return false;
  if (a.join('') === b.join('')) return true;
  return b.length > a.length && a.every((w, i) => b[i] === w) && b.slice(a.length).every((w) => ADDED_WORDS.includes(w));
}

/**
 * Lever and Ashby don't name the company: its posts do ("At Notion, we…"). True when at least a
 * third of the posts read (and at least one) name it as a word, so a board that merely shares a
 * name ("scale" for Scale AI) doesn't pass.
 */
export function postsNameCompany(name: string, posts: readonly string[]): boolean {
  const bare = name.replace(/\b(Inc|Ltd|Limited|LLC|Pvt|Private|Corp|Corporation)\.?\b/g, '').replace(/[.,]+$/, '').trim();
  const word = new RegExp(`(^|[^A-Za-z0-9])${bare.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}($|[^A-Za-z0-9])`, 'i');
  const read = posts.filter((p) => p.trim());
  if (!read.length) return false;
  const naming = read.filter((p) => word.test(p)).length;
  return naming >= 1 && naming * 3 >= read.length;
}

/** A board worth reading has at least this many open jobs that would be read. */
export const MIN_OPEN_JOBS = 5;
/** SmartRecruiters numbers an account ("Meta1") when the name was taken: such an account needs this many jobs to be the company's own. */
export const MIN_NUMBERED_JOBS = 50;
/** A company on the India list has at least this share of its jobs in India: else it is another company of that name. */
export const MIN_INDIA_SHARE = 0.2;

/**
 * Why a board found is not read, or null when it is. SmartRecruiters is read for the jobs in India
 * only (feeds.ts), so those are what count there.
 */
export function notWorthReading(f: Found): string | null {
  if ((f.board === 'smartrecruiters' ? f.indiaJobs : f.jobs) < MIN_OPEN_JOBS) return 'too few open jobs';
  if (f.board === 'smartrecruiters' && /\d$/.test(f.token) && f.jobs < MIN_NUMBERED_JOBS) return 'a numbered account with few jobs, probably not the company\'s own';
  if (f.list === 'top_india' && f.indiaJobs < f.jobs * MIN_INDIA_SHARE) return 'mostly outside India, probably another company of that name';
  return null;
}

/**
 * The list kept: in each list's own order, the first `limits` companies whose board is worth
 * reading, each board once (a company listed twice under two names keeps its first place).
 */
export function pickTop(found: readonly Found[], limits: Record<ListName, number>): Found[] {
  const seen = new Set<string>();
  const out: Found[] = [];
  const counts: Record<ListName, number> = { top_global: 0, top_india: 0 };
  for (const f of [...found].sort((a, b) => (a.list === b.list ? a.rank - b.rank : a.list.localeCompare(b.list)))) {
    const key = `${f.board}:${f.token.toLowerCase()}`;
    if (notWorthReading(f) || seen.has(key) || counts[f.list] >= limits[f.list]) continue;
    seen.add(key);
    counts[f.list]++;
    out.push(f);
  }
  return out;
}

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** The seed migration: safe to run again (a company already listed keeps its reads; its place and name follow the list). */
export function seedSql(found: readonly Found[], when: string): string {
  const byList = (l: ListName) => found.filter((f) => f.list === l).map((f, i) => ({ ...f, place: i + 1 }));
  const rows = [...byList('top_global'), ...byList('top_india')]
    .map((f) => `  (${q(f.name)}, ${q(f.board)}, ${q(f.token)}, ${q(f.list)}, ${f.place})`)
    .join(',\n');
  return `-- The companies whose job boards NaukriSwitch reads every hour (docs/job-boards.md): the top
-- companies worldwide and in India that publish their open jobs on Greenhouse, Lever, Ashby or
-- SmartRecruiters, each checked to be that company and to have open jobs on ${when}.
-- Made by supabase/functions/_tools/job-boards (npm run job-boards); safe to run again.
insert into public.job_sources (company_name, board, board_token, list_name, rank) values
${rows}
on conflict (board, board_token) do update
  set company_name = excluded.company_name, list_name = excluded.list_name, rank = excluded.rank;
`;
}

// Companies' own job boards: the public job feeds of the hiring software they post jobs with
// (docs/job-boards.md). Each board's answer becomes the same list of jobs: id, the company's own
// link to the job (Apply opens it), title, places, whether it is in India or remote, when it was
// posted, and its text for the job reader. Parsing is pure; the reads go through `getJson`.
import { htmlToText } from './page.ts';

export type Board = 'greenhouse' | 'lever' | 'lever_eu' | 'ashby' | 'smartrecruiters';

/** A company on the list (public.job_sources). */
export type Source = { id: string; company_name: string; board: Board; board_token: string };

export type JsonResult = { kind: 'ok'; data: unknown } | { kind: 'error'; reason: FeedError };
/** not_found: the board has no such company. */
/** `busy`: the board said "too many requests" (429), still after asking again (fetch-feed.ts). */
export type FeedError = 'not_found' | 'unreachable' | 'busy' | 'bad_response';
export type GetJson = (url: string) => Promise<JsonResult>;

/**
 * A job in a feed. `body` makes the post's text when it is wanted (only new jobs: turning a big
 * board's HTML into text for every job, every hour, would cost the function's time for nothing);
 * null when the list doesn't carry it and it is read from the job's own page (readBody).
 */
export type FeedEntry = {
  external_id: string;
  url: string;
  title: string;
  location: string | null;
  in_india: boolean;
  remote: boolean;
  /** ISO time. */
  posted_at: string;
  body: (() => string | null) | null;
};

export type FeedRead = { kind: 'ok'; jobs: FeedEntry[]; complete: boolean } | { kind: 'error'; reason: FeedError };

/** The hosts feeds are read from: nothing else is ever fetched by a feed read. */
export const FEED_HOSTS = ['boards-api.greenhouse.io', 'api.lever.co', 'api.eu.lever.co', 'api.ashbyhq.com', 'api.smartrecruiters.com'] as const;

/**
 * SmartRecruiters lists 100 jobs a page. Only a company's jobs in India are read there: the big
 * companies on it list thousands elsewhere, many in shops, restaurants and warehouses.
 */
export const SMARTRECRUITERS_PAGE = 100;
export const SMARTRECRUITERS_MAX_PAGES = 30;

/** A posting shorter than this says too little for the job reader (a title and an Apply button). */
export const MIN_BODY_CHARS = 150;
export const MAX_TEXT_CHARS = 20_000;

// ---------------------------------------------------------------------------
// Where a job is
// ---------------------------------------------------------------------------

/** Indian cities, states and regions job boards write (matched as whole words, in lower case). */
const INDIA_PLACES = [
  'india', 'bharat',
  'bengaluru', 'bangalore', 'mumbai', 'bombay', 'navi mumbai', 'thane', 'pune', 'hyderabad', 'secunderabad', 'chennai', 'madras',
  'delhi', 'new delhi', 'ncr', 'delhi ncr', 'gurgaon', 'gurugram', 'noida', 'greater noida', 'faridabad', 'ghaziabad',
  'kolkata', 'calcutta', 'ahmedabad', 'gandhinagar', 'jaipur', 'kochi', 'cochin', 'coimbatore', 'chandigarh', 'mohali',
  'indore', 'thiruvananthapuram', 'trivandrum', 'mysuru', 'mysore', 'vadodara', 'baroda', 'nagpur', 'bhubaneswar',
  'lucknow', 'visakhapatnam', 'vizag', 'surat', 'mangaluru', 'mangalore', 'goa', 'bhopal', 'kanpur', 'dehradun',
  'guwahati', 'ranchi', 'patna', 'raipur', 'nashik', 'madurai', 'vijayawada', 'warangal', 'hubli', 'belagavi', 'tiruchirappalli',
  'karnataka', 'maharashtra', 'telangana', 'tamil nadu', 'kerala', 'gujarat', 'rajasthan', 'haryana', 'uttar pradesh',
  'west bengal', 'andhra pradesh', 'odisha', 'madhya pradesh',
];
const INDIA_RE = new RegExp(`(^|[^a-z])(${INDIA_PLACES.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})($|[^a-z])`, 'i');

/** In India: a place in India, or the country code IN. "Indiana" and "Indianapolis" are not. */
export function inIndia(places: readonly (string | null | undefined)[], countries: readonly (string | null | undefined)[] = []): boolean {
  if (countries.some((c) => c && /^(in|ind|india)$/i.test(c.trim()))) return true;
  return places.some((p) => !!p && INDIA_RE.test(p));
}

const REMOTE_RE = /\b(remote|work from home|wfh|anywhere|distributed|telecommute)\b/i;
export function isRemote(places: readonly (string | null | undefined)[], flag = false): boolean {
  return flag || places.some((p) => !!p && REMOTE_RE.test(p));
}

/** The places, each once, as one line ("Bengaluru, India; Remote"), at most 300 characters. */
export function placesLine(places: readonly (string | null | undefined)[]): string | null {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of places) {
    // "bangalore, , India" (a board's empty region) reads "bangalore, India".
    const p = raw?.replace(/\s+/g, ' ').replace(/(\s*,)+\s*,/g, ',').replace(/^[\s,]+|[\s,]+$/g, '').trim();
    if (!p || seen.has(p.toLowerCase())) continue;
    seen.add(p.toLowerCase());
    out.push(p);
  }
  const line = out.join('; ');
  return line ? line.slice(0, 300) : null;
}

/** The text the job reader gets: labelled lines first (as for a page's posting data), then the post. */
export function postingText(entry: Pick<FeedEntry, 'title' | 'location' | 'remote'>, company: string, body: string): string {
  const head = [`Job title: ${entry.title}`, `Company: ${company}`, entry.location ? `Location: ${entry.location}` : null, entry.remote ? 'Work mode: Remote' : null];
  return [...head.filter(Boolean), '', body.trim()].join('\n').slice(0, MAX_TEXT_CHARS);
}

/** "Job title: …": one of the labelled lines postingText (and page.ts's) puts before the post. */
const HEAD_LINE = /^[A-Z][A-Za-z ]{1,30}: \S/;

/**
 * The post alone, without the labelled lines the reader puts first (up to the first blank line).
 * Text with no such lines, pasted by an employer, comes back as it is.
 */
export function postingBody(text: string): string {
  const cut = text.indexOf('\n\n');
  if (cut < 0 || !text.slice(0, cut).split('\n').every((line) => HEAD_LINE.test(line))) return text.trim();
  return text.slice(cut + 2).trim();
}

// ---------------------------------------------------------------------------
// Reading a board
// ---------------------------------------------------------------------------

const enc = encodeURIComponent;

/**
 * The board's list of the company's jobs. Greenhouse's list is read without the posts (with them,
 * SpaceX's is 42 MB): a new job's post is read from its own page.
 */
export function feedUrl(source: Source, page = 0): string {
  const t = enc(source.board_token);
  switch (source.board) {
    case 'greenhouse':
      return `https://boards-api.greenhouse.io/v1/boards/${t}/jobs`;
    case 'lever':
      return `https://api.lever.co/v0/postings/${t}?mode=json`;
    case 'lever_eu':
      return `https://api.eu.lever.co/v0/postings/${t}?mode=json`;
    case 'ashby':
      return `https://api.ashbyhq.com/posting-api/job-board/${t}?includeCompensation=true`;
    case 'smartrecruiters':
      return `https://api.smartrecruiters.com/v1/companies/${t}/postings?country=in&limit=${SMARTRECRUITERS_PAGE}&offset=${page * SMARTRECRUITERS_PAGE}`;
  }
}

/** A job's own page on the board, for the boards whose list leaves the post out. */
export function postUrl(source: Source, id: string): string | null {
  const t = enc(source.board_token);
  if (source.board === 'greenhouse') return `https://boards-api.greenhouse.io/v1/boards/${t}/jobs/${enc(id)}`;
  if (source.board === 'smartrecruiters') return `https://api.smartrecruiters.com/v1/companies/${t}/postings/${enc(id)}`;
  return null;
}

/** Every job on the company's board, newest first. */
export async function readFeed(source: Source, getJson: GetJson): Promise<FeedRead> {
  if (source.board !== 'smartrecruiters') {
    const res = await getJson(feedUrl(source));
    if (res.kind === 'error') return res;
    const jobs = parseFeed(source, res.data);
    return jobs ? { kind: 'ok', jobs: newestFirst(jobs), complete: true } : { kind: 'error', reason: 'bad_response' };
  }
  const jobs: FeedEntry[] = [];
  for (let page = 0; page < SMARTRECRUITERS_MAX_PAGES; page++) {
    const res = await getJson(feedUrl(source, page));
    if (res.kind === 'error') return page === 0 ? res : { kind: 'ok', jobs: newestFirst(jobs), complete: false };
    const data = res.data as { totalFound?: unknown; content?: unknown };
    const pageJobs = parseFeed(source, data);
    if (!pageJobs) return page === 0 ? { kind: 'error', reason: 'bad_response' } : { kind: 'ok', jobs: newestFirst(jobs), complete: false };
    jobs.push(...pageJobs);
    const total = typeof data.totalFound === 'number' ? data.totalFound : 0;
    const listed = Array.isArray(data.content) ? data.content.length : 0;
    if (listed < SMARTRECRUITERS_PAGE || (page + 1) * SMARTRECRUITERS_PAGE >= total) return { kind: 'ok', jobs: newestFirst(dedupe(jobs)), complete: true };
  }
  return { kind: 'ok', jobs: newestFirst(dedupe(jobs)), complete: false };
}

/** The post itself: from the list, or from the job's own page (Greenhouse, SmartRecruiters). */
export async function readBody(source: Source, entry: FeedEntry, getJson: GetJson): Promise<string | null> {
  if (entry.body !== null) return entry.body();
  const url = postUrl(source, entry.external_id);
  if (!url) return null;
  const res = await getJson(url);
  if (res.kind === 'error') return null;
  if (source.board === 'greenhouse') return enoughText(htmlToText(str(obj(res.data).content) ?? ''));
  const sections = obj(obj(obj(res.data).jobAd).sections);
  const parts = ['jobDescription', 'qualifications', 'additionalInformation', 'companyDescription']
    .map((k) => obj(sections[k]))
    .map((s) => [str(s.title), htmlToText(str(s.text) ?? '')].filter(Boolean).join('\n'))
    .filter((p) => p.trim());
  return enoughText(parts.join('\n\n'));
}

/** The jobs in one answer from the board, or null when it isn't the board's usual answer. */
export function parseFeed(source: Source, data: unknown): FeedEntry[] | null {
  switch (source.board) {
    case 'greenhouse':
      return parseGreenhouse(data);
    case 'lever':
    case 'lever_eu':
      return parseLever(data);
    case 'ashby':
      return parseAshby(data);
    case 'smartrecruiters':
      return parseSmartRecruiters(source, data);
  }
}

function parseGreenhouse(data: unknown): FeedEntry[] | null {
  const jobs = obj(data).jobs;
  if (!Array.isArray(jobs)) return null;
  return jobs.flatMap((raw): FeedEntry[] => {
    const j = obj(raw);
    const offices = Array.isArray(j.offices) ? j.offices.map(obj) : [];
    const places = [str(obj(j.location).name), ...offices.flatMap((o) => [str(o.name), str(o.location)])];
    return entry({
      id: idOf(j.id),
      url: str(j.absolute_url),
      title: str(j.title),
      places,
      remote: isRemote(places),
      posted: str(j.first_published) ?? str(j.updated_at),
      // In the list only when asked for (?content=true); else read from the job's own page.
      body: str(j.content) ? () => enoughText(htmlToText(str(j.content) ?? '')) : null,
    });
  });
}

function parseLever(data: unknown): FeedEntry[] | null {
  if (!Array.isArray(data)) return null;
  return data.flatMap((raw): FeedEntry[] => {
    const j = obj(raw);
    const c = obj(j.categories);
    const places = [str(c.location), ...(Array.isArray(c.allLocations) ? c.allLocations.map(str) : [])];
    const body = () => {
      const lists = Array.isArray(j.lists) ? j.lists.map(obj).map((l) => [str(l.text), htmlToText(str(l.content) ?? '')].filter(Boolean).join('\n')) : [];
      const parts = [str(j.descriptionPlain) ?? htmlToText(str(j.description) ?? ''), ...lists, str(j.additionalPlain) ?? htmlToText(str(j.additional) ?? '')];
      return enoughText(parts.filter((p) => p && p.trim()).join('\n\n'));
    };
    const created = typeof j.createdAt === 'number' ? new Date(j.createdAt).toISOString() : null;
    return entry({
      id: idOf(j.id),
      url: str(j.hostedUrl),
      title: str(j.text),
      places,
      countries: [str(j.country)],
      remote: isRemote(places, str(j.workplaceType) === 'remote'),
      posted: created,
      body,
    });
  });
}

function parseAshby(data: unknown): FeedEntry[] | null {
  const jobs = obj(data).jobs;
  if (!Array.isArray(jobs)) return null;
  return jobs.flatMap((raw): FeedEntry[] => {
    const j = obj(raw);
    if (j.isListed === false) return [];
    const addresses = [obj(obj(j.address).postalAddress), ...(Array.isArray(j.secondaryLocations) ? j.secondaryLocations.map((s) => obj(obj(obj(s).address).postalAddress)) : [])];
    const places = [
      str(j.location),
      ...(Array.isArray(j.secondaryLocations) ? j.secondaryLocations.map((s) => str(obj(s).location)) : []),
      ...addresses.map((a) => [str(a.addressLocality), str(a.addressRegion), str(a.addressCountry)].filter(Boolean).join(', ')),
    ];
    const pay = str(obj(j.compensation).compensationTierSummary);
    // The workplace type, when given, says it; isRemote is set on hybrid jobs too.
    const workplace = str(j.workplaceType);
    return entry({
      id: idOf(j.id),
      url: str(j.jobUrl),
      title: str(j.title),
      places,
      countries: addresses.map((a) => str(a.addressCountry)),
      remote: workplace ? workplace.toLowerCase() === 'remote' : isRemote([str(j.location)], j.isRemote === true),
      posted: str(j.publishedAt),
      body: () => enoughText([str(j.descriptionPlain) ?? htmlToText(str(j.descriptionHtml) ?? ''), pay ? `Compensation: ${pay}` : null].filter(Boolean).join('\n\n')),
    });
  });
}

function parseSmartRecruiters(source: Source, data: unknown): FeedEntry[] | null {
  const jobs = obj(data).content;
  if (!Array.isArray(jobs)) return null;
  return jobs.flatMap((raw): FeedEntry[] => {
    const j = obj(raw);
    const l = obj(j.location);
    const places = [str(l.fullLocation) ?? [str(l.city), str(l.region), str(l.country)?.toUpperCase()].filter(Boolean).join(', ')];
    const id = idOf(j.id);
    return entry({
      id,
      url: id ? `https://jobs.smartrecruiters.com/${enc(source.board_token)}/${enc(id)}` : null,
      title: str(j.name),
      places,
      countries: [str(l.country)],
      remote: isRemote(places, l.remote === true),
      posted: str(j.releasedDate),
      body: null,
    });
  });
}

// ---------------------------------------------------------------------------

function entry(j: { id: string | null; url: string | null; title: string | null; places: (string | null)[]; countries?: (string | null)[]; remote: boolean; posted: string | null; body: FeedEntry['body'] }): FeedEntry[] {
  const posted = j.posted ? Date.parse(j.posted) : NaN;
  if (!j.id || !j.title || !j.url || !/^https:\/\/[^\s/]+/.test(j.url) || j.url.length > 2000 || !Number.isFinite(posted)) return [];
  return [{
    external_id: j.id.slice(0, 200),
    url: j.url,
    title: j.title.replace(/\s+/g, ' ').trim().slice(0, 300),
    location: placesLine(j.places),
    in_india: inIndia(j.places, j.countries ?? []),
    remote: j.remote,
    posted_at: new Date(posted).toISOString(),
    body: j.body,
  }];
}

function enoughText(text: string): string | null {
  const t = text.trim();
  return t.length >= MIN_BODY_CHARS ? t : null;
}

const newestFirst = (jobs: FeedEntry[]) => jobs.sort((a, b) => b.posted_at.localeCompare(a.posted_at));
const dedupe = (jobs: FeedEntry[]) => [...new Map(jobs.map((j) => [j.external_id, j])).values()];
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const idOf = (v: unknown): string | null => (typeof v === 'number' && Number.isFinite(v) ? String(v) : str(v));

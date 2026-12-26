// Reading a job posting's web page: which links may be fetched, the posting's own structured data
// (schema.org JobPosting, which careers pages and hiring tools publish for search engines), and the
// page's text when there is none. Pure functions, no I/O.

/** Sites that block robots or need a sign-in: their postings are added with the posting's text. */
export const TEXT_ONLY_SITES = [
  'linkedin.com',
  'naukri.com',
  'indeed.com',
  'indeed.co.in',
  'glassdoor.com',
  'glassdoor.co.in',
  'instagram.com',
  'facebook.com',
  'x.com',
  'twitter.com',
  't.me',
  'wa.me',
  'whatsapp.com',
] as const;

/** Text shorter than this is a page that needs JavaScript or a sign-in, not a posting. */
export const MIN_POSTING_CHARS = 200;

const PRIVATE_SUFFIXES = ['.local', '.localhost', '.internal', '.intranet', '.lan', '.home', '.corp', '.supabase.internal'];

/**
 * The link as a URL this function may fetch, or null: https on the usual port, a public host name
 * (not an IP address, localhost or an internal name), and no user name or password in it.
 */
export function fetchableUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  if (url.port && url.port !== '443') return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.') || host === 'localhost') return null;
  // IPv4 (also written as one number or in hex) and IPv6 literals: only names are fetched.
  if (/^[\d.]+$/.test(host) || /^0x/i.test(host) || host.startsWith('[') || host.includes(':')) return null;
  if (PRIVATE_SUFFIXES.some((s) => host.endsWith(s))) return null;
  return url;
}

/** True when the link is on a site that can't be read, so the posting's text is needed. */
export function needsPostingText(raw: string): boolean {
  const host = fetchableUrl(raw)?.hostname.toLowerCase() ?? '';
  return TEXT_ONLY_SITES.some((site) => host === site || host.endsWith(`.${site}`));
}

export type JobPosting = Record<string, unknown>;

/** The schema.org JobPosting objects in the page's JSON-LD blocks (also inside @graph and lists). */
export function findJobPostings(html: string): JobPosting[] {
  const found: JobPosting[] = [];
  const blocks = html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi);
  for (const [, body] of blocks) {
    let data: unknown;
    try {
      data = JSON.parse(body.trim());
    } catch {
      continue;
    }
    collect(data, found, 0);
  }
  return found;
}

function collect(node: unknown, out: JobPosting[], depth: number) {
  if (depth > 4 || !node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collect(item, out, depth + 1);
    return;
  }
  const obj = node as Record<string, unknown>;
  const type = obj['@type'];
  const types = Array.isArray(type) ? type : [type];
  if (types.some((t) => typeof t === 'string' && t.toLowerCase() === 'jobposting')) out.push(obj);
  if (obj['@graph']) collect(obj['@graph'], out, depth + 1);
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]);
const nameOf = (v: unknown): string | null => str(v) ?? (v && typeof v === 'object' ? str((v as Record<string, unknown>).name) : null);

/** The last day to apply (YYYY-MM-DD) from validThrough, or null. */
export function postingDeadline(posting: JobPosting): string | null {
  const raw = str(posting.validThrough);
  const m = raw?.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

/** True when the posting says its last day to apply was before `today` (YYYY-MM-DD). */
export function postingExpired(posting: JobPosting, today: string): boolean {
  const deadline = postingDeadline(posting);
  return deadline !== null && deadline < today;
}

function places(posting: JobPosting): string | null {
  const names = list(posting.jobLocation).flatMap((loc) => {
    const address = loc && typeof loc === 'object' ? (loc as Record<string, unknown>).address : null;
    if (typeof address === 'string') return [address];
    if (!address || typeof address !== 'object') return [];
    const a = address as Record<string, unknown>;
    const parts = [str(a.addressLocality), str(a.addressRegion), nameOf(a.addressCountry)].filter((p): p is string => !!p);
    return parts.length ? [parts.join(', ')] : [];
  });
  return names.length ? [...new Set(names)].join(' / ') : null;
}

function pay(posting: JobPosting): string | null {
  const salary = posting.baseSalary ?? posting.estimatedSalary;
  const amount = list(salary)[0];
  if (!amount || typeof amount !== 'object') return str(amount);
  const s = amount as Record<string, unknown>;
  const value = s.value && typeof s.value === 'object' ? (s.value as Record<string, unknown>) : s;
  const min = str(value.minValue) ?? str(value.value) ?? (typeof s.value !== 'object' ? str(s.value) : null);
  const max = str(value.maxValue);
  if (!min && !max) return null;
  const range = min && max && min !== max ? `${min} - ${max}` : (min ?? max);
  const per = str(value.unitText) ?? str(s.unitText);
  return [str(s.currency), range, per ? `per ${per.toLowerCase()}` : null].filter(Boolean).join(' ');
}

function experience(posting: JobPosting): string | null {
  const e = posting.experienceRequirements;
  if (e && typeof e === 'object' && !Array.isArray(e)) {
    const months = Number((e as Record<string, unknown>).monthsOfExperience);
    if (Number.isFinite(months)) return `${Math.round((months / 12) * 10) / 10} years`;
  }
  return list(e).map(str).filter(Boolean).join('; ') || null;
}

function education(posting: JobPosting): string | null {
  return (
    list(posting.educationRequirements)
      .map((e) => str(e) ?? (e && typeof e === 'object' ? str((e as Record<string, unknown>).credentialCategory) : null))
      .filter(Boolean)
      .join('; ') || null
  );
}

/**
 * The posting written out as plain text, with labelled lines first, for the job reader. Only what
 * the posting itself says is included.
 */
export function postingText(posting: JobPosting): string {
  const remote = list(posting.jobLocationType).some((t) => str(t)?.toUpperCase() === 'TELECOMMUTE');
  const lines: [string, string | null][] = [
    ['Job title', str(posting.title)],
    ['Company', nameOf(posting.hiringOrganization)],
    ['Location', places(posting)],
    ['Work mode', remote ? 'Remote' : null],
    ['Employment type', list(posting.employmentType).map(str).filter(Boolean).join(', ') || null],
    ['Salary', pay(posting)],
    ['Experience required', experience(posting)],
    ['Education', education(posting)],
    ['Skills', list(posting.skills).map(str).filter(Boolean).join(', ') || null],
    ['Qualifications', list(posting.qualifications).map(str).filter(Boolean).join('; ') || null],
    ['Last date to apply', postingDeadline(posting)],
  ];
  const head = lines.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
  const body = htmlToText(str(posting.description) ?? '');
  const extra = [str(posting.responsibilities), str(posting.qualifications)].filter((s): s is string => !!s).map(htmlToText);
  return [...head, '', body, ...extra].join('\n').trim();
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', bull: '•', hellip: '…', rupee: '₹' };

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Readable text from HTML: no scripts, styles, menus or footers; block elements become new lines. */
export function htmlToText(html: string): string {
  // Descriptions in JSON-LD are often HTML escaped once more (&lt;p&gt;).
  const source = /&lt;\/?[a-z]/i.test(html) && !/<\/?[a-z]/i.test(html) ? decodeEntities(html) : html;
  const text = source
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|template|svg|head|nav|footer|form|iframe)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<li\b[^>]*>/gi, '\n• ')
    .replace(/<(br|hr)\b[^>]*>/gi, '\n')
    .replace(/<\/?(p|div|section|article|main|h[1-6]|ul|ol|li|tr|table|dl|dt|dd|blockquote|pre)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decodeEntities(text)
    .split('\n')
    .map((line) => line.replace(/[ \t\f\v\u00A0]+/g, ' ').trim())
    .filter((line) => line)
    .join('\n');
}

/** The text the job reader gets for a page: the posting's own data when it has one, else the page. */
export function pagePosting(html: string): { text: string; posting: JobPosting | null } {
  const posting = findJobPostings(html)[0] ?? null;
  if (posting) {
    const text = postingText(posting);
    if (text.length >= MIN_POSTING_CHARS) return { text, posting };
  }
  const main = html.match(/<main\b[\s\S]*?<\/main>/i)?.[0] ?? html.match(/<body\b[\s\S]*<\/body>/i)?.[0] ?? html;
  return { text: htmlToText(main), posting };
}

// ---------------------------------------------------------------------------
// The daily check: is a live job's page still open?
// ---------------------------------------------------------------------------

/** What careers sites and hiring tools write on a job that has closed (matched in lower case). */
export const CLOSED_PHRASES = [
  'no longer accepting applications',
  'no longer accepting applicants',
  'not accepting applications',
  'job is no longer available',
  'position is no longer available',
  'posting is no longer available',
  'role is no longer available',
  'job you are looking for is no longer',
  'job you’re looking for is no longer',
  'this job has expired',
  'job posting has expired',
  'this posting has expired',
  'this job is closed',
  'this job posting is closed',
  'this position is closed',
  'this position has been filled',
  'position has been filled',
  'job has been filled',
  'this job has been removed',
  'job has been closed',
  'applications are closed',
  'applications have closed',
  'requisition is no longer active',
  'this job is no longer open',
  'this position is no longer open',
] as const;

/**
 * The page says the job is closed: its JobPosting data says it expired, or, with no live posting
 * data, its text says so. A page whose posting data is live is open, whatever else it says.
 */
export function pageSaysClosed(html: string, today: string): boolean {
  const posting = findJobPostings(html)[0] ?? null;
  if (posting) return postingExpired(posting, today);
  const main = html.match(/<main\b[\s\S]*?<\/main>/i)?.[0] ?? html.match(/<body\b[\s\S]*<\/body>/i)?.[0] ?? html;
  const text = htmlToText(main).toLowerCase().replace(/[‘’]/g, "'");
  return CLOSED_PHRASES.some((p) => text.includes(p.replace(/[‘’]/g, "'")));
}

/** Pages a closed job's link often sends people to instead: the careers home or job search. */
const LANDING_PATHS = new Set(['', '/', '/careers', '/career', '/jobs', '/job', '/openings', '/vacancies', '/careers/jobs', '/join-us', '/work-with-us', '/search', '/jobs/search']);

const landingPath = (u: URL) => u.pathname.toLowerCase().replace(/\/(index\.html?)?$/, '').replace(/^\/[a-z]{2}(-[a-z]{2})?(?=\/)/, '') || '/';

const site = (u: URL) => u.hostname.toLowerCase().replace(/^www\./, '');

/**
 * The job's own link now lands on the same site's careers home or job search: the posting was
 * taken down. Another site (a sign-in page, a link shortener) proves nothing.
 */
export function redirectedAway(link: string, finalUrl: string): boolean {
  try {
    const [from, to] = [new URL(link), new URL(finalUrl)];
    if (site(from) !== site(to)) return false;
    const toPath = landingPath(to);
    return !LANDING_PATHS.has(landingPath(from)) && (LANDING_PATHS.has(toPath) || toPath === '/') && (from.pathname !== to.pathname || from.search !== to.search);
  } catch {
    return false;
  }
}

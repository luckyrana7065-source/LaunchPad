/**
 * The company a found job belongs to, from its link, for a posting that doesn't name it:
 * careers.epam.com → Epam, www.google.com → Google, atoz.amazon.work → Amazon. Null for a job
 * board's link (the board isn't the company), or a link it can't read. Same rule as the
 * 20270108000001_found_jobs migration used for jobs already added.
 */
const ENDINGS = new Set(['co', 'com', 'org', 'net', 'ac', 'gov', 'edu']);
const CAREER_WORDS = new Set(['www', 'careers', 'career', 'jobs', 'job', 'apply', 'hiring', 'talent', 'join', 'work', 'recruit', 'recruiting', 'atoz']);
const JOB_BOARDS = new Set([
  'linkedin', 'naukri', 'indeed', 'foundit', 'monster', 'glassdoor', 'instahyre', 'cutshort', 'wellfound', 'internshala', 'hirist', 'iimjobs', 'shine',
  'greenhouse', 'lever', 'myworkdayjobs', 'workday', 'smartrecruiters', 'ashbyhq', 'zohorecruit', 'keka', 'darwinbox', 'freshteam', 'recruitee', 'bamboohr', 'workable', 'jobvite', 'icims', 'taleo', 'successfactors',
]);

export function companyFromUrl(url: string): string | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  const labels = host.split('.').filter(Boolean);
  const n = labels.length;
  if (n < 2 || labels.some((l) => JOB_BOARDS.has(l))) return null;
  const ending = n >= 3 && ENDINGS.has(labels[n - 2]) ? n - 2 : n - 1;
  // A company with its own ending (careers.google): the ending is its name.
  const name = labels.slice(0, ending).filter((l) => !CAREER_WORDS.has(l)).at(-1) ?? labels[n - 1];
  if (!/^[a-z0-9-]+$/.test(name)) return null;
  return name.length <= 3 ? name.toUpperCase() : name.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

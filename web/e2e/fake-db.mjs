// A stand-in for the database's public job reads (public_jobs, public_job, public_jobs_count),
// answering from jobs.json, so the browser tests build and open the real website with jobs in it. The jobs are
// real posts' text that makes a page wider: a title with no space in "Troubleshooting/Automation)",
// a long list of cities, a long "X or Y" skill, a long link, and (made longer on purpose) a
// board's title joined by underscores.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const port = Number(process.argv[2] ?? 54329);
const jobs = JSON.parse(readFileSync(new URL('./jobs.json', import.meta.url), 'utf8')).sort((a, b) => b.created_at.localeCompare(a.created_at));
const withoutText = (job) => {
  const list = { ...job };
  delete list.description_text;
  return list;
};

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let body;
  if (url.pathname === '/health') body = { ok: true };
  else if (url.pathname === '/rest/v1/rpc/public_jobs') {
    const list = jobs.slice(0, Number(url.searchParams.get('max_jobs') ?? 500));
    body = url.searchParams.get('with_description') === 'true' ? list : list.map(withoutText);
  } else if (url.pathname === '/rest/v1/rpc/public_job') body = jobs.filter((j) => j.id === url.searchParams.get('job'));
  else if (url.pathname === '/rest/v1/rpc/public_jobs_count') body = jobs.length;
  else {
    res.writeHead(404, { 'content-type': 'application/json' });
    return res.end('{}');
  }
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}).listen(port, '127.0.0.1');

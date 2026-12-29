// Unit tests: the names tried for a company, whether a board found is really it, and the list kept.
import { assert, assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { type Found, MIN_OPEN_JOBS, normalName, notWorthReading, parseCandidates, pickTop, postsNameCompany, sameCompany, seedSql, slugVariants, smartRecruitersVariants } from './match.ts';

Deno.test('the candidates file: two lists in order, a company on each line or several on one, repeats kept once', () => {
  const list = parseCandidates(`// a comment
# top_global
Stripe · Weights & Biases [greenhouse:wandb, lever:wandb]
Stripe // again
# top_india
CRED
Razorpay · Zerodha
`);
  assertEquals(list.map((c) => [c.list, c.rank, c.name]), [
    ['top_global', 1, 'Stripe'],
    ['top_global', 2, 'Weights & Biases'],
    ['top_india', 1, 'CRED'],
    ['top_india', 2, 'Razorpay'],
    ['top_india', 3, 'Zerodha'],
  ]);
  assertEquals(list[1].hints, { greenhouse: ['wandb'], lever: ['wandb'] });
  assertThrows(() => parseCandidates('Stripe'), Error, 'before any list');
  assertThrows(() => parseCandidates('# top_global\nX [workday:x]'), Error, 'bad hint');
});

Deno.test('the candidates file in the repository reads, with more than enough companies for each list', async () => {
  const list = parseCandidates(await Deno.readTextFile(new URL('candidates.txt', import.meta.url)));
  assert(list.filter((c) => c.list === 'top_global').length >= 500);
  assert(list.filter((c) => c.list === 'top_india').length >= 300);
  // A company is on one list: the parser would keep its first place and drop the other.
  const named = new Map<string, string[]>();
  for (const line of (await Deno.readTextFile(new URL('candidates.txt', import.meta.url))).split('\n')) {
    const head = line.match(/^#\s*(top_global|top_india)/);
    if (head) named.set('list', [head[1]]);
    else if (line.trim() && !line.startsWith('//')) {
      for (const part of line.split(' · ')) {
        const key = part.replace(/\[.*\]/, '').replace(/\/\/.*$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
        if (key) named.set(key, [...new Set([...(named.get(key) ?? []), named.get('list')![0]])]);
      }
    }
  }
  named.delete('list');
  assertEquals([...named].filter(([, lists]) => lists.length > 1).map(([k]) => k), [], 'on both lists');
});

Deno.test('names a board may know a company by', () => {
  assertEquals(slugVariants('Goldman Sachs'), ['goldmansachs', 'goldman-sachs', 'goldman', 'goldmansachsinc', 'goldmansachshq']);
  assertEquals(slugVariants('Stripe'), ['stripe', 'stripeinc', 'stripehq']);
  // The first word alone is only a guess: a board found by it must still be the company.
  assertEquals(slugVariants('Scale AI').slice(0, 3), ['scaleai', 'scale-ai', 'scale']);
  assertEquals(slugVariants('Hims & Hers').slice(0, 3), ['himsandhers', 'hims-and-hers', 'hims']);
  assertEquals(slugVariants('Apollo.io')[0], 'apollo');
  assertEquals(slugVariants('Grafana Labs').slice(0, 3), ['grafanalabs', 'grafana-labs', 'grafana']);
  assertEquals(slugVariants("BYJU'S")[0], 'byjus');
  assert(smartRecruitersVariants("McDonald's").includes('McDonaldsCorporation'));
  assert(smartRecruitersVariants('Western Digital').includes('WesternDigital'));
  assert(smartRecruitersVariants('Ubisoft').includes('Ubisoft2'));
});

Deno.test('the same company: the board\'s name, give or take "Pvt Ltd", ".com", or words saying what kind of company', () => {
  assertEquals(normalName('Razorpay Software Pvt. Ltd.'), 'razorpaysoftware');
  assertEquals(normalName('Goldman Sachs & Co. LLC'), 'goldmansachs');
  assert(sameCompany('Stripe', 'Stripe'));
  assert(sameCompany('PhonePe', 'PhonePe Private Limited'));
  assert(sameCompany("McDonald's", "McDonald's Corporation"));
  assert(sameCompany('Monday.com', 'monday'));
  assert(sameCompany('Hims & Hers', 'Hims and Hers'));
  assert(sameCompany('Goldman Sachs', 'Goldman Sachs & Co. LLC'));
  assert(sameCompany('Bosch', 'Bosch Group'));
  assert(sameCompany('Razorpay', 'Razorpay Software Pvt. Ltd.'));
  // Found on the boards: a shorter name is another company, as are other words after the name.
  assert(!sameCompany('Scale AI', 'Scale'), 'a shorter name that is another company');
  assert(!sameCompany('Air India', 'Air'));
  assert(!sameCompany('Pine Labs', 'Pine'));
  assert(!sameCompany('Nucleus Software', 'Nucleus'));
  assert(!sameCompany('Goldman Sachs', 'Goldman Sachs Bank USA'), 'more words than "Group" or "India": not sure enough');
  assert(!sameCompany('Ola', 'Olahub'), 'too short to trust a prefix');
  assert(!sameCompany('Box', 'Boxed'));
  assert(!sameCompany('', 'Stripe'));
});

Deno.test('Lever and Ashby: the posts must name the company, as a word, in a third of them', () => {
  const posts = ['At CRED, we build for the creditworthy.', 'Join CRED to shape payments.', 'You will own credit risk models.'];
  assert(postsNameCompany('CRED', posts));
  assert(!postsNameCompany('CRED', ['You will own credit risk models.', 'Great credentials needed.']), '"credit" is not CRED');
  assert(!postsNameCompany('Scale AI', ['At Scale, we sell scales.', 'Scale up our weighing business.']));
  assert(postsNameCompany('Scale AI', ['Scale AI is the data engine for AI.', 'Join Scale AI.', 'Build tools.']));
  assert(!postsNameCompany('Notion', []));
  assert(!postsNameCompany('Notion', ['A', 'B', 'C', 'Notion is great']), 'one in four');
});

const found = (name: string, list: Found['list'], rank: number, over: Partial<Found> = {}): Found => ({ name, list, rank, board: 'greenhouse', token: name.toLowerCase(), jobs: 10, indiaJobs: 2, ...over });

Deno.test('a board worth reading: enough open jobs, a numbered SmartRecruiters account only with many, on the India list mostly in India', () => {
  assertEquals(notWorthReading(found('Stripe', 'top_global', 1)), null);
  assertEquals(notWorthReading(found('Runway', 'top_global', 1, { jobs: MIN_OPEN_JOBS - 1 })), 'too few open jobs');
  // SmartRecruiters is read for its jobs in India only.
  assertEquals(notWorthReading(found('Bosch', 'top_global', 1, { board: 'smartrecruiters', token: 'BoschGroup', jobs: 3890, indiaJobs: 565 })), null);
  assertEquals(notWorthReading(found('Equinox', 'top_global', 1, { board: 'smartrecruiters', token: 'Equinox', jobs: 780, indiaJobs: 0 })), 'too few open jobs');
  // "Meta1" with 9 jobs is someone else; "Nagarro1" with 617 is Nagarro.
  assert(notWorthReading(found('Meta', 'top_global', 1, { board: 'smartrecruiters', token: 'Meta1', jobs: 9, indiaJobs: 9 }))!.startsWith('a numbered account'));
  assertEquals(notWorthReading(found('Nagarro', 'top_global', 1, { board: 'smartrecruiters', token: 'Nagarro1', jobs: 617, indiaJobs: 182 })), null);
  // "Titan" on Ashby, with no job in India, is not Titan Company.
  assert(notWorthReading(found('Titan', 'top_india', 1, { board: 'ashby', jobs: 13, indiaJobs: 0 }))!.startsWith('mostly outside India'));
  assertEquals(notWorthReading(found('InMobi', 'top_india', 1, { jobs: 55, indiaJobs: 34 })), null);
  assertEquals(notWorthReading(found('Okta', 'top_global', 1, { jobs: 308, indiaJobs: 0 })), null, 'the worldwide list has no such rule');
});

Deno.test('the list kept: each list in its own order, up to its number, boards worth reading, each board once', () => {
  const kept = pickTop([
    found('B', 'top_global', 2),
    found('A', 'top_global', 1),
    found('Empty', 'top_global', 3, { jobs: 0 }),
    found('A again', 'top_global', 4, { token: 'A' }),
    found('C', 'top_global', 5),
    found('X', 'top_india', 1),
  ], { top_global: 2, top_india: 300 });
  assertEquals(kept.map((f) => f.name), ['A', 'B', 'X']);
});

Deno.test('the seed migration: numbered within each list, quotes escaped, safe to run again', () => {
  const sql = seedSql([found("Domino's", 'top_global', 7), found('CRED', 'top_india', 3, { board: 'lever', token: 'cred' })], '2026-12-29');
  assert(sql.includes("  ('Domino''s', 'greenhouse', 'domino''s', 'top_global', 1)"), sql);
  assert(sql.includes("  ('CRED', 'lever', 'cred', 'top_india', 1)"));
  assert(sql.includes('on conflict (board, board_token) do update'));
  assert(sql.includes('2026-12-29'));
});

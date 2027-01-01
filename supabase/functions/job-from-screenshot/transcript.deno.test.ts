import { assert, assertEquals, assertFalse } from 'jsr:@std/assert@1';
import { DESCRIPTION, extracted } from './testing.ts';
import { isCopyOf, isStandIn, keptDescription, LONG_POST_WORDS, MIN_OWN_WORDS, MIN_SHARE, withPostText } from './transcript.ts';

// A long post, as a job board gives it (about 120 words).
const POST = [
  'InMobi (Corporate)',
  'InMobi Group is a global technology company shaping the future of agentic commerce and advertising.',
  'What you will do',
  '• Own the roadmap for the ad supply platform, from publisher onboarding to yield.',
  '• Work with engineering on APIs and integrations with ad exchanges and SDK partners.',
  '• Run A/B tests and read the results in SQL with the data science team.',
  '• Prototype features with generative AI and take the best ones to launch.',
  'What you bring',
  '• Five or more years in product management, ideally in ad-tech or martech.',
  '• Comfort with SQL, dashboards and experiment design.',
  '• A habit of writing clear specs and shipping in small steps.',
  'Life at InMobi',
  'We are an equal opportunity employer and value diversity of every kind at every level of the company.',
].join('\n');

Deno.test('the thresholds: a copy is the post’s own words, and most of a long post', () => {
  assertEquals([MIN_OWN_WORDS, MIN_SHARE, LONG_POST_WORDS], [0.85, 0.2, 80]);
  assert(POST.split(/\s+/).length > LONG_POST_WORDS);
});

Deno.test('a stand-in for the text is known, however it is written', () => {
  for (const s of ['placeholder', 'Placeholder.', ' "placeholder" ', '[Job description]', '<description>', 'Job Description', 'full job description text', 'N/A', 'n/a', 'TBD', 'none', '…', '...', '-', '', '   ', 'Lorem ipsum dolor sit amet, consectetur.']) {
    assert(isStandIn(s), `not a stand-in: ${JSON.stringify(s)}`);
  }
  assert(isStandIn(null) && isStandIn(undefined));
});

Deno.test('a real description is not a stand-in, even one that uses the words', () => {
  for (const s of [DESCRIPTION, 'Placeholder text is not allowed in our posts: describe the whole role.', 'Job description: build dashboards in Power BI.', 'Sales executive, Pune. None of the usual targets.']) {
    assertFalse(isStandIn(s), `taken for a stand-in: ${JSON.stringify(s)}`);
  }
});

Deno.test('a copy is the post’s own text: the whole post, or the post without what isn’t part of it', () => {
  assert(isCopyOf(POST, POST));
  // Copied from a page with a menu and buttons around the post: the copy leaves them out.
  const page = `Home\nCareers\nLife at InMobi\nSign in\nApply now\nShare this job\n${POST}\nSimilar jobs\nSee all openings`;
  assert(isCopyOf(POST, page));
  // Line breaks and bullets written differently are still the same words.
  assert(isCopyOf(POST.replace(/• /g, '- ').replace(/\n/g, '\n\n'), POST));
});

Deno.test('not a copy: a stand-in, words the post doesn’t have, or only a sliver of a long post', () => {
  assertFalse(isCopyOf('placeholder', POST));
  // The model's own summary: its words aren't the post's.
  assertFalse(isCopyOf('An exciting senior product role for someone passionate about monetisation, growth and marketplaces.', POST));
  // The first two lines alone: the post's words, but under a fifth of them.
  assertFalse(isCopyOf(POST.split('\n').slice(0, 2).join('\n'), POST));
  // A short post can't be judged by length: a short copy of it is kept.
  assert(isCopyOf('Hiring a data analyst in Pune.', 'Hiring a data analyst in Pune. SQL, Excel.'));
});

Deno.test('the description kept: the post when the model’s copy isn’t it, the copy when it is', () => {
  assertEquals(keptDescription('placeholder', POST), POST);
  assertEquals(keptDescription(null, POST), POST);
  assertEquals(keptDescription('', `  ${POST}  `), POST);
  const faithful = POST.split('\n').slice(0, 11).join('\n');
  assertEquals(keptDescription(faithful, POST), faithful);
});

Deno.test('from screenshots, with nothing to check against: a stand-in is dropped, real text kept', () => {
  assertEquals(keptDescription('placeholder', null), null);
  assertEquals(keptDescription('[Job description]', null), null);
  assertEquals(keptDescription(DESCRIPTION, null), DESCRIPTION);
  // An empty post is no better than none.
  assertEquals(keptDescription('N/A', '   '), null);
});

Deno.test('withPostText changes only the description', () => {
  const job = extracted({ descriptionText: 'placeholder' });
  const kept = withPostText(job, POST);
  assertEquals(kept, { ...job, descriptionText: POST });
  assertEquals(withPostText(job, null).descriptionText, '');
  assertEquals(withPostText(extracted(), null), extracted());
});

// The pages a person reads. They show text that a model or a test case wrote, some of it hostile on
// purpose, so nothing in it may run, load or break the page.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { givenText, requestOf } from '../../_shared/evals/offline.ts';
import { answersPage, type AnswerView, casesPage, pairsPage, type PairView, plainly } from './page.ts';
import { ALL_SUITES } from './suites.ts';

const NASTY = `</script><script>alert(1)</script><img src=x onerror=alert(1)> "quoted" & 'single' <!-- `;

/** The tags a page may hold: ours. */
const tagsIn = (html: string) => new Set([...html.matchAll(/<\/?([a-z][a-z0-9]*)/gi)].map((m) => m[1].toLowerCase()));

Deno.test('what a model or a case wrote is only ever text', () => {
  const answer: AnswerView = { id: NASTY, n: 2, kind: 'facts', problems: [{ text: NASTY, serious: true }], description: NASTY, given: NASTY, answer: NASTY };
  const pair: PairView = { id: 'a', description: NASTY, given: NASTY, first: NASTY, second: NASTY, firstIsNew: true, reader: 'new', readerWhy: NASTY };
  const cases = casesPage([{ feature: NASTY, title: NASTY, goal: NASTY, cases: [{ id: NASTY, description: NASTY, given: NASTY, good: NASTY, checks: [NASTY] }] }]);
  const answers = answersPage(NASTY, NASTY, [answer]);
  const pairs = pairsPage(NASTY, { now: NASTY, next: NASTY }, [pair]);
  for (const [name, html, scripts] of [['cases', cases, 0], ['answers', answers, 0], ['pairs', pairs, 2]] as const) {
    assertEquals(html.split('<script').length - 1, scripts, name);
    assertEquals(html.split('</script>').length - 1, scripts, name);
    assert(!tagsIn(html).has('img') && !html.includes('<!--'), name);
    // Nothing is loaded from anywhere: the pages hold private-looking text and must work offline.
    assert(!/\b(src|href)="(?!#)/.test(html) && !/url\(|@import/.test(html), name);
  }
  const data = JSON.parse(/id="data">(.*?)<\/script>/s.exec(pairs)![1]);
  assertEquals([data.pairs[0].first, data.names.next], [NASTY, NASTY]);
});

Deno.test('the script of the pairs page is sound, and builds its page from text only', () => {
  const html = pairsPage('Summary', { now: 'a', next: 'b' }, []);
  const script = html.split('<script>')[1].split('</script>')[0];
  new Function(script); // Throws when it can't be read.
  assert(!/innerHTML|outerHTML|insertAdjacent|document\.write|eval\(/.test(script));
});

Deno.test('choices kept in the browser belong to one set of answers', () => {
  const pair = (first: string): PairView => ({ id: 'a', description: 'd', given: 'g', first, second: 's', firstIsNew: true, reader: 'same', readerWhy: '' });
  const mark = (first: string) => JSON.parse(/id="data">(.*?)<\/script>/s.exec(pairsPage('t', { now: 'a', next: 'b' }, [pair(first)]))![1]).mark;
  assertEquals(mark('one'), mark('one'));
  assert(mark('one') !== mark('two'));
});

Deno.test('the wrong answers come first, and one that hurts is open already', () => {
  const view = (id: string, kind: AnswerView['kind']): AnswerView => ({ id, n: 1, kind, problems: [], description: id, given: 'g', answer: 'a' });
  const html = answersPage('t', 's', [view('fine', 'right'), view('long', 'form'), view('made-up', 'facts'), view('refused', 'none')]);
  assertEquals([...html.matchAll(/<code>(.*?)<\/code>/g)].map((m) => m[1]), ['made-up', 'refused', 'long', 'fine']);
  assertEquals(html.split('<details open>').length - 1, 1);
});

Deno.test('what the person gave is shown without the parts that are there for the model', async () => {
  assertEquals(plainly('<skill>\nExcel\n</skill>\n\nWrite the test.'), 'SKILL\nExcel');
  assertEquals(plainly('Just words'), 'Just words');
  for (const s of ALL_SUITES) {
    for (const c of s.cases) {
      const given = await givenText(c, await requestOf(c));
      const text = plainly(given);
      assert(!/^<\/?\w+>$/m.test(text) && !/^ "\w+": /m.test(text), `${c.id}: ${text.slice(0, 200)}`);
      assert(text.length > 5 && text !== given, c.id);
    }
  }
});

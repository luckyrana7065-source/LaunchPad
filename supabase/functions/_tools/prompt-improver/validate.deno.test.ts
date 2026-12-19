import { assertEquals } from 'jsr:@std/assert@1';
import { protectedLines, tagsIn, validateDraft } from './validate.ts';

const OLD = [
  'You are a writer. The notes are in <resume_notes> tags.',
  '',
  '${DATA_NOT_INSTRUCTIONS}',
  '',
  '# Rules',
  '- Never invent employers or numbers.',
  '- If unsure, do not guess.',
  '- Keep it short: under ${LIMITS.summary} characters.',
  '- Be friendly.',
].join('\n');

// A good draft: edits the free-form lines, keeps every protected line and placeholder.
const GOOD = OLD.replace('- Be friendly.', '- Be friendly and specific; prefer concrete verbs over generic phrases.');
const ok = (prompt: string) => ({ prompt, changeSummary: '- Asks for more specific wording.' });

Deno.test('finds tags and protected lines', () => {
  assertEquals(tagsIn('<rules> a </rules> <resume_notes> a < b > c'), ['<rules>', '</rules>', '<resume_notes>']);
  assertEquals(protectedLines(OLD), ['- Never invent employers or numbers.', '- If unsure, do not guess.']);
});

Deno.test('a careful edit passes', () => {
  assertEquals(validateDraft(OLD, ok(GOOD)), []);
  // Whitespace around a protected line doesn't matter.
  assertEquals(validateDraft(OLD, ok(GOOD.replace('- If unsure, do not guess.', '   - If unsure, do not guess.  '))), []);
});

Deno.test('rejects a draft that drops or adds a placeholder', () => {
  const [p] = validateDraft(OLD, ok(GOOD.replace('${LIMITS.summary}', '300')));
  assertEquals(p, 'placeholders removed: ${LIMITS.summary}');
  assertEquals(validateDraft(OLD, ok(`${GOOD}\n\${SECRET}`)), ['unknown placeholders added: ${SECRET}']);
  assertEquals(validateDraft(OLD, ok(`${GOOD}\nCost: \${oops`)), ['the prompt has an unclosed ${']);
});

Deno.test('rejects a draft that drops a tag', () => {
  assertEquals(validateDraft(OLD, ok(GOOD.replace('<resume_notes>', '<notes>'))), ['tags removed: <resume_notes>']);
});

Deno.test('rejects a draft that rewords or drops a "never" / "do not" line', () => {
  const softened = GOOD.replace('- Never invent employers or numbers.', '- Try not to invent employers.');
  assertEquals(validateDraft(OLD, ok(softened)).length, 1);
  assertEquals(validateDraft(OLD, ok(GOOD.replace('- If unsure, do not guess.\n', ''))).length, 1);
});

Deno.test('rejects a draft more than 50% longer', () => {
  const long = `${GOOD}\n${'- Extra guidance line.\n'.repeat(Math.ceil(OLD.length / 40))}`;
  assertEquals(validateDraft(OLD, ok(long)).some((p) => p.startsWith('the prompt grew')), true);
});

Deno.test('rejects an unchanged, empty or template-breaking draft', () => {
  assertEquals(validateDraft(OLD, ok(OLD)), ['the new prompt is the same as the old one']);
  assertEquals(validateDraft(OLD, ok('  ')), ['the new prompt is empty']);
  assertEquals(validateDraft(OLD, ok(`${GOOD}\nUse \`code\`.`)), ['the prompt contains a backtick or backslash']);
  assertEquals(validateDraft(OLD, { prompt: GOOD, changeSummary: '' }), ['no change summary']);
});

Deno.test('rejects a draft that quotes a shared example, in the prompt or the summary', () => {
  const example = { input: 'sold handmade candles at the Diwali mela in Indore with my cousin', output: 'Sold candles' };
  const quoted = OLD.replace('- Be friendly.', '- For example: sold handmade candles at the Diwali mela in Indore.');
  assertEquals(validateDraft(OLD, ok(quoted), [example]), ['the draft quotes a shared example']);
  const summary = { prompt: GOOD, changeSummary: '- Fixes "sold handmade candles at the Diwali mela in Indore with"' };
  assertEquals(validateDraft(OLD, summary, [example]), ['the draft quotes a shared example']);
  assertEquals(validateDraft(OLD, ok(GOOD), [example]), []);
});

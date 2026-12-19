import { assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { extractTemplate, placeholdersIn, placeholderValues, renderTemplate } from './template.ts';

const FILE = [
  "const RULES = `Rule one.`;",
  'export const MY_SYSTEM = `You help people.',
  '',
  '${RULES}',
  '',
  'At most ${LIMITS.max} items. Again: ${RULES}`;',
  '',
  'export const OTHER = `x`;',
].join('\n');

Deno.test('extracts the template literal exactly as written', () => {
  assertEquals(extractTemplate(FILE, 'MY_SYSTEM'), 'You help people.\n\n${RULES}\n\nAt most ${LIMITS.max} items. Again: ${RULES}');
  assertEquals(extractTemplate(FILE, 'OTHER'), 'x');
  assertThrows(() => extractTemplate(FILE, 'MISSING'));
  assertThrows(() => extractTemplate('export const A = `a\\nb`;', 'A'), Error, 'backslash');
});

Deno.test('reads placeholder values off the rendered prompt and renders a new template with them', () => {
  const template = extractTemplate(FILE, 'MY_SYSTEM');
  const values = placeholderValues(template, 'You help people.\n\nRule one.\n\nAt most 8 items. Again: Rule one.');
  assertEquals([...values], [
    ['${RULES}', 'Rule one.'],
    ['${LIMITS.max}', '8'],
  ]);
  assertEquals(renderTemplate('New: ${RULES} up to ${LIMITS.max}.', values), 'New: Rule one. up to 8.');
  assertThrows(() => renderTemplate('${NOPE}', values), Error, 'Unknown placeholder');
  assertEquals(placeholdersIn(template), ['${RULES}', '${LIMITS.max}', '${RULES}']);
});

Deno.test('throws when the source and the exported prompt disagree', () => {
  assertThrows(() => placeholderValues('Hello ${X}.', 'Goodbye there.'), Error, 'does not match');
});

Deno.test('a value with $ signs is inserted literally', () => {
  assertEquals(renderTemplate('Pay ${P}', new Map([['${P}', "$& $1 $'"]])), "Pay $& $1 $'");
});

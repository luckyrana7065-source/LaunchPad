import { assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { replacePrompt } from './apply.ts';

const FILE = 'const A = `x`;\nexport const SYSTEM = `Be kind.\n${RULES}`;\nexport const B = `y`;\n';

Deno.test('replaces the exact old prompt text', () => {
  assertEquals(
    replacePrompt(FILE, 'Be kind.\n${RULES}', 'Be kind and brief.\n${RULES}'),
    'const A = `x`;\nexport const SYSTEM = `Be kind and brief.\n${RULES}`;\nexport const B = `y`;\n',
  );
});

Deno.test('a replacement with $ signs is written literally', () => {
  assertEquals(replacePrompt('`old`', 'old', "₹$& $1 ${X}"), "`₹$& $1 ${X}`");
});

Deno.test('fails loudly unless the old text occurs exactly once', () => {
  assertThrows(() => replacePrompt(FILE, 'Be nice.', 'z'), Error, 'not found');
  assertThrows(() => replacePrompt('`same` `same`', 'same', 'z'), Error, 'more than once');
  assertThrows(() => replacePrompt(FILE, '', 'z'), Error, 'empty');
});

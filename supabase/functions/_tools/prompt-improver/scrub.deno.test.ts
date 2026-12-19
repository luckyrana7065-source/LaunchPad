import { assertEquals } from 'jsr:@std/assert@1';
import { EXAMPLE_MAX_CHARS, findLeaks, hasIdOrEmail, prepareExample, scrubText, truncate } from './scrub.ts';

Deno.test('removes emails, phone numbers, links and tokens', () => {
  assertEquals(
    scrubText('Mail asha.k@example.co.in or call +91 98765 43210 / 9876543210. linkedin.com/in/asha-k https://x.io/a?b=1'),
    'Mail [email] or call [number] / [number]. [link] [link]',
  );
  assertEquals(scrubText('Bearer eyJhbGciOi.eyJzdWIiOi.sig-1'), '[token]');
  // Short numbers (years, scores, amounts) stay: they are what the drafter needs to see.
  assertEquals(scrubText('CGPA 8.4, 2021-2025, ₹2 lakh, 87.5%'), 'CGPA 8.4, 2021-2025, ₹2 lakh, 87.5%');
});

Deno.test('cuts long examples and tolerates missing sides', () => {
  assertEquals(truncate('abc', 2), 'ab [cut]');
  const ex = prepareExample({ input: 'x'.repeat(EXAMPLE_MAX_CHARS + 50), output: 42 });
  assertEquals(ex.input.length, EXAMPLE_MAX_CHARS + ' [cut]'.length);
  assertEquals(ex.output, '');
});

Deno.test('finds quoted runs of example text, ignoring text the prompt already has', () => {
  const examples = [{ input: 'one two three four five six seven eight nine', output: 'Secured ₹2 lakh in sponsorship for the college fest' }];
  assertEquals(findLeaks('zero one two three four five six seven eight', examples), ['one two three four five six seven eight']);
  assertEquals(findLeaks('one two three four five six seven', examples), []);
  const prompt = 'becomes "Secured ₹2 lakh in sponsorship for the college fest")';
  assertEquals(findLeaks(prompt, examples, prompt), []);
});

Deno.test('spots ids and email addresses', () => {
  assertEquals(hasIdOrEmail('call 3f2b8c1e-9d4a-4b6e-8f1a-2c3d4e5f6a7b'), true);
  assertEquals(hasIdOrEmail('a@b.co'), true);
  assertEquals(hasIdOrEmail('prompt 1a2b3c4d -> 5e6f7a8b'), false);
});

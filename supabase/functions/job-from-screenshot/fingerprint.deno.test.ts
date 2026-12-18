import { assert, assertEquals, assertMatch, assertNotEquals } from 'jsr:@std/assert@1';
import { canonical, jobFingerprint } from './fingerprint.ts';

const base = { company_name: 'Acme Analytics Pvt. Ltd.', title: 'Data Analyst', location: 'Bengaluru', description_text: 'Join us.' };

Deno.test('canonical: lowercase, punctuation stripped, whitespace collapsed, accents folded', () => {
  assertEquals(canonical('  Data Analyst – Fresher (Remote)!! '), 'data analyst fresher remote');
  assertEquals(canonical('Café\tSeñor'), 'cafe senor');
  assertEquals(canonical('C++/C#'), 'c c');
  assertEquals(canonical(null), '');
});

Deno.test('fingerprint is a stable SHA-256 hex', async () => {
  const a = await jobFingerprint(base);
  const b = await jobFingerprint({ ...base });
  assertEquals(a, b);
  assertMatch(a!, /^[0-9a-f]{64}$/);
});

Deno.test('formatting differences from different apps produce the same fingerprint', async () => {
  const a = await jobFingerprint(base);
  const b = await jobFingerprint({
    company_name: 'ACME  analytics pvt ltd',
    title: 'data analyst',
    location: ' Bengaluru. ',
    description_text: 'A completely different crop of the description',
  });
  assertEquals(a, b);
});

Deno.test('different title, company or location → different fingerprint', async () => {
  const a = await jobFingerprint(base);
  assertNotEquals(a, await jobFingerprint({ ...base, title: 'Senior Data Analyst' }));
  assertNotEquals(a, await jobFingerprint({ ...base, company_name: 'Acme Labs' }));
  assertNotEquals(a, await jobFingerprint({ ...base, location: 'Pune' }));
});

Deno.test('field boundaries are kept: moving words between fields does not collide', async () => {
  const a = await jobFingerprint({ company_name: 'Acme', title: 'Data Analyst', location: 'Pune', description_text: null });
  const b = await jobFingerprint({ company_name: 'Acme Data', title: 'Analyst', location: 'Pune', description_text: null });
  assertNotEquals(a, b);
});

Deno.test('unknown company: description start keeps different posts apart', async () => {
  const one = { company_name: null, title: 'Sales Executive', location: 'Mumbai', description_text: 'Field sales for FMCG brand. Bike mandatory.' };
  const two = { ...one, description_text: 'Inside sales for an edtech startup. Hindi required.' };
  assertNotEquals(await jobFingerprint(one), await jobFingerprint(two));
  // ...but the same post read twice still matches, even with whitespace/punctuation noise.
  assertEquals(await jobFingerprint(one), await jobFingerprint({ ...one, description_text: 'Field sales for FMCG brand Bike mandatory' }));
});

Deno.test('unknown company: only the first 500 characters of the description count', async () => {
  const start = 'x'.repeat(500);
  const a = await jobFingerprint({ company_name: null, title: 'Intern', location: null, description_text: `${start} tail one` });
  const b = await jobFingerprint({ company_name: null, title: 'Intern', location: null, description_text: `${start} tail two` });
  assertEquals(a, b);
});

Deno.test('unknown company and no description: no fingerprint, so never merged', async () => {
  assertEquals(await jobFingerprint({ company_name: null, title: 'Intern', location: 'Delhi', description_text: null }), null);
  assertEquals(await jobFingerprint({ company_name: '  ', title: 'Intern', location: 'Delhi', description_text: '...' }), null);
});

Deno.test('a known company never collides with an unknown-company post', async () => {
  const known = await jobFingerprint({ company_name: 'Acme', title: 'Intern', location: null, description_text: 'Acme' });
  const unknown = await jobFingerprint({ company_name: null, title: 'Intern', location: null, description_text: 'Acme' });
  assert(known && unknown);
  assertNotEquals(known, unknown);
});

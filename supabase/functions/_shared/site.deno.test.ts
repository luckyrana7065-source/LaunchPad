import { assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { BOT_USER_AGENT, DEFAULT_EMAIL_FROM, SITE_URL, siteUrl } from './site.ts';

// The site moved from naukriswitch.com to aspirole.com (owner, 2027-01-01; docs/domain-move.md).
Deno.test('site: the server points at aspirole.com', () => {
  assertEquals(SITE_URL, 'https://aspirole.com');
  assertEquals(BOT_USER_AGENT, 'Mozilla/5.0 (compatible; AspiroleBot/1.0; +https://aspirole.com/bot)');
  assertEquals(DEFAULT_EMAIL_FROM, 'Aspirole <admin@aspirole.com>');
  for (const text of [SITE_URL, BOT_USER_AGENT, DEFAULT_EMAIL_FROM]) assertEquals(/naukri/i.test(text), false, text);
});

Deno.test('site: a secret can move it, with or without a slash at the end', () => {
  assertEquals(siteUrl(undefined), 'https://aspirole.com');
  assertEquals(siteUrl(''), 'https://aspirole.com');
  assertEquals(siteUrl('  '), 'https://aspirole.com');
  assertEquals(siteUrl('https://preview.aspirole.com/'), 'https://preview.aspirole.com');
  assertEquals(siteUrl('https://aspirole.com//'), 'https://aspirole.com');
  assertMatch(siteUrl(undefined), /^https:\/\/[a-z.]+$/);
});

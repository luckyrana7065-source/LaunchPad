import { assert, assertEquals, assertStringIncludes } from 'jsr:@std/assert@1';
import { shortError, supabaseUrlProblem } from './env.ts';

Deno.test('SUPABASE_URL: the project URL passes; a dashboard link, a path or http does not', () => {
  assertEquals(supabaseUrlProblem('https://abcdefghijklmnop.supabase.co'), null);
  assertEquals(supabaseUrlProblem('https://abcdefghijklmnop.supabase.co/'), null);
  assertEquals(supabaseUrlProblem('http://127.0.0.1:54321'), null);
  assertStringIncludes(supabaseUrlProblem('https://supabase.com/dashboard/project/abcdefghijklmnop') ?? '', 'dashboard link');
  assertStringIncludes(supabaseUrlProblem('https://abcdefghijklmnop.supabase.co/rest/v1') ?? '', 'no path');
  assertStringIncludes(supabaseUrlProblem('http://abcdefghijklmnop.supabase.co') ?? '', 'https://');
  assert(supabaseUrlProblem('abcdefghijklmnop') !== null);
});

Deno.test('database errors: a web page becomes one line; long text is cut', () => {
  assertStringIncludes(shortError('<!DOCTYPE html><html>…'), 'web page');
  assertEquals(shortError('permission denied for view ai_quality_weekly'), 'permission denied for view ai_quality_weekly');
  assertEquals(shortError('x'.repeat(400)).length, 301);
  assertStringIncludes(shortError(''), 'no details');
});

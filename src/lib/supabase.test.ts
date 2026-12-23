import { createClient } from '@supabase/supabase-js';
import { sessionStorageKey } from './supabase';

it('keeps the session where supabase-js keeps it by default, so an update signs no one out', () => {
  const url = 'https://abcdefghijkl.supabase.co';
  const client = createClient(url, 'x'.repeat(30), { auth: { autoRefreshToken: false, persistSession: false } });
  expect(sessionStorageKey(url)).toBe((client.auth as unknown as { storageKey: string }).storageKey);
});

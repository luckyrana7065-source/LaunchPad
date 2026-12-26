import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { AppState } from 'react-native';
import { resetPrivacyPrefsForTests, updatePrivacyPrefs } from '@/lib/privacy/preferences';
import { supabase } from '@/lib/supabase';
import { countUsage, sendUsage, startUsage, USAGE_EVENTS, usageFor } from './usage';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));
const rpc = jest.mocked(supabase.rpc) as unknown as jest.Mock;

let onAppState: (state: string) => void;
let stop: (() => void) | null = null;

beforeEach(() => {
  jest.useFakeTimers();
  resetPrivacyPrefsForTests();
  rpc.mockReset().mockResolvedValue({ data: null, error: null });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, fn) => {
    onAppState = fn as (state: string) => void;
    return { remove: jest.fn() } as never;
  });
});
afterEach(() => {
  stop?.();
  stop = null;
  jest.useRealTimers();
});

const sent = () => rpc.mock.calls.map((c) => c[1].events);

it('counts a visit when the app opens, and adds up what follows into one request', async () => {
  stop = startUsage();
  countUsage('tracker_used');
  countUsage('tracker_used');
  expect(rpc).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(20_000);
  expect(sent()).toEqual([{ app_opened: 1, tracker_used: 2 }]);
  await sendUsage();
  expect(rpc).toHaveBeenCalledTimes(1);
});

it('counts a new visit only after half an hour away', async () => {
  stop = startUsage();
  onAppState('background');
  await jest.advanceTimersByTimeAsync(60_000);
  onAppState('active');
  onAppState('background');
  await jest.advanceTimersByTimeAsync(31 * 60_000);
  onAppState('active');
  onAppState('background');
  await jest.advanceTimersByTimeAsync(0);
  expect(sent()).toEqual([{ app_opened: 1 }, { app_opened: 1 }]);
});

it('sends nothing with usage stats switched off, or with nobody signed in', async () => {
  countUsage('app_opened');
  await sendUsage();
  stop = startUsage();
  await updatePrivacyPrefs({ analytics: false });
  countUsage('tracker_used');
  await sendUsage();
  expect(rpc).not.toHaveBeenCalled();
});

it('keeps the counts for next time when sending fails, but never for the next person', async () => {
  stop = startUsage();
  rpc.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
  await sendUsage();
  await sendUsage();
  expect(sent()).toEqual([{ app_opened: 1 }, { app_opened: 1 }]);
  countUsage('tracker_used');
  stop();
  stop = startUsage();
  await sendUsage();
  expect(sent()[2]).toEqual({ app_opened: 1 });
});

it('counts only the few events it should', () => {
  expect(usageFor('job_scanned', { outcome: 'failed' })).toBe('job_scan_failed');
  expect(usageFor('job_scanned', { outcome: 'ok' })).toBeNull();
  expect(usageFor('open_job_apply', {})).toBe('apply_page_opened');
  expect(usageFor('screen_viewed', { screen: '/jobs' })).toBeNull();
});

it('uses the names the database accepts', () => {
  const dir = join(__dirname, '../../../supabase/migrations');
  const sql = readdirSync(dir).sort().map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
  const lists = [...sql.matchAll(/function public\.usage_event_names\(\)\s+returns text\[\][\s\S]*?array\[([^\]]+)\]/g)];
  expect(lists.at(-1)![1].match(/[a-z_]+/g)).toEqual([...USAGE_EVENTS]);
});

/// <reference types="node" />
import { RESUME_LIMITS } from '@contracts/resume.ts';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { FREE_RESUME_LIMIT, PRO_RESUME_LIMIT, resumeLimitMessage } from './api';

/** The body of the newest `enforce_resume_limit()` in the migrations (later files replace earlier ones). */
function latestLimitFunction(): string {
  const dir = join(__dirname, '../../../supabase/migrations');
  const sql = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => readFileSync(join(dir, f), 'utf8'))
    .join('\n');
  const bodies = [...sql.matchAll(/create (?:or replace )?function public\.enforce_resume_limit\(\)[\s\S]*?\$\$([\s\S]*?)\$\$/gi)];
  expect(bodies.length).toBeGreaterThan(0);
  return bodies[bodies.length - 1][1];
}

it('matches the résumé limits the database enforces', () => {
  const cap = latestLimitFunction().match(/case when public\.is_pro\([^)]*\) then (\d+) else (\d+) end/);
  expect(cap).not.toBeNull();
  expect({ pro: Number(cap![1]), free: Number(cap![2]) }).toEqual(RESUME_LIMITS);
  expect(FREE_RESUME_LIMIT).toBe(RESUME_LIMITS.free);
  expect(PRO_RESUME_LIMIT).toBe(RESUME_LIMITS.pro);
});

it('states the free limit and what Pro allows, without selling it (store rules)', () => {
  const msg = resumeLimitMessage();
  expect(msg).toContain(`${RESUME_LIMITS.free} résumés`);
  expect(msg).toContain(`Pro members can keep up to ${RESUME_LIMITS.pro}`);
  expect(msg).not.toMatch(/₹|upgrade|buy|website|naukriswitch\.com/i);
});

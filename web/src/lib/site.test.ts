import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PLAN_LIMITS } from './site.ts';

// The limits the database enforces: the (feature, tier, daily, monthly) rows of the migration.
const sql = readFileSync(new URL('../../../supabase/migrations/20270111000001_monthly_ai_limits.sql', import.meta.url), 'utf8');
const rows = new Map([...sql.matchAll(/\('(\w+)',\s*'(free|pro)',\s*(\d+),\s*(\d+)\)/g)].map((m) => [`${m[1]} ${m[2]}`, { daily: Number(m[3]), monthly: Number(m[4]) }]));

test('the website promises the limits the database enforces, for every AI feature', () => {
  assert.equal(rows.size, 20);
  assert.equal(PLAN_LIMITS.length, 10);
  for (const l of PLAN_LIMITS) {
    assert.equal(l.free, rows.get(`${l.feature} free`)?.monthly, `${l.feature}, free`);
    assert.equal(l.pro, rows.get(`${l.feature} pro`)?.monthly, `${l.feature}, Pro`);
    const daily = rows.get(`${l.feature} pro`)?.daily;
    assert.equal('proDaily' in l ? l.proDaily : l.pro, daily, `${l.feature}, Pro a day`);
  }
});

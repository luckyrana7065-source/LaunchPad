/// <reference types="node" />
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { POLICY_VERSION } from './version';

it('matches the policy version the database accepts', () => {
  const dir = join(__dirname, '../../../supabase/migrations');
  const sql = readdirSync(dir)
    .sort()
    .map((f) => readFileSync(join(dir, f), 'utf8'))
    .join('\n');
  const versions = [...sql.matchAll(/current_policy_version\(\)\s*returns text language sql immutable as \$\$ select '([^']+)' \$\$/g)];
  expect(versions.length).toBeGreaterThan(0);
  expect(versions[versions.length - 1][1]).toBe(POLICY_VERSION);
});

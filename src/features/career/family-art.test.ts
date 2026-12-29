import { readdirSync, readFileSync } from 'fs';
import { artImages } from '@/components/ui/art-images';
import { FAMILY_ART, familyArt, groupByFamily } from './family-art';

const role = (title: string, family: string) => ({ title, family });

describe('family pictures', () => {
  it('has a picture for every field in the seeded roles', () => {
    const dir = 'supabase/migrations';
    // Only the migrations that add roles: other seeds have rows of the same shape (the job-board
    // list's "('ixigo', 'smartrecruiters', …)" is a company, not a role in a field called smartrecruiters).
    const sql = readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .map((f) => readFileSync(`${dir}/${f}`, 'utf8'))
      .filter((text) => /insert into public\.roles/i.test(text))
      .join('\n');
    const families = new Set([...sql.matchAll(/^ *\('[a-z0-9-]+', *'[^']+', *'([a-z]+)'/gm)].map((m) => m[1]));
    expect(families.size).toBeGreaterThan(10);
    expect([...families].filter((f) => !(f in FAMILY_ART))).toEqual([]);
  });

  it('falls back for an unknown field, even one named like an object method', () => {
    expect(familyArt('space')).toBe('compass');
    expect(familyArt('toString')).toBe('compass');
    expect(artImages[familyArt('ai')]).toBeDefined();
  });
});

describe('groupByFamily', () => {
  it('keeps every role once, fields in a set order, unknown fields last, titles A to Z', () => {
    const roles = [role('Tutor', 'education'), role('Pilot', 'aviation'), role('QA', 'software'), role('Backend', 'software'), role('Analyst', 'data')];
    expect(groupByFamily(roles)).toEqual([
      { family: 'software', roles: [role('Backend', 'software'), role('QA', 'software')] },
      { family: 'data', roles: [role('Analyst', 'data')] },
      { family: 'education', roles: [role('Tutor', 'education')] },
      { family: 'aviation', roles: [role('Pilot', 'aviation')] },
    ]);
    expect(roles[0].title).toBe('Tutor');
  });
});

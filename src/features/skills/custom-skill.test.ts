import { cleanSkillName, validateCustomSkill } from './custom-skill';

describe('validateCustomSkill', () => {
  it('cleans and slugs valid names', () => {
    expect(validateCustomSkill('  Kathak   dance ')).toEqual({ ok: true, name: 'Kathak dance', slug: 'kathak-dance' });
    expect(validateCustomSkill('C++ (STL)')).toEqual({ ok: true, name: 'C++ (STL)', slug: 'c++-stl' });
    expect(validateCustomSkill('R&D / Lab work')).toMatchObject({ ok: true, slug: 'r-d-lab-work' });
    expect(validateCustomSkill('Women’s Health')).toEqual({ ok: true, name: "Women's Health", slug: 'women-s-health' });
    expect(validateCustomSkill('Café ops')).toMatchObject({ ok: true, name: 'Café ops' });
  });
  it('rejects empty, too long and odd characters with a friendly message', () => {
    expect(validateCustomSkill('   ')).toMatchObject({ ok: false, error: expect.stringMatching(/Type a skill/) });
    expect(validateCustomSkill('x'.repeat(61))).toMatchObject({ ok: false, error: expect.stringMatching(/60/) });
    expect(validateCustomSkill('x'.repeat(60)).ok).toBe(true);
    const r = validateCustomSkill('Python!! @home');
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.error).toContain('! @');
    expect(validateCustomSkill('Data 📊')).toMatchObject({ ok: false, error: expect.stringContaining('📊') });
  });
  it('rejects names that would have an empty slug', () => {
    expect(validateCustomSkill('()')).toMatchObject({ ok: false, error: expect.stringMatching(/English letter/) });
  });
  it('cleans smart punctuation', () => {
    expect(cleanSkillName('Rock‐climbing   ‘pro’')).toBe("Rock-climbing 'pro'");
  });
});

import { EMPTY_RESUME } from '@contracts/resume';
import { bulletsExample, resumeExampleText } from './examples';

describe('shared examples', () => {
  it('leave out the contact block of a résumé', () => {
    const text = resumeExampleText({
      ...EMPTY_RESUME,
      contact: { ...EMPTY_RESUME.contact, fullName: 'Priya Raghavan', email: 'priya.r@example.in', phone: '+91 98450 12345' },
      summary: 'Data analyst who loves SQL.',
    });
    expect(text).toContain('Data analyst who loves SQL.');
    expect(text).not.toContain('Priya');
    expect(text).not.toContain('98450');
  });

  it('pair bullets line by line', () => {
    expect(bulletsExample([{ original: 'made calls', improved: 'Made 40 calls a day' }])).toEqual({ input: '- made calls', output: '- Made 40 calls a day' });
  });
});

jest.mock('@/lib/supabase', () => ({ assertConfigured: () => {}, supabase: {} }));
jest.mock('@/components/ui/haptics', () => ({ haptic: { tap: jest.fn(), success: jest.fn(), error: jest.fn() } }));

// eslint-disable-next-line import/first
import { matchSuggestions } from './use-ai-assist';

describe('matchSuggestions', () => {
  const sent = [
    { bullet: 0, text: 'made sales calls' },
    { bullet: 2, text: 'handled instagram' },
  ];

  it('pairs by original text, keeping the bullet index', () => {
    const res = matchSuggestions(sent, [
      { original: 'handled instagram', improved: 'Grew Instagram from [number] to 6k followers', why: 'Shows impact' },
      { original: 'made sales calls', improved: 'Made 40+ sales calls a day', why: 'Numbers' },
    ]);
    expect(res.map((r) => r.bullet)).toEqual([2, 0]);
    expect(res[0]).toMatchObject({ original: 'handled instagram', decision: 'pending' });
  });

  it('falls back to position when the AI tweaks the original text', () => {
    const res = matchSuggestions(sent, [{ original: 'Made sales calls.', improved: 'Made 40+ sales calls a day', why: '' }]);
    expect(res[0].bullet).toBe(0);
  });

  it('drops unchanged or empty suggestions', () => {
    const res = matchSuggestions(sent, [
      { original: 'made sales calls', improved: 'made sales calls', why: '' },
      { original: 'handled instagram', improved: '  ', why: '' },
    ]);
    expect(res).toEqual([]);
  });
});

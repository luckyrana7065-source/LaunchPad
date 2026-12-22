import { RETURN_HOME_AFTER_MS, shouldReturnHome } from './return-home';

const t0 = 1_000_000;

describe('shouldReturnHome', () => {
  it('keeps the screen after a short switch away (e.g. to Photos for a screenshot)', () => {
    expect(shouldReturnHome(t0, t0 + 5 * 60 * 1000, '/jobs/scan')).toBe(false);
  });
  it('returns to Home after a long break', () => {
    expect(shouldReturnHome(t0, t0 + RETURN_HOME_AFTER_MS, '/jobs/abc')).toBe(true);
  });
  it('does nothing when already on Home or never backgrounded', () => {
    expect(shouldReturnHome(t0, t0 + RETURN_HOME_AFTER_MS * 2, '/')).toBe(false);
    expect(shouldReturnHome(null, t0, '/settings')).toBe(false);
  });
  it('never throws away an unsaved quiz retake', () => {
    expect(shouldReturnHome(t0, t0 + RETURN_HOME_AFTER_MS * 2, '/career/quiz')).toBe(false);
  });
});

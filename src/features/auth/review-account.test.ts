import { isReviewEmail } from './review-account';

describe('isReviewEmail', () => {
  it('matches only the review account, whatever the case or spaces', () => {
    expect(isReviewEmail(' Admin@Aspirole.com ', 'admin@aspirole.com')).toBe(true);
    expect(isReviewEmail('asha@example.com', 'admin@aspirole.com')).toBe(false);
    // review@aspirole.com, the address first planned for it, gets a code like everyone else.
    expect(isReviewEmail('review@aspirole.com', 'admin@aspirole.com')).toBe(false);
  });

  it('is off without a review email in the build', () => {
    expect(isReviewEmail('', '')).toBe(false);
    expect(isReviewEmail('admin@aspirole.com', '')).toBe(false);
  });
});

import { isReviewEmail } from './review-account';

describe('isReviewEmail', () => {
  it('matches only the review account, whatever the case or spaces', () => {
    expect(isReviewEmail(' Review@Aspirole.com ', 'review@aspirole.com')).toBe(true);
    expect(isReviewEmail('asha@example.com', 'review@aspirole.com')).toBe(false);
  });

  it('is off without a review email in the build', () => {
    expect(isReviewEmail('', '')).toBe(false);
    expect(isReviewEmail('review@aspirole.com', '')).toBe(false);
  });
});

import { isReviewEmail } from './review-account';

describe('isReviewEmail', () => {
  it('matches only the review account, whatever the case or spaces', () => {
    expect(isReviewEmail(' Review@NaukriSwitch.com ', 'review@naukriswitch.com')).toBe(true);
    expect(isReviewEmail('asha@example.com', 'review@naukriswitch.com')).toBe(false);
  });

  it('is off without a review email in the build', () => {
    expect(isReviewEmail('', '')).toBe(false);
    expect(isReviewEmail('review@naukriswitch.com', '')).toBe(false);
  });
});

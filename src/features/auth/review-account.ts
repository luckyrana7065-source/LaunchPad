/**
 * The app stores' review account. Google and Apple review the app before it goes out, and their
 * reviewers can't read an inbox to get a sign-in code. So one demo account, named in the build's
 * EXPO_PUBLIC_REVIEW_EMAIL, signs in with a password instead (given to the stores in "App access").
 * Every other email gets a code. Without the variable, nobody sees a password field.
 */
const REVIEW_EMAIL = (process.env.EXPO_PUBLIC_REVIEW_EMAIL ?? '').trim().toLowerCase();

export function isReviewEmail(email: string, reviewEmail = REVIEW_EMAIL): boolean {
  return reviewEmail.length > 0 && email.trim().toLowerCase() === reviewEmail;
}

/** English strings for the "errors" namespace. English is the source of truth: add keys here first. */
const errors = {
  /** Friendly messages for server and network errors (src/lib/errors.ts). */
  friendly: {
    invalidCredentials: 'That email and password don’t match. Try again or reset your password.',
    emailNotConfirmed: 'Please confirm your email first. Check your inbox for the link.',
    accountExists: 'An account with this email already exists. Try signing in.',
    phoneExists: 'This number is already linked to another account.',
    otpExpired: 'That code is wrong or has expired. Check it or request a new one.',
    tooManySms: 'Too many codes sent. Please wait a few minutes and try again.',
    tooManyEmails: 'Too many emails sent. Please wait a few minutes and try again.',
    tooManyRequests: 'Too many attempts. Please wait a minute and try again.',
    weakPassword: 'Choose a stronger password: at least 8 characters with letters and numbers.',
    smsFailed: 'We couldn’t send the SMS. Check the number and try again.',
    validationFailed: 'Some details look wrong. Please check and try again.',
    sessionExpired: 'Your session expired. Please sign in again.',
    providerDisabled: 'This sign-in option isn’t available right now. Try another one.',
    notConfigured: 'The app isn’t connected to its server yet. Please try again later.',
    offline: 'You seem to be offline. Check your connection and try again.',
    server: 'Our servers are having a moment. Please try again shortly.',
    generic: 'Something went wrong. Please try again.',
  },
  /** Form validation messages (src/lib/validation.ts). */
  validation: {
    phoneLength: 'Enter a valid {{digits}}-digit {{country}} mobile number',
    phoneIndiaPrefix: 'Indian mobile numbers start with 6, 7, 8 or 9',
    emailTooLong: 'Email is too long',
    emailInvalid: 'Enter a valid email address',
    passwordMin: 'Use at least 8 characters',
    passwordMax: 'Use at most 72 characters',
    passwordLetter: 'Include at least one letter',
    passwordNumber: 'Include at least one number',
    nameRequired: 'Enter your name',
    nameTooLong: 'Name is too long',
    nameLetters: 'Use letters only',
    otpDigits: 'Enter the 6-digit code',
    invalid: 'Invalid value',
  },
} as const;

export default errors;

/** English strings used across the app. English is the source of truth: add keys here first. */
const common = {
  appName: 'LaunchPad',
  actions: {
    continue: 'Continue',
    cancel: 'Cancel',
    save: 'Save',
    retry: 'Try again',
    close: 'Close',
    back: 'Back',
    skip: 'Skip',
    done: 'Done',
    delete: 'Delete',
    edit: 'Edit',
  },
  states: {
    loading: 'Loading…',
    saving: 'Saving…',
    saved: 'Saved',
    offline: 'You’re offline. We’ll retry when you’re back.',
  },
  crash: {
    title: 'Something went wrong',
    body: 'Sorry about that. Your data is safe. Tap below to try again.',
  },
  language: {
    label: 'Language',
    en: 'English',
    hinglish: 'Hinglish',
    hint: 'Choose how LaunchPad talks to you. Your résumé is always written in professional English.',
  },
  logoLabel: 'LaunchPad logo',
  otp: {
    boxesLabel: 'Enter the {{length}}-digit code',
    inputLabel: 'Verification code',
  },
  home: {
    greeting: 'Hi, {{name}} 👋',
    greetingNoName: 'Hi 👋',
    settings: 'Settings',
    resume: {
      title: 'Build your résumé',
      body: 'ATS-friendly, scored as you type. Start from scratch, your old résumé, or rough notes.',
    },
    scan: {
      title: 'Match a job from a screenshot',
      body: 'Snap any job post and see your fit %, what matches and what’s missing.',
    },
    jobs: {
      title: 'Your jobs',
      body: 'Every job you’ve matched, with its fit score.',
    },
  },
} as const;

export default common;

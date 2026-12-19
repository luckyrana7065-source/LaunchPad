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
} as const;

export default common;

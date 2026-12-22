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
  errorState: {
    title: 'That didn’t load',
  },
  crash: {
    title: 'Something went wrong',
    body: 'Sorry about that. Your data is safe. Tap below to try again.',
  },
  logoLabel: 'LaunchPad logo',
  aiFeedback: {
    questions: {
      rewrite: 'Are these suggestions helpful?',
      summary: 'Is this summary helpful?',
      structure: 'Did we read your résumé correctly?',
      job: 'Did we read this job post correctly?',
      tailor: 'Are these changes right for this job?',
    },
    helpful: 'Yes, helpful',
    notHelpful: 'No, not helpful',
    whatWrong: 'What went wrong?',
    reasons: {
      made_up: 'Made something up',
      inaccurate: 'Got a fact wrong',
      too_generic: 'Too generic',
      wrong_tone: 'Wrong tone',
      too_long: 'Too long',
      missed_details: 'Missed something',
      other: 'Something else',
    },
    share: 'Share this example to help us fix it',
    shareHint: 'Sends your text and the suggestion. Only used to improve the AI, and deleted after {{days}} days.',
    send: 'Send',
    thanks: 'Thanks! This helps us make the AI better.',
    failed: 'Couldn’t send that just now. Thanks for trying.',
  },
  otp: {
    boxesLabel: 'Enter the {{length}}-digit code',
    inputLabel: 'Verification code',
  },
  home: {
    title: 'Home',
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
    career: {
      title: 'Your career path',
      body: 'See your best-fit careers, switch your goal or retake the quiz.',
      goal: 'Goal: {{role}}',
    },
  },
} as const;

export default common;

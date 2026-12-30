/** English strings for Settings. English is the source of truth: add keys here first. */
const settings = {
  title: 'Settings',
  account: {
    name: 'Name',
    mobile: 'Mobile',
    mobileTitle: 'Mobile number',
    mobileAdd: 'Add mobile number',
    mobileChange: 'Change mobile number',
    email: 'Email',
    notAdded: 'Not added',
    verified: 'Verified',
    plan: 'Plan',
    planFree: 'Free',
    planPro: 'Pro until {{date}}',
  },
  career: {
    title: 'Career',
    body: 'Your answers decide which careers we suggest. Change them anytime.',
    paths: 'See career paths',
    retake: 'Retake the career quiz',
  },
  privacy: {
    title: 'Privacy',
    crashReports: {
      label: 'Send crash reports',
      body: 'If something breaks, the app sends a report so we can fix it. Reports never include your name, contact details or résumé.',
    },
    analytics: {
      label: 'Share usage stats',
      body: 'Counts of the days you open the app and the features you use, so we know what to improve. Never what you write. You can turn this off.',
    },
  },
  signOut: 'Sign out',
  delete: {
    button: 'Delete my account',
    title: 'Delete account?',
    body: 'This permanently deletes your account, résumés, interview history and all other data. This can’t be undone. For 30 days we keep only how many free uses you had this month, under a scrambled code of your email, so signing up again doesn’t restart them.',
    confirm: 'Delete',
  },
} as const;

export default settings;

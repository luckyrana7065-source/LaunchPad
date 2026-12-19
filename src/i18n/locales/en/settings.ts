/** English strings for Settings. English is the source of truth: add keys here first. */
const settings = {
  title: 'Settings',
  account: {
    name: 'Name',
    mobile: 'Mobile',
    email: 'Email',
    notAdded: 'Not added',
    verified: 'Verified',
  },
  signOut: 'Sign out',
  delete: {
    button: 'Delete my account',
    title: 'Delete account?',
    body: 'This permanently deletes your account, résumés, interview history and all other data. This can’t be undone.',
    confirm: 'Delete',
  },
} as const;

export default settings;

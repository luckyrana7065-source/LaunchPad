import type en from '../en/settings';
import type { Messages } from '../../types';

/** Hinglish strings for Settings. Style: docs/hinglish-style.md. */
const settings: Messages<typeof en> = {
  title: 'Settings',
  account: {
    name: 'Naam',
    mobile: 'Mobile',
    email: 'Email',
    notAdded: 'Add nahi kiya',
    verified: 'Verified',
  },
  signOut: 'Sign out karein',
  delete: {
    button: 'Mera account delete karein',
    title: 'Account delete karna hai?',
    body: 'Isse aapka account, résumés, interview history aur baaki saara data hamesha ke liye delete ho jayega. Ye wapas nahi hoga.',
    confirm: 'Delete karein',
  },
};

export default settings;

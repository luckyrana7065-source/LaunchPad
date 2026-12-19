import type en from '../en/common';
import type { Messages } from '../../types';

/** Hinglish strings used across the app. Style: docs/hinglish-style.md. */
const common: Messages<typeof en> = {
  appName: 'LaunchPad',
  actions: {
    continue: 'Aage badhein',
    cancel: 'Cancel karein',
    save: 'Save karein',
    retry: 'Phir try karein',
    close: 'Band karein',
    back: 'Peeche',
    skip: 'Skip karein',
    done: 'Ho gaya',
    delete: 'Delete karein',
    edit: 'Edit karein',
  },
  states: {
    loading: 'Load ho raha hai…',
    saving: 'Save ho raha hai…',
    saved: 'Save ho gaya',
    offline: 'Aap offline hain. Net aate hi hum dobara try karenge.',
  },
  crash: {
    title: 'Kuch gadbad ho gayi',
    body: 'Sorry! Aapka data safe hai. Neeche tap karke phir try karein.',
  },
  language: {
    label: 'Bhasha',
    en: 'English',
    hinglish: 'Hinglish',
    hint: 'Chunein ki LaunchPad aapse kaise baat kare. Aapka résumé hamesha professional English mein hi banega.',
  },
};

export default common;

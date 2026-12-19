// App text. LaunchPad is English only; every string lives in locales/en so the
// wording is in one place and another language can be added later. Guide: docs/i18n.md.
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { en, NAMESPACES } from './resources';

// Synchronous init with bundled resources: the first frame already has its text,
// and plain functions (not only components) can call i18n.t at any time.
// i18next's plugin method is named `use`; a bare `use()` would read as a React hook.
// eslint-disable-next-line import/no-named-as-default-member
i18next.use(initReactI18next).init({
  resources: { en },
  lng: 'en',
  fallbackLng: 'en',
  supportedLngs: ['en'],
  ns: NAMESPACES,
  defaultNS: 'common',
  initAsync: false,
  returnNull: false,
  // React Native renders text, not HTML, so there is nothing to escape.
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});

export const i18n = i18next;

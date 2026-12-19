// App translations: English (default) and Hinglish. How to use: docs/i18n.md.
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18next, { changeLanguage } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { en, hinglish, NAMESPACES } from './resources';

export const LANGUAGES = ['en', 'hi-Latn'] as const;
export type AppLanguage = (typeof LANGUAGES)[number];

const STORAGE_KEY = 'launchpad.language';

export const isAppLanguage = (v: unknown): v is AppLanguage => typeof v === 'string' && (LANGUAGES as readonly string[]).includes(v);

// Synchronous init with bundled resources: the first frame is already translated,
// and plain functions (not only components) can call i18n.t at any time.
// i18next's plugin method is named `use`; a bare `use()` would read as a React hook.
// eslint-disable-next-line import/no-named-as-default-member
i18next.use(initReactI18next).init({
  resources: { en, 'hi-Latn': hinglish },
  lng: 'en',
  fallbackLng: 'en',
  supportedLngs: [...LANGUAGES],
  ns: NAMESPACES,
  defaultNS: 'common',
  initAsync: false,
  returnNull: false,
  // React Native renders text, not HTML, so there is nothing to escape.
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});

export const i18n = i18next;

/** The language in use right now. */
export function currentLanguage(): AppLanguage {
  return isAppLanguage(i18next.language) ? i18next.language : 'en';
}

/** Switches language everywhere and remembers it on this device. */
export async function setLanguage(lang: AppLanguage): Promise<void> {
  await changeLanguage(lang);
  await AsyncStorage.setItem(STORAGE_KEY, lang).catch(() => {});
}

/** Applies the saved language (if any). Never throws: on failure the app stays in English. */
export async function loadSavedLanguage(): Promise<void> {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (isAppLanguage(saved) && saved !== i18next.language) await changeLanguage(saved);
  } catch {
    // English it is.
  }
}

/** Started once at import, so the root layout can wait for it before hiding the splash screen. */
export const languageReady: Promise<void> = loadSavedLanguage();

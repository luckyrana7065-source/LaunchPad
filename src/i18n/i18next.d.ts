import 'i18next';
import type { en } from './resources';

// Typed keys: t('resume:editor.title') is checked against the English resources.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: typeof en;
  }
}

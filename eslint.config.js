// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// Screen text lives in src/i18n/locales/en (see docs/i18n.md), never inline.
const TEXT_PROPS = 'title|label|placeholder|accessibilityLabel|accessibilityHint|message|subtitle|hint';

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', 'supabase/functions/**', '.claude/**'] },
  {
    files: ['src/**/*.tsx'],
    ignores: ['src/**/*.test.tsx'],
    rules: {
      'react/jsx-no-literals': ['error', { noStrings: false, ignoreProps: true }],
      'no-restricted-syntax': [
        'error',
        {
          selector: `JSXAttribute[name.name=/^(${TEXT_PROPS})$/] > Literal[value=/^[A-Za-z]/]`,
          message: 'Put screen text in src/i18n/locales/en and use t(). See docs/i18n.md.',
        },
      ],
    },
  },
]);

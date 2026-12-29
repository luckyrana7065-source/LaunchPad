// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// Screen text lives in src/i18n/locales/en (docs/i18n.md); visual values live in
// src/theme/tokens.ts (docs/design-system.md). These rules keep both out of components.
const TEXT_PROPS = 'title|label|placeholder|accessibilityLabel|accessibilityHint|message|subtitle|hint';

const noInlineText = {
  selector: `JSXAttribute[name.name=/^(${TEXT_PROPS})$/] > Literal[value=/^[A-Za-z]/]`,
  message: 'Put screen text in src/i18n/locales/en and use t(). See docs/i18n.md.',
};
const designRules = [
  {
    selector: 'Literal[value=/^#[0-9A-Fa-f]{3,8}$/], Literal[value=/^rgba?\\(/], TemplateElement[value.raw=/^(#[0-9A-Fa-f]{3,8}|rgba?\\()/]',
    message: 'Use a colour token from useTheme().colors (src/theme/tokens.ts), not a raw colour.',
  },
  {
    selector: 'Property[key.name=/^(fontSize|lineHeight|fontWeight)$/] > Literal',
    message: 'Use a typography variant (<Text variant="…">) instead of a raw font size or weight.',
  },
  {
    selector: 'Property[key.name=/^(shadow(Color|Offset|Opacity|Radius)|fontStyle)$/]',
    message: 'Looks different on iOS and Android. Use shadow() from theme/shadow.ts, or fonts.italic.',
  },
  {
    selector: 'Property[key.name="duration"] > Literal, CallExpression[callee.property.name="duration"] > Literal',
    message: 'Use a motion token (motion.fast / base / slow / loop) for durations.',
  },
  {
    selector: 'JSXOpeningElement[name.name=/^(Pressable|AnimatedPressable|TouchableOpacity)$/]:not(:has(JSXAttribute[name.name="accessibilityRole"]))',
    message: 'Give every tappable an accessibilityRole (and a label if it has no text), or use Button / IconButton / Chip.',
  },
];

/** iOS and Android each draw these their own way. The app's versions look and work the same on both. */
const sameOnBothPhones = [
  'error',
  {
    paths: [
      { name: 'ActivityIndicator', use: 'Spinner' },
      { name: 'Alert', use: 'ConfirmSheet' },
      { name: 'KeyboardAvoidingView', use: 'KeyboardArea' },
      { name: 'Switch', use: 'Switch from components/ui/switch' },
      { name: 'TextInput', use: 'Input or TextField' },
    ].map(({ name, use }) => ({ name: 'react-native', importNames: [name], message: `Use ${use}: it is the same on iOS and Android.` })),
  },
];

module.exports = defineConfig([
  expoConfig,
  // .expo/ is written by `expo start` on a developer's machine (never in CI): not ours to lint.
  { ignores: ['dist/*', 'supabase/functions/**', '.claude/**', 'web/**', '.expo/**'] },
  // The bridge has its own package.json, installed only where it runs (not in the app's CI job).
  {
    files: ['tools/claude-bridge/**'],
    rules: { 'import/no-unresolved': ['error', { ignore: ['^@anthropic-ai/claude-agent-sdk$'] }] },
  },
  {
    files: ['src/**/*.tsx'],
    ignores: ['src/**/*.test.tsx'],
    rules: {
      'react/jsx-no-literals': ['error', { noStrings: false, ignoreProps: true }],
      'no-restricted-syntax': ['error', noInlineText, ...designRules],
    },
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['src/**/*.test.ts', 'src/theme/**'],
    rules: { 'no-restricted-syntax': ['error', ...designRules.slice(0, 4)] },
  },
  {
    files: ['src/**/*.tsx'],
    ignores: ['src/components/ui/{input,otp-input,keyboard-area}.tsx'],
    rules: { 'no-restricted-imports': sameOnBothPhones },
  },
  {
    // The résumé document (preview, PDF/HTML export) has its own fixed print styling:
    // it must look the same in light and dark mode, so it does not use theme tokens.
    files: ['src/features/resume/render/**', 'src/theme/**'],
    rules: { 'no-restricted-syntax': ['error', noInlineText] },
  },
]);

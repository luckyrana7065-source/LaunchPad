import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { announce } from '@/components/ui/announce';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { sendPasswordReset, signInWithEmail, signUpWithEmail } from '@/auth/auth-actions';
import { toFriendlyError } from '@/lib/errors';
import { emailSchema, firstError, nameSchema, passwordSchema } from '@/lib/validation';
import { minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Mode = 'signin' | 'signup';

export function EmailAuth() {
  const { colors } = useTheme();
  const { t } = useTranslation('auth');
  const [mode, setMode] = useState<Mode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => announce(notice), [notice]);

  function validate(): boolean {
    const next = {
      name: mode === 'signup' ? firstError(nameSchema, name) : null,
      email: firstError(emailSchema, email),
      // Sign-in only checks it's filled: old passwords may predate today's rules.
      password: mode === 'signup' ? firstError(passwordSchema, password) : password ? null : t('email.passwordRequired'),
    };
    setErrors(next);
    return !Object.values(next).some(Boolean);
  }

  async function submit() {
    setError(null);
    setNotice(null);
    if (!validate()) return haptic.error();
    setLoading(true);
    try {
      const cleanEmail = emailSchema.parse(email);
      if (mode === 'signin') {
        await signInWithEmail(cleanEmail, password);
      } else {
        const { needsEmailConfirmation } = await signUpWithEmail(cleanEmail, password, name.trim());
        if (needsEmailConfirmation) {
          haptic.success();
          setNotice(t('email.confirmSent', { email: cleanEmail }));
        }
      }
    } catch (e) {
      haptic.error();
      setError(toFriendlyError(e).message);
    } finally {
      setLoading(false);
    }
  }

  async function forgot() {
    setError(null);
    const emailErr = firstError(emailSchema, email);
    if (emailErr) return setErrors((p) => ({ ...p, email: t('email.forgotNeedsEmail') }));
    try {
      await sendPasswordReset(emailSchema.parse(email));
    } catch {
      // Same message either way, so nobody can test which emails are registered.
    }
    haptic.success();
    setNotice(t('email.resetSent'));
  }

  return (
    <Screen footer={<Button title={mode === 'signin' ? t('email.submitSignin') : t('email.submitSignup')} onPress={submit} loading={loading} testID="email-submit" />}>
      <Animated.View entering={FadeInDown.duration(motion.slow)} style={styles.intro}>
        <Text variant="title" accessibilityRole="header">{mode === 'signin' ? t('email.titleSignin') : t('email.titleSignup')}</Text>
        <Text muted>{mode === 'signin' ? t('email.subtitleSignin') : t('email.subtitleSignup')}</Text>
      </Animated.View>

      <View style={[styles.tabs, { backgroundColor: colors.surfaceAlt }]} accessibilityRole="tablist">
        {(['signin', 'signup'] as const).map((m) => (
          <Pressable
            key={m}
            onPress={() => {
              setMode(m);
              setErrors({});
              setError(null);
              setNotice(null);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === m }}
            style={[styles.tab, mode === m && { backgroundColor: colors.surface }]}
          >
            <Text variant="label" muted={mode !== m}>{m === 'signin' ? t('email.tabSignin') : t('email.tabSignup')}</Text>
          </Pressable>
        ))}
      </View>

      <ErrorBanner message={error} />
      {notice ? (
        <Animated.View entering={FadeIn.duration(motion.base)} style={[styles.notice, { backgroundColor: colors.primarySoft }]} accessibilityLiveRegion="polite">
          <Text variant="label" color={colors.primary}>
            {notice}
          </Text>
        </Animated.View>
      ) : null}

      <Animated.View layout={LinearTransition.duration(motion.base)} style={styles.fields}>
        {mode === 'signup' ? (
          <Animated.View entering={FadeInDown.duration(motion.base)}>
            <TextField label={t('email.nameLabel')} value={name} onChangeText={setName} error={errors.name} autoComplete="name" textContentType="name" placeholder={t('email.namePlaceholder')} maxLength={80} />
          </Animated.View>
        ) : null}
        <TextField
          label={t('email.emailLabel')}
          value={email}
          onChangeText={setEmail}
          error={errors.email}
          placeholder={t('email.emailPlaceholder')}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          maxLength={254}
        />
        <TextField
          label={t('email.passwordLabel')}
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          hint={mode === 'signup' ? t('email.passwordHint') : undefined}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          textContentType={mode === 'signup' ? 'newPassword' : 'password'}
          maxLength={72}
          onSubmitEditing={submit}
          prefix={null}
        />
        <View style={styles.row}>
          <Pressable onPress={() => setShowPassword((s) => !s)} accessibilityRole="button" hitSlop={LINK_SLOP}>
            <Text variant="label" color={colors.primary}>{showPassword ? t('email.hidePassword') : t('email.showPassword')}</Text>
          </Pressable>
          {mode === 'signin' ? (
            <Pressable onPress={forgot} accessibilityRole="button" hitSlop={LINK_SLOP}>
              <Text variant="label" color={colors.primary}>{t('email.forgot')}</Text>
            </Pressable>
          ) : null}
        </View>
      </Animated.View>
    </Screen>
  );
}

// Text links are one line of `label` text (20pt); hitSlop brings them to 44pt.
const LINK_SLOP = (minTouch - 20) / 2;

const styles = StyleSheet.create({
  intro: { gap: spacing.sm },
  fields: { gap: spacing.lg },
  tabs: { flexDirection: 'row', borderRadius: radius.md, padding: spacing.xs },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: minTouch, paddingVertical: spacing.sm, borderRadius: radius.sm },
  notice: { borderRadius: radius.md, padding: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.md },
});

import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { sendEmailCode, signInWithEmail } from '@/auth/auth-actions';
import { toFriendlyError } from '@/lib/errors';
import { emailSchema, firstError } from '@/lib/validation';
import { motion, spacing } from '@/theme/tokens';
import { getSendLog, recordSend } from './send-log';
import { secondsUntilResend } from '@/lib/otp-cooldown';
import { isReviewEmail } from './review-account';

/**
 * Sign in or sign up with an email code: the person types their email, we send a 6-digit code,
 * and the account is made on first use. No password. The one exception is the app stores' review
 * account (review-account.ts), which signs in with a password because reviewers can't read its inbox.
 */
export function EmailAuth() {
  const { t } = useTranslation('auth');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const review = isReviewEmail(email);

  async function submit() {
    setError(null);
    const invalid = firstError(emailSchema, email);
    setEmailError(invalid);
    if (invalid) return haptic.error();
    const clean = emailSchema.parse(email);
    setLoading(true);
    try {
      if (review) {
        await signInWithEmail(clean, password); // the router guard moves them on
        return;
      }
      // A code sent a moment ago is still good: go straight to entering it.
      if (secondsUntilResend(getSendLog(clean)) === 0) {
        await sendEmailCode(clean);
        recordSend(clean);
      }
      haptic.success();
      router.push({ pathname: '/(auth)/verify', params: { email: clean } });
    } catch (e) {
      haptic.error();
      setError(toFriendlyError(e).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen footer={<Button title={review ? t('email.submitSignin') : t('email.sendCode')} onPress={submit} loading={loading} testID="email-submit" />}>
      <Animated.View entering={FadeInDown.duration(motion.slow)} style={styles.intro}>
        <Text variant="title" accessibilityRole="header">
          {t('email.title')}
        </Text>
        <Text muted>{t('email.subtitle')}</Text>
      </Animated.View>
      <ErrorBanner message={error} />
      <View style={styles.fields}>
        <TextField
          label={t('email.emailLabel')}
          value={email}
          onChangeText={setEmail}
          error={emailError}
          placeholder={t('email.emailPlaceholder')}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          maxLength={254}
          onSubmitEditing={review ? undefined : submit}
          testID="email-input"
        />
        {review ? (
          <TextField
            label={t('email.passwordLabel')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
            maxLength={72}
            onSubmitEditing={submit}
            prefix={null}
            testID="review-password"
          />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: spacing.sm },
  fields: { gap: spacing.lg },
});

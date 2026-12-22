import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { sendLinkPhoneOtp, sendPhoneOtp, signOut } from '@/auth/auth-actions';
import { toFriendlyError } from '@/lib/errors';
import { DEFAULT_COUNTRY, toE164 } from '@/lib/validation';
import { motion, spacing } from '@/theme/tokens';
import { LegalLinks } from '@/features/legal/legal-links';
import { CountryPicker } from './country-picker';
import { secondsUntilResend } from '@/lib/otp-cooldown';
import { getSendLog, recordSend, sendLogsReady } from './send-log';

/**
 * mode "signin": phone is the login method.
 * mode "link": user signed in another way and must add a verified number.
 */
export function PhoneEntry({ mode, verifyPath }: { mode: 'signin' | 'link'; verifyPath: '/(auth)/verify' | '/(setup)/verify' }) {
  const { t } = useTranslation('auth');
  const [country, setCountry] = useState(DEFAULT_COUNTRY);
  const [number, setNumber] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setError(null);
    const parsed = toE164(country, number);
    if (!parsed.ok) {
      haptic.error();
      return setFieldError(parsed.error);
    }
    setFieldError(null);
    setLoading(true);
    try {
      // A code went to this number moments ago: go back to entering it instead of sending another
      // SMS. The code screen shows when a new one can be sent.
      await sendLogsReady();
      if (secondsUntilResend(getSendLog(parsed.value)) > 0) {
        router.push({ pathname: verifyPath, params: { phone: parsed.value } });
        return;
      }
      await (mode === 'signin' ? sendPhoneOtp : sendLinkPhoneOtp)(parsed.value);
      recordSend(parsed.value);
      router.push({ pathname: verifyPath, params: { phone: parsed.value } });
    } catch (e) {
      haptic.error();
      setError(toFriendlyError(e).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen footer={<Button title={t('phone.sendCode')} onPress={submit} loading={loading} disabled={number.length < 6} testID="send-code" />}>
      <Animated.View entering={FadeInDown.duration(motion.slow)} style={styles.intro}>
        <Text variant="title" accessibilityRole="header">{mode === 'signin' ? t('phone.titleSignin') : t('phone.titleLink')}</Text>
        <Text muted>
          {mode === 'signin' ? t('phone.subtitleSignin') : t('phone.subtitleLink')}
        </Text>
      </Animated.View>
      <ErrorBanner message={error} />
      <Animated.View entering={FadeInDown.delay(motion.fast).duration(motion.slow)}>
        <TextField
          label={t('phone.label')}
          value={number}
          onChangeText={(text) => {
            setNumber(text.replace(/[^\d\s-]/g, ''));
            if (fieldError) setFieldError(null);
          }}
          placeholder="98765 43210"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          maxLength={16}
          error={fieldError}
          prefix={<CountryPicker value={country} onChange={setCountry} />}
          onSubmitEditing={submit}
          returnKeyType="send"
        />
      </Animated.View>
      <Text variant="caption" muted>{t('phone.smsRates')}</Text>
      {mode === 'link' ? (
        // A required step, so no back button: signing out is the way to leave (or switch accounts).
        <Button title={t('phone.signOut')} variant="ghost" onPress={() => signOut().catch(() => {})} disabled={loading} testID="phone-sign-out" />
      ) : null}
      <LegalLinks center />
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: spacing.sm },
});

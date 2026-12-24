import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { OtpInput } from '@/components/ui/otp-input';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { sendLinkPhoneOtp, sendPhoneOtp, verifyLinkPhoneOtp, verifyPhoneOtp } from '@/auth/auth-actions';
import { useAuth } from '@/auth/auth-provider';
import { isTemporary, toFriendlyError } from '@/lib/errors';
import { formatPhoneForDisplay } from '@/lib/validation';
import { formatCountdown, secondsUntilResend } from '@/lib/otp-cooldown';
import { minTouch, motion, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { getSendLog, recordSend } from './send-log';

const MAX_WRONG_TRIES = 5;

export function OtpVerify({ mode, phone }: { mode: 'signin' | 'link'; phone: string }) {
  const { colors } = useTheme();
  const { refreshProfile } = useAuth();
  const { t } = useTranslation('auth');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [wrongTries, setWrongTries] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [wait, setWait] = useState(() => secondsUntilResend(getSendLog(phone)));

  useEffect(() => {
    const timer = setInterval(() => setWait(secondsUntilResend(getSendLog(phone))), 1000);
    return () => clearInterval(timer);
  }, [phone]);

  const locked = wrongTries >= MAX_WRONG_TRIES;

  // The code was right but the account didn't reload (bad network): the next tap only reloads,
  // because the code can't be used twice and this isn't a wrong try.
  const [verified, setVerified] = useState(false);

  async function reloadAfterVerify() {
    setLoading(true);
    setError(null);
    try {
      await refreshProfile(); // the router guard then moves the user on
    } catch (e) {
      haptic.error();
      setError(toFriendlyError(e).message);
    } finally {
      setLoading(false);
    }
  }

  async function verify(value = code) {
    if (verified) return reloadAfterVerify();
    if (value.length !== 6 || loading || locked) return;
    setLoading(true);
    setError(null);
    try {
      await (mode === 'signin' ? verifyPhoneOtp : verifyLinkPhoneOtp)(phone, value);
      haptic.success();
      setVerified(true);
    } catch (e) {
      haptic.error();
      setLoading(false);
      // The code was never checked: it stays, to be sent again, and isn't a wrong try.
      if (isTemporary(e)) return setError(toFriendlyError(e).message);
      setShakeKey((k) => k + 1);
      setCode('');
      const tries = wrongTries + 1;
      setWrongTries(tries);
      return setError(tries >= MAX_WRONG_TRIES ? t('otp.tooManyWrong') : toFriendlyError(e).message);
    }
    // Outside the try above: a failed reload is a network problem, not a wrong code.
    await reloadAfterVerify();
  }

  async function resend() {
    if (wait > 0 || resending) return;
    setError(null);
    setResending(true);
    try {
      await (mode === 'signin' ? sendPhoneOtp : sendLinkPhoneOtp)(phone);
      recordSend(phone);
      setWait(secondsUntilResend(getSendLog(phone)));
      setWrongTries(0);
      setCode('');
      haptic.success();
    } catch (e) {
      haptic.error();
      setError(toFriendlyError(e).message);
    } finally {
      setResending(false);
    }
  }

  return (
    <Screen footer={<Button title={t('otp.verify')} onPress={() => verify()} loading={loading} disabled={code.length !== 6 || locked} testID="verify" />}>
      <Animated.View entering={FadeInDown.duration(motion.slow)} style={styles.intro}>
        <Text variant="title" accessibilityRole="header">
          {t('otp.title')}
        </Text>
        <Text muted>
          <Trans t={t} i18nKey="otp.sentTo" values={{ phone: formatPhoneForDisplay(phone) }} components={{ bold: <Text variant="label" /> }} />
        </Text>
        <Pressable onPress={() => router.back()} accessibilityRole="link" hitSlop={LINK_SLOP} style={styles.link}>
          <Text variant="label" color={colors.primary}>
            {t('otp.changeNumber')}
          </Text>
        </Pressable>
      </Animated.View>
      <ErrorBanner message={error} />
      <OtpInput
        value={code}
        onChange={(v) => {
          setCode(v);
          if (v.length === 6) verify(v); // auto-submit when complete (SMS autofill)
        }}
        // Red only for a code that was wrong, until they type the next one.
        error={!!error && wrongTries > 0 && !code}
        shakeKey={shakeKey}
      />
      <View style={styles.resend}>
        {wait > 0 ? (
          <Text muted>{t('otp.resendIn', { time: formatCountdown(wait) })}</Text>
        ) : (
          <Pressable onPress={resend} disabled={resending} accessibilityRole="button" accessibilityState={{ disabled: resending, busy: resending }} hitSlop={LINK_SLOP} testID="otp-resend">
            <Text variant="label" color={resending ? colors.textMuted : colors.primary}>{t(resending ? 'otp.resending' : 'otp.resend')}</Text>
          </Pressable>
        )}
      </View>
    </Screen>
  );
}

// Text links are one line of `label` text (20pt); hitSlop brings them to 44pt.
const LINK_SLOP = (minTouch - 20) / 2;

const styles = StyleSheet.create({
  intro: { gap: spacing.sm },
  link: { alignSelf: 'flex-start' },
  resend: { alignItems: 'center' },
});

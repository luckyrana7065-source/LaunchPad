import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { OtpInput } from '@/components/ui/otp-input';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { sendLinkPhoneOtp, sendPhoneOtp, verifyLinkPhoneOtp, verifyPhoneOtp } from '@/auth/auth-actions';
import { useAuth } from '@/auth/auth-provider';
import { toFriendlyError } from '@/lib/errors';
import { formatCountdown, secondsUntilResend } from '@/lib/otp-cooldown';
import { useTheme } from '@/theme/use-theme';
import { getSendLog, recordSend } from './send-log';

const MAX_WRONG_TRIES = 5;

export function OtpVerify({ mode, phone }: { mode: 'signin' | 'link'; phone: string }) {
  const { colors } = useTheme();
  const { refreshProfile } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [wrongTries, setWrongTries] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [wait, setWait] = useState(() => secondsUntilResend(getSendLog(phone)));

  useEffect(() => {
    const t = setInterval(() => setWait(secondsUntilResend(getSendLog(phone))), 1000);
    return () => clearInterval(t);
  }, [phone]);

  const locked = wrongTries >= MAX_WRONG_TRIES;

  async function verify(value = code) {
    if (value.length !== 6 || loading || locked) return;
    setLoading(true);
    setError(null);
    try {
      await (mode === 'signin' ? verifyPhoneOtp : verifyLinkPhoneOtp)(phone, value);
      haptic.success();
      await refreshProfile(); // the router guard then moves the user on
    } catch (e) {
      haptic.error();
      setShakeKey((k) => k + 1);
      setCode('');
      const tries = wrongTries + 1;
      setWrongTries(tries);
      setError(tries >= MAX_WRONG_TRIES ? 'Too many wrong codes. Request a new code to try again.' : toFriendlyError(e).message);
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    if (wait > 0) return;
    setError(null);
    try {
      await (mode === 'signin' ? sendPhoneOtp : sendLinkPhoneOtp)(phone);
      recordSend(phone);
      setWait(secondsUntilResend(getSendLog(phone)));
      setWrongTries(0);
      setCode('');
    } catch (e) {
      setError(toFriendlyError(e).message);
    }
  }


  return (
    <Screen footer={<Button title="Verify" onPress={() => verify()} loading={loading} disabled={code.length !== 6 || locked} testID="verify" />}>
      <Animated.View entering={FadeInDown.duration(400)} style={{ gap: 8 }}>
        <Text variant="title">Enter the code</Text>
        <Text muted>
          We sent a 6-digit code to <Text variant="label">{phone}</Text>.{' '}
          <Text variant="label" color={colors.primary} onPress={() => router.back()} accessibilityRole="link">
            Change number
          </Text>
        </Text>
      </Animated.View>
      <ErrorBanner message={error} />
      <OtpInput
        value={code}
        onChange={(v) => {
          setCode(v);
          if (v.length === 6) verify(v); // auto-submit when complete (SMS autofill)
        }}
        error={!!error}
        shakeKey={shakeKey}
      />
      <View style={{ alignItems: 'center' }}>
        {wait > 0 ? (
          <Text muted>Resend code in {formatCountdown(wait)}</Text>
        ) : (
          <Pressable onPress={resend} accessibilityRole="button" hitSlop={12}>
            <Text variant="label" color={colors.primary}>Resend code</Text>
          </Pressable>
        )}
      </View>
    </Screen>
  );
}

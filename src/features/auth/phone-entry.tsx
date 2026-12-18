import { router } from 'expo-router';
import { useState } from 'react';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { sendLinkPhoneOtp, sendPhoneOtp } from '@/auth/auth-actions';
import { toFriendlyError } from '@/lib/errors';
import { DEFAULT_COUNTRY, toE164 } from '@/lib/validation';
import { CountryPicker } from './country-picker';
import { recordSend } from './send-log';

/**
 * mode "signin": phone is the login method.
 * mode "link": user signed in another way and must add a verified number.
 */
export function PhoneEntry({ mode, verifyPath }: { mode: 'signin' | 'link'; verifyPath: '/(auth)/verify' | '/(setup)/verify' }) {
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
    <Screen footer={<Button title="Send code" onPress={submit} loading={loading} disabled={number.length < 6} testID="send-code" />}>
      <Animated.View entering={FadeInDown.duration(400)} style={{ gap: 8 }}>
        <Text variant="title">{mode === 'signin' ? 'What’s your mobile number?' : 'Add your mobile number'}</Text>
        <Text muted>
          {mode === 'signin'
            ? 'We’ll text you a 6-digit code to sign in. No password needed.'
            : 'We use it to keep your account secure and send interview reminders. We’ll text you a code.'}
        </Text>
      </Animated.View>
      <ErrorBanner message={error} />
      <Animated.View entering={FadeInDown.delay(100).duration(400)}>
        <TextField
          label="Mobile number"
          value={number}
          onChangeText={(t) => {
            setNumber(t.replace(/[^\d\s-]/g, ''));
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
      <Text variant="caption" muted>Standard SMS rates may apply.</Text>
    </Screen>
  );
}

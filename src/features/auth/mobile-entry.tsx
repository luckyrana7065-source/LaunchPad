import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { useAuth } from '@/auth/auth-provider';
import { toFriendlyError } from '@/lib/errors';
import { toE164 } from '@/lib/validation';
import { LegalLinks } from '@/features/legal/legal-links';
import { spacing } from '@/theme/tokens';
import { CountryPicker } from './country-picker';
import { saveMyMobile, splitMobile } from './mobile';

/**
 * The mobile number, without an SMS code (none is sent until MSG91 is set up).
 * mode "ask": once after sign-in, with Skip. Either answer moves the person on.
 * mode "settings": add, change or remove it from Settings, then back.
 */
export function MobileEntry({ mode }: { mode: 'ask' | 'settings' }) {
  const { t } = useTranslation('auth');
  const { profile, refreshProfile } = useAuth();
  const saved = mode === 'settings' ? (profile?.mobile ?? null) : null;
  const [country, setCountry] = useState(() => splitMobile(saved).country);
  const [number, setNumber] = useState(() => splitMobile(saved).number);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'skip' | 'remove' | null>(null);

  async function send(action: 'save' | 'skip' | 'remove', mobile: string | null) {
    setError(null);
    setBusy(action);
    try {
      await saveMyMobile(mobile);
      await refreshProfile();
      // After sign-in the next screen opens by itself, once the profile says they were asked.
      if (mode === 'settings') router.back();
    } catch (e) {
      haptic.error();
      setError(toFriendlyError(e).message);
    } finally {
      setBusy(null);
    }
  }

  function save() {
    const parsed = toE164(country, number);
    if (!parsed.ok) {
      haptic.error();
      return setFieldError(parsed.error);
    }
    setFieldError(null);
    void send('save', parsed.value);
  }

  return (
    <Screen
      footer={
        <>
          <Button title={t('mobile.save')} onPress={save} loading={busy === 'save'} disabled={number.length < 6 || busy !== null} testID="mobile-save" />
          {mode === 'ask' ? (
            <Button title={t('mobile.skip')} variant="ghost" onPress={() => send('skip', null)} loading={busy === 'skip'} disabled={busy !== null} accessibilityHint={t('mobile.skipHint')} testID="mobile-skip" />
          ) : saved ? (
            <Button title={t('mobile.remove')} variant="ghost" onPress={() => send('remove', null)} loading={busy === 'remove'} disabled={busy !== null} testID="mobile-remove" />
          ) : null}
        </>
      }>
      <View style={styles.intro}>
        <Text variant="title" accessibilityRole="header">
          {mode === 'ask' ? t('mobile.titleAsk') : t('mobile.titleSettings')}
        </Text>
        <Text muted>{t('mobile.why')}</Text>
      </View>
      <ErrorBanner message={error} />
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
        onSubmitEditing={save}
        returnKeyType="done"
      />
      <Text variant="caption" muted>
        {mode === 'ask' ? t('mobile.laterInSettings') : t('mobile.noCode')}
      </Text>
      {mode === 'ask' ? <LegalLinks center /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: spacing.sm },
});

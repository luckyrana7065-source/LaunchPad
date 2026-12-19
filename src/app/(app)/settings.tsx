import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, StyleSheet, View } from 'react-native';
import { deleteAccount, signOut } from '@/auth/auth-actions';
import { useAuth } from '@/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { LanguageSwitch } from '@/components/ui/language-switch';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { toFriendlyError } from '@/lib/errors';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export default function Settings() {
  const { profile } = useAuth();
  const { colors } = useTheme();
  const { t } = useTranslation(['settings', 'common']);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function doDelete() {
    setDeleting(true);
    setError(null);
    try {
      await deleteAccount();
    } catch (e) {
      setError(toFriendlyError(e).message);
      setDeleting(false);
    }
  }

  function confirmDelete() {
    const msg = t('delete.body');
    if (Platform.OS === 'web') {
      if (window.confirm(msg)) doDelete();
      return;
    }
    Alert.alert(t('delete.title'), msg, [
      { text: t('common:actions.cancel'), style: 'cancel' },
      { text: t('delete.confirm'), style: 'destructive', onPress: doDelete },
    ]);
  }

  return (
    <Screen>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Row label={t('account.name')} value={profile?.full_name ?? '-'} />
        <Row label={t('account.mobile')} value={profile?.phone ? `${profile.phone} ${profile.phone_verified ? '✓' : ''}` : '-'} />
        <Row label={t('account.email')} value={profile?.email ? `${profile.email} ${profile.email_verified ? '✓' : ''}` : t('account.notAdded')} />
      </View>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text variant="label">{t('common:language.label')}</Text>
        <LanguageSwitch testID="language-switch" />
        <Text variant="caption" muted>
          {t('common:language.hint')}
        </Text>
      </View>
      <ErrorBanner message={error} />
      <Button title={t('signOut')} variant="secondary" onPress={signOut} />
      <Button title={t('delete.button')} variant="ghost" onPress={confirmDelete} loading={deleting} />
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text muted>{label}</Text>
      <Text variant="label">{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, padding: spacing.lg, gap: spacing.md },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
});

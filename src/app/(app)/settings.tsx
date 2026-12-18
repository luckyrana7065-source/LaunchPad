import { useState } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';
import { deleteAccount, signOut } from '@/auth/auth-actions';
import { useAuth } from '@/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { toFriendlyError } from '@/lib/errors';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export default function Settings() {
  const { profile } = useAuth();
  const { colors } = useTheme();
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
    const msg = 'This permanently deletes your account, résumés, interview history and all other data. This can’t be undone.';
    if (Platform.OS === 'web') {
      if (window.confirm(msg)) doDelete();
      return;
    }
    Alert.alert('Delete account?', msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: doDelete },
    ]);
  }

  return (
    <Screen>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Row label="Name" value={profile?.full_name ?? '-'} />
        <Row label="Mobile" value={profile?.phone ? `${profile.phone} ${profile.phone_verified ? '✓' : ''}` : '-'} />
        <Row label="Email" value={profile?.email ? `${profile.email} ${profile.email_verified ? '✓' : ''}` : 'Not added'} />
      </View>
      <ErrorBanner message={error} />
      <Button title="Sign out" variant="secondary" onPress={signOut} />
      <Button title="Delete my account" variant="ghost" onPress={confirmDelete} loading={deleting} />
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

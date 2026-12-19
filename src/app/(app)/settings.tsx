import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, StyleSheet, Switch, View } from 'react-native';
import { deleteAccount, signOut } from '@/auth/auth-actions';
import { useAuth } from '@/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { toFriendlyError } from '@/lib/errors';
import { updatePrivacyPrefs, usePrivacyPrefs } from '@/lib/privacy/preferences';
import { iconSize, minTouch, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Failure = { message: string; retry: (() => void) | null };

export default function Settings() {
  const { profile } = useAuth();
  const { t } = useTranslation(['settings', 'common']);
  const [error, setError] = useState<Failure | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  function fail(e: unknown, retry: () => void) {
    haptic.error();
    const friendly = toFriendlyError(e);
    setError({ message: friendly.message, retry: friendly.retryable ? retry : null });
  }

  async function doSignOut() {
    setSigningOut(true);
    setError(null);
    try {
      await signOut();
    } catch (e) {
      fail(e, doSignOut);
      setSigningOut(false);
    }
  }

  async function doDelete() {
    setDeleting(true);
    setError(null);
    try {
      await deleteAccount();
    } catch (e) {
      // Retrying asks again, so a delete is never repeated without a fresh confirmation.
      fail(e, confirmDelete);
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
      <Card padding="md">
        <Row label={t('account.name')} value={profile?.full_name ?? '-'} />
        <Row label={t('account.mobile')} value={profile?.phone ?? '-'} verified={!!profile?.phone && !!profile.phone_verified} />
        <Row
          label={t('account.email')}
          value={profile?.email ?? t('account.notAdded')}
          verified={!!profile?.email && !!profile.email_verified}
        />
      </Card>
      <PrivacyCard />
      <ErrorBanner message={error?.message ?? null} onRetry={error?.retry ?? undefined} />
      <Button title={t('signOut')} variant="secondary" onPress={doSignOut} loading={signingOut} disabled={deleting} />
      <Button title={t('delete.button')} variant="danger" onPress={confirmDelete} loading={deleting} disabled={signingOut} />
    </Screen>
  );
}

/** Crash reports and usage stats. Each switch is saved on the device and takes effect at once. */
function PrivacyCard() {
  const { t } = useTranslation('settings');
  const prefs = usePrivacyPrefs();
  return (
    <Card padding="md">
      <Text variant="heading" accessibilityRole="header">
        {t('privacy.title')}
      </Text>
      <Toggle
        label={t('privacy.crashReports.label')}
        body={t('privacy.crashReports.body')}
        value={prefs.crashReports}
        onChange={(v) => updatePrivacyPrefs({ crashReports: v })}
        testID="privacy-crash-reports"
      />
      <Toggle
        label={t('privacy.analytics.label')}
        body={t('privacy.analytics.body')}
        value={prefs.analytics}
        onChange={(v) => updatePrivacyPrefs({ analytics: v })}
        testID="privacy-analytics"
      />
    </Card>
  );
}

function Toggle(props: { label: string; body: string; value: boolean; onChange: (v: boolean) => void; testID: string }) {
  const { colors, dark } = useTheme();
  return (
    <View style={styles.toggle}>
      <View style={styles.toggleText}>
        <Text variant="label">{props.label}</Text>
        <Text variant="bodySmall" muted>
          {props.body}
        </Text>
      </View>
      <Switch
        value={props.value}
        onValueChange={(v) => {
          haptic.tap();
          props.onChange(v);
        }}
        trackColor={{ false: colors.borderStrong, true: colors.primary }}
        // A light thumb in both themes, so the off state stays visible on a dark track.
        thumbColor={dark ? colors.text : colors.surface}
        accessibilityLabel={props.label}
        accessibilityHint={props.body}
        testID={props.testID}
      />
    </View>
  );
}

/** One account detail. Read as one stop: "Mobile, +91 98765 43210, Verified". */
function Row({ label, value, verified }: { label: string; value: string; verified?: boolean }) {
  const { colors } = useTheme();
  const { t } = useTranslation('settings');
  return (
    <View style={styles.row} accessible>
      <Text muted>{label}</Text>
      <View style={styles.value}>
        <Text variant="label" style={styles.valueText}>
          {value}
        </Text>
        {verified ? (
          <Ionicons
            name="checkmark-circle"
            size={iconSize.sm}
            color={colors.success}
            accessible
            accessibilityRole="image"
            accessibilityLabel={t('account.verified')}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: minTouch },
  toggleText: { flex: 1, gap: spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  value: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  valueText: { flexShrink: 1, textAlign: 'right' },
});

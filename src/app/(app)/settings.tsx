import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { deleteAccount, signOut } from '@/auth/auth-actions';
import { useAuth } from '@/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { toFriendlyError } from '@/lib/errors';
import { formatPlanDate, loadMyPlan, type MyPlan } from '@/lib/my-plan';
import { formatPhoneForDisplay } from '@/lib/validation';
import { downloadMyData } from '@/features/legal/api';
import { LegalLinks } from '@/features/legal/legal-links';
import { PrivacyChoices } from '@/features/legal/privacy-choices';
import { ConfirmSheet } from '@/features/resume/components/confirm-sheet';
import { iconSize, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Failure = { message: string; retry: (() => void) | null };

export default function Settings() {
  const { profile } = useAuth();
  const { t } = useTranslation(['settings', 'common']);
  const [error, setError] = useState<Failure | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [plan, setPlan] = useState<MyPlan | null>(null);
  // Read again each time Settings opens: Pro bought on the website shows without restarting.
  useFocusEffect(
    useCallback(() => {
      loadMyPlan().then(setPlan, () => {});
    }, []),
  );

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
    setConfirming(false);
    setDeleting(true);
    setError(null);
    try {
      await deleteAccount();
    } catch (e) {
      // Retrying asks again, so a delete is never repeated without a fresh confirmation.
      fail(e, () => setConfirming(true));
      setDeleting(false);
    }
  }

  return (
    <Screen>
      <Card padding="md">
        <Row label={t('account.name')} value={profile?.full_name ?? '-'} />
        {/* A verified number (SMS sign-in, later) is shown as it is; otherwise the one typed in, with no code to check it. */}
        {profile?.phone && profile.phone_verified ? (
          <Row label={t('account.mobile')} value={formatPhoneForDisplay(profile.phone)} verified />
        ) : (
          <>
            <Row label={t('account.mobile')} value={profile?.mobile ? formatPhoneForDisplay(profile.mobile) : t('account.notAdded')} />
            <Button
              title={profile?.mobile ? t('account.mobileChange') : t('account.mobileAdd')}
              variant="secondary"
              onPress={() => router.push('/(app)/mobile')}
              disabled={deleting || signingOut}
              testID="settings-mobile"
            />
          </>
        )}
        <Row
          label={t('account.email')}
          value={profile?.email ?? t('account.notAdded')}
          verified={!!profile?.email && !!profile.email_verified}
        />
        {plan ? <Row label={t('account.plan')} value={plan.pro && plan.proUntil ? t('account.planPro', { date: formatPlanDate(plan.proUntil) }) : plan.pro ? 'Pro' : t('account.planFree')} /> : null}
      </Card>
      <CareerCard />
      <PrivacyCard />
      <ErrorBanner message={error?.message ?? null} onRetry={error?.retry ?? undefined} />
      <Button title={t('signOut')} variant="secondary" onPress={doSignOut} loading={signingOut} disabled={deleting} />
      <Button title={t('delete.button')} variant="danger" onPress={() => setConfirming(true)} loading={deleting} disabled={signingOut} />
      <ConfirmSheet
        visible={confirming}
        title={t('delete.title')}
        message={t('delete.body')}
        confirmLabel={t('delete.confirm')}
        destructive
        onConfirm={doDelete}
        onCancel={() => setConfirming(false)}
      />
    </Screen>
  );
}

/** Career paths and the quiz behind them, both reachable after onboarding. */
function CareerCard() {
  const { t } = useTranslation('settings');
  return (
    <Card padding="md">
      <Text variant="heading" accessibilityRole="header">
        {t('career.title')}
      </Text>
      <Text variant="bodySmall" muted>
        {t('career.body')}
      </Text>
      <Button title={t('career.paths')} variant="secondary" onPress={() => router.dismissTo('/(app)/(tabs)/career')} testID="settings-career-paths" />
      <Button title={t('career.retake')} variant="secondary" onPress={() => router.push('/(app)/career/quiz')} testID="settings-retake-quiz" />
    </Card>
  );
}

/** Crash reports and usage stats, "Download my data", and the privacy notice and terms. */
function PrivacyCard() {
  const { t } = useTranslation('settings');
  return (
    <Card padding="md">
      <Text variant="heading" accessibilityRole="header">
        {t('privacy.title')}
      </Text>
      <PrivacyChoices />
      <DownloadMyData />
      <LegalLinks />
    </Card>
  );
}

/** Saves everything LaunchPad stores about the person as a JSON file. */
function DownloadMyData() {
  const { t } = useTranslation('legal');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  async function run() {
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      await downloadMyData();
      haptic.success();
      setDone(true);
    } catch (e) {
      haptic.error();
      setError(toFriendlyError(e).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={styles.download}>
      <Button title={t('export.button')} variant="secondary" onPress={run} loading={busy} accessibilityHint={t('export.hint')} testID="download-my-data" />
      <ErrorBanner message={error} onRetry={run} />
      {done ? (
        <Text variant="bodySmall" accessibilityLiveRegion="polite">
          {t('export.done')}
        </Text>
      ) : null}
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
  download: { gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  value: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  valueText: { flexShrink: 1, textAlign: 'right' },
});

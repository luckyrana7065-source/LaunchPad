import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { signOut } from '@/auth/auth-actions';
import { useAuth } from '@/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { toFriendlyError } from '@/lib/errors';
import { updatePrivacyPrefs } from '@/lib/privacy/preferences';
import { iconSize, minTouch, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { acceptPolicies } from './api';
import { LegalLinks } from './legal-links';
import { PrivacyChoices } from './privacy-choices';

/**
 * Shown once after sign-in, and again whenever the privacy notice or terms change.
 * The person confirms they're 18+ and agrees; the agreement is recorded on the server.
 */
export function ConsentScreen() {
  const { t } = useTranslation('legal');
  const { colors } = useTheme();
  const { refreshProfile } = useAuth();
  const [adult, setAdult] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ message: string; retryable: boolean } | null>(null);
  const points = t('consent.points', { returnObjects: true }) as unknown as readonly string[];

  async function agree() {
    if (!adult) {
      haptic.error();
      setError({ message: t('consent.needAdult'), retryable: false });
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await acceptPolicies();
      // Saving the switches marks them as the person's own choice, not just the defaults.
      await updatePrivacyPrefs({});
      haptic.success();
      await refreshProfile();
    } catch (e) {
      haptic.error();
      const friendly = toFriendlyError(e);
      setError({ message: friendly.message, retryable: friendly.retryable });
      setSaving(false);
    }
  }

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          <ErrorBanner message={error?.message ?? null} onRetry={error?.retryable ? agree : undefined} />
          <Button title={t('consent.agree')} onPress={agree} loading={saving} testID="consent-agree" />
          <Button title={t('consent.signOut')} variant="ghost" onPress={() => signOut().catch(() => {})} disabled={saving} />
        </View>
      }
    >
      <View style={styles.page}>
        <Text variant="title" accessibilityRole="header">
          {t('consent.title')}
        </Text>
        <Text muted>{t('consent.intro')}</Text>
        <View style={styles.points}>
          {points.map((p) => (
            <View key={p} style={styles.point}>
              <Ionicons name="checkmark-circle" size={iconSize.md} color={colors.success} accessibilityElementsHidden importantForAccessibility="no" />
              <Text style={styles.pointText}>{p}</Text>
            </View>
          ))}
        </View>
        <View>
          <Text variant="bodySmall" muted>
            {t('consent.readMore')}
          </Text>
          <LegalLinks />
        </View>
        <Card padding="md">
          <Text variant="heading" accessibilityRole="header">
            {t('consent.choicesTitle')}
          </Text>
          <PrivacyChoices />
          <Text variant="caption" muted>
            {t('consent.choicesHint')}
          </Text>
        </Card>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: adult }}
          accessibilityLabel={t('consent.adult')}
          onPress={() => {
            haptic.tap();
            setAdult((v) => !v);
            setError(null);
          }}
          style={[styles.check, { borderColor: adult ? colors.primary : colors.border, backgroundColor: colors.surface }]}
          testID="consent-adult"
        >
          <View
            style={[styles.box, { borderColor: adult ? colors.primary : colors.borderStrong, backgroundColor: adult ? colors.primary : colors.surface }]}
          >
            {adult ? <Ionicons name="checkmark" size={iconSize.sm} color={colors.primaryText} /> : null}
          </View>
          <Text style={styles.pointText}>{t('consent.adult')}</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: spacing.lg },
  points: { gap: spacing.md },
  point: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  pointText: { flex: 1 },
  footer: { gap: spacing.sm },
  check: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: minTouch,
    padding: spacing.lg,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  box: { width: spacing.xl, height: spacing.xl, borderRadius: radius.sm, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});

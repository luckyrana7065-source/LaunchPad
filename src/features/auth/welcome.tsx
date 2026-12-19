import { AntDesign, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/button';
import { LegalLinks } from '@/features/legal/legal-links';
import { Divider } from '@/components/ui/divider';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Logo } from '@/components/ui/logo';
import { Text } from '@/components/ui/text';
import { signInWithApple, signInWithGoogle } from '@/auth/auth-actions';
import { toFriendlyError } from '@/lib/errors';
import { withoutEmoji } from '@/lib/without-emoji';
import { iconSize, maxContentWidth, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const PILLS = ['welcome.pills.careerPath', 'welcome.pills.resumes', 'welcome.pills.interviews', 'welcome.pills.sprints'] as const;

type Provider = 'google' | 'apple';

export function Welcome() {
  const { colors } = useTheme();
  const { t } = useTranslation('auth');
  const [busy, setBusy] = useState<Provider | null>(null);
  const [error, setError] = useState<{ message: string; retry: Provider | null } | null>(null);

  async function social(provider: Provider) {
    setError(null);
    setBusy(provider);
    try {
      await (provider === 'google' ? signInWithGoogle() : signInWithApple());
    } catch (e) {
      haptic.error();
      const friendly = toFriendlyError(e);
      setError({ message: friendly.message, retry: friendly.retryable ? provider : null });
    } finally {
      setBusy(null);
    }
  }

  const retry = error?.retry;
  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.scroll} bounces={false}>
      <LinearGradient colors={colors.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <SafeAreaView edges={['top']} style={styles.heroInner}>
          <Animated.View entering={FadeInDown.duration(motion.slow)}>
            <Logo size={76} />
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(motion.stagger * 3).duration(motion.slow)} style={styles.heroText}>
            <Text variant="display" color={colors.onHero} center accessibilityRole="header">
              {t('welcome.headline')}
            </Text>
            <Text color={colors.onHeroMuted} center>
              {t('welcome.subtitle')}
            </Text>
          </Animated.View>
          <View style={styles.pills}>
            {PILLS.map((p, i) => (
              <Animated.View
                key={p}
                entering={FadeInUp.delay(motion.slow + i * motion.stagger * 2).duration(motion.slow)}
                style={[styles.pill, { backgroundColor: colors.heroGlass, borderColor: colors.heroGlassBorder }]}
                accessible
                accessibilityLabel={withoutEmoji(t(p))}
              >
                <Text variant="label" color={colors.onHero}>
                  {t(p)}
                </Text>
              </Animated.View>
            ))}
          </View>
        </SafeAreaView>
      </LinearGradient>

      <SafeAreaView edges={['bottom']} style={styles.actionsWrap}>
        <Animated.View entering={FadeInUp.delay(motion.slow).duration(motion.slow)} style={styles.actions}>
          <ErrorBanner message={error?.message ?? null} onRetry={retry ? () => social(retry) : undefined} />
          <Button
            title={t('welcome.continuePhone')}
            onPress={() => router.push('/(auth)/phone')}
            icon={<Ionicons name="phone-portrait-outline" size={iconSize.md} color={colors.primaryText} />}
            testID="continue-phone"
          />
          <Button
            title={t('welcome.continueGoogle')}
            variant="secondary"
            onPress={() => social('google')}
            loading={busy === 'google'}
            disabled={busy !== null}
            icon={<AntDesign name="google" size={iconSize.md} color={colors.text} />}
          />
          {Platform.OS !== 'android' ? (
            <Button
              title={t('welcome.continueApple')}
              variant="secondary"
              onPress={() => social('apple')}
              loading={busy === 'apple'}
              disabled={busy !== null}
              icon={<AntDesign name="apple" size={iconSize.md} color={colors.text} />}
            />
          ) : null}
          <Divider label={t('welcome.or')} />
          <Button title={t('welcome.continueEmail')} variant="ghost" onPress={() => router.push('/(auth)/email')} />
          <Text variant="caption" muted center>
            {t('welcome.legal')}
          </Text>
          <LegalLinks center />
        </Animated.View>
      </SafeAreaView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1 },
  hero: { borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl },
  heroInner: {
    alignItems: 'center',
    gap: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xxl,
    width: '100%',
    maxWidth: maxContentWidth,
    alignSelf: 'center',
  },
  heroText: { gap: spacing.sm },
  pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  pill: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill, borderWidth: 1 },
  actionsWrap: { flexGrow: 1, justifyContent: 'flex-end' },
  actions: { gap: spacing.md, padding: spacing.xl, width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' },
});

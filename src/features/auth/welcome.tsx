import { AntDesign, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/button';
import { Divider } from '@/components/ui/divider';
import { ErrorBanner } from '@/components/ui/error-banner';
import { LanguageSwitch } from '@/components/ui/language-switch';
import { Logo } from '@/components/ui/logo';
import { Text } from '@/components/ui/text';
import { signInWithApple, signInWithGoogle } from '@/auth/auth-actions';
import { toFriendlyError } from '@/lib/errors';
import { maxContentWidth, palette, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const PILLS = ['welcome.pills.careerPath', 'welcome.pills.resumes', 'welcome.pills.interviews', 'welcome.pills.sprints'] as const;

export function Welcome() {
  const { colors } = useTheme();
  const { t } = useTranslation('auth');
  const [busy, setBusy] = useState<'google' | 'apple' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function social(provider: 'google' | 'apple') {
    setError(null);
    setBusy(provider);
    try {
      await (provider === 'google' ? signInWithGoogle() : signInWithApple());
    } catch (e) {
      setError(toFriendlyError(e).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.scroll} bounces={false}>
      <LinearGradient colors={colors.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <SafeAreaView edges={['top']} style={styles.heroInner}>
          <Animated.View entering={FadeInDown.duration(600)}>
            <Logo size={76} />
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(120).duration(600)} style={{ gap: spacing.sm }}>
            <Text variant="display" color={palette.white} center style={styles.headline}>
              {t('welcome.headline')}
            </Text>
            <Text color="rgba(255,255,255,0.85)" center>
              {t('welcome.subtitle')}
            </Text>
          </Animated.View>
          <View style={styles.pills}>
            {PILLS.map((p, i) => (
              <Animated.View key={p} entering={FadeInUp.delay(300 + i * 90).springify().damping(14)} style={styles.pill}>
                <Text variant="caption" color={palette.white} style={{ fontWeight: '600' }}>{t(p)}</Text>
              </Animated.View>
            ))}
          </View>
        </SafeAreaView>
      </LinearGradient>

      <SafeAreaView edges={['bottom']} style={styles.actionsWrap}>
        <Animated.View entering={FadeInUp.delay(250).duration(500)} style={styles.actions}>
          <ErrorBanner message={error} />
          <Button
            title={t('welcome.continuePhone')}
            onPress={() => router.push('/(auth)/phone')}
            icon={<Ionicons name="phone-portrait-outline" size={18} color={colors.primaryText} />}
            testID="continue-phone"
          />
          <Button
            title={t('welcome.continueGoogle')}
            variant="secondary"
            onPress={() => social('google')}
            loading={busy === 'google'}
            disabled={busy !== null}
            icon={<AntDesign name="google" size={18} color="#EA4335" />}
          />
          {Platform.OS !== 'android' ? (
            <Button
              title={t('welcome.continueApple')}
              variant="secondary"
              onPress={() => social('apple')}
              loading={busy === 'apple'}
              disabled={busy !== null}
              icon={<AntDesign name="apple" size={18} color={colors.text} />}
            />
          ) : null}
          <Divider label={t('welcome.or')} />
          <Button title={t('welcome.continueEmail')} variant="ghost" onPress={() => router.push('/(auth)/email')} />
          <View style={styles.language}>
            <LanguageSwitch testID="welcome-language-switch" />
          </View>
          <Text variant="caption" muted center>
            {t('welcome.legal')}
          </Text>
        </Animated.View>
      </SafeAreaView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1 },
  headline: { fontSize: 32, lineHeight: 38 },
  hero: { borderBottomLeftRadius: radius.xl + 8, borderBottomRightRadius: radius.xl + 8 },
  heroInner: { alignItems: 'center', gap: spacing.xl, paddingHorizontal: spacing.xl, paddingTop: spacing.xxl, paddingBottom: spacing.xxl, width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  pill: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  actionsWrap: { flexGrow: 1, justifyContent: 'flex-end' },
  language: { width: '100%', maxWidth: 280, alignSelf: 'center' },
  actions: { gap: spacing.md, padding: spacing.xl, width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' },
});

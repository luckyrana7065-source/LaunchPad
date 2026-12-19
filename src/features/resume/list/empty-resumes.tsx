import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { palette, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const PERKS = ['empty.perks.ats', 'empty.perks.ai', 'empty.perks.pdf'] as const;

export function EmptyResumes({ onCreate }: { onCreate: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  return (
    <View style={styles.wrap}>
      <Animated.View entering={ZoomIn.springify().damping(14)}>
        <LinearGradient colors={[palette.indigo600, palette.indigo400, palette.orange400]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.art}>
          <Text style={styles.artEmoji}>{'📄'}</Text>
        </LinearGradient>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(120).duration(400)} style={styles.text}>
        <Text variant="title" center>
          {t('empty.title')}
        </Text>
        <Text muted center>
          {t('empty.body')}
        </Text>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(220).duration(400)} style={[styles.perks, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {PERKS.map((p) => (
          <Text key={p}>{t(p)}</Text>
        ))}
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(320).duration(400)} style={styles.cta}>
        <Button title={t('empty.cta')} onPress={onCreate} testID="resume-empty-cta" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.xl, paddingVertical: spacing.xl },
  art: { width: 112, height: 112, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  artEmoji: { fontSize: 52, lineHeight: 62 },
  text: { gap: spacing.sm },
  perks: { alignSelf: 'stretch', gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1 },
  cta: { alignSelf: 'stretch' },
});

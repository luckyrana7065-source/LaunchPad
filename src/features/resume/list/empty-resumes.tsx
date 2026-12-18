import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { palette, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const PERKS = ['✅ Passes ATS résumé scanners', '✨ AI turns rough notes into strong bullets', '📄 Export a clean PDF in one tap'];

export function EmptyResumes({ onCreate }: { onCreate: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      <Animated.View entering={ZoomIn.springify().damping(14)}>
        <LinearGradient colors={[palette.indigo600, palette.indigo400, palette.orange400]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.art}>
          <Text style={styles.artEmoji}>📄</Text>
        </LinearGradient>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(120).duration(400)} style={styles.text}>
        <Text variant="title" center>
          Let’s build your first résumé
        </Text>
        <Text muted center>
          No résumé yet? No problem. Start from your profile, upload an old one, or just type a few rough notes.
        </Text>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(220).duration(400)} style={[styles.perks, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {PERKS.map((p) => (
          <Text key={p}>{p}</Text>
        ))}
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(320).duration(400)} style={styles.cta}>
        <Button title="Create my résumé" onPress={onCreate} testID="resume-empty-cta" />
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

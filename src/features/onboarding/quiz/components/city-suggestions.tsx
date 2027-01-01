import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { citySuggestions, type City } from '../cities';

/**
 * Cities that match what is typed in the city box, right under it, so a few letters are enough.
 * Nothing shows for an empty box, a city's name in full, or a place we don't list. One line a row at
 * the smallest touch height, so all five stay above the keyboard on a phone (about 230 pt under the box).
 */
export function CitySuggestions({ typed, onPick }: { typed: string; onPick: (city: City) => void }) {
  const { t } = useTranslation('onboarding');
  const { colors } = useTheme();
  const found = citySuggestions(typed);
  if (found.length === 0) return null;
  return (
    <Animated.View
      entering={FadeIn.duration(motion.fast)}
      accessibilityLabel={t('location.suggestionsA11y')}
      style={[styles.list, { borderColor: colors.border, backgroundColor: colors.surface }]}
      testID="city-suggestions"
    >
      {found.map(({ city, via }, i) => {
        const detail = [city.region, via ? t('location.also', { name: via }) : null].filter(Boolean).join(' · ');
        return (
          <Pressable
            key={city.name}
            onPress={() => {
              haptic.tap();
              onPick(city);
            }}
            accessibilityRole="button"
            accessibilityLabel={[city.name, detail].filter(Boolean).join(', ')}
            style={({ pressed }) => [
              styles.row,
              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
              pressed && { backgroundColor: colors.surfaceAlt },
            ]}
            testID={`city-${city.name}`}
          >
            <Ionicons name="location-outline" size={18} color={colors.textMuted} />
            <Text numberOfLines={1} style={styles.name}>
              {city.name}
            </Text>
            {detail ? (
              <Text variant="caption" muted numberOfLines={1} style={styles.detail}>
                {detail}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: minTouch, paddingHorizontal: spacing.lg },
  name: { flexShrink: 0, maxWidth: '60%' },
  detail: { flex: 1 },
});

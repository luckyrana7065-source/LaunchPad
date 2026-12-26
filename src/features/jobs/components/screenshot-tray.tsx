import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { easeOut } from '@/components/ui/calm-motion';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type TrayImage = { id: string; uri: string };

type Props = {
  images: TrayImage[];
  max: number;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onMove: (id: string, delta: -1 | 1) => void;
};

/** Small round control over a screenshot; hitSlop makes its touch area 44pt. */
function IconButton({ icon, label, onPress, disabled }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={(minTouch - CONTROL) / 2}
      style={({ pressed }) => [styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border, opacity: disabled ? 0.3 : pressed ? 0.7 : 1 }]}
    >
      <Ionicons name={icon} size={iconSize.sm} color={colors.text} />
    </Pressable>
  );
}

/** Picked screenshots in reading order, with remove and move left/right controls. */
export function ScreenshotTray({ images, max, onAdd, onRemove, onMove }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  return (
    <View style={styles.row}>
      {images.map((img, i) => (
        <Animated.View
          key={img.id}
          entering={FadeIn.duration(motion.slow).easing(easeOut)}
          exiting={FadeOut.duration(motion.fast)}
          layout={LinearTransition.duration(motion.slow).easing(easeOut)}
          style={[styles.thumb, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}
          accessible={false}
        >
          <Image source={{ uri: img.uri }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel={t('tray.shotA11y', { index: i + 1, total: images.length })} />
          <View style={[styles.badge, { backgroundColor: colors.primary }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Text variant="label" color={colors.primaryText}>
              {i + 1}
            </Text>
          </View>
          <View style={styles.remove}>
            <IconButton icon="close" label={t('tray.removeA11y', { index: i + 1 })} onPress={() => onRemove(img.id)} />
          </View>
          {images.length > 1 ? (
            <View style={styles.moves}>
              <IconButton icon="chevron-back" label={t('tray.earlierA11y', { index: i + 1 })} onPress={() => onMove(img.id, -1)} disabled={i === 0} />
              <IconButton icon="chevron-forward" label={t('tray.laterA11y', { index: i + 1 })} onPress={() => onMove(img.id, 1)} disabled={i === images.length - 1} />
            </View>
          ) : null}
        </Animated.View>
      ))}
      {images.length < max ? (
        <Animated.View layout={LinearTransition.duration(motion.slow).easing(easeOut)}>
          <Pressable
            onPress={onAdd}
            accessibilityRole="button"
            accessibilityLabel={t('tray.addA11y')}
            style={({ pressed }) => [styles.thumb, styles.add, { borderColor: colors.primary, backgroundColor: colors.primarySoft, opacity: pressed ? 0.8 : 1 }]}
          >
            <Ionicons name="add" size={iconSize.lg} color={colors.primary} />
            <Text variant="label" color={colors.primary}>
              {t('tray.add')}
            </Text>
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Size of the round controls on a thumbnail. */
const CONTROL = 28;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md, justifyContent: 'center' },
  thumb: { width: 96, height: 160, borderRadius: radius.md, borderWidth: 1, overflow: 'hidden' },
  add: { borderStyle: 'dashed', borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  badge: { position: 'absolute', top: spacing.xs, left: spacing.xs, minWidth: spacing.xl, minHeight: spacing.xl, paddingHorizontal: spacing.xs, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  remove: { position: 'absolute', top: spacing.xs, right: spacing.xs },
  moves: { position: 'absolute', bottom: spacing.xs, left: spacing.xs, right: spacing.xs, flexDirection: 'row', justifyContent: 'space-between' },
  iconBtn: { width: CONTROL, height: CONTROL, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});

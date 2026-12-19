import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition, ZoomIn, ZoomOut } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type TrayImage = { id: string; uri: string };

type Props = {
  images: TrayImage[];
  max: number;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onMove: (id: string, delta: -1 | 1) => void;
};

function IconButton({ icon, label, onPress, disabled }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; disabled?: boolean }) {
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
      hitSlop={6}
      style={({ pressed }) => [styles.iconBtn, { opacity: disabled ? 0.3 : pressed ? 0.7 : 1 }]}
    >
      <Ionicons name={icon} size={16} color="#fff" />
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
          entering={ZoomIn.springify().damping(16)}
          exiting={ZoomOut.duration(160)}
          layout={LinearTransition.springify().damping(18)}
          style={[styles.thumb, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}
          accessible={false}
        >
          <Image source={{ uri: img.uri }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel={t('tray.shotA11y', { index: i + 1, total: images.length })} />
          <View style={[styles.badge, { backgroundColor: colors.primary }]}>
            <Text variant="caption" color={colors.primaryText} style={styles.badgeText}>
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
        <Animated.View layout={LinearTransition.springify().damping(18)}>
          <Pressable
            onPress={onAdd}
            accessibilityRole="button"
            accessibilityLabel={t('tray.addA11y')}
            style={({ pressed }) => [styles.thumb, styles.add, { borderColor: colors.primary, backgroundColor: colors.primarySoft, opacity: pressed ? 0.8 : 1 }]}
          >
            <Ionicons name="add" size={28} color={colors.primary} />
            <Text variant="caption" color={colors.primary} style={styles.badgeText}>
              {t('tray.add')}
            </Text>
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md, justifyContent: 'center' },
  thumb: { width: 96, height: 160, borderRadius: radius.md, borderWidth: 1, overflow: 'hidden' },
  add: { borderStyle: 'dashed', borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: 2 },
  badge: { position: 'absolute', top: 6, left: 6, minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontWeight: '700' },
  remove: { position: 'absolute', top: 4, right: 4 },
  moves: { position: 'absolute', bottom: 4, left: 4, right: 4, flexDirection: 'row', justifyContent: 'space-between' },
  iconBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(15,23,42,0.72)', alignItems: 'center', justifyContent: 'center' },
});

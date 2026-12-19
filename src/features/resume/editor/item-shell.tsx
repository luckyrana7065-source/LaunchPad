import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = {
  label: string;
  index: number;
  count: number;
  onMove: (to: number) => void;
  onRemove: () => void;
  children: ReactNode;
};

function IconBtn({ icon, label, onPress, disabled, danger }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; disabled?: boolean; danger?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.iconBtn, { backgroundColor: pressed ? colors.surfaceAlt : 'transparent', opacity: disabled ? 0.3 : 1 }]}
    >
      <Ionicons name={icon} size={18} color={danger ? colors.danger : colors.textMuted} />
    </Pressable>
  );
}

export { IconBtn };

/** A card around one entry (a job, a project…) with reorder and remove controls. */
export function ItemShell({ label, index, count, onMove, onRemove, children }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  return (
    <Animated.View
      entering={FadeInDown.duration(260)}
      exiting={FadeOut.duration(160)}
      layout={LinearTransition.springify().damping(18)}
      style={[styles.item, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}
    >
      <View style={styles.head}>
        <Text variant="caption" muted style={styles.label} numberOfLines={1}>
          {label}
        </Text>
        <IconBtn icon="arrow-up" label={t('editor.item.moveUp', { label })} disabled={index === 0} onPress={() => onMove(index - 1)} />
        <IconBtn icon="arrow-down" label={t('editor.item.moveDown', { label })} disabled={index === count - 1} onPress={() => onMove(index + 1)} />
        <IconBtn icon="trash-outline" label={t('editor.item.remove', { label })} danger onPress={onRemove} />
      </View>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  item: { borderRadius: radius.md, borderWidth: 1, padding: spacing.md, gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  label: { flex: 1, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  iconBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});

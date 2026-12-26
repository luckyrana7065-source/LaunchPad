import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { easeOut } from '@/components/ui/calm-motion';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { DragHandle, SortableRow } from './drag/sortable';

type Props = {
  label: string;
  index: number;
  onRemove: () => void;
  children: ReactNode;
};

/** Visual size of the small icon buttons; hitSlop makes the touch target 44pt. */
const ICON_BTN = 36;

function IconBtn({ icon, label, onPress, disabled, danger }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; disabled?: boolean; danger?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      disabled={disabled}
      hitSlop={(minTouch - ICON_BTN) / 2}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.iconBtn, { backgroundColor: pressed ? colors.surfaceAlt : 'transparent', opacity: disabled ? 0.3 : 1 }]}
    >
      <Ionicons name={icon} size={iconSize.md} color={danger ? colors.danger : colors.textMuted} />
    </Pressable>
  );
}

export { IconBtn };

const ITEM_LAYOUT = LinearTransition.duration(motion.slow).easing(easeOut);

/** A card around one entry (a job, a project…), with a drag handle and a remove button. Must be inside a SortableList. */
export function ItemShell({ label, index, onRemove, children }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  return (
    <SortableRow
      index={index}
      entering={FadeInDown.duration(motion.slow)}
      exiting={FadeOut.duration(motion.fast)}
      layout={ITEM_LAYOUT}
      liftColor={colors.surfaceAlt}
      style={[styles.item, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}
    >
      <View style={styles.head}>
        <DragHandle label={label} />
        <Text variant="overline" muted style={styles.label} numberOfLines={2}>
          {label}
        </Text>
        <IconBtn icon="trash-outline" label={t('editor.item.remove', { label })} danger onPress={onRemove} />
      </View>
      {children}
    </SortableRow>
  );
}

const styles = StyleSheet.create({
  item: { borderRadius: radius.md, borderWidth: 1, padding: spacing.md, gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  label: { flex: 1 },
  iconBtn: { width: ICON_BTN, height: ICON_BTN, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});

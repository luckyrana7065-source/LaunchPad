import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';
import { iconSize, motion, radius, spacing, type ColorTokens } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { Art } from './art';
import type { ArtName } from './art-images';
import { haptic } from './haptics';
import { Text } from './text';
import { TILE_GAP, tileRows, useColumns } from './tile-grid';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const BADGE = 24;

/** The soft colour behind a picture. Neighbours differ, so a grid reads as separate choices. */
export function tint(colors: ColorTokens, index: number): string {
  return [colors.primarySoft, colors.accentSoft, colors.successSoft, colors.warningSoft][index % 4];
}

type TileProps = {
  art: ArtName;
  label: string;
  /** Under the label. */
  note?: string;
  selected: boolean;
  onPress: () => void;
  /** radio = pick one, checkbox = pick many, button = opens something. */
  role?: 'radio' | 'checkbox' | 'button';
  /** Shown in place of the tick: a rank or a count. */
  badge?: string;
  /** Read instead of the label and note. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  disabled?: boolean;
  testID?: string;
};

/** A choice with a picture: springs when pressed, and the picture hops when chosen. */
function Tile({ art, label, note, selected, onPress, role = 'radio', badge, accessibilityLabel, accessibilityHint, disabled, testID, index, wide, small }: TileProps & { index: number; wide: boolean; small: boolean }) {
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  const borderColor = selected ? colors.primary : colors.border;
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }], borderColor: withTiming(borderColor, { duration: motion.fast }) }), [borderColor]);

  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? (note ? `${label}. ${note}` : label)}
      accessibilityHint={accessibilityHint}
      accessibilityState={role === 'button' ? { disabled: !!disabled } : { checked: selected, disabled: !!disabled }}
      // The web build reads this, not accessibilityState.
      aria-checked={role === 'button' ? undefined : selected}
      disabled={disabled}
      onPressIn={() => scale.set(withSpring(0.96, motion.pressSpring))}
      onPressOut={() => scale.set(withSpring(1, motion.pressSpring))}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={[styles.tile, wide && styles.wide, { backgroundColor: selected ? colors.primarySoft : colors.surface, opacity: disabled ? 0.5 : 1 }, animated]}
    >
      <View style={[styles.panel, wide && styles.widePanel, { backgroundColor: selected ? colors.surface : tint(colors, index) }]}>
        <Art name={art} size={small ? 60 : 84} hop={selected} />
      </View>
      <View style={[styles.words, wide && styles.wideWords]}>
        <Text variant={small ? 'label' : 'button'} center={!wide}>
          {label}
        </Text>
        {note ? (
          // Selected tiles sit on primarySoft, where textMuted isn't AA.
          <Text variant="caption" muted={!selected} center={!wide}>
            {note}
          </Text>
        ) : null}
      </View>
      {selected ? (
        <Animated.View entering={ZoomIn.springify().damping(motion.pressSpring.damping)} style={[styles.badge, { backgroundColor: colors.primary, borderColor: colors.surface }]}>
          {badge ? (
            <Text variant="caption" color={colors.primaryText} maxFontSizeMultiplier={1}>
              {badge}
            </Text>
          ) : (
            <Ionicons name="checkmark" size={iconSize.sm} color={colors.primaryText} />
          )}
        </Animated.View>
      ) : null}
    </AnimatedPressable>
  );
}

/** Picture choices side by side. The last one stretches to fill its row; large text gets fewer columns. */
export function PictureTiles({ tiles, columns, label, radio = true }: { tiles: (TileProps & { id: string })[]; columns: 2 | 3; label?: string; radio?: boolean }) {
  const cols = useColumns(columns);
  return (
    <View style={styles.grid} accessibilityRole={radio ? 'radiogroup' : undefined} accessibilityLabel={label}>
      {tileRows(tiles.length, cols).map((row) => (
        <View key={row[0].index} style={styles.row}>
          {row.map(({ index, span }) => {
            const { id, ...tile } = tiles[index];
            return (
              <Pop key={id} index={index} span={span}>
                <Tile {...tile} index={index} wide={span > 1 || cols === 1} small={cols > 2} />
              </Pop>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Tiles pop in one after another. */
function Pop({ index, span, children }: { index: number; span: number; children: ReactNode }) {
  return (
    <Animated.View
      entering={ZoomIn.delay(index * motion.stagger)
        .springify()
        .damping(motion.spring.damping)
        .stiffness(motion.spring.stiffness)}
      // A tile over two columns also takes the gap between them, so edges line up with the row above.
      style={{ flexGrow: span, flexShrink: 1, flexBasis: (span - 1) * TILE_GAP }}
    >
      {children}
    </Animated.View>
  );
}


const styles = StyleSheet.create({
  grid: { gap: TILE_GAP },
  row: { flexDirection: 'row', gap: TILE_GAP },
  tile: { flexGrow: 1, borderWidth: 2, borderRadius: radius.xl, padding: spacing.sm, gap: spacing.sm },
  wide: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  panel: { borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.sm },
  widePanel: { paddingHorizontal: spacing.lg },
  words: { flexGrow: 1, justifyContent: 'center', paddingBottom: spacing.xs, minHeight: spacing.xxl, marginHorizontal: -spacing.xs },
  wideWords: { flex: 1, marginHorizontal: 0, paddingBottom: 0, paddingRight: spacing.xl },
  badge: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    minWidth: BADGE,
    height: BADGE,
    borderRadius: radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = {
  children: ReactNode;
  /** 'outlined' (default): surface + border. 'soft': quiet surfaceAlt panel. 'brand': primarySoft highlight. */
  tone?: 'outlined' | 'soft' | 'brand';
  /** Inner padding: 'md' (16) for dense cards, 'lg' (24) default. */
  padding?: 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** The one card shape: radius.xl, 1px border, gap between children. */
export function Card({ children, tone = 'outlined', padding = 'lg', style, testID }: Props) {
  const { colors } = useTheme();
  const bg = tone === 'soft' ? colors.surfaceAlt : tone === 'brand' ? colors.primarySoft : colors.surface;
  const border = tone === 'outlined' ? colors.border : 'transparent';
  return (
    <View testID={testID} style={[styles.card, { backgroundColor: bg, borderColor: border, padding: padding === 'md' ? spacing.lg : spacing.xl }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl, borderWidth: 1, gap: spacing.md },
});

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { motion, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { Button } from './button';
import { Text } from './text';

type Props = {
  /** An emoji or icon. Decorative: hidden from screen readers. */
  art?: ReactNode;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  testID?: string;
};

/** Nothing here yet: says why in a warm line and offers the one next step. */
export function EmptyState({ art, title, body, actionLabel, onAction, testID }: Props) {
  const { colors } = useTheme();
  return (
    <Animated.View entering={FadeIn.duration(motion.base)} style={styles.wrap} testID={testID}>
      {art ? (
        <View style={[styles.art, { backgroundColor: colors.primarySoft }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {typeof art === 'string' ? <Text variant="title">{art}</Text> : art}
        </View>
      ) : null}
      <View style={styles.text}>
        <Text variant="heading" center accessibilityRole="header">
          {title}
        </Text>
        {body ? (
          <Text muted center>
            {body}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? <Button title={actionLabel} onPress={onAction} /> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'stretch', gap: spacing.xl, paddingVertical: spacing.xxl },
  art: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  text: { gap: spacing.sm },
});

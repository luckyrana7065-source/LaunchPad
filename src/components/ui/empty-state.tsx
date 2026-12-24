import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { motion, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { Art } from './art';
import type { ArtName } from './art-images';
import { Button } from './button';
import { Text } from './text';

type Props = {
  art?: ArtName;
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
        <View style={[styles.art, { backgroundColor: colors.primarySoft }]}>
          <Art name={art} size={104} float />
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
  art: { width: 144, height: 144, borderRadius: 72, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  text: { gap: spacing.sm },
});

import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { motion, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { announce } from './announce';
import { Button } from './button';
import { Text } from './text';

type Props = {
  /** Friendly message, e.g. from toFriendlyError(err).message. */
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
  title?: string;
  testID?: string;
};

/** A screen or section that couldn't load: what happened, and a Try again button. */
export function ErrorState({ message, onRetry, retrying, title, testID }: Props) {
  const { t } = useTranslation('common');
  const { colors } = useTheme();
  const heading = title ?? t('errorState.title');
  useEffect(() => announce(`${heading}. ${message}`), [heading, message]);
  return (
    <Animated.View entering={FadeIn.duration(motion.base)} style={styles.wrap} testID={testID}>
      <View style={[styles.art, { backgroundColor: colors.dangerSoft }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text variant="title">{'😕'}</Text>
      </View>
      <View style={styles.text} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <Text variant="heading" center accessibilityRole="header">
          {heading}
        </Text>
        <Text muted center>
          {message}
        </Text>
      </View>
      {onRetry ? <Button title={t('actions.retry')} variant="secondary" onPress={onRetry} loading={retrying} /> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xl, paddingVertical: spacing.xxl },
  art: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  text: { gap: spacing.sm },
});

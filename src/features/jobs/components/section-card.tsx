import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { motion, spacing } from '@/theme/tokens';

/** Card with an optional heading, fading in with a small stagger. */
export function SectionCard({ title, subtitle, children, index = 0 }: { title?: string; subtitle?: string; children: ReactNode; index?: number }) {
  return (
    <Animated.View entering={FadeInDown.delay(motion.stagger * index).duration(motion.slow)}>
      <Card style={styles.card}>
        {title ? (
          <View style={styles.head}>
            <Text variant="heading" accessibilityRole="header">
              {title}
            </Text>
            {subtitle ? (
              <Text variant="caption" muted>
                {subtitle}
              </Text>
            ) : null}
          </View>
        ) : null}
        {children}
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.lg },
  head: { gap: spacing.xs },
});

import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/text';
import { maxContentWidth, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
};

/** Bottom sheet for menus and small forms. Works on iOS, Android and web; tap outside (or the screen-reader escape gesture) to close. */
export function Sheet({ visible, onClose, title, subtitle, children }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation('common');
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.View entering={FadeIn.duration(motion.base)} style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]}>
          <Pressable style={styles.fill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('actions.close')} />
        </Animated.View>
        <View style={styles.bottom} pointerEvents="box-none">
          <Animated.View
            entering={SlideInDown.springify().damping(motion.spring.damping).stiffness(motion.spring.stiffness)}
            accessibilityViewIsModal
            onAccessibilityEscape={onClose}
            style={[styles.panel, { backgroundColor: colors.surface, paddingBottom: spacing.xl + insets.bottom }]}
          >
            <View
              style={[styles.grabber, { backgroundColor: colors.borderStrong }]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
            {title ? (
              <View style={styles.header}>
                <Text variant="heading" accessibilityRole="header">
                  {title}
                </Text>
                {subtitle ? <Text muted>{subtitle}</Text> : null}
              </View>
            ) : null}
            {children}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bottom: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  panel: {
    width: '100%',
    maxWidth: maxContentWidth + spacing.xl * 2,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    gap: spacing.lg,
  },
  grabber: { alignSelf: 'center', width: 40, height: spacing.xs, borderRadius: radius.pill },
  header: { gap: spacing.xs },
});

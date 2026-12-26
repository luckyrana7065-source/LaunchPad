import { HeaderHeightContext } from 'expo-router/react-navigation';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { easeOut } from '@/components/ui/calm-motion';
import { SafeAreaProvider, useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardArea } from '@/components/ui/keyboard-area';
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
export function Sheet({ visible, onClose, ...panel }: Props) {
  const insets = useSafeAreaInsets();
  const frame = useSafeAreaFrame();
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {/* A sheet is its own window. On some Android versions it stops above the system buttons, so it measures for itself. */}
      <SafeAreaProvider initialMetrics={{ insets, frame }}>
        {/* Not under the title bar of the page that opened it. */}
        <HeaderHeightContext.Provider value={0}>
          <Panel onClose={onClose} {...panel} />
        </HeaderHeightContext.Provider>
      </SafeAreaProvider>
    </Modal>
  );
}

function Panel({ onClose, title, subtitle, children }: Omit<Props, 'visible'>) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation('common');
  return (
    <KeyboardArea>
      <Animated.View entering={FadeIn.duration(motion.base)} style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]}>
        <Pressable style={styles.fill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('actions.close')} />
      </Animated.View>
      <View style={styles.bottom} pointerEvents="box-none">
        <Animated.View
          entering={SlideInDown.duration(motion.slow).easing(easeOut)}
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
    </KeyboardArea>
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

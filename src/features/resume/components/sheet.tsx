import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/text';
import { maxContentWidth, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
};

/** Bottom sheet for menus and small forms. Works on iOS, Android and web; tap outside to close. */
export function Sheet({ visible, onClose, title, subtitle, children }: Props) {
  const { colors, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation('common');
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.View entering={FadeIn.duration(180)} style={[StyleSheet.absoluteFill, { backgroundColor: dark ? 'rgba(0,0,0,0.6)' : 'rgba(15,23,42,0.4)' }]}>
          <Pressable style={styles.fill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('actions.close')} />
        </Animated.View>
        <View style={styles.bottom} pointerEvents="box-none">
          <Animated.View
            entering={SlideInDown.springify().damping(20).stiffness(180)}
            accessibilityViewIsModal
            style={[styles.panel, { backgroundColor: colors.surface, paddingBottom: spacing.xl + insets.bottom }]}
          >
            <View style={[styles.grabber, { backgroundColor: colors.border }]} />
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
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  header: { gap: spacing.xs },
});

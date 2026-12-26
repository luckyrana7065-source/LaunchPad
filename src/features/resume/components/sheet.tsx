import { HeaderHeightContext } from 'expo-router/react-navigation';
import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { glide } from '@/components/ui/calm-motion';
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

/** Sliding away: a little quicker than coming in, speeding up as it goes. */
const LEAVE = { duration: motion.base, easing: Easing.in(Easing.cubic) };

/**
 * Bottom sheet for menus and small forms. Works on iOS, Android and web; tap outside (or the screen-reader escape gesture) to close.
 * It slides up by its own height and back down when closed, with no bounce.
 */
export function Sheet({ visible, onClose, ...panel }: Props) {
  const insets = useSafeAreaInsets();
  const frame = useSafeAreaFrame();
  // The window stays open while the sheet slides away, and closes once it has gone.
  const [open, setOpen] = useState(visible);
  if (visible && !open) setOpen(true);
  const onGone = useCallback(() => setOpen(false), []);
  return (
    <Modal visible={open} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {/* A sheet is its own window. On some Android versions it stops above the system buttons, so it measures for itself. */}
      <SafeAreaProvider initialMetrics={{ insets, frame }}>
        {/* Not under the title bar of the page that opened it. */}
        <HeaderHeightContext.Provider value={0}>
          <Panel visible={visible} onClose={onClose} onGone={onGone} {...panel} />
        </HeaderHeightContext.Provider>
      </SafeAreaProvider>
    </Modal>
  );
}

function Panel({ visible, onClose, onGone, title, subtitle, children }: Omit<Props, 'visible' | 'onClose'> & { visible: boolean; onClose: () => void; onGone: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: screen } = useSafeAreaFrame();
  const { t } = useTranslation('common');
  /** 0 = off the screen, 1 = in place. */
  const shown = useSharedValue(0);
  /** The sheet's own height, once measured: how far it slides. Until then it waits off the screen. */
  const height = useSharedValue(0);
  const measured = useRef(false);

  useEffect(() => {
    if (!measured.current) return; // Comes in once it has been measured (onLayout).
    if (visible) {
      shown.set(withTiming(1, glide));
    } else {
      shown.set(
        withTiming(0, LEAVE, (finished) => {
          // Not when it was reopened mid-way.
          if (finished) scheduleOnRN(onGone);
        }),
      );
    }
  }, [visible, shown, onGone]);

  const onLayout = (e: LayoutChangeEvent) => {
    height.set(e.nativeEvent.layout.height);
    if (measured.current) return;
    measured.current = true;
    if (visible) shown.set(withTiming(1, glide));
  };

  const scrim = useAnimatedStyle(() => ({ opacity: shown.get() }));
  const slide = useAnimatedStyle(() => {
    const distance = height.get() > 0 ? height.get() : screen;
    return { transform: [{ translateY: (1 - shown.get()) * distance }] };
  });

  return (
    <KeyboardArea>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }, scrim]}>
        <Pressable style={styles.fill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('actions.close')} />
      </Animated.View>
      <View style={styles.bottom} pointerEvents="box-none">
        <Animated.View
          onLayout={onLayout}
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          style={[styles.panel, { backgroundColor: colors.surface, paddingBottom: spacing.xl + insets.bottom }, slide]}
        >
          <View
            style={[styles.grabber, { backgroundColor: colors.borderStrong }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
          <Contents visible={visible} title={title} subtitle={subtitle}>
            {children}
          </Contents>
        </Animated.View>
      </View>
    </KeyboardArea>
  );
}

/**
 * The title, subtitle and content. While the sheet slides away it keeps what it showed, rather than
 * emptying out as the screen behind closes it (a list whose field is cleared, a title that goes).
 */
const Contents = memo(
  function Contents({ title, subtitle, children }: { visible: boolean; title?: string; subtitle?: string; children: ReactNode }) {
    return (
      <>
        {title ? (
          <View style={styles.header}>
            <Text variant="heading" accessibilityRole="header">
              {title}
            </Text>
            {subtitle ? <Text muted>{subtitle}</Text> : null}
          </View>
        ) : null}
        {children}
      </>
    );
  },
  (_before, next) => !next.visible,
);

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

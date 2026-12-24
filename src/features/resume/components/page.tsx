import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { type AnimatedRef } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Logo } from '@/components/ui/logo';
import { Text } from '@/components/ui/text';
import { iconSize, maxContentWidth, minTouch, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = {
  title: string;
  children: ReactNode;
  /** Right side of the header bar. */
  right?: ReactNode;
  /** Pinned under the scroll view (keyboard-aware). */
  footer?: ReactNode;
  /** Floats over the page, e.g. notices. */
  overlay?: ReactNode;
  /** Where "back" goes when there's no history (deep link, web refresh). */
  fallbackHref?: Href;
  /** A tab's first screen: nothing to go back to, so no back button. */
  root?: boolean;
  onBack?: () => void;
  /** An animated ref, so worklets can read and drive the scroll (drag-to-reorder auto-scroll). */
  scrollRef?: AnimatedRef<Animated.ScrollView>;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onContentSizeChange?: (width: number, height: number) => void;
  /** False while something else owns the gesture (a drag). */
  scrollEnabled?: boolean;
  /** Makes the title a button, e.g. to rename. Shows a pencil next to it. */
  onTitlePress?: () => void;
  titleA11yLabel?: string;
  titleA11yHint?: string;
  /** Rendered between the header and the scroll view, e.g. tabs. */
  subheader?: ReactNode;
};

/** Résumé builder page: own header bar, safe areas, keyboard avoidance, centred max width. */
export function Page({
  title,
  children,
  right,
  footer,
  overlay,
  fallbackHref = '/(app)/(tabs)/resume',
  root,
  onBack,
  scrollRef,
  onScroll,
  onContentSizeChange,
  scrollEnabled,
  subheader,
  onTitlePress,
  titleA11yLabel,
  titleA11yHint,
}: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('common');
  const back = () => {
    if (onBack) return onBack();
    if (router.canGoBack()) router.back();
    else router.replace(fallbackHref);
  };
  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      <View style={styles.header}>
        {root ? (
          // The logo, as on the other tabs. As wide as the back button, so the title stays centred.
          <View style={styles.rootMark} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
            <Logo size={iconSize.xl} still />
          </View>
        ) : (
          <Pressable
            onPress={back}
            accessibilityRole="button"
            accessibilityLabel={t('actions.back')}
            style={({ pressed }) => [styles.headerBtn, { backgroundColor: pressed ? colors.surfaceAlt : 'transparent' }]}
          >
            <Ionicons name="chevron-back" size={iconSize.lg} color={colors.text} />
          </Pressable>
        )}
        {onTitlePress ? (
          <View style={styles.headerTitle} accessibilityRole="header">
            <Pressable
              onPress={onTitlePress}
              accessibilityRole="button"
              accessibilityLabel={titleA11yLabel ?? title}
              accessibilityHint={titleA11yHint}
              style={({ pressed }) => [styles.titleBtn, { backgroundColor: pressed ? colors.surfaceAlt : 'transparent' }]}
              testID="page-title"
            >
              <Text variant="button" center numberOfLines={2} style={styles.titleText}>
                {title}
              </Text>
              {/* On web the icon is a font glyph: keep it out of text selection, copy and the accessibility tree. */}
              <View aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none">
                <Ionicons name="pencil" size={iconSize.sm} color={colors.textMuted} selectable={false} />
              </View>
            </Pressable>
          </View>
        ) : (
          <Text variant="button" center style={styles.headerTitle} numberOfLines={2} accessibilityRole="header">
            {title}
          </Text>
        )}
        <View style={styles.headerRight}>{right}</View>
      </View>
      {subheader}
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onScroll={onScroll}
          onContentSizeChange={onContentSizeChange}
          scrollEnabled={scrollEnabled}
          scrollEventThrottle={32}
        >
          <View style={styles.content}>{children}</View>
        </Animated.ScrollView>
        {footer ? <View style={[styles.footer, { borderTopColor: colors.border, backgroundColor: colors.background }]}>{footer}</View> : null}
      </KeyboardAvoidingView>
      {overlay}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, minHeight: minTouch + spacing.sm, gap: spacing.xs },
  headerBtn: { width: minTouch, height: minTouch, borderRadius: minTouch / 2, alignItems: 'center', justifyContent: 'center' },
  // With the header's own padding, this puts the logo on the page's left edge.
  rootMark: { width: minTouch, paddingLeft: spacing.lg },
  headerTitle: { flex: 1 },
  titleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: minTouch,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    alignSelf: 'center',
    maxWidth: '100%',
  },
  titleText: { flexShrink: 1 },
  headerRight: { minWidth: minTouch, alignItems: 'flex-end', justifyContent: 'center', paddingRight: spacing.sm },
  scroll: { flexGrow: 1, padding: spacing.xl, paddingTop: spacing.md },
  content: { width: '100%', maxWidth: maxContentWidth + 120, alignSelf: 'center', gap: spacing.lg, flexGrow: 1 },
  footer: {
    width: '100%',
    maxWidth: maxContentWidth + 120 + spacing.xl * 2,
    alignSelf: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
});

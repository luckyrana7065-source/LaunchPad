import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import type { ComponentRef, ReactNode, Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/text';
import { maxContentWidth, spacing } from '@/theme/tokens';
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
  onBack?: () => void;
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** Rendered between the header and the scroll view, e.g. tabs. */
  subheader?: ReactNode;
};

/** Résumé builder page: own header bar, safe areas, keyboard avoidance, centred max width. */
export function Page({ title, children, right, footer, overlay, fallbackHref = '/(app)/resume', onBack, scrollRef, onScroll, subheader }: Props) {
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
        <Pressable onPress={back} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('actions.back')} style={styles.headerBtn}>
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        <Text variant="label" style={styles.headerTitle} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        <View style={styles.headerRight}>{right}</View>
      </View>
      {subheader}
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onScroll={onScroll}
          scrollEventThrottle={32}
        >
          <View style={styles.content}>{children}</View>
        </ScrollView>
        {footer ? <View style={[styles.footer, { borderTopColor: colors.border, backgroundColor: colors.background }]}>{footer}</View> : null}
      </KeyboardAvoidingView>
      {overlay}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm, minHeight: 52, gap: spacing.xs },
  headerBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, fontSize: 17, textAlign: 'center' },
  headerRight: { minWidth: 44, alignItems: 'flex-end', justifyContent: 'center', paddingRight: spacing.sm },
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

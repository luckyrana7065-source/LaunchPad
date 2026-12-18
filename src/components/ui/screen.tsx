import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { maxContentWidth, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** Safe-area, keyboard-aware, scrollable page with a centered max width. */
export function Screen({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.content}>{children}</View>
        </ScrollView>
        {footer ? <View style={[styles.content, styles.footer]}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexGrow: 1, padding: spacing.xl },
  content: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center', gap: spacing.xl, flexGrow: 1 },
  footer: { flexGrow: 0, paddingHorizontal: spacing.xl, paddingBottom: spacing.lg, gap: spacing.md },
});

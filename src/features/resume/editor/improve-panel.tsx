import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { PillButton } from '../components/pill-button';
import { PlaceholderText } from '../components/placeholder-text';
import { hasPlaceholders } from '../placeholders';
import type { ImproveState } from './use-ai-assist';

type Props = {
  state: ImproveState;
  onDecide: (i: number, decision: 'accepted' | 'rejected') => void;
  onAcceptAll: () => void;
  onClose: () => void;
  onRetry: () => void;
};

/** Original vs improved bullets, with accept / keep-mine per bullet. */
export function ImprovePanel({ state, onDecide, onAcceptAll, onClose, onRetry }: Props) {
  const { colors, dark } = useTheme();
  const { t } = useTranslation(['resume', 'common']);
  const tint = { backgroundColor: dark ? '#17153A' : '#F5F3FF', borderColor: dark ? '#3730A3' : '#DDD6FE' };

  if (state.status === 'loading') {
    return (
      <Animated.View entering={FadeInDown.duration(220)} exiting={FadeOut} style={[styles.panel, tint, styles.loading]} accessibilityLiveRegion="polite">
        <ActivityIndicator color={colors.primary} />
        <Text muted>{t('improve.loading')}</Text>
      </Animated.View>
    );
  }
  if (state.status === 'error') {
    return (
      <Animated.View entering={FadeInDown.duration(220)} exiting={FadeOut} style={[styles.panel, tint]} accessibilityRole="alert">
        <Text>{state.error}</Text>
        <View style={styles.actions}>
          <PillButton label={t('common:actions.retry')} icon="refresh" size="sm" onPress={onRetry} />
          <PillButton label={t('common:actions.close')} tone="ghost" size="sm" onPress={onClose} />
        </View>
      </Animated.View>
    );
  }

  const pending = state.suggestions.filter((s) => s.decision === 'pending');
  const anyPlaceholder = pending.some((s) => hasPlaceholders(s.improved));
  return (
    <Animated.View entering={FadeInDown.duration(260)} exiting={FadeOut} layout={LinearTransition} style={[styles.panel, tint]}>
      <View style={styles.titleRow}>
        <Text variant="label" style={styles.flex}>
          {t('improve.title')}
        </Text>
        {pending.length > 1 ? <PillButton label={t('improve.useAll')} icon="checkmark-done" size="sm" tone="solid" onPress={onAcceptAll} /> : null}
        <PillButton label={t('common:actions.close')} tone="ghost" size="sm" onPress={onClose} accessibilityLabel={t('improve.closeA11y')} />
      </View>
      {anyPlaceholder ? (
        <Text variant="caption" color={dark ? colors.accent : '#9A3412'}>
          {t('improve.placeholderNote')}
        </Text>
      ) : null}
      {state.suggestions.map((s, i) =>
        s.decision === 'pending' ? (
          <Animated.View key={`${s.bullet}-${i}`} entering={FadeInDown.delay(60 * i)} exiting={FadeOut.duration(150)} layout={LinearTransition} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text variant="caption" muted style={styles.tag}>
              {t('improve.before')}
            </Text>
            <Text muted style={styles.strike}>
              {s.original}
            </Text>
            <Text variant="caption" color={colors.success} style={styles.tag}>
              {t('improve.after')}
            </Text>
            <PlaceholderText text={s.improved} />
            {s.why ? (
              <Text variant="caption" muted>
                {t('improve.why', { why: s.why })}
              </Text>
            ) : null}
            <View style={styles.actions}>
              <PillButton label={t('improve.use')} icon="checkmark" size="sm" tone="solid" onPress={() => onDecide(i, 'accepted')} testID={`improve-accept-${i}`} />
              <PillButton label={t('improve.keepMine')} size="sm" tone="ghost" onPress={() => onDecide(i, 'rejected')} />
            </View>
          </Animated.View>
        ) : null,
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.md, borderWidth: 1, padding: spacing.md, gap: spacing.sm },
  loading: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  card: { borderRadius: radius.sm, borderWidth: 1, padding: spacing.md, gap: 4 },
  tag: { fontWeight: '800', fontSize: 10, letterSpacing: 0.8 },
  strike: { textDecorationLine: 'line-through' },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs, flexWrap: 'wrap' },
});

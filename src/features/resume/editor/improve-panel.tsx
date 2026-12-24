import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Spinner } from '@/components/ui/spinner';
import { Text } from '@/components/ui/text';
import { bulletsExample } from '@/features/ai-feedback/examples';
import { FeedbackBar } from '@/features/ai-feedback/feedback-bar';
import { motion, radius, spacing } from '@/theme/tokens';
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

/** Original vs improved bullets, with accept / keep-mine per bullet. Sits on a brand (primarySoft) panel. */
export function ImprovePanel({ state, onDecide, onAcceptAll, onClose, onRetry }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation(['resume', 'common']);
  const tint = { backgroundColor: colors.primarySoft };

  if (state.status === 'loading') {
    return (
      <Animated.View
        entering={FadeInDown.duration(motion.base)}
        exiting={FadeOut.duration(motion.fast)}
        style={[styles.panel, tint]}
        testID="improve-loading"
      >
        <View style={styles.loading} accessible accessibilityRole="progressbar" accessibilityState={{ busy: true }} accessibilityLiveRegion="polite">
          <Spinner />
          <Text style={styles.flex}>{t('improve.loading')}</Text>
        </View>
        <View style={styles.actions}>
          <PillButton label={t('summary.stop')} icon="stop-circle-outline" tone="ghost" size="sm" onPress={onClose} testID="improve-stop" />
        </View>
      </Animated.View>
    );
  }
  if (state.status === 'error') {
    return (
      <Animated.View entering={FadeInDown.duration(motion.base)} exiting={FadeOut.duration(motion.fast)} style={[styles.panel, tint]}>
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite">
          {state.error}
        </Text>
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
    <Animated.View entering={FadeInDown.duration(motion.base)} exiting={FadeOut.duration(motion.fast)} layout={LinearTransition.duration(motion.base)} style={[styles.panel, tint]}>
      <View style={styles.titleRow}>
        <Text variant="label" style={styles.flex} accessibilityRole="header" accessibilityLiveRegion="polite">
          {t('improve.title')}
        </Text>
        {pending.length > 1 ? <PillButton label={t('improve.useAll')} icon="checkmark-done" size="sm" tone="solid" onPress={onAcceptAll} /> : null}
        <PillButton label={t('common:actions.close')} tone="ghost" size="sm" onPress={onClose} accessibilityLabel={t('improve.closeA11y')} />
      </View>
      {anyPlaceholder ? (
        <View style={[styles.note, { backgroundColor: colors.warningSoft }]}>
          <Text variant="caption" color={colors.warning}>
            {t('improve.placeholderNote')}
          </Text>
        </View>
      ) : null}
      {state.suggestions.map((s, i) =>
        s.decision === 'pending' ? (
          <Animated.View
            key={`${s.bullet}-${i}`}
            entering={FadeInDown.delay(motion.stagger * i).duration(motion.base)}
            exiting={FadeOut.duration(motion.fast)}
            layout={LinearTransition.duration(motion.base)}
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text variant="overline" muted>
              {t('improve.before')}
            </Text>
            <Text muted style={styles.strike}>
              {s.original}
            </Text>
            <Text variant="overline" color={colors.success}>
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
      <FeedbackBar target={state.feedback} question="rewrite" example={() => bulletsExample(state.suggestions)} testID="improve-feedback" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  loading: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  flex: { flex: 1 },
  note: { borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  card: { borderRadius: radius.sm, borderWidth: 1, padding: spacing.md, gap: spacing.xs },
  strike: { textDecorationLine: 'line-through' },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs, flexWrap: 'wrap' },
});

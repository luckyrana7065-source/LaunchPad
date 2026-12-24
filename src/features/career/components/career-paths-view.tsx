import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import type { CareerFitResult, RiasecScores } from '@/features/onboarding/types';
import { iconSize, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { riasecLabel, topRiasecLetters } from '../fit';
import { CareerCard } from './career-card';
import { CareerSkeleton } from './career-skeleton';
import { Celebration } from './celebration';

export const TOP_COUNT = 3;
export const MORE_COUNT = 7;

export type CareerPathsState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; results: CareerFitResult[]; riasec: RiasecScores; skillNames: Record<string, string>; targetRoleId?: string | null };

type Props = {
  state: CareerPathsState;
  onRetry: () => void;
  onChoose: (roleId: string) => void;
  choosingId: string | null;
  chooseError: { roleId: string; message: string } | null;
  celebrating: string | null; // title of the role just chosen
  /** For previews and tests. */
  initiallyExpandedId?: string;
  /** Revisiting after onboarding: marks the current goal. */
  currentRoleId?: string | null;
  /** Revisiting after onboarding: offers to retake the quiz. */
  onRetake?: () => void;
  /** Shown under the paths (the Career tab adds skill sprints and badges). */
  extra?: ReactNode;
  /** Shown above everything (the Career tab's banner space). */
  banner?: ReactNode;
};

function InterestHeader({ riasec }: { riasec: RiasecScores }) {
  const { colors } = useTheme();
  const { t } = useTranslation('career');
  const top = topRiasecLetters(riasec, 2);
  return (
    <Animated.View entering={FadeInDown.duration(motion.slow)} style={styles.header}>
      <Text variant="overline" color={colors.primary}>
        {t('paths.eyebrow')}
      </Text>
      <Text variant="title" accessibilityRole="header">
        {top.length > 0 ? t('paths.youAre', { types: riasecLabel(top) }) : t('paths.bestFit')}
      </Text>
      {top.length > 0 ? (
        <View style={styles.types}>
          {top.map((l) => (
            <View key={l} style={[styles.type, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.typeHead}>
                <View style={[styles.letter, { backgroundColor: colors.primarySoft }]}>
                  <Text variant="label" color={colors.primary}>
                    {l}
                  </Text>
                </View>
                <Text variant="label">{t(`riasec.${l}.name`)}</Text>
              </View>
              <Text variant="caption" muted>
                {t(`riasec.${l}.blurb`)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <Text muted variant="bodySmall">
        {t('paths.rankedBy')}
      </Text>
    </Animated.View>
  );
}

/** Presentational Career Path Finder results. Data loading lives in the route. */
export function CareerPathsView({ state, onRetry, onChoose, choosingId, chooseError, celebrating, initiallyExpandedId, currentRoleId, onRetake, extra, banner }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation(['career', 'common']);
  const [showMore, setShowMore] = useState(false);

  let body;
  if (state.status === 'loading') {
    body = (
      <>
        <View style={styles.header}>
          <Text variant="title" accessibilityRole="header">
            {t('paths.loadingTitle')}
          </Text>
          <Text muted>{t('paths.loadingBody')}</Text>
        </View>
        <CareerSkeleton />
      </>
    );
  } else if (state.status === 'error') {
    body = (
      <View style={styles.centered}>
        <ErrorState title={t('paths.errorTitle')} message={state.message} testID="career-error" />
        <Button title={t('common:actions.retry')} onPress={onRetry} testID="career-retry" />
      </View>
    );
  } else if (state.results.length === 0) {
    body = (
      <View style={styles.centered}>
        <EmptyState
          art={<Ionicons name="compass-outline" size={iconSize.xl} color={colors.primary} />}
          title={t('paths.emptyTitle')}
          body={t('paths.emptyBody')}
          actionLabel={t('common:actions.retry')}
          onAction={onRetry}
          testID="career-empty"
        />
      </View>
    );
  } else {
    const top = state.results.slice(0, TOP_COUNT);
    const more = state.results.slice(TOP_COUNT, TOP_COUNT + MORE_COUNT);
    const card = (r: CareerFitResult, i: number, delay: number) => (
      <CareerCard
        key={r.role.id}
        result={r}
        rank={i}
        skillNames={state.skillNames}
        onChoose={onChoose}
        busy={choosingId === r.role.id}
        error={chooseError?.roleId === r.role.id ? chooseError.message : null}
        disabled={choosingId !== null && choosingId !== r.role.id}
        enterDelay={delay}
        initiallyExpanded={initiallyExpandedId === r.role.id}
        current={currentRoleId === r.role.id}
      />
    );
    body = (
      <>
        <InterestHeader riasec={state.riasec} />
        <View style={styles.list}>{top.map((r, i) => card(r, i, motion.fast + i * motion.stagger * 3))}</View>
        {more.length > 0 ? (
          showMore ? (
            <View style={styles.list}>
              <Text variant="heading" accessibilityRole="header">
                {t('paths.moreTitle')}
              </Text>
              {more.map((r, i) => card(r, TOP_COUNT + i, i * motion.stagger))}
            </View>
          ) : (
            <Animated.View entering={FadeInDown.delay(motion.slow * 2).duration(motion.base)}>
              <Button
                title={t('paths.seeMore', { count: more.length })}
                variant="ghost"
                onPress={() => setShowMore(true)}
                icon={<Ionicons name="chevron-down" size={iconSize.md} color={colors.primary} />}
                testID="see-more"
              />
            </Animated.View>
          )
        ) : null}
        <View style={[styles.note, { borderColor: colors.border }]}>
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Ionicons name="information-circle-outline" size={iconSize.sm} color={colors.textMuted} />
          </View>
          <Text variant="caption" muted style={styles.flex}>
            {t('paths.footnote')}
          </Text>
        </View>
        {onRetake ? (
          <Button
            title={t('paths.retake')}
            variant="secondary"
            onPress={onRetake}
            accessibilityHint={t('paths.retakeHint')}
            icon={<Ionicons name="refresh" size={iconSize.md} color={colors.primary} />}
            testID="career-retake"
          />
        ) : null}
        {extra}
      </>
    );
  }

  return (
    <View style={styles.flex}>
      <Screen>
        {banner}
        {body}
      </Screen>
      {celebrating ? <Celebration title={celebrating} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { gap: spacing.sm },
  types: { flexDirection: 'row', gap: spacing.sm, marginVertical: spacing.xs },
  type: { flex: 1, gap: spacing.xs, borderWidth: 1, borderRadius: radius.lg, padding: spacing.md },
  typeHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  // min size, not fixed: the letter grows with the font scale.
  letter: { minWidth: spacing.xl + spacing.xs, minHeight: spacing.xl + spacing.xs, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  list: { gap: spacing.lg },
  centered: { flexGrow: 1, justifyContent: 'center', gap: spacing.lg },
  note: { flexDirection: 'row', gap: spacing.sm, borderTopWidth: 1, paddingTop: spacing.lg },
});

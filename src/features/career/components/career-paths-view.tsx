import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { RIASEC_NAMES, type CareerFitResult, type RiasecScores } from '@/features/onboarding/types';
import { radius, spacing } from '@/theme/tokens';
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
  | { status: 'ready'; results: CareerFitResult[]; riasec: RiasecScores; skillNames: Record<string, string> };

type Props = {
  state: CareerPathsState;
  onRetry: () => void;
  onChoose: (roleId: string) => void;
  choosingId: string | null;
  chooseError: { roleId: string; message: string } | null;
  celebrating: string | null; // title of the role just chosen
  /** For previews and tests. */
  initiallyExpandedId?: string;
};

function InterestHeader({ riasec }: { riasec: RiasecScores }) {
  const { colors } = useTheme();
  const top = topRiasecLetters(riasec, 2);
  return (
    <Animated.View entering={FadeInDown.duration(450)} style={styles.header}>
      <Text variant="caption" color={colors.primary} style={styles.eyebrow}>
        YOUR CAREER PATHS
      </Text>
      <Text variant="title" accessibilityRole="header">
        {top.length > 0 ? `You’re a ${riasecLabel(top)}` : 'Your best-fit careers'}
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
                <Text variant="label">{RIASEC_NAMES[l].name}</Text>
              </View>
              <Text variant="caption" muted numberOfLines={3}>
                {RIASEC_NAMES[l].blurb}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <Text muted variant="caption" style={styles.sub}>
        Ranked by how well each role fits your interests, skills, values and goals.
      </Text>
    </Animated.View>
  );
}

/** Presentational Career Path Finder results. Data loading lives in the route. */
export function CareerPathsView({ state, onRetry, onChoose, choosingId, chooseError, celebrating, initiallyExpandedId }: Props) {
  const { colors } = useTheme();
  const [showMore, setShowMore] = useState(false);

  let body;
  if (state.status === 'loading') {
    body = (
      <>
        <View style={styles.header}>
          <Text variant="title">Finding your best-fit careers…</Text>
          <Text muted>Matching your interests, skills and values against every role.</Text>
        </View>
        <CareerSkeleton />
      </>
    );
  } else if (state.status === 'error') {
    body = (
      <Animated.View entering={FadeInDown.duration(400)} style={styles.centered}>
        <Ionicons name="cloud-offline-outline" size={48} color={colors.textMuted} />
        <Text variant="heading" center>
          We couldn’t load your matches
        </Text>
        <ErrorBanner message={state.message} />
        <Button title="Try again" onPress={onRetry} testID="career-retry" />
      </Animated.View>
    );
  } else if (state.results.length === 0) {
    body = (
      <Animated.View entering={FadeInDown.duration(400)} style={styles.centered}>
        <Ionicons name="compass-outline" size={48} color={colors.textMuted} />
        <Text variant="heading" center>
          No career paths yet
        </Text>
        <Text muted center>
          We’re still adding roles. Please check back in a little while.
        </Text>
        <Button title="Try again" variant="secondary" onPress={onRetry} />
      </Animated.View>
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
      />
    );
    body = (
      <>
        <InterestHeader riasec={state.riasec} />
        <View style={styles.list}>{top.map((r, i) => card(r, i, 150 + i * 110))}</View>
        {more.length > 0 ? (
          showMore ? (
            <View style={styles.list}>
              <Text variant="heading">More roles to explore</Text>
              {more.map((r, i) => card(r, TOP_COUNT + i, i * 70))}
            </View>
          ) : (
            <Animated.View entering={FadeInDown.delay(500)}>
              <Button
                title={`See ${more.length} more roles`}
                variant="ghost"
                onPress={() => setShowMore(true)}
                icon={<Ionicons name="chevron-down" size={18} color={colors.primary} />}
                testID="see-more"
              />
            </Animated.View>
          )
        ) : null}
        <View style={[styles.note, { borderColor: colors.border }]}>
          <Ionicons name="information-circle-outline" size={16} color={colors.textMuted} />
          <Text variant="caption" muted style={styles.flex}>
            Fit % blends interests (35%), skills (30%), values (15%), readiness (10%) and job demand (10%). Salaries are indicative
            entry-level ranges in India and vary by city and company.
          </Text>
        </View>
      </>
    );
  }

  return (
    <View style={styles.flex}>
      <Screen>{body}</Screen>
      {celebrating ? <Celebration title={celebrating} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { gap: spacing.sm },
  eyebrow: { fontWeight: '700', letterSpacing: 1 },
  types: { flexDirection: 'row', gap: spacing.sm, marginVertical: spacing.xs },
  type: { flex: 1, gap: spacing.xs + 2, borderWidth: 1, borderRadius: radius.lg, padding: spacing.md },
  typeHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  letter: { width: 26, height: 26, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  sub: { fontSize: 14, lineHeight: 20 },
  list: { gap: spacing.lg },
  centered: { flexGrow: 1, alignItems: 'stretch', justifyContent: 'center', gap: spacing.lg, paddingVertical: spacing.xxxl },
  note: { flexDirection: 'row', gap: spacing.sm, borderTopWidth: 1, paddingTop: spacing.lg },
});

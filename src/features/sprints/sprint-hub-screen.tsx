import { Ionicons } from '@expo/vector-icons';
import { PROVE_LEVEL, SPRINT_MINUTES, type SprintMinutes } from '@contracts/sprint';
import { router, Stack, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Art } from '@/components/ui/art';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { RadioOption } from '@/components/ui/radio-option';
import { RefreshFailed } from '@/components/ui/refresh-failed';
import { Screen } from '@/components/ui/screen';
import { Skeleton, SkeletonBlock } from '@/components/ui/skeleton';
import { RichText } from '@/components/ui/rich-text';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { myGoal } from '@/features/career/api';
import { useSkillCatalog } from '@/features/skills/catalog';
import { searchSkills } from '@/features/skills/search';
import { track } from '@/lib/observability';
import { isSettled } from '@/lib/store/resource';
import { useResource } from '@/lib/store/use-resource';
import { iconSize, motion, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { myBadges, mySkillGaps, mySprints, myStreak, peekOpenSprint, prepareSprint, startSprint } from './api';
import { SkillProgressList } from './components/skill-progress-list';
import { StreakCard } from './components/streak-card';
import { sprintErrorMessage } from './errors';
import { DEFAULT_MINUTES, levelFor, openSprintToday, reasonFor, skillStages, suggestedSkill, type SkillChoice } from './plan';

/** Wait this long after the skill or length changes before writing its lesson, so tapping through options writes nothing. */
const PREPARE_DELAY_MS = 1200;
/** After this long on "Start", say why it's taking a while. */
const SLOW_START_MS = 3000;

const MAX_GAPS = 5;
const SEARCH_LIMIT = 6;

/** Skill sprints: pick a skill (suggested from the person's gaps, or any) and the time, then start. */
export function SprintHubScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation(['sprints', 'common']);
  // From Home's card or an interview debrief: the skill it suggested.
  const params = useLocalSearchParams<{ skillId?: string }>();
  const navigation = useNavigation();
  const streak = useResource(myStreak);
  const gaps = useResource(mySkillGaps);
  const badges = useResource(myBadges);
  const history = useResource(mySprints);
  const goal = useResource(myGoal);

  const [pickedId, setPickedId] = useState<string | null>(params.skillId ?? null);
  const [extra, setExtra] = useState<SkillChoice | null>(null);
  const [pickedMinutes, setMinutes] = useState<SprintMinutes | null>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [starting, setStarting] = useState(false);
  // Shown when "Start" has to wait for a lesson being written for the first time.
  const [slowStart, setSlowStart] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sprints = useMemo(() => history.data ?? [], [history.data]);
  const earned = useMemo(() => badges.data ?? [], [badges.data]);
  const open = useMemo(() => openSprintToday(sprints), [sprints]);
  const suggestion = useMemo(() => suggestedSkill(gaps.data ?? [], earned, sprints), [gaps.data, earned, sprints]);
  const stages = useMemo(() => skillStages(earned, sprints), [earned, sprints]);

  // The options: today's open sprint or the top gap first, then the other gaps, then one chosen by search.
  const choices = useMemo(() => {
    const list: SkillChoice[] = [];
    const add = (c: SkillChoice) => !list.some((x) => x.skillId === c.skillId) && list.push(c);
    if (suggestion) add(suggestion);
    const earnedIds = new Set(earned.map((b) => b.skillId));
    (gaps.data ?? [])
      .filter((g) => !earnedIds.has(g.skillId))
      .forEach((g) =>
        add({
          skillId: g.skillId,
          name: g.name,
          level: levelFor(g.skillId, sprints),
          gap: g,
        }),
      );
    const top = list.slice(0, MAX_GAPS);
    // Opened for one skill (from Home or an interview debrief): keep it in the list even if it ranks lower.
    const asked = list.find((c) => c.skillId === params.skillId);
    if (asked && !top.includes(asked)) top.push(asked);
    if (extra && !top.some((x) => x.skillId === extra.skillId)) top.push(extra);
    return top;
  }, [suggestion, gaps.data, earned, sprints, extra, params.skillId]);

  const selected = choices.find((c) => c.skillId === pickedId) ?? choices[0] ?? null;
  const resumable = open && selected && open.skillId === selected.skillId ? open : null;
  const minutes: SprintMinutes = pickedMinutes ?? resumable?.minutes ?? goal.data?.dailyMinutes ?? DEFAULT_MINUTES;
  const continuing = !!resumable && resumable.minutes === minutes;

  const catalog = useSkillCatalog();
  const results = useMemo(() => (query.trim() ? searchSkills(catalog.skills, query.trim(), SEARCH_LIMIT) : []), [catalog.skills, query]);

  const loading = !isSettled(gaps) || !isSettled(history);

  // Write the lesson for the skill and length on screen once they settle, so "Start" opens at once.
  const prepSkillId = selected?.skillId;
  useEffect(() => {
    if (loading || continuing || !prepSkillId) return;
    const timer = setTimeout(() => prepareSprint({ skillId: prepSkillId, minutes }), PREPARE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [prepSkillId, minutes, continuing, loading]);


  const pickFromSearch = (skill: { id: string; name: string }) => {
    haptic.select();
    setExtra({
      skillId: skill.id,
      name: skill.name,
      level: levelFor(skill.id, sprints),
      gap: (gaps.data ?? []).find((g) => g.skillId === skill.id) ?? null,
    });
    setPickedId(skill.id);
    setSearching(false);
    setQuery('');
  };

  const start = async () => {
    if (starting) return;
    setStarting(true);
    setError(null);
    const slow = setTimeout(() => setSlowStart(true), SLOW_START_MS);
    try {
      // Today's sprint already open in this session: no need to ask the server again.
      const data = (continuing && selected ? peekOpenSprint(selected.skillId, minutes) : null) ?? (await startSprint({ skillId: selected?.skillId, minutes }));
      haptic.success();
      track('sprint_started', {
        minutes,
        level: data.level,
        resumed: data.resumed,
        suggested: !!suggestion && data.skill.id === suggestion.skillId,
      });
      // Someone who has moved on isn't pulled back: it waits here as today's sprint.
      if (!navigation.isFocused()) return;
      router.push({
        pathname: '/(app)/sprint/[id]',
        params: {
          id: data.sprintId,
          skillId: data.skill.id,
          minutes: String(minutes),
        },
      });
    } catch (e) {
      haptic.error();
      setError(sprintErrorMessage(e, 'start'));
      if (!selected) setSearching(true);
    } finally {
      clearTimeout(slow);
      setSlowStart(false);
      setStarting(false);
    }
  };

  const levelLabel = (level: number) => t(`level.${level}` as 'level.0');
  const reasonText = (c: SkillChoice) => {
    const r = reasonFor(c.gap);
    return t(r.key as 'reason.jobs', { count: r.count });
  };

  return (
    <Screen
      footer={
        <>
          <ErrorBanner message={error} />
          <Button
            title={starting ? t('hub.starting') : continuing ? t('hub.continue') : t('hub.start')}
            onPress={start}
            loading={starting}
            disabled={loading}
            testID="sprint-start"
          />
          {slowStart ? (
            <Text variant="caption" muted center testID="sprint-slow-start">
              {t('hub.slowStart')}
            </Text>
          ) : null}
        </>
      }
    >
      <Stack.Screen options={{ title: t('hub.title') }} />
      <Animated.View entering={FadeInDown.duration(motion.base)}>
        <Card tone="brand" style={styles.hero}>
          <Art name="bolt" size={72} float />
          <Text variant="heading" accessibilityRole="header">
            {t('hub.title')}
          </Text>
          <Text variant="bodySmall">{t('hub.intro')}</Text>
        </Card>
      </Animated.View>

      <RefreshFailed lists={[streak, gaps, history, badges]} />
      {streak.data ? <StreakCard streak={streak.data} /> : null}

      {loading ? (
        <Skeleton label={t('common:states.loading')} testID="sprint-hub-loading">
          <SkeletonBlock width="40%" height={spacing.xl} />
          <SkeletonBlock height={64} />
          <SkeletonBlock height={64} />
          <SkeletonBlock height={56} />
        </Skeleton>
      ) : (
        <>
          <View style={styles.section} accessibilityRole="radiogroup">
            <Text variant="heading" accessibilityRole="header">
              {t('hub.suggested')}
            </Text>
            {gaps.error !== undefined && !gaps.data ? <ErrorBanner message={t('hub.loadFailed')} onRetry={gaps.reload} /> : null}
            {choices.length === 0 && gaps.data ? (
              <Card tone="soft" padding="md" testID="sprint-no-gaps">
                <Text variant="bodySmall" muted>
                  {t('hub.noGaps')}
                </Text>
              </Card>
            ) : null}
            {choices.map((c) => {
              const body = `${reasonText(c)} · ${levelLabel(c.level)}`;
              return (
                <RadioOption
                  key={c.skillId}
                  title={c.name}
                  body={body}
                  selected={selected?.skillId === c.skillId}
                  onPress={() => setPickedId(c.skillId)}
                  accessibilityLabel={t('hub.skillA11y', {
                    name: c.name,
                    level: levelLabel(c.level),
                    reason: reasonText(c),
                  })}
                  trailing={c.level === PROVE_LEVEL ? <Ionicons name="ribbon-outline" size={iconSize.md} color={colors.success} /> : undefined}
                  testID={`sprint-skill-${c.skillId}`}
                />
              );
            })}
            {searching ? (
              <View style={styles.search}>
                <TextField
                  label={t('hub.searchLabel')}
                  placeholder={t('hub.searchPlaceholder')}
                  value={query}
                  onChangeText={setQuery}
                  autoFocus
                  autoCorrect={false}
                  testID="sprint-search"
                />
                {catalog.error ? <ErrorBanner message={catalog.error} onRetry={catalog.retry} /> : null}
                {results.map(({ skill }) => (
                  <Card
                    key={skill.id}
                    padding="md"
                    onPress={() => pickFromSearch(skill)}
                    accessibilityLabel={skill.name}
                    style={styles.result}
                    testID={`sprint-result-${skill.slug}`}
                  >
                    <Text variant="button" style={styles.flex}>
                      {skill.name}
                    </Text>
                    <Ionicons name="add-circle-outline" size={iconSize.md} color={colors.primary} />
                  </Card>
                ))}
                {query.trim() && catalog.status === 'ready' && results.length === 0 ? (
                  <Text variant="bodySmall" muted>
                    {t('hub.noResults', { query: query.trim() })}
                  </Text>
                ) : null}
              </View>
            ) : (
              <Button
                title={t('hub.anySkill')}
                variant="ghost"
                onPress={() => setSearching(true)}
                accessibilityHint={t('hub.anySkillHint')}
                testID="sprint-any-skill"
              />
            )}
          </View>

          <View style={styles.section}>
            <Text variant="heading" accessibilityRole="header">
              {t('hub.time')}
            </Text>
            <View style={styles.times} accessibilityRole="radiogroup">
              {SPRINT_MINUTES.map((m) => (
                <Chip
                  key={m}
                  label={t('hub.minutes', { count: m })}
                  role="radio"
                  selected={minutes === m}
                  onPress={() => setMinutes(m)}
                  accessibilityLabel={t('hub.minutesA11y', { count: m })}
                  testID={`sprint-minutes-${m}`}
                />
              ))}
            </View>
            {selected?.level === PROVE_LEVEL ? (
              <RichText inline variant="bodySmall" muted testID="sprint-prove-hint">
                {t('level.proveHint')}
              </RichText>
            ) : null}
          </View>
        </>
      )}

      <View style={styles.section}>
        <Text variant="heading" accessibilityRole="header">
          {t('progress.title')}
        </Text>
        {badges.data && history.data ? (
          <SkillProgressList items={stages} />
        ) : badges.error !== undefined || history.error !== undefined ? (
          <ErrorBanner message={t('hub.loadFailed')} onRetry={badges.error !== undefined ? badges.reload : history.reload} />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { gap: spacing.sm },
  section: { gap: spacing.md },
  search: { gap: spacing.sm },
  result: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  times: { flexDirection: 'row', gap: spacing.sm },
});

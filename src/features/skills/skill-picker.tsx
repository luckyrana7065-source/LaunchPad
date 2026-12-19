import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { AccessibilityInfo, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { useSkillCatalog } from './catalog';
import { cleanSkillName, validateCustomSkill } from './custom-skill';
import { didYouMean, MatchTier, searchSkills, suggestSkills, type SkillEntry } from './search';

export type PickedSkill = { slug: string; name: string; custom: boolean };

export type SkillPickerProps = {
  value: PickedSkill[];
  onChange: (skills: PickedSkill[]) => void;
  /** Optional role family to suggest first, e.g. 'data'. */
  suggestFamily?: string;
  max?: number; // default 30
};

const RESULT_LIMIT = 8;
const SUGGESTION_LIMIT = 12;

/**
 * Searchable skill chips backed by public.skills (name + aliases), with
 * "Did you mean…" for typos and "+ Add '<text>'" for custom skills
 * (saved later via the add_skill RPC). Custom adding keeps working offline.
 */
export function SkillPicker({ value, onChange, suggestFamily, max = 30 }: SkillPickerProps) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  const catalog = useSkillCatalog();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const selected = useMemo(() => new Set(value.map((s) => s.slug)), [value]);
  const atMax = value.length >= max;
  const trimmed = query.trim();

  const results = useMemo(() => (trimmed ? searchSkills(catalog.skills, trimmed, RESULT_LIMIT) : []), [catalog.skills, trimmed]);
  const hasExact = results.some((r) => r.tier === MatchTier.Exact);
  const hasClose = results.some((r) => r.tier <= MatchTier.Prefix);
  const suggestion = useMemo(() => (trimmed && !hasClose ? didYouMean(trimmed, catalog.skills) : null), [catalog.skills, trimmed, hasClose]);
  const custom = useMemo(() => (trimmed ? validateCustomSkill(trimmed) : null), [trimmed]);
  const suggestions = useMemo(
    () => suggestSkills(catalog.skills, { family: suggestFamily, exclude: selected, limit: SUGGESTION_LIMIT }),
    [catalog.skills, suggestFamily, selected],
  );

  const customAlreadyPicked = custom?.ok === true && selected.has(custom.slug);
  const showAddRow = !!trimmed && !hasExact && custom?.ok === true && !customAlreadyPicked;
  const fieldError = custom && !custom.ok && trimmed ? custom.error : null;


  function add(skill: PickedSkill) {
    if (selected.has(skill.slug)) {
      setNotice(t('skills.alreadyInList', { name: skill.name }));
      setQuery('');
      return;
    }
    if (atMax) {
      haptic.error();
      setNotice(t('skills.atMax', { max }));
      return;
    }
    haptic.tap();
    const next = [...value, skill];
    onChange(next);
    AccessibilityInfo.announceForAccessibility(t('skills.announceAdded', { name: skill.name, count: next.length }));
    setNotice(null);
    setQuery('');
    inputRef.current?.focus();
  }

  function addStandard(s: SkillEntry) {
    add({ slug: s.slug, name: s.name, custom: false });
  }

  function addCustom() {
    const r = validateCustomSkill(query);
    if (!r.ok) {
      haptic.error();
      return;
    }
    add({ slug: r.slug, name: r.name, custom: true });
  }

  function remove(slug: string) {
    const skill = value.find((s) => s.slug === slug);
    if (!skill) return;
    haptic.tap();
    const next = value.filter((s) => s.slug !== slug);
    onChange(next);
    AccessibilityInfo.announceForAccessibility(t('skills.announceRemoved', { name: skill.name, count: next.length }));
    setNotice(null);
  }

  function toggle(s: SkillEntry) {
    if (selected.has(s.slug)) remove(s.slug);
    else addStandard(s);
  }

  function submit() {
    const exact = results.find((r) => r.tier === MatchTier.Exact);
    if (exact) return addStandard(exact.skill);
    // "Pyhton" + Enter most likely means Python, so the suggestion beats a custom add.
    if (suggestion && !selected.has(suggestion.slug)) return addStandard(suggestion);
    if (showAddRow) return addCustom();
  }

  return (
    <View style={styles.wrap}>
      {value.length > 0 ? (
        <Animated.View layout={LinearTransition.springify().damping(18)} style={styles.chips}>
          {value.map((s) => (
            <SelectedChip key={s.slug} skill={s} onRemove={() => remove(s.slug)} />
          ))}
        </Animated.View>
      ) : null}

      <Text variant="caption" muted accessibilityLiveRegion="polite" testID="skill-count">
        {value.length === 0 ? t('skills.empty', { max }) : t('skills.countWithMax', { count: value.length, max })}
      </Text>

      <TextField
        ref={inputRef}
        label={t('skills.searchLabel')}
        value={query}
        onChangeText={(text) => {
          setQuery(text);
          if (notice) setNotice(null);
        }}
        placeholder={t('skills.searchPlaceholder')}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={80}
        returnKeyType="done"
        submitBehavior="submit"
        onSubmitEditing={submit}
        error={fieldError}
        testID="skill-search"
      />

      {notice ? (
        <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(100)}>
          <Text variant="caption" color={colors.accent} accessibilityLiveRegion="polite">
            {notice}
          </Text>
        </Animated.View>
      ) : null}

      {catalog.status === 'error' ? (
        <View style={[styles.offline, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]} accessibilityRole="alert">
          <View style={styles.flex}>
            <Text variant="label">{catalog.error}</Text>
            <Text variant="caption" muted>
              {t('skills.offlineHint')}
            </Text>
          </View>
          <Pressable
            onPress={catalog.retry}
            accessibilityRole="button"
            accessibilityLabel={t('skills.retryA11y')}
            hitSlop={8}
            style={({ pressed }) => [styles.retry, { borderColor: colors.primary, opacity: pressed ? 0.6 : 1 }]}
          >
            <Text variant="label" color={colors.primary}>
              {t('skills.retry')}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {!trimmed ? (
        catalog.status === 'loading' ? (
          <SkeletonChips />
        ) : suggestions.length > 0 ? (
          <Animated.View entering={FadeIn.duration(200)} style={styles.section}>
            <Text variant="label" muted>
              {suggestFamily ? t('skills.suggested') : t('skills.popular')}
            </Text>
            <View style={styles.chips}>
              {suggestions.map((s) => (
                <SuggestionChip key={s.slug} skill={s} onPress={() => addStandard(s)} disabled={atMax} />
              ))}
            </View>
          </Animated.View>
        ) : null
      ) : (
        <View style={[styles.list, { borderColor: colors.border, backgroundColor: colors.surface }]} accessibilityLabel={t('skills.resultsA11y')}>
          {suggestion ? (
            <ResultRow
              testID="did-you-mean"
              onPress={() => addStandard(suggestion)}
              label={
                selected.has(suggestion.slug)
                  ? t('skills.didYouMeanAddedA11y', { name: suggestion.name })
                  : t('skills.didYouMeanAddA11y', { name: suggestion.name })
              }
              selected={selected.has(suggestion.slug)}
              disabled={atMax || selected.has(suggestion.slug)}
            >
              <Text muted>
                <Trans
                  t={t}
                  i18nKey="skills.didYouMean"
                  values={{ name: suggestion.name }}
                  components={{ name: <Text variant="label" color={colors.primary} style={styles.big} /> }}
                />
              </Text>
              {selected.has(suggestion.slug) ? (
                <Text variant="label" color={colors.success} style={styles.trailing}>
                  {t('skills.added')}
                </Text>
              ) : null}
            </ResultRow>
          ) : null}

          {results.map(({ skill }) => {
            const isOn = selected.has(skill.slug);
            return (
              <ResultRow
                key={skill.id}
                onPress={() => toggle(skill)}
                label={
                  skill.category
                    ? t(isOn ? 'skills.removeWithCategoryA11y' : 'skills.addWithCategoryA11y', { name: skill.name, category: skill.category })
                    : t(isOn ? 'skills.removeA11y' : 'skills.addA11y', { name: skill.name })
                }
                selected={isOn}
                disabled={!isOn && atMax}
              >
                <View style={styles.flex}>
                  <Text numberOfLines={2}>{skill.name}</Text>
                  {skill.category ? (
                    <Text variant="caption" muted numberOfLines={1}>
                      {skill.category}
                    </Text>
                  ) : null}
                </View>
                <Text variant="label" color={isOn ? colors.success : colors.primary}>
                  {isOn ? t('skills.added') : '+'}
                </Text>
              </ResultRow>
            );
          })}

          {catalog.status === 'loading' ? <SkeletonRow /> : null}

          {showAddRow && custom?.ok ? (
            <ResultRow testID="add-custom" onPress={addCustom} label={t('skills.addCustomA11y', { name: custom.name })} disabled={atMax}>
              <Text variant="label" color={colors.primary} style={styles.flex} numberOfLines={2}>
                {t('skills.addCustom', { name: cleanSkillName(query) })}
              </Text>
            </ResultRow>
          ) : null}

          {customAlreadyPicked ? (
            <View style={styles.row}>
              <Text muted>{t('skills.alreadyPicked')}</Text>
            </View>
          ) : null}

          {!showAddRow && !customAlreadyPicked && !suggestion && results.length === 0 && catalog.status !== 'loading' ? (
            <View style={styles.row}>
              <Text muted>{t('skills.noMatches')}</Text>
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

function SelectedChip({ skill, onRemove }: { skill: PickedSkill; onRemove: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  return (
    <Animated.View
      entering={ZoomIn.springify().damping(14).stiffness(220)}
      exiting={FadeOut.duration(140)}
      layout={LinearTransition.springify().damping(18)}
    >
      <Pressable
        onPress={onRemove}
        accessibilityRole="button"
        accessibilityLabel={t('skills.removeA11y', { name: skill.name })}
        hitSlop={4}
        style={({ pressed }) => [styles.chip, { backgroundColor: colors.primary, opacity: pressed ? 0.75 : 1 }]}
      >
        <Text variant="label" color={colors.primaryText} numberOfLines={1} style={styles.chipText}>
          {skill.name}
        </Text>
        <Text variant="label" color={colors.primaryText} importantForAccessibility="no">
          {'✕'}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

function SuggestionChip({ skill, onPress, disabled }: { skill: SkillEntry; onPress: () => void; disabled: boolean }) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={t('skills.addA11y', { name: skill.name })}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: pressed ? colors.primarySoft : colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      <Text variant="label" color={colors.primary} importantForAccessibility="no">
        {'+'}
      </Text>
      <Text variant="label" numberOfLines={1} style={styles.chipText}>
        {skill.name}
      </Text>
    </Pressable>
  );
}

function ResultRow({
  children,
  onPress,
  label,
  selected,
  disabled,
  testID,
}: {
  children: ReactNode;
  onPress: () => void;
  label: string;
  selected?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <Animated.View entering={FadeInDown.duration(160)}>
      <Pressable
        testID={testID}
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: !!selected, disabled: !!disabled }}
        style={({ pressed }) => [
          styles.row,
          { backgroundColor: pressed ? colors.surfaceAlt : 'transparent', opacity: disabled ? 0.5 : 1 },
        ]}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

function usePulse() {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(0.55);
  useEffect(() => {
    if (!reduceMotion) opacity.set(withRepeat(withTiming(1, { duration: 700 }), -1, true));
  }, [opacity, reduceMotion]);
  return useAnimatedStyle(() => ({ opacity: opacity.value }));
}

const SKELETON_WIDTHS = [72, 96, 64, 110, 84, 70, 124, 90];

function SkeletonChips() {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  const pulse = usePulse();
  return (
    <Animated.View
      style={[styles.chips, pulse]}
      accessible
      accessibilityLabel={t('skills.loading')}
      accessibilityRole="progressbar"
      testID="skill-skeleton"
    >
      {SKELETON_WIDTHS.map((w, i) => (
        <View key={i} style={[styles.skeletonChip, { width: w, backgroundColor: colors.surfaceAlt }]} />
      ))}
    </Animated.View>
  );
}

function SkeletonRow() {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  const pulse = usePulse();
  return (
    <Animated.View style={[styles.row, pulse]} accessible accessibilityLabel={t('skills.loading')} accessibilityRole="progressbar">
      <View style={[styles.skeletonLine, { backgroundColor: colors.surfaceAlt }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  flex: { flex: 1 },
  section: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    minHeight: 40,
    paddingHorizontal: spacing.md + 2,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    maxWidth: 280,
  },
  chipText: { flexShrink: 1 },
  list: { borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  big: { fontSize: 16 },
  trailing: { marginLeft: 'auto' },
  offline: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1 },
  retry: { borderWidth: 1.5, borderRadius: radius.pill, paddingHorizontal: spacing.lg, minHeight: 40, justifyContent: 'center' },
  skeletonChip: { height: 40, borderRadius: radius.pill },
  skeletonLine: { height: 16, width: '60%', borderRadius: radius.sm },
});

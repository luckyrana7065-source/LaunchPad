import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import type { InputRef } from '@/components/ui/input';
import { Skeleton, SkeletonBlock } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { useSkillCatalog } from './catalog';
import { cleanSkillName, validateCustomSkill } from './custom-skill';
import { didYouMean, MatchTier, searchSkills, suggestSkills, type SkillEntry } from './search';
import { easeOut, settle } from '@/components/ui/calm-motion';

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
/** Skill chip height; hitSlop brings the touch area to minTouch. */
const CHIP_HEIGHT = 40;
const CHIP_SLOP = (minTouch - CHIP_HEIGHT) / 2;
/** Result row height. */
const ROW_HEIGHT = 52;

/**
 * Searchable skill chips backed by public.skills (name + aliases), with
 * "Did you mean…" for typos and "+ Add '<text>'" for custom skills
 * (saved later via the add_skill RPC). Custom adding keeps working offline.
 */
export function SkillPicker({ value, onChange, suggestFamily, max = 30 }: SkillPickerProps) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  const catalog = useSkillCatalog();
  const inputRef = useRef<InputRef>(null);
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
  const noMatches = !!trimmed && !showAddRow && !customAlreadyPicked && !suggestion && results.length === 0 && catalog.status !== 'loading';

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
        <Animated.View layout={settle} style={styles.chips}>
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
        <Animated.View entering={FadeIn.duration(motion.fast)} exiting={FadeOut.duration(motion.fast)}>
          {/* Needs attention, not an error: already in the list, or at the limit. */}
          <Text variant="caption" color={colors.warning} accessibilityLiveRegion="polite">
            {notice}
          </Text>
        </Animated.View>
      ) : null}

      {catalog.status === 'error' ? (
        <View style={styles.section} testID="skill-error">
          <ErrorBanner message={catalog.error} onRetry={catalog.retry} />
          <Text variant="caption" muted>
            {t('skills.offlineHint')}
          </Text>
        </View>
      ) : null}

      {!trimmed ? (
        catalog.status === 'loading' ? (
          <SkeletonChips />
        ) : suggestions.length > 0 ? (
          <Animated.View entering={FadeIn.duration(motion.base)} style={styles.section}>
            <Text variant="label" muted accessibilityRole="header">
              {suggestFamily ? t('skills.suggested') : t('skills.popular')}
            </Text>
            <View style={styles.chips}>
              {suggestions.map((s) => (
                <SuggestionChip key={s.slug} skill={s} onPress={() => addStandard(s)} disabled={atMax} />
              ))}
            </View>
          </Animated.View>
        ) : null
      ) : noMatches ? (
        <View accessibilityLiveRegion="polite" testID="skill-no-matches">
          <EmptyState
            art="magnifier"
            title={t('skills.noMatchesTitle')}
            body={t('skills.noMatches')}
            actionLabel={t('skills.clearSearch')}
            onAction={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
          />
        </View>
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
                  components={{ name: <Text variant="button" color={colors.primary} /> }}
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

        </View>
      )}
    </View>
  );
}

/** A skill just added: it fades in while its neighbours slide over (settle), no zoom. */
const chipIn = FadeIn.duration(motion.base).easing(easeOut);

function SelectedChip({ skill, onRemove }: { skill: PickedSkill; onRemove: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  return (
    <Animated.View
      entering={chipIn}
      exiting={FadeOut.duration(motion.fast)}
      layout={settle}
    >
      <Pressable
        onPress={onRemove}
        accessibilityRole="button"
        accessibilityLabel={t('skills.removeA11y', { name: skill.name })}
        hitSlop={CHIP_SLOP}
        style={({ pressed }) => [styles.chip, { backgroundColor: colors.primary, opacity: pressed ? 0.75 : 1 }]}
      >
        <Text variant="label" color={colors.primaryText} numberOfLines={1} style={styles.chipText}>
          {skill.name}
        </Text>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Text variant="label" color={colors.primaryText}>
            {'✕'}
          </Text>
        </View>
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
      hitSlop={CHIP_SLOP}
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
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text variant="label" color={colors.primary}>
          {'+'}
        </Text>
      </View>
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
    <Animated.View entering={FadeInDown.duration(motion.fast)}>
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

const SKELETON_WIDTHS = [72, 96, 64, 110, 84, 70, 124, 90];

/** Shaped like the suggestion chips while the catalog loads. */
function SkeletonChips() {
  const { t } = useTranslation('onboarding');
  return (
    <Skeleton label={t('skills.loading')} testID="skill-skeleton">
      <View style={styles.chips}>
        {SKELETON_WIDTHS.map((w, i) => (
          <SkeletonBlock key={i} width={w} height={CHIP_HEIGHT} round />
        ))}
      </View>
    </Skeleton>
  );
}

/** One result row while the catalog loads. */
function SkeletonRow() {
  const { t } = useTranslation('onboarding');
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        <Skeleton label={t('skills.loading')}>
          <SkeletonBlock width="60%" height={spacing.lg} />
        </Skeleton>
      </View>
    </View>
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
    gap: spacing.sm,
    minHeight: CHIP_HEIGHT,
    paddingHorizontal: spacing.md,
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
    minHeight: ROW_HEIGHT,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  trailing: { marginLeft: 'auto' },
});

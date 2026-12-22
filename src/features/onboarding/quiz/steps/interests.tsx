import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Skeleton, SkeletonBlock } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { loadRoles } from '@/features/career/api';
import { SkillPicker } from '@/features/skills/skill-picker';
import { toFriendlyError } from '@/lib/errors';
import { minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { InterestSwipeDeck } from '../../interest-swipe-deck';
import { INTEREST_CARDS, WORK_VALUES, type InterestCard, type Role } from '../../types';
import { Chip, ChipGroup } from '../components/chip';
import { ChoiceCard } from '../components/choice-card';
import { cleanCustomRole, customRoleProblem, matchingCatalogRole } from '../custom-role';
import { LIMITS } from '../schema';
import { MAX_WORK_VALUES } from '../steps';
import type { StepProps } from './types';

export function SkillsStep({ answers, dispatch }: StepProps) {
  return (
    <SkillPicker
      value={answers.skills}
      onChange={(skills) => dispatch({ type: 'patch', patch: { skills } })}
      max={LIMITS.skills}
    />
  );
}

export function InterestsStep({ answers, dispatch, cards, onComplete }: StepProps & { cards: InterestCard[]; onComplete: () => void }) {
  const { t } = useTranslation('onboarding');
  const done = INTEREST_CARDS.filter((c) => answers.riasecSwipes[c.id] !== undefined).length;
  return (
    <View style={styles.section}>
      <InterestSwipeDeck
        cards={cards}
        value={answers.riasecSwipes}
        onChange={(riasecSwipes) => dispatch({ type: 'patch', patch: { riasecSwipes } })}
        onComplete={onComplete}
      />
      <Text variant="caption" muted center accessibilityLiveRegion="polite">
        {t('interests.answered', { done, total: INTEREST_CARDS.length })}
      </Text>
    </View>
  );
}

export function ValuesStep({ answers, dispatch }: StepProps) {
  const { t } = useTranslation('onboarding');
  const picked = answers.workValues;
  const full = picked.length >= MAX_WORK_VALUES;
  return (
    <View style={styles.section}>
      <View style={styles.list}>
        {WORK_VALUES.map((v, i) => {
          const rank = picked.indexOf(v.id);
          const selected = rank !== -1;
          return (
            <ChoiceCard
              key={v.id}
              index={i}
              role="checkbox"
              emoji={v.emoji}
              label={t(`options.values.${v.id}`)}
              description={selected ? t('values.rank', { rank: rank + 1 }) : undefined}
              badge={selected ? String(rank + 1) : undefined}
              selected={selected}
              disabled={full && !selected}
              onPress={() => dispatch({ type: 'toggleWorkValue', id: v.id })}
              testID={`value-${v.id}`}
            />
          );
        })}
      </View>
      <Text variant="caption" muted center accessibilityLiveRegion="polite">
        {picked.length === 0
          ? t('values.pickOne')
          : full
            ? t('values.full')
            : t('values.progress', { picked: picked.length, max: MAX_WORK_VALUES })}
      </Text>
    </View>
  );
}

type RolesState =
  | { status: 'loading' }
  | { status: 'ready'; roles: Role[] }
  /** No roles in the catalog yet. */
  | { status: 'unavailable' }
  | { status: 'error'; message: string };

/** Chip widths for the loading placeholder. */
const SKELETON_CHIPS = [120, 96, 140, 88, 112, 132, 100, 76];

// Cached for the session so going Back and forth doesn't refetch.
let rolesPromise: Promise<Role[]> | null = null;
function getRoles(): Promise<Role[]> {
  rolesPromise ??= loadRoles().catch((e: unknown) => {
    rolesPromise = null;
    throw e;
  });
  return rolesPromise;
}

export function RolesStep({ answers, dispatch }: StepProps) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  const [state, setState] = useState<RolesState>({ status: 'loading' });
  const [query, setQuery] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getRoles()
      .then((roles) => active && setState(roles.length ? { status: 'ready', roles } : { status: 'unavailable' }))
      .catch((e: unknown) => active && setState({ status: 'error', message: toFriendlyError(e).message }));
    return () => {
      active = false;
    };
  }, [attempt]);

  const retry = () => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  };

  if (state.status === 'loading') {
    return (
      <Skeleton label={t('roles.loading')} testID="roles-skeleton">
        <View style={styles.chips}>
          {SKELETON_CHIPS.map((w, i) => (
            <SkeletonBlock key={i} width={w} height={minTouch} round />
          ))}
        </View>
      </Skeleton>
    );
  }

  // The step is optional, so a failed load never blocks: offer Try again, and say they can go on.
  const unavailableNote = (
    <Animated.View entering={FadeIn.duration(motion.base)} style={[styles.note, { backgroundColor: colors.primarySoft }]}>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text variant="title">{'🧭'}</Text>
      </View>
      <Text variant="label" color={colors.primary} style={styles.noteText}>
        {t('roles.unavailable')}
      </Text>
    </Animated.View>
  );

  if (state.status === 'error') {
    return (
      <View style={styles.section}>
        <ErrorBanner message={state.message} onRetry={retry} />
        {unavailableNote}
      </View>
    );
  }

  if (state.status === 'unavailable') return unavailableNote;

  const picked = answers.interestedRoleIds;
  const custom = answers.customRoles;
  const total = picked.length + custom.length;
  const full = total >= LIMITS.roles;
  const q = query.trim().toLowerCase();
  const roles = [...state.roles]
    .sort((a, b) => a.title.localeCompare(b.title))
    .filter((r) => !q || picked.includes(r.id) || r.title.toLowerCase().includes(q) || r.family.toLowerCase().includes(q));

  // Offer their own words when what they typed isn't a role in the list.
  const typed = cleanCustomRole(query);
  const catalogMatch = typed ? matchingCatalogRole(typed, state.roles) : undefined;
  const problem = typed && !catalogMatch ? customRoleProblem(typed, { customRoles: custom, interestedRoleIds: picked }) : null;
  const canAdd = typed.length > 0 && !catalogMatch && problem === null;
  const addOwn = () => {
    if (!canAdd) return;
    dispatch({ type: 'addCustomRole', name: typed });
    setQuery('');
  };

  return (
    <View style={styles.section}>
      {state.roles.length > 12 ? (
        <TextField
          label={t('roles.searchLabel')}
          value={query}
          onChangeText={setQuery}
          placeholder={t('roles.searchPlaceholder')}
          autoCorrect={false}
          maxLength={LIMITS.customRoleMax + 20}
          returnKeyType="done"
          onSubmitEditing={addOwn}
        />
      ) : null}
      <ChipGroup label={t('roles.groupA11y')}>
        {custom.map((name) => (
          <Chip
            key={`own-${name}`}
            label={name}
            selected
            onPress={() => dispatch({ type: 'removeCustomRole', name })}
            testID={`role-own-${name}`}
          />
        ))}
        {roles.map((r) => {
          const selected = picked.includes(r.id);
          return (
            <Chip
              key={r.id}
              label={r.title}
              selected={selected}
              disabled={full && !selected}
              onPress={() => dispatch({ type: 'toggleRole', id: r.id })}
              testID={`role-${r.id}`}
            />
          );
        })}
      </ChipGroup>
      {roles.length === 0 ? (
        <Text muted center accessibilityLiveRegion="polite">
          {t('roles.noMatch', { query: query.trim() })}
        </Text>
      ) : null}
      {typed.length >= LIMITS.customRoleMin && !catalogMatch ? (
        <View style={styles.own}>
          <Button
            title={t('roles.addOwn', { role: typed })}
            variant="secondary"
            onPress={addOwn}
            disabled={!canAdd}
            accessibilityHint={t('roles.addOwnHint')}
            testID="role-add-own"
          />
          {problem ? (
            <Text variant="caption" muted center accessibilityLiveRegion="polite">
              {t(`roles.ownProblem.${problem}`, { min: LIMITS.customRoleMin, max: LIMITS.customRoleMax, own: LIMITS.customRoles, total: LIMITS.roles })}
            </Text>
          ) : null}
        </View>
      ) : null}
      <Text variant="caption" muted center accessibilityLiveRegion="polite">
        {full ? t('roles.max', { max: LIMITS.roles }) : t('roles.picked', { picked: total })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  section: { gap: spacing.xl },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg },
  noteText: { flex: 1 },
  own: { gap: spacing.sm },
});

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { loadRoles } from '@/features/career/api';
import { SkillPicker } from '@/features/skills/skill-picker';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { InterestSwipeDeck } from '../../interest-swipe-deck';
import { INTEREST_CARDS, WORK_VALUES, type InterestCard, type Role } from '../../types';
import { Chip, ChipGroup } from '../components/chip';
import { ChoiceCard } from '../components/choice-card';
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

type RolesState = { status: 'loading' } | { status: 'ready'; roles: Role[] } | { status: 'unavailable' };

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

  useEffect(() => {
    let active = true;
    getRoles()
      .then((roles) => active && setState(roles.length ? { status: 'ready', roles } : { status: 'unavailable' }))
      .catch(() => active && setState({ status: 'unavailable' }));
    return () => {
      active = false;
    };
  }, []);

  if (state.status === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} accessibilityLabel={t('roles.loading')} />
      </View>
    );
  }

  if (state.status === 'unavailable') {
    return (
      <Animated.View entering={FadeIn} style={[styles.note, { backgroundColor: colors.primarySoft }]}>
        <Text style={styles.noteEmoji}>{'🧭'}</Text>
        <Text variant="label" color={colors.primary} style={styles.noteText}>
          {t('roles.unavailable')}
        </Text>
      </Animated.View>
    );
  }

  const picked = answers.interestedRoleIds;
  const full = picked.length >= LIMITS.roles;
  const q = query.trim().toLowerCase();
  const roles = [...state.roles]
    .sort((a, b) => a.title.localeCompare(b.title))
    .filter((r) => !q || picked.includes(r.id) || r.title.toLowerCase().includes(q) || r.family.toLowerCase().includes(q));

  return (
    <View style={styles.section}>
      {state.roles.length > 12 ? (
        <TextField
          label={t('roles.searchLabel')}
          value={query}
          onChangeText={setQuery}
          placeholder={t('roles.searchPlaceholder')}
          autoCorrect={false}
        />
      ) : null}
      <ChipGroup label={t('roles.groupA11y')}>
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
        <Text muted center>
          {t('roles.noMatch', { query: query.trim() })}
        </Text>
      ) : null}
      <Text variant="caption" muted center accessibilityLiveRegion="polite">
        {full ? t('roles.max', { max: LIMITS.roles }) : t('roles.picked', { picked: picked.length })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  section: { gap: spacing.xl },
  center: { paddingVertical: spacing.xxxl, alignItems: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg },
  noteEmoji: { fontSize: 28, lineHeight: 34 },
  noteText: { flex: 1 },
});

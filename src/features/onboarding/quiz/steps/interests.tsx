import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { Art } from '@/components/ui/art';
import { markIn, settle } from '@/components/ui/calm-motion';
import { ErrorBanner } from '@/components/ui/error-banner';
import { PictureTiles } from '@/components/ui/picture-tile';
import { Skeleton, SkeletonBlock } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { roleCatalog } from '@/features/career/api';
import { familyLabel } from '@/features/career/components/format';
import { familyArt, groupByFamily } from '@/features/career/family-art';
import { Sheet } from '@/features/resume/components/sheet';
import { SkillPicker } from '@/features/skills/skill-picker';
import { toFriendlyError } from '@/lib/errors';
import { useResource } from '@/lib/store/use-resource';
import { minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { InterestSwipeDeck } from '../../interest-swipe-deck';
import { INTEREST_CARDS, WORK_VALUES, type InterestCard, type Role } from '../../types';
import { familyScene, OwnRole } from '../scenes/families';
import { ScenePlayer } from '../scenes/kit';
import { VALUE_SCENES } from '../scenes/values';
import { AddRole } from '../components/add-role';
import { Chip, ChipGroup } from '../components/chip';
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
      <PictureTiles
        columns={2}
        radio={false}
        tiles={WORK_VALUES.map((v, i) => {
          const rank = picked.indexOf(v.id);
          const selected = rank !== -1;
          const label = t(`options.values.${v.id}`);
          return {
            id: v.id,
            role: 'checkbox',
            visual: (size: number) => <ScenePlayer scene={VALUE_SCENES[v.id]} size={size} selected={selected} index={i} />,
            label,
            accessibilityLabel: selected ? `${label}. ${t('values.rank', { rank: rank + 1 })}` : label,
            badge: selected ? String(rank + 1) : undefined,
            selected,
            disabled: full && !selected,
            onPress: () => dispatch({ type: 'toggleWorkValue', id: v.id }),
            testID: `value-${v.id}`,
          };
        })}
      />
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

/** Chip widths for the loading placeholder. */
const SKELETON_CHIPS = [120, 96, 140, 88, 112, 132, 100, 76];

/** The roles in a field may take up this much of the screen before they scroll. */
const SHEET_LIST = 0.42;

/** Fields of work as pictures. Tapping one opens its roles; searching looks through all of them. */
export function RolesStep({ answers, dispatch }: StepProps) {
  const { colors } = useTheme();
  const { t } = useTranslation(['onboarding', 'common']);
  const { height } = useWindowDimensions();
  const [family, setFamily] = useState<string | null>(null);
  /**
   * The sheet shows the form for their own role instead of a field's list: from a field's "Not here?"
   * (Back returns to its list), or from "Something else" (no field: Back closes the sheet).
   */
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const { data: roles, error, loading, reload } = useResource(roleCatalog);

  if (!roles && (loading || error === undefined)) {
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
      <Art name="compass" size={56} float />
      <Text variant="label" color={colors.primary} style={styles.noteText}>
        {t('roles.unavailable')}
      </Text>
    </Animated.View>
  );

  if (!roles) {
    return (
      <View style={styles.section}>
        <ErrorBanner message={toFriendlyError(error).message} onRetry={reload} />
        {unavailableNote}
      </View>
    );
  }

  // No roles in the catalog yet.
  if (roles.length === 0) return unavailableNote;

  const picked = answers.interestedRoleIds;
  const custom = answers.customRoles;
  const total = picked.length + custom.length;
  const full = total >= LIMITS.roles;
  const q = query.trim().toLowerCase();
  const matches = q ? [...roles].sort((a, b) => a.title.localeCompare(b.title)).filter((r) => r.title.toLowerCase().includes(q) || r.family.toLowerCase().includes(q) || familyLabel(r.family).toLowerCase().includes(q)) : [];
  const groups = groupByFamily(roles);
  const open = groups.find((g) => g.family === family);

  // Offer their own words when what they typed isn't a role in the list.
  const typed = cleanCustomRole(query);
  const catalogMatch = typed ? matchingCatalogRole(typed, roles) : undefined;
  const problem = typed && !catalogMatch ? customRoleProblem(typed, { customRoles: custom, interestedRoleIds: picked }) : null;
  const canAdd = typed.length > 0 && !catalogMatch && problem === null;
  const addOwn = () => {
    if (!canAdd) return;
    dispatch({ type: 'addCustomRole', name: typed });
    setQuery('');
  };

  const roleChip = (r: Role) => {
    const selected = picked.includes(r.id);
    return <Chip key={r.id} label={r.title} selected={selected} disabled={full && !selected} onPress={() => dispatch({ type: 'toggleRole', id: r.id })} testID={`role-${r.id}`} />;
  };
  const ownChip = (name: string, id: string) => (
    <Chip key={`own-${name}`} label={name} selected onPress={() => dispatch({ type: 'removeCustomRole', name })} testID={`${id}-${name}`} />
  );
  const closeSheet = () => {
    setFamily(null);
    setAdding(false);
  };
  const count = (
    <Text variant="caption" muted center accessibilityLiveRegion="polite">
      {full ? t('roles.max', { max: LIMITS.roles }) : t('roles.pickedOf', { picked: total, max: LIMITS.roles })}
    </Text>
  );

  return (
    <View style={styles.section}>
      <TextField
        label={t('roles.searchLabel')}
        value={query}
        onChangeText={setQuery}
        placeholder={t('roles.searchPlaceholder')}
        autoCorrect={false}
        maxLength={LIMITS.customRoleMax + 20}
        returnKeyType="done"
        onSubmitEditing={addOwn}
        testID="role-search"
      />
      {/* Picked roles fade in above, and what's below glides down to make room, rather than jumping. */}
      {total > 0 ? (
        <Animated.View entering={markIn} layout={settle}>
          <ChipGroup label={t('roles.pickedA11y')}>
            {custom.map((name) => ownChip(name, 'role-own'))}
            {roles
              .filter((r) => picked.includes(r.id))
              .map((r) => (
                <Chip key={r.id} label={r.title} selected onPress={() => dispatch({ type: 'toggleRole', id: r.id })} testID={`role-picked-${r.id}`} />
              ))}
          </ChipGroup>
        </Animated.View>
      ) : null}
      {q ? (
        <>
          <ChipGroup label={t('roles.groupA11y')}>{matches.filter((r) => !picked.includes(r.id)).map(roleChip)}</ChipGroup>
          {matches.length === 0 ? (
            <Text muted center accessibilityLiveRegion="polite">
              {t('roles.noMatch', { query: query.trim() })}
            </Text>
          ) : null}
        </>
      ) : (
        <Animated.View layout={settle}>
          <PictureTiles
            columns={3}
            radio={false}
            label={t('roles.groupA11y')}
            tiles={[
              ...groups.map((g, i) => {
                const chosen = g.roles.filter((r) => picked.includes(r.id)).length;
                const label = familyLabel(g.family);
                const scene = familyScene(g.family);
                return {
                  id: g.family,
                  role: 'button' as const,
                  art: familyArt(g.family),
                  visual: scene ? (size: number) => <ScenePlayer scene={scene} size={size} selected={chosen > 0} index={i} /> : undefined,
                  label,
                  accessibilityLabel: chosen ? `${label}. ${t('roles.picked', { picked: chosen })}` : label,
                  accessibilityHint: t('roles.familyHint'),
                  selected: chosen > 0,
                  badge: chosen > 0 ? String(chosen) : undefined,
                  onPress: () => setFamily(g.family),
                  testID: `family-${g.family}`,
                };
              }),
              {
                id: 'own',
                role: 'button' as const,
                art: 'bulb' as const,
                visual: (size: number) => <ScenePlayer scene={OwnRole} size={size} index={groups.length} />,
                label: t('roles.somethingElse'),
                note: t('roles.somethingElseNote'),
                selected: false,
                // The form in a sheet, above the keyboard. Not the search box: that is at the top of the
                // question, out of sight once they have scrolled down to this tile, and on an iPhone
                // the page doesn't scroll to it, so they typed without seeing where.
                onPress: () => setAdding(true),
                testID: 'family-own',
              },
            ]}
          />
        </Animated.View>
      )}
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
      {count}

      <Sheet
        visible={!!open || adding}
        onClose={closeSheet}
        title={adding ? t('roles.addTitle') : open ? familyLabel(open.family) : undefined}
        subtitle={adding ? undefined : t('roles.sheetSubtitle')}
      >
        {adding ? (
          // Added: close the sheet, so the role shows where their picks are. Back: the field's roles again, or out.
          <AddRole answers={answers} roles={roles} dispatch={dispatch} onAdded={closeSheet} onDone={() => setAdding(false)} />
        ) : (
          <>
            {/* Only this field's roles. Their own roles belong to no field: they show with the picks, above the fields. */}
            <ScrollView style={{ maxHeight: height * SHEET_LIST }} contentContainerStyle={styles.sheetList}>
              <ChipGroup label={open ? t('roles.fieldA11y', { field: familyLabel(open.family) }) : undefined}>{open?.roles.map(roleChip)}</ChipGroup>
            </ScrollView>
            {full ? null : custom.length >= LIMITS.customRoles ? (
              <Text variant="caption" muted center>
                {t('roles.ownProblem.full', { own: LIMITS.customRoles, total: LIMITS.roles })}
              </Text>
            ) : (
              <Button title={t('roles.addYours')} variant="secondary" onPress={() => setAdding(true)} testID="family-add" />
            )}
            {count}
            <Button title={t('common:actions.done')} onPress={closeSheet} testID="family-done" />
          </>
        )}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.xl },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg },
  noteText: { flex: 1 },
  own: { gap: spacing.sm },
  sheetList: { paddingBottom: spacing.xs },
});

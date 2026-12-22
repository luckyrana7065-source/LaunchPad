import { Ionicons } from '@expo/vector-icons';
import { LIMITS, type ResumeSkillGroup } from '@contracts/resume.ts';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ZoomIn, ZoomOut, LinearTransition } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { myBadges } from '@/features/sprints/api';
import { useResource } from '@/lib/store/use-resource';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { AddButton } from '../add-button';
import { useEditor } from '../editor-context';
import { Field } from '../fields';
import { SortableList } from '../drag/sortable';
import { ItemShell } from '../item-shell';

/** Chips are 36pt tall (20pt label + 2 × 8pt padding); hitSlop brings the touch target to 44pt. */
const CHIP_SLOP = (minTouch - 36) / 2;

const norm = (s: string) => s.trim().toLowerCase();

/** Skill names (normalised) the person has a badge for. */
function useVerified(): Set<string> {
  const badges = useResource(myBadges);
  return useMemo(() => new Set((badges.data ?? []).map((b) => norm(b.name))), [badges.data]);
}

function SkillChip({ label, verified, onRemove }: { label: string; verified: boolean; onRemove: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  return (
    <Animated.View entering={ZoomIn.duration(motion.fast)} exiting={ZoomOut.duration(motion.fast)} layout={LinearTransition.duration(motion.base)}>
      <Pressable
        onPress={() => {
          haptic.tap();
          onRemove();
        }}
        accessibilityRole="button"
        accessibilityLabel={verified ? t('skills.removeVerifiedA11y', { skill: label }) : t('skills.removeA11y', { skill: label })}
        hitSlop={CHIP_SLOP}
        style={({ pressed }) => [styles.chip, { backgroundColor: verified ? colors.successSoft : colors.primarySoft, opacity: pressed ? 0.7 : 1 }]}
      >
        {verified ? <Ionicons name="ribbon" size={iconSize.sm} color={colors.success} /> : null}
        <Text variant="label" color={colors.primary}>
          {label}
        </Text>
        <Ionicons name="close" size={iconSize.sm} color={colors.primary} />
      </Pressable>
    </Animated.View>
  );
}

function GroupEditor({ group, index, verified }: { group: ResumeSkillGroup; index: number; verified: Set<string> }) {
  const { colors } = useTheme();
  const { dispatch } = useEditor();
  const { t } = useTranslation('resume');
  const [draft, setDraft] = useState('');
  const full = group.items.length >= LIMITS.skillsPerGroup;
  const add = () => {
    // "Excel, SQL, Canva" adds three skills at once.
    for (const value of draft.split(/[,;\n]/)) {
      if (value.trim()) dispatch({ type: 'addSkill', group: index, value });
    }
    setDraft('');
  };
  return (
    <>
      <Field
        label={t('skills.groupName')}
        value={group.label}
        onChangeText={(label) => dispatch({ type: 'updateItem', section: 'skills', index, patch: { label } })}
        maxLength={40}
        placeholder={t('skills.groupNamePlaceholder')}
      />
      <View style={styles.chips}>
        {group.items.map((s, k) => (
          <SkillChip key={`${s}-${k}`} label={s} verified={verified.has(norm(s))} onRemove={() => dispatch({ type: 'removeSkill', group: index, skill: k })} />
        ))}
      </View>
      <Field
        label={full ? t('skills.maxInGroup', { max: LIMITS.skillsPerGroup }) : t('skills.addSkill')}
        value={draft}
        onChangeText={setDraft}
        editable={!full}
        maxLength={200}
        placeholder={t('skills.addSkillPlaceholder')}
        returnKeyType="done"
        blurOnSubmit={false}
        onSubmitEditing={add}
        right={
          draft.trim() ? (
            <Pressable onPress={add} accessibilityRole="button" accessibilityLabel={t('skills.addSkillA11y')} hitSlop={(minTouch - iconSize.lg) / 2}>
              <Ionicons name="add-circle" size={iconSize.lg} color={colors.primary} />
            </Pressable>
          ) : null
        }
      />
    </>
  );
}

export function SkillsSection({ groups }: { groups: ResumeSkillGroup[] }) {
  const { colors } = useTheme();
  const { dispatch, keys, missingKeywords } = useEditor();
  const { t } = useTranslation('resume');
  const badges = useResource(myBadges);
  const verified = useVerified();
  // Badges not on this résumé yet: one tap adds them.
  const onResume = new Set(groups.flatMap((g) => g.items.map(norm)));
  const toAdd = (badges.data ?? []).filter((b) => !onResume.has(norm(b.name)));
  return (
    <View style={styles.wrap}>
      {toAdd.length ? (
        <Animated.View entering={FadeIn.duration(motion.base)} style={[styles.suggest, { backgroundColor: colors.successSoft, borderColor: colors.border }]} testID="resume-verified-skills">
          <Text variant="label">{t('skills.verifiedTitle')}</Text>
          <Text variant="caption">{t('skills.verifiedBody')}</Text>
          <View style={styles.chips}>
            {toAdd.map((b) => (
              <Pressable
                key={b.skillId}
                onPress={() => {
                  haptic.tap();
                  dispatch({ type: 'addKeywords', keywords: [b.name] });
                }}
                accessibilityRole="button"
                accessibilityLabel={t('skills.verifiedA11y', { skill: b.name })}
                hitSlop={CHIP_SLOP}
                style={({ pressed }) => [styles.chip, styles.suggestChip, { borderColor: colors.success, backgroundColor: colors.surface, opacity: pressed ? 0.7 : 1 }]}
                testID={`resume-add-verified-${b.skillId}`}
              >
                <Ionicons name="ribbon" size={iconSize.sm} color={colors.success} />
                <Text variant="label" color={colors.success}>
                  {b.name}
                </Text>
              </Pressable>
            ))}
          </View>
        </Animated.View>
      ) : null}
      {missingKeywords.length ? (
        <Animated.View entering={FadeIn.duration(motion.base)} style={[styles.suggest, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Text variant="label">{t('skills.suggestTitle')}</Text>
          <Text variant="caption" muted>
            {t('skills.suggestBody')}
          </Text>
          <View style={styles.chips}>
            {missingKeywords.slice(0, 15).map((k) => (
              <Pressable
                key={k}
                onPress={() => {
                  haptic.tap();
                  dispatch({ type: 'addKeywords', keywords: [k] });
                }}
                accessibilityRole="button"
                accessibilityLabel={t('skills.suggestA11y', { skill: k })}
                hitSlop={CHIP_SLOP}
                style={({ pressed }) => [styles.chip, styles.suggestChip, { borderColor: colors.primary, opacity: pressed ? 0.7 : 1 }]}
              >
                <Ionicons name="add" size={iconSize.sm} color={colors.primary} />
                <Text variant="label" color={colors.primary}>
                  {k}
                </Text>
              </Pressable>
            ))}
          </View>
        </Animated.View>
      ) : null}
      <SortableList count={groups.length} onMove={(from, to) => dispatch({ type: 'moveItem', section: 'skills', from, to })}>
        {groups.map((g, i) => (
          <ItemShell
            key={keys.skills[i] ?? i}
            label={g.label || t('skills.fallback', { n: i + 1 })}
            index={i}
            onRemove={() => dispatch({ type: 'removeItem', section: 'skills', index: i })}
          >
            <GroupEditor group={g} index={i} verified={verified} />
          </ItemShell>
        ))}
      </SortableList>
      <AddButton label={t('skills.addGroup')} count={groups.length} limit={LIMITS.skillGroups} onPress={() => dispatch({ type: 'addItem', section: 'skills' })} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.pill },
  suggest: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1 },
  suggestChip: { borderWidth: 1, borderStyle: 'dashed' },
});

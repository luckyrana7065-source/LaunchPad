import { Ionicons } from '@expo/vector-icons';
import { LIMITS, type ResumeSkillGroup } from '@contracts/resume.ts';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ZoomIn, ZoomOut, LinearTransition } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { AddButton } from '../add-button';
import { useEditor } from '../editor-context';
import { Field } from '../fields';
import { ItemShell } from '../item-shell';

function SkillChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  const { colors } = useTheme();
  return (
    <Animated.View entering={ZoomIn.duration(160)} exiting={ZoomOut.duration(120)} layout={LinearTransition}>
      <Pressable
        onPress={() => {
          haptic.tap();
          onRemove();
        }}
        accessibilityRole="button"
        accessibilityLabel={`Remove ${label}`}
        style={[styles.chip, { backgroundColor: colors.primarySoft }]}
      >
        <Text variant="caption" color={colors.primary} style={styles.chipText}>
          {label}
        </Text>
        <Ionicons name="close" size={13} color={colors.primary} />
      </Pressable>
    </Animated.View>
  );
}

function GroupEditor({ group, index }: { group: ResumeSkillGroup; index: number }) {
  const { colors } = useTheme();
  const { dispatch } = useEditor();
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
        label="Group name"
        value={group.label}
        onChangeText={(label) => dispatch({ type: 'updateItem', section: 'skills', index, patch: { label } })}
        maxLength={40}
        placeholder="Tools, Languages, Soft skills…"
      />
      <View style={styles.chips}>
        {group.items.map((s, k) => (
          <SkillChip key={`${s}-${k}`} label={s} onRemove={() => dispatch({ type: 'removeSkill', group: index, skill: k })} />
        ))}
      </View>
      <Field
        label={full ? `Max ${LIMITS.skillsPerGroup} skills in a group` : 'Add a skill'}
        value={draft}
        onChangeText={setDraft}
        editable={!full}
        maxLength={200}
        placeholder="e.g. Excel, SQL"
        returnKeyType="done"
        blurOnSubmit={false}
        onSubmitEditing={add}
        right={
          draft.trim() ? (
            <Pressable onPress={add} accessibilityRole="button" accessibilityLabel="Add skill" hitSlop={8}>
              <Ionicons name="add-circle" size={26} color={colors.primary} />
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
  return (
    <View style={styles.wrap}>
      {missingKeywords.length ? (
        <Animated.View entering={FadeIn} style={[styles.suggest, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Text variant="label">🎯 Skills your target job asks for</Text>
          <Text variant="caption" muted>
            Tap to add only the ones you really have. Recruiters will ask about them.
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
                accessibilityLabel={`Add ${k} to skills`}
                style={[styles.chip, styles.suggestChip, { borderColor: colors.primary }]}
              >
                <Ionicons name="add" size={13} color={colors.primary} />
                <Text variant="caption" color={colors.primary} style={styles.chipText}>
                  {k}
                </Text>
              </Pressable>
            ))}
          </View>
        </Animated.View>
      ) : null}
      {groups.map((g, i) => (
        <ItemShell
          key={keys.skills[i] ?? i}
          label={g.label || `Skill group ${i + 1}`}
          index={i}
          count={groups.length}
          onMove={(to) => dispatch({ type: 'moveItem', section: 'skills', from: i, to })}
          onRemove={() => dispatch({ type: 'removeItem', section: 'skills', index: i })}
        >
          <GroupEditor group={g} index={i} />
        </ItemShell>
      ))}
      <AddButton label="Add skill group" count={groups.length} limit={LIMITS.skillGroups} onPress={() => dispatch({ type: 'addItem', section: 'skills' })} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill },
  chipText: { fontWeight: '600' },
  suggest: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1 },
  suggestChip: { borderWidth: 1, borderStyle: 'dashed' },
});

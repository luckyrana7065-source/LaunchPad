import { Ionicons } from '@expo/vector-icons';
import type { ResumeSkillGroup } from '@contracts/resume.ts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { i18n } from '@/i18n';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { PillButton } from '../components/pill-button';
import { Sheet } from '../components/sheet';
import { fixActionKind, fixSection, profileLinkFromInput, skillGroupChoices, type FixActionKind, type GroupChoice } from './fixes';
import type { AtsEdit, AtsFixAction, AtsLinkKind } from './types';

const ICONS: Record<FixActionKind, keyof typeof Ionicons.glyphMap> = {
  add_keyword: 'add-circle-outline',
  add_link: 'link-outline',
  fill_placeholder: 'create-outline',
  improve_bullets: 'sparkles-outline',
  write_summary: 'sparkles-outline',
  go_to_section: 'arrow-forward-circle-outline',
};

/** "Add", "Fill in", "Go to Skills"… in the current language. */
export function fixLabel(fix: AtsFixAction): string {
  const kind = fixActionKind(fix);
  if (kind === 'go_to_section') return i18n.t('ats:fix.go_to_section', { section: i18n.t(`resume:sections.${fixSection(fix)}.title`) });
  return i18n.t(`ats:fix.${kind}`);
}

/** Fix pill height; hitSlop grows its touch area to minTouch. */
const FIX_HEIGHT = 32;

/** The tappable action of one tip. Its label says what will happen. */
export function FixButton({ fix, onPress, label, expanded }: { fix: AtsFixAction; onPress: () => void; label: string; expanded?: boolean }) {
  const { colors } = useTheme();
  const { t } = useTranslation('ats');
  const action = fixLabel(fix);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('panel.fixA11y', { action, label })}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      hitSlop={(minTouch - FIX_HEIGHT) / 2}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.fixBtn, { backgroundColor: colors.primarySoft, opacity: pressed ? 0.7 : 1 }]}
      testID={`ats-fix-${fixActionKind(fix)}`}
    >
      <Ionicons name={ICONS[fixActionKind(fix)]} size={iconSize.sm} color={colors.primary} />
      <Text variant="label" color={colors.primary}>
        {action}
      </Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Add a profile link, inline under the tip
// ---------------------------------------------------------------------------

const SITES: AtsLinkKind[] = ['linkedin', 'github'];

/** LinkedIn / GitHub choice and one input. Saves only when the link is valid and the user taps Add. */
export function LinkForm({ suggested, onAdd, onCancel }: { suggested: AtsLinkKind; onAdd: (edit: AtsEdit) => void; onCancel: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation(['ats', 'common']);
  const [site, setSite] = useState<AtsLinkKind>(suggested);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const res = profileLinkFromInput(site, value);
    if (!res.ok) {
      haptic.error();
      setError(t(`ats:link.errors.${res.error}`, { site: t(`ats:link.sites.${site}`) }));
      return;
    }
    haptic.success();
    onAdd({ kind: 'add_link', label: res.label, url: res.url });
  };
  return (
    <Animated.View entering={FadeInDown.duration(motion.base)} exiting={FadeOut.duration(motion.fast)} style={styles.form}>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t('ats:link.siteA11y')}>
        {SITES.map((s) => (
          <Chip
            key={s}
            role="radio"
            label={t(`ats:link.sites.${s}`)}
            selected={site === s}
            icon={<Ionicons name={s === 'linkedin' ? 'logo-linkedin' : 'logo-github'} size={iconSize.sm} color={site === s ? colors.primaryText : colors.text} />}
            onPress={() => {
              setSite(s);
              setError(null);
            }}
            testID={`ats-link-${s}`}
          />
        ))}
      </View>
      <TextField
        label={t('ats:link.label', { site: t(`ats:link.sites.${site}`) })}
        value={value}
        onChangeText={(v) => {
          setValue(v);
          setError(null);
        }}
        placeholder={t(`ats:link.placeholder.${site}`)}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        autoFocus
        returnKeyType="done"
        onSubmitEditing={submit}
        error={error}
        hint={t('ats:link.hint')}
        testID="ats-link-input"
      />
      <View style={styles.formActions}>
        <PillButton label={t('ats:link.add')} icon="checkmark" tone="solid" size="sm" onPress={submit} disabled={!value.trim()} testID="ats-link-add" />
        <PillButton label={t('common:actions.cancel')} tone="ghost" size="sm" onPress={onCancel} />
      </View>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// Add a keyword: which skills group?
// ---------------------------------------------------------------------------

function choiceLabel(c: GroupChoice, n: number): string {
  if (c.kind === 'new') return i18n.t('ats:addSkill.newGroup', { label: c.label });
  return c.label.trim() || i18n.t('ats:addSkill.unnamed', { n: n + 1 });
}

/**
 * "Add “Power BI” to…" with the best-fit group first. Nothing is added until the
 * user taps a group, and the copy reminds them to add only skills they have.
 */
export function KeywordSheet({
  keyword,
  groups,
  onAdd,
  onClose,
}: {
  keyword: string | null;
  groups: ResumeSkillGroup[];
  onAdd: (edit: AtsEdit) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation(['ats', 'common']);
  const { best, choices } = keyword ? skillGroupChoices(groups, keyword) : { best: null, choices: [] };
  const isBest = (c: GroupChoice) => !!best && (c.kind === 'new' ? best.kind === 'new' : best.kind === 'group' && best.index === c.index);
  const pick = (c: GroupChoice) => {
    if (!keyword) return;
    haptic.success();
    onAdd(c.kind === 'new' ? { kind: 'add_skill_group', keyword, label: c.label } : { kind: 'add_skill', keyword, group: c.index });
  };
  return (
    <Sheet visible={keyword !== null} onClose={onClose} title={t('ats:addSkill.title', { keyword: keyword ?? '' })} subtitle={t('ats:addSkill.subtitle')}>
      <View style={styles.choices}>
        {choices.map((c, i) => {
          const full = c.kind === 'group' && c.full;
          const hint = [isBest(c) ? t('ats:addSkill.bestFit') : null, c.kind === 'group' ? (full ? t('ats:addSkill.full') : t('ats:addSkill.count', { count: c.count })) : null]
            .filter(Boolean)
            .join(' · ');
          return (
            <Pressable
              key={c.kind === 'new' ? 'new' : c.index}
              disabled={full}
              onPress={() => pick(c)}
              accessibilityRole="button"
              accessibilityLabel={t('ats:addSkill.choiceA11y', { group: choiceLabel(c, c.kind === 'group' ? c.index : i), hint })}
              accessibilityState={{ disabled: full }}
              style={({ pressed }) => [
                styles.choice,
                { borderColor: isBest(c) ? colors.primary : colors.border, backgroundColor: pressed ? colors.surfaceAlt : colors.surface, opacity: full ? 0.4 : 1 },
              ]}
              testID={isBest(c) ? 'ats-skill-best' : undefined}
            >
              <View style={[styles.choiceIcon, { backgroundColor: isBest(c) ? colors.primary : colors.primarySoft }]}>
                <Ionicons name={c.kind === 'new' ? 'add' : 'albums-outline'} size={iconSize.md} color={isBest(c) ? colors.primaryText : colors.primary} />
              </View>
              <View style={styles.flex}>
                <Text variant="button">{choiceLabel(c, c.kind === 'group' ? c.index : i)}</Text>
                {hint ? (
                  <Text variant="caption" color={isBest(c) ? colors.primary : colors.textMuted}>
                    {hint}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Button title={t('common:actions.cancel')} variant="ghost" onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fixBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, borderRadius: radius.pill, minHeight: FIX_HEIGHT },
  form: { width: '100%', gap: spacing.md, paddingTop: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  formActions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  choices: { gap: spacing.sm, paddingBottom: spacing.sm },
  choice: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: minTouch, padding: spacing.md, borderRadius: radius.md, borderWidth: 1.5 },
  choiceIcon: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});

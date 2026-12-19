import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { ResumeSource } from '../../types';
import { Chip, ChipGroup } from '../components/chip';
import { ChoiceCard } from '../components/choice-card';
import { EmojiScale, type ScaleOption } from '../components/emoji-scale';
import { ToggleRow } from '../components/toggle-row';
import { chipForSalary, SALARY_CHIPS } from '../salary';
import { LIMITS } from '../schema';
import type { StepProps } from './types';

export function LocationStep({ answers, dispatch }: StepProps) {
  const { t } = useTranslation('onboarding');
  const tooLong = answers.preferredCity.trim().length > LIMITS.text;
  return (
    <View style={styles.section}>
      <TextField
        label={t('location.cityLabel')}
        value={answers.preferredCity}
        onChangeText={(preferredCity) => dispatch({ type: 'patch', patch: { preferredCity } })}
        placeholder={t('location.cityPlaceholder')}
        autoComplete="postal-address-locality"
        textContentType="addressCity"
        autoCapitalize="words"
        maxLength={LIMITS.text}
        error={tooLong ? t('tooLong', { max: LIMITS.text }) : null}
        testID="quiz-city"
      />
      <View style={styles.list}>
        <ToggleRow
          label={t('location.relocate')}
          description={t('location.relocateHint')}
          value={answers.openToRelocate}
          onChange={(openToRelocate) => dispatch({ type: 'patch', patch: { openToRelocate } })}
          testID="quiz-relocate"
        />
        <ToggleRow
          label={t('location.remote')}
          description={t('location.remoteHint')}
          value={answers.remotePreferred}
          onChange={(remotePreferred) => dispatch({ type: 'patch', patch: { remotePreferred } })}
          testID="quiz-remote"
        />
      </View>
    </View>
  );
}

export function SalaryStep({ answers, dispatch }: StepProps) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  const current = chipForSalary(answers.expectedSalary);
  return (
    <View style={styles.section}>
      <ChipGroup label={t('salary.groupA11y')}>
        {SALARY_CHIPS.map((c) => (
          <Chip
            key={c.id}
            role="radio"
            label={t(`salary.chips.${c.id}`)}
            selected={current === c.id}
            onPress={() => dispatch({ type: 'patch', patch: { expectedSalary: current === c.id ? null : c.value, salaryCurrency: 'INR' } })}
            testID={`salary-${c.id}`}
          />
        ))}
      </ChipGroup>
      <Animated.View entering={FadeIn.delay(motion.base).duration(motion.base)} style={[styles.tip, { backgroundColor: colors.surfaceAlt }]}>
        <Text variant="caption" muted>
          {t('salary.tip')}
        </Text>
      </Animated.View>
    </View>
  );
}

const CONFIDENCE = [
  { value: 1, emoji: '😰' },
  { value: 2, emoji: '😟' },
  { value: 3, emoji: '😐' },
  { value: 4, emoji: '🙂' },
  { value: 5, emoji: '😎' },
] as const;

export function ConfidenceStep({ answers, dispatch }: StepProps) {
  const { t } = useTranslation('onboarding');
  const options: ScaleOption<1 | 2 | 3 | 4 | 5>[] = CONFIDENCE.map((o) => ({ ...o, label: t(`confidence.levels.level${o.value}`) }));
  return (
    <EmojiScale
      label={t('confidence.groupA11y')}
      options={options}
      value={answers.interviewConfidence}
      onChange={(interviewConfidence) => dispatch({ type: 'patch', patch: { interviewConfidence } })}
    />
  );
}

const TIME_OPTIONS = [
  { value: 5, emoji: '☕' },
  { value: 10, emoji: '⚡' },
  { value: 20, emoji: '🚀' },
] as const;

export function TimeStep({ answers, dispatch }: StepProps) {
  const { t } = useTranslation('onboarding');
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {TIME_OPTIONS.map((o, i) => (
        <ChoiceCard
          key={o.value}
          index={i}
          emoji={o.emoji}
          label={t(`time.min${o.value}.label`)}
          description={t(`time.min${o.value}.description`)}
          selected={answers.dailyMinutes === o.value}
          onPress={() => dispatch({ type: 'patch', patch: { dailyMinutes: o.value } })}
          testID={`time-${o.value}`}
        />
      ))}
    </View>
  );
}

/** Labels and descriptions: onboarding:resume.options.<value>. */
const RESUME_OPTIONS: readonly { value: ResumeSource; emoji: string }[] = [
  { value: 'upload', emoji: '📄' },
  { value: 'rough_notes', emoji: '📝' },
  { value: 'build_with_me', emoji: '🛠️' },
  { value: 'skip', emoji: '⏭️' },
];

export function ResumeStep({ answers, dispatch }: StepProps) {
  const { colors } = useTheme();
  const { t } = useTranslation('onboarding');
  const source = answers.resumeSource;
  const note =
    source === 'upload' || source === 'rough_notes'
      ? t('resume.noteUpload')
      : source === 'build_with_me'
        ? t('resume.noteBuild')
        : source === 'skip'
          ? t('resume.noteSkip')
          : null;
  return (
    <View style={styles.section}>
      <View style={styles.list} accessibilityRole="radiogroup">
        {RESUME_OPTIONS.map((o, i) => (
          <ChoiceCard
            key={o.value}
            index={i}
            emoji={o.emoji}
            label={t(`resume.options.${o.value}.label`)}
            description={t(`resume.options.${o.value}.description`)}
            selected={answers.resumeSource === o.value}
            onPress={() => dispatch({ type: 'patch', patch: { resumeSource: o.value } })}
            testID={`resume-${o.value}`}
          />
        ))}
      </View>
      {note ? (
        <Animated.View key={source} entering={FadeIn.duration(motion.base)} style={[styles.tip, { backgroundColor: colors.primarySoft }]}>
          <Text variant="label" color={colors.primary} accessibilityLiveRegion="polite">
            {note}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  section: { gap: spacing.xl },
  tip: { padding: spacing.md, borderRadius: radius.md },
});

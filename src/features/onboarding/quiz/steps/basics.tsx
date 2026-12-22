import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { TextField } from '@/components/ui/text-field';
import { Text } from '@/components/ui/text';
import { firstError } from '@/lib/validation';
import { spacing } from '@/theme/tokens';
import { CURRENT_STATUSES, EDUCATION_LEVELS, EXPERIENCE_LEVELS, type CurrentStatus } from '../../types';
import { Chip, ChipGroup } from '../components/chip';
import { ChoiceCard } from '../components/choice-card';
import { LIMITS, nameField, parseTypedYear } from '../schema';
import type { StepProps } from './types';

const STATUS_EMOJI: Record<CurrentStatus, string> = {
  school_student: '🎒',
  college_student: '🎓',
  recent_graduate: '📜',
  working_switching: '🔄',
  job_seeking: '🔎',
};

export function NameStep({ answers, dispatch, onSubmit }: StepProps & { onSubmit: () => void }) {
  const { t } = useTranslation('onboarding');
  const value = answers.fullName;
  // Only show an error once they've typed something, so the screen doesn't open red.
  const error = value.length > 0 ? firstError(nameField, value) : null;
  return (
    <TextField
      label={t('name.label')}
      value={value}
      onChangeText={(fullName) => dispatch({ type: 'patch', patch: { fullName } })}
      error={error}
      placeholder={t('name.placeholder')}
      autoComplete="name"
      textContentType="name"
      autoCapitalize="words"
      returnKeyType="next"
      onSubmitEditing={onSubmit}
      maxLength={80}
      autoFocus={!value}
      testID="quiz-name"
    />
  );
}

export function StatusStep({ answers, dispatch }: StepProps) {
  const { t } = useTranslation('onboarding');
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {CURRENT_STATUSES.map((s, i) => (
        <ChoiceCard
          key={s.id}
          index={i}
          emoji={STATUS_EMOJI[s.id]}
          label={t(`options.status.${s.id}`)}
          selected={answers.currentStatus === s.id}
          onPress={() => dispatch({ type: 'patch', patch: { currentStatus: s.id } })}
          testID={`status-${s.id}`}
        />
      ))}
    </View>
  );
}

export function EducationStep({ answers, dispatch }: StepProps) {
  const { t } = useTranslation('onboarding');
  const tooLong = answers.fieldOfStudy.trim().length > LIMITS.text;
  return (
    <View style={styles.section}>
      <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={t('education.groupA11y')}>
        {EDUCATION_LEVELS.map((e, i) => (
          <ChoiceCard
            key={e.level}
            index={i}
            label={t(`options.education.level${e.level}`)}
            selected={answers.educationLevel === e.level}
            onPress={() => dispatch({ type: 'patch', patch: { educationLevel: e.level } })}
            testID={`education-${e.level}`}
          />
        ))}
      </View>
      <TextField
        label={t('education.fieldLabel')}
        value={answers.fieldOfStudy}
        onChangeText={(fieldOfStudy) => dispatch({ type: 'patch', patch: { fieldOfStudy } })}
        placeholder={t('education.fieldPlaceholder')}
        maxLength={LIMITS.text}
        error={tooLong ? t('tooLong', { max: LIMITS.text }) : null}
        hint={t('education.fieldHint')}
        testID="quiz-field"
      />
    </View>
  );
}

export function graduationYears(now = new Date()): number[] {
  const y = now.getFullYear();
  return Array.from({ length: 16 }, (_, i) => y - 10 + i);
}

export function GraduationStep({ answers, dispatch, onUnfinished }: StepProps & { onUnfinished?: (unfinished: boolean) => void }) {
  const { t } = useTranslation('onboarding');
  const years = graduationYears();
  const thisYear = new Date().getFullYear();
  const saved = answers.graduationYear;
  const savedIsOther = saved !== null && !years.includes(saved);
  const [otherOpen, setOtherOpen] = useState(savedIsOther);
  const [otherText, setOtherText] = useState(savedIsOther ? String(saved) : '');
  const [otherTouched, setOtherTouched] = useState(false);
  const otherBad = otherText.length > 0 && parseTypedYear(otherText) === null;
  // Shown once all four digits are in, or after leaving the field; never while typing the first ones.
  const otherError = otherBad && (otherText.length === 4 || otherTouched) ? t('graduation.otherRange', { min: LIMITS.minYear, max: LIMITS.maxYear }) : null;

  function pickListed(y: number) {
    setOtherOpen(false);
    setOtherText('');
    onUnfinished?.(false);
    dispatch({ type: 'patch', patch: { graduationYear: saved === y ? null : y } });
  }

  function toggleOther() {
    if (otherOpen) {
      setOtherOpen(false);
      setOtherText('');
      onUnfinished?.(false);
      if (savedIsOther) dispatch({ type: 'patch', patch: { graduationYear: null } });
      return;
    }
    setOtherOpen(true);
    if (saved !== null) dispatch({ type: 'patch', patch: { graduationYear: null } });
  }

  function typeOther(text: string) {
    const digits = text.replace(/\D/g, '').slice(0, 4);
    setOtherText(digits);
    const y = parseTypedYear(digits);
    onUnfinished?.(digits.length > 0 && y === null);
    // A year that's on the list selects its chip instead.
    if (y !== null && years.includes(y)) return pickListed(y);
    dispatch({ type: 'patch', patch: { graduationYear: y } });
  }

  return (
    <View style={styles.section}>
      <ChipGroup label={t('graduation.groupA11y')}>
        {years.map((y) => (
          <Chip
            key={y}
            role="radio"
            label={y === thisYear ? t('graduation.thisYear', { year: y }) : String(y)}
            selected={!otherOpen && saved === y}
            onPress={() => pickListed(y)}
            testID={`year-${y}`}
          />
        ))}
        <Chip role="radio" label={t('graduation.other')} selected={otherOpen} onPress={toggleOther} testID="year-other" />
      </ChipGroup>
      {otherOpen ? (
        <TextField
          label={t('graduation.otherLabel')}
          value={otherText}
          onChangeText={typeOther}
          placeholder={String(years[0] - 4)}
          keyboardType="number-pad"
          maxLength={4}
          autoFocus={!savedIsOther}
          error={otherError}
          onBlur={() => setOtherTouched(true)}
          testID="year-other-input"
        />
      ) : (
        <Text variant="caption" muted>
          {t('graduation.before', { year: years[0] })}
        </Text>
      )}
    </View>
  );
}

export function ExperienceStep({ answers, dispatch }: StepProps) {
  const { t } = useTranslation('onboarding');
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {EXPERIENCE_LEVELS.map((e, i) => (
        <ChoiceCard
          key={e.id}
          index={i}
          label={t(`options.experience.${e.id}`)}
          description={t(`options.experienceHint.${e.id}`)}
          selected={answers.experienceLevel === e.id}
          onPress={() => dispatch({ type: 'patch', patch: { experienceLevel: e.id } })}
          testID={`experience-${e.id}`}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  section: { gap: spacing.xl },
});

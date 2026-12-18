import { StyleSheet, View } from 'react-native';
import { TextField } from '@/components/ui/text-field';
import { Text } from '@/components/ui/text';
import { firstError } from '@/lib/validation';
import { spacing } from '@/theme/tokens';
import { CURRENT_STATUSES, EDUCATION_LEVELS, EXPERIENCE_LEVELS } from '../../types';
import { Chip, ChipGroup } from '../components/chip';
import { ChoiceCard } from '../components/choice-card';
import { LIMITS, nameField } from '../schema';
import type { StepProps } from './types';

const STATUS_EMOJI: Record<string, string> = {
  school_student: '🎒',
  college_student: '🎓',
  recent_graduate: '📜',
  working_switching: '🔄',
  job_seeking: '🔎',
};

const EXPERIENCE_HINT: Record<string, string> = {
  none: 'That’s totally fine, everyone starts here',
  internship: 'One or more internships',
  lt_1: 'Full-time, part-time or freelance',
  y1_3: 'You know your way around a job',
  y3_plus: 'Experienced and ready for more',
};

export function NameStep({ answers, dispatch, onSubmit }: StepProps & { onSubmit: () => void }) {
  const value = answers.fullName;
  // Only show an error once they've typed something, so the screen doesn't open red.
  const error = value.length > 0 ? firstError(nameField, value) : null;
  return (
    <TextField
      label="Your name"
      value={value}
      onChangeText={(fullName) => dispatch({ type: 'patch', patch: { fullName } })}
      error={error}
      placeholder="e.g. Asha Verma"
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
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {CURRENT_STATUSES.map((s, i) => (
        <ChoiceCard
          key={s.id}
          index={i}
          emoji={STATUS_EMOJI[s.id]}
          label={s.label}
          selected={answers.currentStatus === s.id}
          onPress={() => dispatch({ type: 'patch', patch: { currentStatus: s.id } })}
          testID={`status-${s.id}`}
        />
      ))}
    </View>
  );
}

export function EducationStep({ answers, dispatch }: StepProps) {
  const tooLong = answers.fieldOfStudy.trim().length > LIMITS.text;
  return (
    <View style={styles.section}>
      <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel="Education level">
        {EDUCATION_LEVELS.map((e, i) => (
          <ChoiceCard
            key={e.level}
            index={i}
            label={e.label}
            selected={answers.educationLevel === e.level}
            onPress={() => dispatch({ type: 'patch', patch: { educationLevel: e.level } })}
            testID={`education-${e.level}`}
          />
        ))}
      </View>
      <TextField
        label="Field of study (optional)"
        value={answers.fieldOfStudy}
        onChangeText={(fieldOfStudy) => dispatch({ type: 'patch', patch: { fieldOfStudy } })}
        placeholder="e.g. Commerce, Computer Science, Biology"
        maxLength={LIMITS.text}
        error={tooLong ? `Keep it under ${LIMITS.text} characters` : null}
        hint="Your stream, major or specialisation"
        testID="quiz-field"
      />
    </View>
  );
}

export function graduationYears(now = new Date()): number[] {
  const y = now.getFullYear();
  return Array.from({ length: 16 }, (_, i) => y - 10 + i);
}

export function GraduationStep({ answers, dispatch }: StepProps) {
  const years = graduationYears();
  const thisYear = new Date().getFullYear();
  return (
    <View style={styles.section}>
      <ChipGroup label="Graduation year">
        {years.map((y) => (
          <Chip
            key={y}
            role="radio"
            label={y === thisYear ? `${y} (this year)` : String(y)}
            selected={answers.graduationYear === y}
            onPress={() => dispatch({ type: 'patch', patch: { graduationYear: answers.graduationYear === y ? null : y } })}
            testID={`year-${y}`}
          />
        ))}
      </ChipGroup>
      <Text variant="caption" muted>
        Finished before {years[0]}? No problem, just skip this one.
      </Text>
    </View>
  );
}

export function ExperienceStep({ answers, dispatch }: StepProps) {
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {EXPERIENCE_LEVELS.map((e, i) => (
        <ChoiceCard
          key={e.id}
          index={i}
          label={e.label}
          description={EXPERIENCE_HINT[e.id]}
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

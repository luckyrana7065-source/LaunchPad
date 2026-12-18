import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { radius, spacing } from '@/theme/tokens';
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
  const tooLong = answers.preferredCity.trim().length > LIMITS.text;
  return (
    <View style={styles.section}>
      <TextField
        label="Preferred city"
        value={answers.preferredCity}
        onChangeText={(preferredCity) => dispatch({ type: 'patch', patch: { preferredCity } })}
        placeholder="e.g. Bengaluru, Pune, Hyderabad"
        autoComplete="postal-address-locality"
        textContentType="addressCity"
        autoCapitalize="words"
        maxLength={LIMITS.text}
        error={tooLong ? `Keep it under ${LIMITS.text} characters` : null}
        testID="quiz-city"
      />
      <View style={styles.list}>
        <ToggleRow
          label="Open to relocating"
          description="Show me good roles in other cities too"
          value={answers.openToRelocate}
          onChange={(openToRelocate) => dispatch({ type: 'patch', patch: { openToRelocate } })}
          testID="quiz-relocate"
        />
        <ToggleRow
          label="Prefer remote work"
          description="Work from home where possible"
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
  const current = chipForSalary(answers.expectedSalary);
  return (
    <View style={styles.section}>
      <ChipGroup label="Expected yearly salary">
        {SALARY_CHIPS.map((c) => (
          <Chip
            key={c.id}
            role="radio"
            label={c.label}
            selected={current === c.id}
            onPress={() => dispatch({ type: 'patch', patch: { expectedSalary: current === c.id ? null : c.value, salaryCurrency: 'INR' } })}
            testID={`salary-${c.id}`}
          />
        ))}
      </ChipGroup>
      <Animated.View entering={FadeIn.delay(200)} style={[styles.tip, { backgroundColor: colors.surfaceAlt }]}>
        <Text variant="caption" muted>
          💡 LPA = lakh per annum. Most freshers in India start between ₹3 and ₹8 LPA. We’ll show real ranges for each role.
        </Text>
      </Animated.View>
    </View>
  );
}

const CONFIDENCE: readonly ScaleOption<1 | 2 | 3 | 4 | 5>[] = [
  { value: 1, emoji: '😰', label: 'Very nervous' },
  { value: 2, emoji: '😟', label: 'A bit nervous' },
  { value: 3, emoji: '😐', label: 'Okay' },
  { value: 4, emoji: '🙂', label: 'Fairly confident' },
  { value: 5, emoji: '😎', label: 'Very confident' },
];

export function ConfidenceStep({ answers, dispatch }: StepProps) {
  return (
    <EmojiScale
      label="Interview confidence"
      options={CONFIDENCE}
      value={answers.interviewConfidence}
      onChange={(interviewConfidence) => dispatch({ type: 'patch', patch: { interviewConfidence } })}
    />
  );
}

const TIME_OPTIONS = [
  { value: 5, emoji: '☕', label: '5 minutes', description: 'A quick daily nudge' },
  { value: 10, emoji: '⚡', label: '10 minutes', description: 'Steady progress, most popular' },
  { value: 20, emoji: '🚀', label: '20 minutes', description: 'Fast track to job-ready' },
] as const;

export function TimeStep({ answers, dispatch }: StepProps) {
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {TIME_OPTIONS.map((o, i) => (
        <ChoiceCard
          key={o.value}
          index={i}
          emoji={o.emoji}
          label={o.label}
          description={o.description}
          selected={answers.dailyMinutes === o.value}
          onPress={() => dispatch({ type: 'patch', patch: { dailyMinutes: o.value } })}
          testID={`time-${o.value}`}
        />
      ))}
    </View>
  );
}

const RESUME_OPTIONS: readonly { value: ResumeSource; emoji: string; label: string; description: string }[] = [
  { value: 'upload', emoji: '📄', label: 'Upload my résumé', description: 'PDF or Word. We’ll tune it for ATS.' },
  { value: 'rough_notes', emoji: '📝', label: 'Upload rough notes', description: 'A photo or doc. We’ll turn it into a résumé.' },
  { value: 'build_with_me', emoji: '🛠️', label: 'Build it with me', description: 'Answer a few questions, we write it with you.' },
  { value: 'skip', emoji: '⏭️', label: 'Skip for now', description: 'You can add one anytime.' },
];

export function ResumeStep({ answers, dispatch }: StepProps) {
  const { colors } = useTheme();
  const source = answers.resumeSource;
  const note =
    source === 'upload' || source === 'rough_notes'
      ? 'Great! You’ll add it right after this.'
      : source === 'build_with_me'
        ? 'Great! We’ll build it together right after this.'
        : source === 'skip'
          ? 'No problem. You can add one from your profile anytime.'
          : null;
  return (
    <View style={styles.section}>
    <View style={styles.list} accessibilityRole="radiogroup">
      {RESUME_OPTIONS.map((o, i) => (
        <ChoiceCard
          key={o.value}
          index={i}
          emoji={o.emoji}
          label={o.label}
          description={o.description}
          selected={answers.resumeSource === o.value}
          onPress={() => dispatch({ type: 'patch', patch: { resumeSource: o.value } })}
          testID={`resume-${o.value}`}
        />
      ))}
    </View>
      {note ? (
        <Animated.View key={source} entering={FadeIn.duration(220)} style={[styles.tip, { backgroundColor: colors.primarySoft }]}>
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

import type { PublicLesson } from '@contracts/sprint';
import { StyleSheet, View } from 'react-native';
import { RichText } from '@/components/ui/rich-text';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme/tokens';

/** The lesson: a title, a short intro and a few sections, set for reading (key terms bold, code in a code face, real lists). */
export function LessonView({ lesson }: { lesson: PublicLesson }) {
  return (
    <View style={styles.wrap} testID="sprint-lesson">
      <Text variant="title" accessibilityRole="header">
        {lesson.title}
      </Text>
      <RichText inline>{lesson.intro}</RichText>
      {lesson.sections.map((s, i) => (
        <View key={i} style={styles.section}>
          <Text variant="heading" accessibilityRole="header">
            {s.heading}
          </Text>
          <RichText selectable>{s.body}</RichText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
  section: { gap: spacing.sm },
});

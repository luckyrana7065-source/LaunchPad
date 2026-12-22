import type { PublicLesson } from '@contracts/sprint';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme/tokens';

/** The lesson: a title, a short intro and a few sections, set for reading. */
export function LessonView({ lesson }: { lesson: PublicLesson }) {
  return (
    <View style={styles.wrap} testID="sprint-lesson">
      <Text variant="title" accessibilityRole="header">
        {lesson.title}
      </Text>
      <Text>{lesson.intro}</Text>
      {lesson.sections.map((s, i) => (
        <View key={i} style={styles.section}>
          <Text variant="heading" accessibilityRole="header">
            {s.heading}
          </Text>
          <Text selectable>{s.body}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
  section: { gap: spacing.sm },
});

import { LIMITS } from '@contracts/resume.ts';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme/tokens';
import { AddButton } from '../add-button';
import { useEditor } from '../editor-context';
import { Field } from '../fields';
import { IconBtn } from '../item-shell';
import { SECTION_LIMITS, type StringSection } from '../reducer';

const COPY: Record<StringSection, { empty: string; placeholder: string; add: string; max: number; noun: string }> = {
  achievements: {
    empty: 'Awards, ranks, scholarships, competitions, leadership. Anything you’re proud of.',
    placeholder: 'Won 1st place in college hackathon (120 teams)',
    add: 'Add achievement',
    max: LIMITS.bullet,
    noun: 'achievement',
  },
  languages: {
    empty: 'Languages you speak. Many Indian employers value Hindi and regional languages.',
    placeholder: 'Hindi (native)',
    add: 'Add language',
    max: 40,
    noun: 'language',
  },
};

export function StringListSection({ section, items }: { section: StringSection; items: string[] }) {
  const { dispatch, keys } = useEditor();
  const copy = COPY[section];
  return (
    <View style={styles.wrap}>
      {items.length === 0 ? (
        <Text variant="caption" muted>
          {copy.empty}
        </Text>
      ) : null}
      {items.map((value, i) => (
        <Animated.View key={keys[section][i] ?? i} entering={FadeInDown.duration(220)} exiting={FadeOut.duration(150)} layout={LinearTransition} style={styles.row}>
          <View style={styles.flex}>
            <Field
              label={`${copy.noun[0].toUpperCase()}${copy.noun.slice(1)} ${i + 1}`}
              value={value}
              onChangeText={(v) => dispatch({ type: 'setString', section, index: i, value: v })}
              maxLength={copy.max}
              multiline={section === 'achievements'}
              placeholder={copy.placeholder}
            />
          </View>
          <View style={styles.tools}>
            <IconBtn icon="arrow-up" label={`Move ${copy.noun} ${i + 1} up`} disabled={i === 0} onPress={() => dispatch({ type: 'moveString', section, from: i, to: i - 1 })} />
            <IconBtn icon="trash-outline" danger label={`Remove ${copy.noun} ${i + 1}`} onPress={() => dispatch({ type: 'removeString', section, index: i })} />
          </View>
        </Animated.View>
      ))}
      <AddButton label={copy.add} count={items.length} limit={SECTION_LIMITS[section]} onPress={() => dispatch({ type: 'addString', section })} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
  flex: { flex: 1 },
  tools: { flexDirection: 'row', paddingTop: 22 },
});

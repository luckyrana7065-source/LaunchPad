import { LIMITS } from '@contracts/resume.ts';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { motion, spacing } from '@/theme/tokens';
import { AddButton } from '../add-button';
import { useEditor } from '../editor-context';
import { Field } from '../fields';
import { IconBtn } from '../item-shell';
import { SECTION_LIMITS, type StringSection } from '../reducer';
import { useFocusTarget } from '../use-focus-target';

/** Max length per entry. Copy lives in resume:achievements.* and resume:languages.*. */
const MAX_CHARS: Record<StringSection, number> = { achievements: LIMITS.bullet, languages: 40 };

/** One entry. Achievements can hold an AI placeholder, so an ATS "Fill in" fix can focus them. */
function StringField({ section, index, value }: { section: StringSection; index: number; value: string }) {
  const { dispatch } = useEditor();
  const { t } = useTranslation('resume');
  const ref = useFocusTarget(section === 'achievements' ? { section, index } : null);
  return (
    <Field
      inputRef={ref}
      label={t(`${section}.item`, { n: index + 1 })}
      value={value}
      onChangeText={(v) => dispatch({ type: 'setString', section, index, value: v })}
      maxLength={MAX_CHARS[section]}
      multiline={section === 'achievements'}
      placeholder={t(`${section}.placeholder`)}
    />
  );
}

export function StringListSection({ section, items }: { section: StringSection; items: string[] }) {
  const { dispatch, keys } = useEditor();
  const { t } = useTranslation('resume');
  return (
    <View style={styles.wrap}>
      {items.length === 0 ? (
        <Text variant="caption" muted>
          {t(`${section}.empty`)}
        </Text>
      ) : null}
      {items.map((value, i) => (
        <Animated.View key={keys[section][i] ?? i} entering={FadeInDown.duration(motion.base)} exiting={FadeOut.duration(motion.fast)} layout={LinearTransition.duration(motion.base)} style={styles.row}>
          <View style={styles.flex}>
            <StringField section={section} index={i} value={value} />
          </View>
          <View style={styles.tools}>
            <IconBtn icon="arrow-up" label={t(`${section}.moveUp`, { n: i + 1 })} disabled={i === 0} onPress={() => dispatch({ type: 'moveString', section, from: i, to: i - 1 })} />
            <IconBtn icon="trash-outline" danger label={t(`${section}.remove`, { n: i + 1 })} onPress={() => dispatch({ type: 'removeString', section, index: i })} />
          </View>
        </Animated.View>
      ))}
      <AddButton label={t(`${section}.add`)} count={items.length} limit={SECTION_LIMITS[section]} onPress={() => dispatch({ type: 'addString', section })} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
  flex: { flex: 1 },
  // Label (20) + gap (4), then centre the 36pt buttons on the 44pt input.
  tools: { flexDirection: 'row', paddingTop: spacing.xl + spacing.xs },
});

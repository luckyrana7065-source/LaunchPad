import { LIMITS } from '@contracts/resume.ts';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { motion, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { AddButton } from '../add-button';
import { DragHandle, SortableList, SortableRow } from '../drag/sortable';
import { useEditor } from '../editor-context';
import { Field } from '../fields';
import { IconBtn } from '../item-shell';
import { SECTION_LIMITS, type StringSection } from '../reducer';
import { useFocusTarget } from '../use-focus-target';

/** Max length per entry. Copy lives in resume:achievements.* and resume:languages.*. */
const MAX_CHARS: Record<StringSection, number> = { achievements: LIMITS.bullet, languages: 40 };
const ROW_LAYOUT = LinearTransition.duration(motion.base);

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
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  return (
    <View style={styles.wrap}>
      {items.length === 0 ? (
        <Text variant="caption" muted>
          {t(`${section}.empty`)}
        </Text>
      ) : null}
      <SortableList count={items.length} onMove={(from, to) => dispatch({ type: 'moveString', section, from, to })}>
        {items.map((value, i) => (
          <SortableRow
            key={keys[section][i] ?? i}
            index={i}
            entering={FadeInDown.duration(motion.base)}
            exiting={FadeOut.duration(motion.fast)}
            layout={ROW_LAYOUT}
            liftColor={colors.surface}
            style={styles.row}
          >
            <View style={styles.flex}>
              <StringField section={section} index={i} value={value} />
            </View>
            <View style={styles.tools}>
              <DragHandle label={value.trim() ? value.trim().slice(0, 40) : t(`${section}.item`, { n: i + 1 })} />
              <IconBtn icon="trash-outline" danger label={t(`${section}.remove`, { n: i + 1 })} onPress={() => dispatch({ type: 'removeString', section, index: i })} />
            </View>
          </SortableRow>
        ))}
      </SortableList>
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

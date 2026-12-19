import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { spacing } from '@/theme/tokens';
import { TITLE_MAX, titleProblem } from '../api';
import { Sheet } from '../components/sheet';

type Props = {
  visible: boolean;
  initialTitle: string;
  saving: boolean;
  onSave: (title: string) => void;
  onClose: () => void;
};

/** Typing can go a little past the limit, so a pasted long name shows why it can't be saved instead of being cut off. */
const INPUT_MAX = TITLE_MAX + 40;

/** Mount with a `key` per résumé so the field starts from that résumé's title. */
export function RenameSheet({ visible, initialTitle, saving, onSave, onClose }: Props) {
  const { t } = useTranslation(['resume', 'common']);
  const [title, setTitle] = useState(initialTitle);
  const [dirty, setDirty] = useState(false);
  const problem = titleProblem(title);
  const length = title.replace(/\s+/g, ' ').trim().length;
  const error = problem === 'tooLong' ? t('rename.tooLong', { max: TITLE_MAX }) : problem === 'empty' && dirty ? t('rename.required') : null;
  const submit = () => {
    setDirty(true);
    if (!problem) onSave(title);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={t('rename.title')} subtitle={t('rename.subtitle')}>
      <TextField
        label={t('rename.label')}
        value={title}
        onChangeText={(v) => {
          setTitle(v);
          setDirty(true);
        }}
        maxLength={INPUT_MAX}
        autoFocus
        selectTextOnFocus
        returnKeyType="done"
        onSubmitEditing={submit}
        hint={`${length}/${TITLE_MAX}`}
        error={error}
        testID="rename-input"
      />
      <View style={styles.actions}>
        <Button title={t('rename.save')} onPress={submit} disabled={!!problem} loading={saving} testID="rename-save" />
        <Button title={t('common:actions.cancel')} onPress={onClose} variant="ghost" />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ actions: { gap: spacing.sm } });

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { spacing } from '@/theme/tokens';
import { TITLE_MAX } from '../api';
import { Sheet } from '../components/sheet';

type Props = {
  visible: boolean;
  initialTitle: string;
  saving: boolean;
  onSave: (title: string) => void;
  onClose: () => void;
};

/** Mount with a `key` per résumé so the field starts from that résumé's title. */
export function RenameSheet({ visible, initialTitle, saving, onSave, onClose }: Props) {
  const { t } = useTranslation(['resume', 'common']);
  const [title, setTitle] = useState(initialTitle);
  const trimmed = title.trim();
  const submit = () => {
    if (trimmed) onSave(trimmed);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={t('rename.title')} subtitle={t('rename.subtitle')}>
      <TextField
        label={t('rename.label')}
        value={title}
        onChangeText={setTitle}
        maxLength={TITLE_MAX}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={submit}
        hint={`${title.length}/${TITLE_MAX}`}
        error={trimmed ? null : title.length > 0 ? t('rename.required') : null}
        testID="rename-input"
      />
      <View style={styles.actions}>
        <Button title={t('rename.save')} onPress={submit} disabled={!trimmed} loading={saving} />
        <Button title={t('common:actions.cancel')} onPress={onClose} variant="ghost" />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ actions: { gap: spacing.sm } });

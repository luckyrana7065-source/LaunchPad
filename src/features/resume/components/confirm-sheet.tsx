import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { iconSize, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { Sheet } from './sheet';

type Props = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Cross-platform confirm dialog (Alert.alert shows no buttons on web). */
export function ConfirmSheet({ visible, title, message, confirmLabel, cancelLabel, destructive, loading, onConfirm, onCancel }: Props) {
  const { t } = useTranslation('common');
  const { colors } = useTheme();
  return (
    <Sheet visible={visible} onClose={onCancel} title={title} subtitle={message}>
      <View style={styles.actions}>
        <Button
          title={confirmLabel}
          onPress={onConfirm}
          variant={destructive ? 'danger' : 'primary'}
          icon={destructive ? <Ionicons name="trash-outline" size={iconSize.md} color={colors.danger} /> : undefined}
          loading={loading}
          testID="confirm-sheet-confirm"
        />
        <Button title={cancelLabel ?? t('actions.cancel')} onPress={onCancel} variant="ghost" />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ actions: { gap: spacing.sm } });

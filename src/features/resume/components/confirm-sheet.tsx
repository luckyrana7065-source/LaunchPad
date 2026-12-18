import { StyleSheet, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { spacing } from '@/theme/tokens';
import { PillButton } from './pill-button';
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
export function ConfirmSheet({ visible, title, message, confirmLabel, cancelLabel = 'Cancel', destructive, loading, onConfirm, onCancel }: Props) {
  return (
    <Sheet visible={visible} onClose={onCancel} title={title} subtitle={message}>
      <View style={styles.actions}>
        {destructive ? (
          <PillButton label={confirmLabel} onPress={onConfirm} tone="danger" size="lg" block loading={loading} icon="trash-outline" testID="confirm-sheet-confirm" />
        ) : (
          <Button title={confirmLabel} onPress={onConfirm} loading={loading} testID="confirm-sheet-confirm" />
        )}
        <Button title={cancelLabel} onPress={onCancel} variant="ghost" />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ actions: { gap: spacing.sm } });

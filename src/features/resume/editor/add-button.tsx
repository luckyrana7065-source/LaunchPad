import { useTranslation } from 'react-i18next';
import { PillButton } from '../components/pill-button';

/** "+ Add job" button that turns into a friendly limit note when the section is full. */
export function AddButton({ label, count, limit, onPress, testID }: { label: string; count: number; limit: number; onPress: () => void; testID?: string }) {
  const { t } = useTranslation('resume');
  const full = count >= limit;
  return (
    <PillButton
      label={full ? t('editor.add.max', { limit }) : label}
      icon="add"
      tone="soft"
      disabled={full}
      onPress={onPress}
      testID={testID}
      accessibilityHint={full ? t('editor.add.maxHint') : undefined}
    />
  );
}

import { PillButton } from '../components/pill-button';

/** "+ Add job" button that turns into a friendly limit note when the section is full. */
export function AddButton({ label, count, limit, onPress, testID }: { label: string; count: number; limit: number; onPress: () => void; testID?: string }) {
  const full = count >= limit;
  return (
    <PillButton
      label={full ? `That’s the max (${limit})` : label}
      icon="add"
      tone="soft"
      disabled={full}
      onPress={onPress}
      testID={testID}
      accessibilityHint={full ? 'Remove one to add another' : undefined}
    />
  );
}

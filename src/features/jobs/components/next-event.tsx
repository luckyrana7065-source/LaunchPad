import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { i18n } from '@/i18n';
import { iconSize, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { formatWhen } from '../dates';
import type { UpcomingEvent } from '../tracker';

/** One line under a job: "Interview Tomorrow, 3:00 PM" or "Follow up Mon 29 Dec" (red when overdue). */
export function NextEvent({ event }: { event: UpcomingEvent | null }) {
  const { colors } = useTheme();
  if (!event) return null;
  const label = nextEventText(event);
  const color = event.overdue ? colors.danger : event.kind === 'interview' ? colors.primary : colors.textMuted;
  return (
    <View style={styles.row}>
      <Ionicons name={event.kind === 'interview' ? 'calendar' : 'notifications-outline'} size={iconSize.sm} color={color} />
      <Text variant="caption" color={color} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** The same line as plain text, for a row's screen-reader label. */
export function nextEventText(event: UpcomingEvent | null): string {
  if (!event) return '';
  const when = formatWhen(event.at, { withTime: event.kind === 'interview' });
  const key = event.kind === 'interview' ? 'interview' : event.overdue ? 'overdue' : 'followup';
  return i18n.t(`jobs:event.${key}`, { when });
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs } });

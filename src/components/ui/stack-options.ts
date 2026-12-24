import { useTheme } from '@/theme/use-theme';
import { screenHeader } from './title-bar';

/** What every Stack shares: the app's own title bar, and pages that slide in from the right as on iOS. */
export function useStackOptions() {
  const { colors } = useTheme();
  return {
    header: screenHeader,
    animation: 'ios_from_right',
    contentStyle: { backgroundColor: colors.background },
  } as const;
}

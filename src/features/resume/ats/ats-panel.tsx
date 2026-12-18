import { Text } from '@/components/ui/text';
import type { AtsFixAction, AtsReport } from './types';

export type AtsPanelProps = {
  report: AtsReport;
  onFix?: (fix: AtsFixAction) => void;
  /** Compact = score + top 3 tips, for the editor header. */
  compact?: boolean;
};

/** STUB (workstream F implements): score ring, grouped checks, keyword chips. */
export function AtsPanel({ report }: AtsPanelProps) {
  return <Text>ATS score {report.score}</Text>;
}

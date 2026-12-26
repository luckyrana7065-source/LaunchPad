import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { riseIn, settle } from '@/components/ui/calm-motion';
import { Card } from '@/components/ui/card';
import { RichText } from '@/components/ui/rich-text';
import { Text } from '@/components/ui/text';
import { iconSize, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import type { SkillStageItem } from '../plan';
import { StageMeter, stageStep } from './stage-meter';

type Props = {
  items: SkillStageItem[];
  /** Show at most this many (the most recent); the rest are counted in a line under them. */
  limit?: number;
  testID?: string;
};

/** Each skill the person has worked on in sprints: Learning, Practised or Verified, and what's next. */
export function SkillProgressList({ items, limit, testID = 'skill-progress' }: Props) {
  const { t } = useTranslation('sprints');
  const { colors } = useTheme();
  if (items.length === 0) {
    return (
      <Card tone="soft" padding="md" testID={`${testID}-empty`}>
        <RichText inline variant="bodySmall" muted>
          {t('progress.empty')}
        </RichText>
      </Card>
    );
  }
  const shown = limit ? items.slice(0, limit) : items;
  const more = items.length - shown.length;
  return (
    <Animated.View style={styles.list} layout={settle} testID={testID}>
      {shown.map((item, i) => {
        const verified = item.stage === 'verified';
        const stage = t(`progress.stage.${item.stage}`);
        const hint = t(`progress.hint.${item.stage}`);
        return (
          <Animated.View
            key={item.skillId}
            entering={riseIn(i)}
            layout={settle}
            accessible
            accessibilityLabel={t('progress.a11y', { name: item.name, stage, n: stageStep(item.stage), hint })}
            testID={`${testID}-${item.skillId}`}
          >
            <Card padding="md" style={styles.row}>
              <View style={styles.head}>
                {verified ? <Ionicons name="ribbon" size={iconSize.sm} color={colors.success} /> : null}
                <Text variant="button" style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text variant="caption" style={{ color: verified ? colors.success : colors.primary }}>
                  {stage}
                </Text>
              </View>
              <StageMeter stage={item.stage} />
              <Text variant="caption" muted>
                {hint}
              </Text>
            </Card>
          </Animated.View>
        );
      })}
      {more > 0 ? (
        <Text variant="caption" muted testID={`${testID}-more`}>
          {t('progress.more', { count: more })}
        </Text>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  row: { gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flex: 1 },
});

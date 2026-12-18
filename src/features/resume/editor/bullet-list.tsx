import { LIMITS } from '@contracts/resume.ts';
import { StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { fontFamily, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { PillButton } from '../components/pill-button';
import { findPlaceholders } from '../placeholders';
import { useEditor } from './editor-context';
import { ImprovePanel } from './improve-panel';
import { IconBtn } from './item-shell';
import type { BulletSection } from './reducer';

type Props = {
  section: BulletSection;
  index: number;
  title: string;
  company?: string;
  bullets: string[];
};

const HINT = 'Start with an action verb and add a number if you can: “Built…”, “Grew…”, “Cut…”.';

/** Editable bullet points with reorder, placeholder warnings and "✨ Improve". */
export function BulletList({ section, index, title, company, bullets }: Props) {
  const { colors, dark } = useTheme();
  const { dispatch, ai } = useEditor();
  const improving = ai.improve && ai.improve.section === section && ai.improve.index === index ? ai.improve : null;
  const startImprove = () => ai.startImprove(section, index, { title, company, bullets });
  const warn = dark ? colors.accent : '#9A3412';

  return (
    <View style={styles.wrap}>
      <Text variant="caption" muted style={styles.label}>
        What did you do? ({bullets.length}/{LIMITS.bulletsPerItem})
      </Text>
      {bullets.map((b, i) => {
        const placeholders = findPlaceholders(b);
        return (
          <View key={i} style={styles.bulletWrap}>
            <View style={[styles.bullet, { borderColor: placeholders.length ? warn : colors.border, backgroundColor: colors.background }]}>
              <Text style={styles.dot} muted>
                •
              </Text>
              <TextInput
                value={b}
                onChangeText={(value) => dispatch({ type: 'setBullet', section, index, bullet: i, value })}
                multiline
                maxLength={LIMITS.bullet}
                placeholder={i === 0 ? HINT : 'Another thing you did or achieved'}
                placeholderTextColor={colors.textMuted}
                accessibilityLabel={`Bullet ${i + 1} of ${bullets.length}`}
                style={[styles.input, { color: colors.text, fontFamily }]}
              />
              <View style={styles.tools}>
                <IconBtn icon="arrow-up" label={`Move bullet ${i + 1} up`} disabled={i === 0} onPress={() => dispatch({ type: 'moveBullet', section, index, from: i, to: i - 1 })} />
                <IconBtn icon="close" label={`Remove bullet ${i + 1}`} onPress={() => dispatch({ type: 'removeBullet', section, index, bullet: i })} />
              </View>
            </View>
            {placeholders.length ? (
              <Animated.View entering={FadeIn}>
                <Text variant="caption" color={warn}>
                  ✏️ Replace {placeholders.join(', ')} with your real number. Don’t guess: recruiters may ask.
                </Text>
              </Animated.View>
            ) : null}
          </View>
        );
      })}
      <View style={styles.actions}>
        <PillButton
          label="Add bullet"
          icon="add"
          size="sm"
          tone="ghost"
          disabled={bullets.length >= LIMITS.bulletsPerItem}
          onPress={() => dispatch({ type: 'addBullet', section, index })}
        />
        <PillButton
          label="Improve"
          emoji="✨"
          size="sm"
          tone="accent"
          loading={improving?.status === 'loading'}
          onPress={startImprove}
          accessibilityLabel="Improve these bullets with AI"
          accessibilityHint="Suggests stronger wording. You choose which to keep."
          testID={`improve-${section}-${index}`}
        />
      </View>
      {improving ? (
        <ImprovePanel state={improving} onDecide={ai.decide} onAcceptAll={ai.acceptAll} onClose={ai.closeImprove} onRetry={startImprove} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  label: { fontWeight: '600' },
  bulletWrap: { gap: 4 },
  bullet: { flexDirection: 'row', alignItems: 'flex-start', borderWidth: 1.5, borderRadius: radius.md, paddingLeft: spacing.md, paddingVertical: 2 },
  dot: { paddingTop: 10, fontSize: 16 },
  input: { flex: 1, minHeight: 44, fontSize: 15, lineHeight: 21, paddingVertical: 10, paddingHorizontal: spacing.sm, outlineStyle: 'none' } as object,
  tools: { flexDirection: 'row', alignItems: 'center', paddingTop: 4 },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});

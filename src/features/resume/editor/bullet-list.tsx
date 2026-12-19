import { LIMITS } from '@contracts/resume.ts';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { fontFamily, maxFontScale, minTouch, motion, radius, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { PillButton } from '../components/pill-button';
import { findPlaceholders } from '../placeholders';
import { DragHandle, SortableList, SortableRow } from './drag/sortable';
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

/** Editable bullet points with drag to reorder, placeholder warnings and "✨ Improve". */
export function BulletList({ section, index, title, company, bullets }: Props) {
  const { colors } = useTheme();
  const { dispatch, ai } = useEditor();
  const { t } = useTranslation('resume');
  const improving = ai.improve && ai.improve.section === section && ai.improve.index === index ? ai.improve : null;
  const startImprove = () => ai.startImprove(section, index, { title, company, bullets });

  return (
    <View style={styles.wrap}>
      <Text variant="label" muted>
        {t('bullets.label', { used: bullets.length, max: LIMITS.bulletsPerItem })}
      </Text>
      <SortableList count={bullets.length} gap={spacing.sm} onMove={(from, to) => dispatch({ type: 'moveBullet', section, index, from, to })}>
        {bullets.map((b, i) => {
          const placeholders = findPlaceholders(b);
          return (
            <SortableRow key={i} index={i} liftColor={colors.surfaceAlt} style={styles.bulletWrap}>
              <View style={[styles.bullet, { borderColor: placeholders.length ? colors.warning : colors.border, backgroundColor: colors.background }]}>
                <Text style={styles.dot} muted importantForAccessibility="no" accessibilityElementsHidden>
                  {'•'}
                </Text>
                <TextInput
                  value={b}
                  onChangeText={(value) => dispatch({ type: 'setBullet', section, index, bullet: i, value })}
                  multiline
                  maxLength={LIMITS.bullet}
                  placeholder={i === 0 ? t('bullets.firstPlaceholder') : t('bullets.nextPlaceholder')}
                  placeholderTextColor={colors.textMuted}
                  maxFontSizeMultiplier={maxFontScale}
                  accessibilityLabel={t('bullets.a11y', { n: i + 1, total: bullets.length })}
                  style={[styles.input, { color: colors.text, fontFamily }]}
                />
                <View style={styles.tools}>
                  <DragHandle label={b.trim() ? b.trim().slice(0, 40) : t('bullets.item', { n: i + 1 })} />
                  <IconBtn icon="close" label={t('bullets.remove', { n: i + 1 })} onPress={() => dispatch({ type: 'removeBullet', section, index, bullet: i })} />
                </View>
              </View>
              {placeholders.length ? (
                <Animated.View entering={FadeIn.duration(motion.base)} style={[styles.warning, { backgroundColor: colors.warningSoft }]} accessibilityLiveRegion="polite">
                  <Text variant="caption" color={colors.warning}>
                    {t('bullets.replaceWarning', { placeholders: placeholders.join(', ') })}
                  </Text>
                </Animated.View>
              ) : null}
            </SortableRow>
          );
        })}
      </SortableList>
      <View style={styles.actions}>
        <PillButton
          label={t('bullets.add')}
          icon="add"
          size="sm"
          tone="ghost"
          disabled={bullets.length >= LIMITS.bulletsPerItem}
          onPress={() => dispatch({ type: 'addBullet', section, index })}
        />
        <PillButton
          label={t('bullets.improve')}
          emoji="✨"
          size="sm"
          tone="accent"
          loading={improving?.status === 'loading'}
          onPress={startImprove}
          accessibilityLabel={t('bullets.improveA11y')}
          accessibilityHint={t('bullets.improveHint')}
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
  bulletWrap: { gap: spacing.xs },
  bullet: { flexDirection: 'row', alignItems: 'flex-start', borderWidth: 1.5, borderRadius: radius.md, paddingLeft: spacing.md },
  dot: { paddingTop: spacing.md },
  input: {
    flex: 1,
    minHeight: minTouch,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    outlineStyle: 'none',
  } as object,
  tools: { flexDirection: 'row', alignItems: 'center', paddingTop: spacing.xs },
  warning: { borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});

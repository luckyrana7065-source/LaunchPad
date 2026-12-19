import { LIMITS } from '@contracts/resume.ts';
import { useTranslation } from 'react-i18next';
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

/** Editable bullet points with reorder, placeholder warnings and "✨ Improve". */
export function BulletList({ section, index, title, company, bullets }: Props) {
  const { colors, dark } = useTheme();
  const { dispatch, ai } = useEditor();
  const { t } = useTranslation('resume');
  const improving = ai.improve && ai.improve.section === section && ai.improve.index === index ? ai.improve : null;
  const startImprove = () => ai.startImprove(section, index, { title, company, bullets });
  const warn = dark ? colors.accent : '#9A3412';

  return (
    <View style={styles.wrap}>
      <Text variant="caption" muted style={styles.label}>
        {t('bullets.label', { used: bullets.length, max: LIMITS.bulletsPerItem })}
      </Text>
      {bullets.map((b, i) => {
        const placeholders = findPlaceholders(b);
        return (
          <View key={i} style={styles.bulletWrap}>
            <View style={[styles.bullet, { borderColor: placeholders.length ? warn : colors.border, backgroundColor: colors.background }]}>
              <Text style={styles.dot} muted>
                {'•'}
              </Text>
              <TextInput
                value={b}
                onChangeText={(value) => dispatch({ type: 'setBullet', section, index, bullet: i, value })}
                multiline
                maxLength={LIMITS.bullet}
                placeholder={i === 0 ? t('bullets.firstPlaceholder') : t('bullets.nextPlaceholder')}
                placeholderTextColor={colors.textMuted}
                accessibilityLabel={t('bullets.a11y', { n: i + 1, total: bullets.length })}
                style={[styles.input, { color: colors.text, fontFamily }]}
              />
              <View style={styles.tools}>
                <IconBtn icon="arrow-up" label={t('bullets.moveUp', { n: i + 1 })} disabled={i === 0} onPress={() => dispatch({ type: 'moveBullet', section, index, from: i, to: i - 1 })} />
                <IconBtn icon="close" label={t('bullets.remove', { n: i + 1 })} onPress={() => dispatch({ type: 'removeBullet', section, index, bullet: i })} />
              </View>
            </View>
            {placeholders.length ? (
              <Animated.View entering={FadeIn}>
                <Text variant="caption" color={warn}>
                  {t('bullets.replaceWarning', { placeholders: placeholders.join(', ') })}
                </Text>
              </Animated.View>
            ) : null}
          </View>
        );
      })}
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
  label: { fontWeight: '600' },
  bulletWrap: { gap: 4 },
  bullet: { flexDirection: 'row', alignItems: 'flex-start', borderWidth: 1.5, borderRadius: radius.md, paddingLeft: spacing.md, paddingVertical: 2 },
  dot: { paddingTop: 10, fontSize: 16 },
  input: { flex: 1, minHeight: 44, fontSize: 15, lineHeight: 21, paddingVertical: 10, paddingHorizontal: spacing.sm, outlineStyle: 'none' } as object,
  tools: { flexDirection: 'row', alignItems: 'center', paddingTop: 4 },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});

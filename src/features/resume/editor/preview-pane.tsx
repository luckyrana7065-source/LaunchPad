import { RESUME_TEMPLATES, type ResumeContent, type ResumeTemplate } from '@contracts/resume.ts';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { ResumePreview } from '../render/resume-preview';

/**
 * Tiny sketch of each template for the picker. It is app UI (not the printed document),
 * so it uses theme colours: the modern template's indigo headings show as primary.
 */
const SAMPLE: Record<ResumeTemplate, { align: 'center' | 'flex-start'; brand: boolean; lines: number }> = {
  classic: { align: 'center', brand: false, lines: 4 },
  modern: { align: 'flex-start', brand: true, lines: 4 },
  compact: { align: 'flex-start', brand: false, lines: 6 },
};

function TemplateThumb({ template }: { template: ResumeTemplate }) {
  const { colors } = useTheme();
  const s = SAMPLE[template];
  const accent = s.brand ? colors.primary : colors.text;
  return (
    <View
      style={[styles.thumb, { backgroundColor: colors.surface, borderColor: colors.borderStrong }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.thumbName, { alignSelf: s.align, backgroundColor: accent }]} />
      <View style={[styles.thumbRule, { backgroundColor: accent }]} />
      {Array.from({ length: s.lines }, (_, i) => (
        <View key={i} style={[styles.thumbLine, { width: `${90 - (i % 3) * 15}%`, backgroundColor: colors.borderStrong }]} />
      ))}
    </View>
  );
}

export function TemplatePicker({ value, onChange }: { value: ResumeTemplate; onChange: (t: ResumeTemplate) => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  return (
    <View style={styles.picker} accessibilityRole="radiogroup" accessibilityLabel={t('preview.templateGroupA11y')}>
      {RESUME_TEMPLATES.map((tpl, i) => {
        const selected = tpl === value;
        const label = t(`templates.${tpl}.label`);
        return (
          <Animated.View key={tpl} entering={FadeInDown.delay(i * motion.stagger).duration(motion.base)} style={styles.flex}>
            <Pressable
              onPress={() => {
                haptic.tap();
                onChange(tpl);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={t('preview.templateA11y', { label, blurb: t(`templates.${tpl}.blurb`) })}
              style={[styles.option, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primarySoft : colors.surface }]}
              testID={`template-${tpl}`}
            >
              <TemplateThumb template={tpl} />
              <Text variant="label" center color={selected ? colors.primary : colors.text}>
                {label}
              </Text>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

export function PreviewPane({ content, template, onTemplate }: { content: ResumeContent; template: ResumeTemplate; onTemplate: (t: ResumeTemplate) => void }) {
  const { t } = useTranslation('resume');
  return (
    <View style={styles.wrap}>
      <TemplatePicker value={template} onChange={onTemplate} />
      <Text variant="caption" muted center>
        {t('preview.note', { blurb: t(`templates.${template}.blurb`) })}
      </Text>
      <Animated.View key={template} entering={FadeIn.duration(motion.slow)}>
        <ResumePreview content={content} template={template} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  picker: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  option: { alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderRadius: radius.md, borderWidth: 1.5 },
  thumb: { width: '100%', aspectRatio: 0.8, borderRadius: radius.sm / 2, padding: spacing.sm, gap: spacing.xs, borderWidth: StyleSheet.hairlineWidth },
  thumbName: { width: '50%', height: 5, borderRadius: radius.pill },
  thumbRule: { height: 1, opacity: 0.6 },
  thumbLine: { height: 3, borderRadius: radius.pill },
});

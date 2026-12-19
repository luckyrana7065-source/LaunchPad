import { RESUME_TEMPLATES, type ResumeContent, type ResumeTemplate } from '@contracts/resume.ts';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { ResumePreview } from '../render/resume-preview';

const SAMPLE: Record<ResumeTemplate, { align: 'center' | 'flex-start'; accent: string; lines: number }> = {
  classic: { align: 'center', accent: '#111111', lines: 4 },
  modern: { align: 'flex-start', accent: '#3730A3', lines: 4 },
  compact: { align: 'flex-start', accent: '#111111', lines: 6 },
};

function TemplateThumb({ template }: { template: ResumeTemplate }) {
  const s = SAMPLE[template];
  return (
    <View style={styles.thumb}>
      <View style={[styles.thumbName, { alignSelf: s.align, backgroundColor: s.accent }]} />
      <View style={[styles.thumbRule, { backgroundColor: s.accent }]} />
      {Array.from({ length: s.lines }, (_, i) => (
        <View key={i} style={[styles.thumbLine, { width: `${90 - (i % 3) * 15}%` }]} />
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
          <Animated.View key={tpl} entering={FadeInDown.delay(i * 60)} style={styles.flex}>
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
              <Text variant="label" color={selected ? colors.primary : colors.text}>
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
      <Animated.View key={template} entering={FadeIn.duration(250)}>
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
  thumb: { width: '100%', aspectRatio: 0.8, backgroundColor: '#fff', borderRadius: 4, padding: 6, gap: 3, borderWidth: StyleSheet.hairlineWidth, borderColor: '#CBD5E1' },
  thumbName: { width: '50%', height: 5, borderRadius: 2 },
  thumbRule: { height: 1, marginVertical: 2, opacity: 0.6 },
  thumbLine: { height: 3, borderRadius: 2, backgroundColor: '#CBD5E1' },
});

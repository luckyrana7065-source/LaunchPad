import { RESUME_TEMPLATES, type ResumeContent, type ResumeTemplate } from '@contracts/resume.ts';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { TEMPLATE_INFO } from '../format';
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
  return (
    <View style={styles.picker} accessibilityRole="radiogroup" accessibilityLabel="Template">
      {RESUME_TEMPLATES.map((t, i) => {
        const selected = t === value;
        return (
          <Animated.View key={t} entering={FadeInDown.delay(i * 60)} style={styles.flex}>
            <Pressable
              onPress={() => {
                haptic.tap();
                onChange(t);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={`${TEMPLATE_INFO[t].label} template. ${TEMPLATE_INFO[t].blurb}`}
              style={[styles.option, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primarySoft : colors.surface }]}
              testID={`template-${t}`}
            >
              <TemplateThumb template={t} />
              <Text variant="label" color={selected ? colors.primary : colors.text}>
                {TEMPLATE_INFO[t].label}
              </Text>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

export function PreviewPane({ content, template, onTemplate }: { content: ResumeContent; template: ResumeTemplate; onTemplate: (t: ResumeTemplate) => void }) {
  return (
    <View style={styles.wrap}>
      <TemplatePicker value={template} onChange={onTemplate} />
      <Text variant="caption" muted center>
        {TEMPLATE_INFO[template].blurb}. All templates are single-column and ATS-safe.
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

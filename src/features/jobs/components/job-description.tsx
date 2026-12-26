import { describeJob, descPreview, type DescBlock, type DescSpan } from '@contracts/job-description';
import * as WebBrowser from 'expo-web-browser';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, Text as RNText, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { Text } from '@/components/ui/text';
import { emphasis, fonts, motion, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** About this many lines show before "Show full description". */
const COLLAPSED_LINES = 10;
const DOT = 6;

function openLink(href: string) {
  if (href.startsWith('mailto:')) Linking.openURL(href).catch(() => {});
  else WebBrowser.openBrowserAsync(href, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET }).catch(() => {});
}

function Spans({ spans }: { spans: DescSpan[] }) {
  const { colors } = useTheme();
  return (
    <>
      {spans.map((s, i) =>
        s.style === 'bold' ? (
          <RNText key={i} style={styles.bold}>
            {s.text}
          </RNText>
        ) : s.style === 'italic' ? (
          <RNText key={i} style={styles.italic}>
            {s.text}
          </RNText>
        ) : s.style === 'link' && s.href ? (
          <RNText key={i} accessibilityRole="link" onPress={() => openLink(s.href!)} style={[styles.link, { color: colors.primary }]}>
            {s.text}
          </RNText>
        ) : (
          s.text
        ),
      )}
    </>
  );
}

function Block({ block }: { block: DescBlock }) {
  const { colors } = useTheme();
  switch (block.kind) {
    case 'heading':
      return (
        <Text accessibilityRole="header" style={[styles.bold, styles.heading]}>
          {block.text}
        </Text>
      );
    case 'paragraph':
      return (
        <Text selectable>
          {block.lines.map((line, j) => (
            <RNText key={j}>
              {j > 0 ? '\n' : null}
              <Spans spans={line} />
            </RNText>
          ))}
        </Text>
      );
    case 'note':
      return (
        <Text variant="bodySmall" muted selectable style={styles.italic}>
          <Spans spans={block.spans} />
        </Text>
      );
    case 'facts':
      return (
        <View style={styles.facts}>
          {block.items.map((f, j) => (
            <Text key={j} selectable>
              <RNText style={styles.bold}>{`${f.label}: `}</RNText>
              <Spans spans={f.value} />
            </Text>
          ))}
        </View>
      );
    case 'bullets':
    case 'steps':
      return (
        <View style={styles.list}>
          {block.items.map((item, j) => (
            <View key={j} style={styles.item}>
              {block.kind === 'bullets' ? (
                <View style={styles.marker}>
                  <View style={[styles.dot, { backgroundColor: colors.primary }]} />
                </View>
              ) : (
                <Text color={colors.primary} style={[styles.bold, styles.number]}>{`${block.start + j}.`}</Text>
              )}
              <Text selectable style={styles.flex}>
                <Spans spans={item} />
              </Text>
            </View>
          ))}
        </View>
      );
  }
}

/**
 * A job post laid out for reading: headings in bold, real lists, "Location: Pune" facts with the
 * label in bold, the years and pay people look for in bold, notes in italics, and links underlined
 * (the only underlined text). Long posts show their start and a "Show full description" toggle.
 */
export function JobDescription({ text, title }: { text: string; title?: string | null }) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const [open, setOpen] = useState(false);
  const blocks = useMemo(() => describeJob(text, title), [text, title]);
  const preview = useMemo(() => descPreview(blocks, COLLAPSED_LINES), [blocks]);
  const shown = open || !preview.more ? blocks : preview.blocks;
  return (
    <Animated.View layout={LinearTransition.duration(motion.base)} style={styles.wrap}>
      {shown.map((block, i) => (
        <Block key={i} block={block} />
      ))}
      {preview.more ? (
        <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={spacing.sm}>
          <View style={styles.toggle}>
            <Text variant="label" color={colors.primary}>
              {open ? t('detail.showLess') : t('detail.showMore')}
            </Text>
          </View>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md, overflow: 'hidden' },
  // A heading sits closer to what it introduces than to what came before.
  heading: { marginTop: spacing.xs, marginBottom: -spacing.xs },
  bold: { ...emphasis },
  italic: { fontFamily: fonts.italic },
  link: { textDecorationLine: 'underline' },
  facts: { gap: spacing.xs },
  list: { gap: spacing.sm },
  item: { flexDirection: 'row', gap: spacing.sm },
  marker: { width: spacing.md, height: typography.body.lineHeight, alignItems: 'center', justifyContent: 'center' },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  number: { minWidth: spacing.lg + spacing.xs },
  flex: { flex: 1 },
  toggle: { paddingVertical: spacing.xs },
});

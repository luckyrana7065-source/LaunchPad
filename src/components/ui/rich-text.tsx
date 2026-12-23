import { Text as RNText, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { type Block, parseBlocks, parseInline, type Span } from '@contracts/rich-text';
import { emphasis, monoFontFamily, radius, spacing, typography, type TypographyVariant } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { Text } from './text';

type Props = {
  /** Text in the format described in _shared/contracts/rich-text.ts. */
  children: string;
  variant?: TypographyVariant;
  muted?: boolean;
  color?: string;
  center?: boolean;
  selectable?: boolean;
  /** One run of text (UI strings): no paragraphs, lists or code blocks. */
  inline?: boolean;
  style?: StyleProp<TextStyle>;
  testID?: string;
};

const DOT = 6;

function Spans({ spans }: { spans: Span[] }) {
  const { colors } = useTheme();
  return (
    <>
      {spans.map((s, i) =>
        s.style === 'bold' ? (
          <RNText key={i} style={styles.bold}>
            {s.text}
          </RNText>
        ) : s.style === 'mark' ? (
          <RNText key={i} style={[styles.bold, { backgroundColor: colors.accentSoft, color: colors.text }]}>
            {s.text}
          </RNText>
        ) : s.style === 'code' ? (
          <RNText key={i} style={[styles.code, { backgroundColor: colors.surfaceAlt, color: colors.text }]}>
            {s.text}
          </RNText>
        ) : (
          s.text
        ),
      )}
    </>
  );
}

/** Text with bold key terms, a highlighted takeaway, code, and real lists, for reading on a phone. */
export function RichText({ children, variant = 'body', muted, color, center, selectable, inline, style, testID }: Props) {
  const { colors } = useTheme();
  const textProps = { variant, muted, color, center, selectable };
  if (inline) {
    return (
      <Text {...textProps} style={style} testID={testID}>
        <Spans spans={parseInline(children)} />
      </Text>
    );
  }
  const lineHeight = typography[variant].lineHeight;
  const render = (b: Block, i: number) => {
    switch (b.kind) {
      case 'paragraph':
        return (
          <Text key={i} {...textProps} style={style}>
            {b.lines.map((line, j) => (
              <RNText key={j}>
                {j > 0 ? '\n' : null}
                <Spans spans={line} />
              </RNText>
            ))}
          </Text>
        );
      case 'bullets':
        return (
          <View key={i} style={styles.list}>
            {b.items.map((item, j) => (
              <View key={j} style={styles.item}>
                <View style={[styles.markerBox, { height: lineHeight }]}>
                  <View style={[styles.dot, { backgroundColor: colors.primary }]} />
                </View>
                <Text {...textProps} style={[styles.flex, style]}>
                  <Spans spans={item} />
                </Text>
              </View>
            ))}
          </View>
        );
      case 'steps':
        return (
          <View key={i} style={styles.list}>
            {b.items.map((item, j) => (
              <View key={j} style={styles.item}>
                <Text variant={variant} color={colors.primary} style={[styles.number, styles.bold]}>
                  {`${b.start + j}.`}
                </Text>
                <Text {...textProps} style={[styles.flex, style]}>
                  <Spans spans={item} />
                </Text>
              </View>
            ))}
          </View>
        );
      case 'code':
        return (
          <View key={i} style={[styles.codeBlock, { backgroundColor: colors.surfaceAlt }]}>
            <Text variant="bodySmall" selectable style={styles.mono}>
              {b.text}
            </Text>
          </View>
        );
    }
  };
  return (
    <View style={styles.blocks} testID={testID}>
      {parseBlocks(children).map(render)}
    </View>
  );
}

const styles = StyleSheet.create({
  blocks: { gap: spacing.md },
  list: { gap: spacing.sm },
  item: { flexDirection: 'row', gap: spacing.sm },
  markerBox: { width: spacing.md, alignItems: 'center', justifyContent: 'center' },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  number: { minWidth: spacing.lg + spacing.xs },
  flex: { flex: 1 },
  bold: { ...emphasis },
  code: { fontFamily: monoFontFamily },
  mono: { fontFamily: monoFontFamily },
  codeBlock: { borderRadius: radius.sm, padding: spacing.md },
});

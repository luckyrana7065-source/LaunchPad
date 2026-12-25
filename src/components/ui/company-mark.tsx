import { StyleSheet, View } from 'react-native';
import { radius } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { Text } from './text';

/** Up to two letters for a name: "Acme Analytics" → "AA", "Zestly" → "ZE". */
export function initials(name: string): string {
  const words: string[] = name.match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];
  const letters = words.length > 1 ? words.slice(0, 2).map((w) => [...w][0]) : [...(words[0] ?? '')].slice(0, 2);
  return letters.join('').toUpperCase();
}

/** A steady number for a company, so it keeps its colour. */
export function colorIndex(name: string): number {
  let h = 0;
  for (const c of name.trim().toLowerCase()) h = (h * 31 + (c.codePointAt(0) ?? 0)) % 9973;
  return h;
}

/**
 * A company, as a square with its initials (never its logo: docs/design-system.md), in one of four
 * soft brand tints chosen from the name. Every pair is AA (tokens.test.ts). Decorative: the row
 * beside it names the company.
 */
export function CompanyMark({ name, size = 48 }: { name: string | null | undefined; size?: number }) {
  const { colors } = useTheme();
  const tones = [
    [colors.primarySoft, colors.primary],
    [colors.successSoft, colors.success],
    [colors.accentSoft, colors.accentText],
    [colors.warningSoft, colors.warning],
  ] as const;
  const [bg, fg] = tones[colorIndex(name ?? '') % tones.length]!;
  const letters = initials(name ?? '');
  return (
    <View
      style={[styles.mark, { width: size, height: size, backgroundColor: bg }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Text variant={size >= 48 ? 'heading' : 'label'} color={fg} maxFontSizeMultiplier={1}>
        {letters || '•'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});

import { Text as RNText, type TextProps } from 'react-native';
import { maxFontScale, typography, type TypographyVariant } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = TextProps & { variant?: TypographyVariant; muted?: boolean; color?: string; center?: boolean };

export function Text({ variant = 'body', muted, color, center, style, ...rest }: Props) {
  const { colors } = useTheme();
  return (
    <RNText
      maxFontSizeMultiplier={maxFontScale}
      // Android would otherwise even out line lengths, and break lines where iOS doesn't.
      textBreakStrategy="simple"
      style={[
        typography[variant],
        // Android adds space above and below text that iOS doesn't, so it sat off-centre in buttons.
        { includeFontPadding: false, color: color ?? (muted ? colors.textMuted : colors.text) },
        center && { textAlign: 'center' },
        style,
      ]}
      {...rest}
    />
  );
}

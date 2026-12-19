import { Text as RNText, type TextProps } from 'react-native';
import { fontFamily, maxFontScale, typography, type TypographyVariant } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Props = TextProps & { variant?: TypographyVariant; muted?: boolean; color?: string; center?: boolean };

export function Text({ variant = 'body', muted, color, center, style, ...rest }: Props) {
  const { colors } = useTheme();
  return (
    <RNText
      maxFontSizeMultiplier={maxFontScale}
      style={[
        typography[variant],
        { fontFamily, color: color ?? (muted ? colors.textMuted : colors.text) },
        center && { textAlign: 'center' },
        style,
      ]}
      {...rest}
    />
  );
}

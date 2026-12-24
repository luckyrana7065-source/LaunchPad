import type { ComponentRef, Ref } from 'react';
import { Platform, TextInput, type TextInputProps } from 'react-native';
import { withAlpha } from '@/theme/shadow';
import { fonts, maxFontScale, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type InputRef = ComponentRef<typeof TextInput>;

/**
 * The bare text box inside every field: the same font, cursor and selection colour on iOS and Android.
 * Screens use TextField or a field built on this, never TextInput.
 */
export function Input({ style, ...rest }: TextInputProps & { ref?: Ref<InputRef> }) {
  const { colors } = useTheme();
  return (
    <TextInput
      maxFontSizeMultiplier={maxFontScale}
      placeholderTextColor={colors.textMuted}
      cursorColor={colors.primary}
      selectionHandleColor={colors.primary}
      // iOS lightens this itself for the highlight; Android paints it as it is, over the text.
      selectionColor={Platform.OS === 'android' ? withAlpha(colors.primary, 0.3) : colors.primary}
      underlineColorAndroid="transparent"
      textAlignVertical={rest.multiline ? 'top' : 'center'}
      style={[{ includeFontPadding: false, color: colors.text, fontFamily: fonts.regular, fontSize: typography.body.fontSize }, style]}
      {...rest}
    />
  );
}

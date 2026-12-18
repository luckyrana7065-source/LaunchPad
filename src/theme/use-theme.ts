import { useColorScheme } from 'react-native';
import { darkColors, lightColors } from './tokens';

export function useTheme() {
  const scheme = useColorScheme();
  const dark = scheme === 'dark';
  return { dark, colors: dark ? darkColors : lightColors };
}

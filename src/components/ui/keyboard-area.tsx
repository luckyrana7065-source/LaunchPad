import { HeaderHeightContext } from 'expo-router/react-navigation';
import { use, type ReactNode } from 'react';
import { KeyboardAvoidingView, StyleSheet } from 'react-native';

/**
 * Shrinks the page while the keyboard is open, so the field being typed in and the buttons under it
 * stay in view. Android needs it too: apps now draw behind the keyboard there, as on iOS.
 */
export function KeyboardArea({ children }: { children: ReactNode }) {
  // It measures itself from under the title bar, while the keyboard is measured from the top of the screen.
  const titleBar = use(HeaderHeightContext) ?? 0;
  return (
    <KeyboardAvoidingView style={styles.fill} behavior="padding" keyboardVerticalOffset={titleBar}>
      {children}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });

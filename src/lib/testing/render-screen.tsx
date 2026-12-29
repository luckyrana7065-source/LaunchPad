// Renders a screen or panel for a test as the app shows it: inside a phone-sized safe area, which
// sheets and full screens need. Never imported by the app.
import { render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

/** A 390 × 844 phone with a notch and a home indicator. */
const PHONE = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

function Phone({ children }: { children: ReactNode }) {
  return <SafeAreaProvider initialMetrics={PHONE}>{children}</SafeAreaProvider>;
}

export const renderScreen = (ui: ReactElement) => render(ui, { wrapper: Phone });

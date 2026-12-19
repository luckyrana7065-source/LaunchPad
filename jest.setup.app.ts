// Runs before every app test file.
import './src/i18n';

// AsyncStorage has no native module under Jest: use the library's in-memory mock.
// (jest.mock is hoisted above the import, so i18n loads with the mock in place.)
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

// Crash reports and analytics talk to native modules and the network: never under Jest.
jest.mock('@sentry/react-native', () => ({ init: jest.fn(), close: jest.fn(() => Promise.resolve()), captureException: jest.fn() }));
jest.mock('posthog-react-native', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    optIn: jest.fn(() => Promise.resolve()),
    optOut: jest.fn(() => Promise.resolve()),
    reset: jest.fn(),
    capture: jest.fn(),
  })),
}));

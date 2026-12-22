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

// Local notifications are native: an in-memory stand-in records what would be scheduled.
jest.mock('expo-notifications', () => {
  const scheduled = new Map<string, unknown>();
  return {
    __scheduled: scheduled,
    AndroidImportance: { HIGH: 4 },
    SchedulableTriggerInputTypes: { DATE: 'date' },
    setNotificationHandler: jest.fn(),
    setNotificationChannelAsync: jest.fn(() => Promise.resolve(null)),
    getPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true, canAskAgain: true })),
    requestPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true, canAskAgain: true })),
    getAllScheduledNotificationsAsync: jest.fn(() => Promise.resolve([...scheduled.keys()].map((identifier) => ({ identifier })))),
    scheduleNotificationAsync: jest.fn((req: { identifier: string }) => {
      scheduled.set(req.identifier, req);
      return Promise.resolve(req.identifier);
    }),
    cancelScheduledNotificationAsync: jest.fn((id: string) => {
      scheduled.delete(id);
      return Promise.resolve();
    }),
    useLastNotificationResponse: jest.fn(() => null),
  };
});

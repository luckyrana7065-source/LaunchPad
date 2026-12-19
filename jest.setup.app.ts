// Runs before every app test file.
import './src/i18n';

// AsyncStorage has no native module under Jest: use the library's in-memory mock.
// (jest.mock is hoisted above the import, so i18n loads with the mock in place.)
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

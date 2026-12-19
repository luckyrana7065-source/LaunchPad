import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_PRIVACY_PREFS, getPrivacyPrefs, loadPrivacyPrefs, resetPrivacyPrefsForTests, subscribePrivacyPrefs, updatePrivacyPrefs } from './preferences';

beforeEach(async () => {
  await AsyncStorage.clear();
  resetPrivacyPrefsForTests();
});

describe('privacy preferences', () => {
  it('starts with crash reports on and analytics off', async () => {
    expect(await loadPrivacyPrefs()).toEqual(DEFAULT_PRIVACY_PREFS);
    expect(DEFAULT_PRIVACY_PREFS).toMatchObject({ crashReports: true, analytics: false });
  });

  it('saves a change, stamps the time and tells listeners', async () => {
    const heard = jest.fn();
    subscribePrivacyPrefs(heard);
    await updatePrivacyPrefs({ analytics: true });
    expect(getPrivacyPrefs()).toMatchObject({ crashReports: true, analytics: true });
    expect(getPrivacyPrefs().decidedAt).toEqual(expect.any(String));
    expect(heard).toHaveBeenCalled();

    resetPrivacyPrefsForTests();
    expect(await loadPrivacyPrefs()).toMatchObject({ analytics: true });
  });

  it('falls back to the defaults when the saved value is unreadable', async () => {
    await AsyncStorage.setItem('launchpad.privacy.v1', '{"analytics":"yes"}');
    expect(await loadPrivacyPrefs()).toEqual(DEFAULT_PRIVACY_PREFS);
  });
});

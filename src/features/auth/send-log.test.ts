import AsyncStorage from '@react-native-async-storage/async-storage';
import { secondsUntilResend } from '@/lib/otp-cooldown';
import { getSendLog, hydrateSendLogs, recordSend, sendLogsReady } from './send-log';

describe('OTP send log', () => {
  it('keeps the wait across a restart', async () => {
    await sendLogsReady();
    const now = Date.now();
    recordSend('+919876543210', now);
    await new Promise((r) => setTimeout(r, 0));
    const saved = JSON.parse((await AsyncStorage.getItem('launchpad.otp-sends.v1')) as string);
    expect(saved['+919876543210']).toEqual([now]);
    expect(secondsUntilResend(getSendLog('+919876543210'), now + 1000)).toBe(29);
  });

  it('loads saved sends and drops those older than an hour', async () => {
    const now = Date.now();
    await AsyncStorage.setItem('launchpad.otp-sends.v1', JSON.stringify({ '+919000000001': [now - 2 * 60 * 60 * 1000, now - 5000], '+919000000002': 'junk' }));
    await hydrateSendLogs(now);
    expect(getSendLog('+919000000001')).toEqual([now - 5000]);
    expect(getSendLog('+919000000002')).toEqual([]);
  });
});

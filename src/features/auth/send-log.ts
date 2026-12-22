import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SendLog } from '@/lib/otp-cooldown';

// Per-number send history, used to pace "Resend code" and "Send code". Kept on the phone too, so
// closing and reopening the app doesn't reset the wait (each SMS costs money).
const STORAGE_KEY = 'launchpad.otp-sends.v1';
const KEEP_MS = 60 * 60 * 1000;
const logs = new Map<string, SendLog>();

const recentOnly = (log: SendLog, now: number) => log.filter((t) => now - t < KEEP_MS);

/** Loads saved sends into memory; sends recorded meanwhile are kept. */
export async function hydrateSendLogs(now = Date.now()): Promise<void> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? '{}') as Record<string, unknown>;
    for (const [phone, value] of Object.entries(saved)) {
      if (!Array.isArray(value)) continue;
      const times = recentOnly(value.filter((t): t is number => typeof t === 'number'), now);
      if (times.length) logs.set(phone, [...new Set([...times, ...(logs.get(phone) ?? [])])].sort((a, b) => a - b));
    }
  } catch {
    // Unreadable: start fresh; the server still limits sends.
  }
}
const hydrated = hydrateSendLogs();

function persist(now: number) {
  const out: Record<string, SendLog> = {};
  for (const [phone, log] of logs) {
    const recent = recentOnly(log, now);
    if (recent.length) out[phone] = recent;
  }
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(out)).catch(() => {});
}

export function recordSend(phone: string, now = Date.now()) {
  logs.set(phone, [...(logs.get(phone) ?? []), now]);
  persist(now);
}

export function getSendLog(phone: string): SendLog {
  return logs.get(phone) ?? [];
}

/** Resolves once saved sends are loaded, so a check right after launch sees them. */
export const sendLogsReady = () => hydrated;

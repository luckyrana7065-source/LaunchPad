import type { SendLog } from '@/lib/otp-cooldown';

// In-memory per-number send history, used to pace "Resend code".
const logs = new Map<string, SendLog>();

export function recordSend(phone: string) {
  logs.set(phone, [...(logs.get(phone) ?? []), Date.now()]);
}

export function getSendLog(phone: string): SendLog {
  return logs.get(phone) ?? [];
}

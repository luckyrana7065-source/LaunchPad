/**
 * Client-side resend pacing for OTPs: 30s, then 60s, then 120s between sends,
 * at most 5 sends per hour. Supabase enforces its own limits server-side too;
 * this keeps honest users from hitting them and wasting SMS credits.
 */
export const RESEND_STEPS_SECONDS = [30, 60, 120] as const;
export const MAX_SENDS_PER_HOUR = 5;

export type SendLog = number[]; // epoch ms of each send

export function secondsUntilResend(log: SendLog, now = Date.now()): number {
  const recent = log.filter((t) => now - t < 60 * 60 * 1000);
  if (recent.length === 0) return 0;
  if (recent.length >= MAX_SENDS_PER_HOUR) {
    return Math.ceil((recent[0] + 60 * 60 * 1000 - now) / 1000);
  }
  const step = RESEND_STEPS_SECONDS[Math.min(recent.length - 1, RESEND_STEPS_SECONDS.length - 1)];
  const last = recent[recent.length - 1];
  return Math.max(0, Math.ceil((last + step * 1000 - now) / 1000));
}

export function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`;
}

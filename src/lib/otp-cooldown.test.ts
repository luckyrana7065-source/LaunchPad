import { formatCountdown, secondsUntilResend } from './otp-cooldown';

const t0 = 1_000_000_000_000;

describe('secondsUntilResend', () => {
  it('allows the first send immediately', () => expect(secondsUntilResend([], t0)).toBe(0));
  it('waits 30s, then 60s, then 120s', () => {
    expect(secondsUntilResend([t0], t0 + 10_000)).toBe(20);
    expect(secondsUntilResend([t0, t0 + 30_000], t0 + 30_000)).toBe(60);
    expect(secondsUntilResend([t0, t0 + 30_000, t0 + 90_000], t0 + 90_000)).toBe(120);
  });
  it('blocks after 5 sends in an hour until the oldest expires', () => {
    const log = [0, 1, 2, 3, 4].map((i) => t0 + i * 200_000);
    expect(secondsUntilResend(log, t0 + 900_000)).toBe(2700);
    expect(secondsUntilResend(log, t0 + 3_600_001)).toBe(0); // oldest expired, last send long ago
  });
  it('formats countdowns', () => {
    expect(formatCountdown(45)).toBe('45s');
    expect(formatCountdown(125)).toBe('2:05');
  });
});

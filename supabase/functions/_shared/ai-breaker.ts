// When the AI is down, say so at once. A call that can't reach it can take two minutes to fail, so
// after a few in a row the next ones are refused straight away for a short while. Then a call every
// few seconds goes through to find out whether the AI is back; the first answer opens it to everyone.
//
// Kept in memory, per running copy of a function: under load each copy sees plenty of calls, and with
// few calls there is nothing to protect.
import { HttpError } from './http.ts';

export type Breaker = {
  /** Call before asking the AI. Throws 503 ai_unavailable, with when to try again, while it is resting. */
  check(): void;
  /** The AI answered, whatever it said. */
  answered(): void;
  /** The AI couldn't be reached, or didn't answer in time. */
  unreachable(): void;
};

export function createBreaker({ failures = 4, restMs = 20_000, tryEveryMs = 5_000, now = () => Date.now() } = {}): Breaker {
  let inARow = 0;
  let restUntil = 0;
  return {
    check() {
      if (inARow < failures) return;
      const left = restUntil - now();
      if (left > 0) throw new HttpError(503, 'ai_unavailable', Math.ceil(left / 1000));
      // This call finds out. The next may try a little later, in case this one hangs.
      restUntil = now() + tryEveryMs;
    },
    answered() {
      inARow = 0;
    },
    unreachable() {
      inARow++;
      if (inARow >= failures) restUntil = now() + restMs;
    },
  };
}

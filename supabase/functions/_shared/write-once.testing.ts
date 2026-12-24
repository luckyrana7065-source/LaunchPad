// Leases kept in memory, with the rules of public.claim_ai_lease. Never imported by index.ts.
import type { Leases } from './write-once.ts';

export type MemoryLeases = Leases & { held: Map<string, { holder: string; until: number }> };

export function memoryLeases(now: () => number = () => Date.now()): MemoryLeases {
  const held: MemoryLeases['held'] = new Map();
  return {
    held,
    claim(key, holder, seconds) {
      const current = held.get(key);
      if (current && current.until > now()) return Promise.resolve(false);
      held.set(key, { holder, until: now() + seconds * 1000 });
      return Promise.resolve(true);
    },
    release(key, holder) {
      if (held.get(key)?.holder === holder) held.delete(key);
      return Promise.resolve();
    },
  };
}

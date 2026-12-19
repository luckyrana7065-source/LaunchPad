/** JSON with object keys sorted, so the same data always gives the same text (the database reorders keys). */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

/** FNV-1a, 32 bit, as 8 hex digits. Only compares versions of one résumé; not for security. */
export function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export type DraftSnapshot = { content: unknown; template: string };

/** Fingerprint of what the person edits: the content and the template. */
export function hashSnapshot(s: DraftSnapshot): string {
  return fnv1a(stableStringify({ content: s.content, template: s.template }));
}

export type ServerCopy = DraftSnapshot & { updated_at: string };

/**
 * What to do with a local draft when its résumé opens.
 * - none: no draft.
 * - same: the server already has exactly this; delete the draft.
 * - apply: only this phone changed since the draft's base; use the draft and save it.
 * - conflict: the server copy changed too (another device): ask which to keep.
 */
export type DraftDecision = 'none' | 'same' | 'apply' | 'conflict';

export function decideDraft(draft: { baseUpdatedAt: string; baseHash: string; snapshot: DraftSnapshot } | null, server: ServerCopy): DraftDecision {
  if (!draft) return 'none';
  const serverHash = hashSnapshot(server);
  if (serverHash === hashSnapshot(draft.snapshot)) return 'same';
  // A rename or a new target job also moves updated_at; only a change to the content counts as a conflict.
  if (server.updated_at === draft.baseUpdatedAt || serverHash === draft.baseHash) return 'apply';
  return 'conflict';
}

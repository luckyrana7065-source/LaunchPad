/**
 * Exact port of SQL `public.skill_slug(raw)`:
 *   trim(both '-' from regexp_replace(lower(trim(raw)), '[^a-z0-9+#.]+', '-', 'g'))
 *
 * Notes on parity with Postgres:
 * - `trim(raw)` with no characters argument strips spaces only (not tabs/newlines);
 *   those are then turned into '-' and stripped as edge dashes, so the result matches.
 * - Every character outside a-z, 0-9, '+', '#', '.' (including all non-ASCII) becomes '-'.
 * - Dots are kept, so 'Node.js' -> 'node.js' and '.NET' -> '.net'.
 */
export function skillSlug(raw: string): string {
  return raw
    .replace(/^ +| +$/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9+#.]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

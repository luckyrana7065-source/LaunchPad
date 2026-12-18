/** Appends newly picked images, skipping ones already in the tray, up to `max`. */
export function addPicked<T extends { uri: string }>(current: T[], picked: T[], max: number): T[] {
  const seen = new Set(current.map((i) => i.uri));
  const out = [...current];
  for (const p of picked) {
    if (out.length >= max) break;
    if (seen.has(p.uri)) continue;
    seen.add(p.uri);
    out.push(p);
  }
  return out;
}

/** Moves one image earlier (-1) or later (+1); no-op at the ends. */
export function moveImage<T extends { id: string }>(list: T[], id: string, delta: -1 | 1): T[] {
  const from = list.findIndex((i) => i.id === id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

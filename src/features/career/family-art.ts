import type { ArtName } from '@/components/ui/art-images';

/** The picture for each field of work, in the order they are offered. */
export const FAMILY_ART: Record<string, ArtName> = {
  software: 'laptop',
  data: 'chart',
  ai: 'robot',
  design: 'palette',
  business: 'briefcase',
  marketing: 'megaphone',
  finance: 'coins',
  people: 'idcard',
  operations: 'parcel',
  engineering: 'gear',
  healthcare: 'medkit',
  education: 'books',
  product: 'bulb',
  legal: 'scales',
};

/** A field added on the server later still gets a picture. */
export function familyArt(family: string): ArtName {
  return Object.hasOwn(FAMILY_ART, family) ? FAMILY_ART[family] : 'compass';
}

const ORDER = Object.keys(FAMILY_ART);

/** Roles grouped by field, in the order above; fields we don't know come last. Titles are A to Z. */
export function groupByFamily<R extends { family: string; title: string }>(roles: readonly R[]): { family: string; roles: R[] }[] {
  const groups = new Map<string, R[]>();
  for (const r of roles) {
    const group = groups.get(r.family);
    if (group) group.push(r);
    else groups.set(r.family, [r]);
  }
  const place = (family: string) => (ORDER.includes(family) ? ORDER.indexOf(family) : ORDER.length);
  return [...groups]
    .map(([family, list]) => ({ family, roles: list.sort((a, b) => a.title.localeCompare(b.title)) }))
    .sort((a, b) => place(a.family) - place(b.family) || a.family.localeCompare(b.family));
}

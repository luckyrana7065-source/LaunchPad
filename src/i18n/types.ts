/**
 * The shape a translation must have: the same keys as the English source, at
 * every level, with any string as the value. A missing or extra key is a
 * TypeScript error, so a language can never fall out of sync with English.
 */
export type Messages<T> = { readonly [K in keyof T]: T[K] extends string ? string : Messages<T[K]> };

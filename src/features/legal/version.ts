/**
 * The privacy notice + terms version the app shows. Must equal public.current_policy_version()
 * in the latest consent migration (a test checks). Bump both when either document changes:
 * everyone is then asked to agree again.
 */
// A label, not a date shown to anyone (the documents show LEGAL_ENTITY.updated).
export const POLICY_VERSION = '2026-12-26b';

/** False until a lawyer has reviewed the drafts; the documents then show a "draft" note. */
export const LEGAL_REVIEWED = false;

// Public surface of the ATS engine.
export * from './types';
export { scoreResume, topFixes, ATS_WEIGHTS, ATS_LIMITS } from './score';
export { AtsPanel, AtsScoreBadge } from './ats-panel';
export { gradeFor, gradeColor, gradeSoftColor, gradeLabel } from './grade';
export { findGaps, fixActionKind, fixSection, fixesInPlace, locatePlaceholder, profileLinkFromInput, sameTextField, skillGroupChoices } from './fixes';
export type { FixActionKind, FixSection, GroupChoice } from './fixes';

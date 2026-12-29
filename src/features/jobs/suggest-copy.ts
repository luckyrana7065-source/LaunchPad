import { i18n } from '@/i18n';
import type { SuggestionReason } from './suggest';

/** The "why" line names at most this many reasons. */
export const WHY_REASONS = 3;

/** "SQL", "SQL and Excel", "SQL, Excel and Python". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return i18n.t('jobs:suggested.listAnd', { first: names.slice(0, -1).join(', '), last: names[names.length - 1] });
}

/** One reason in words, in the current language. */
export function reasonText(reason: SuggestionReason): string {
  switch (reason.kind) {
    case 'goal':
      return i18n.t('jobs:suggested.why.goal');
    case 'role':
      return i18n.t('jobs:suggested.why.role', { role: reason.role });
    case 'skills': {
      const more = reason.count - reason.matched.length;
      return more > 0
        ? i18n.t('jobs:suggested.why.skillsMore', { list: reason.matched.join(', '), count: more })
        : i18n.t('jobs:suggested.why.skills', { list: joinNames(reason.matched) });
    }
    case 'experience':
      return reason.years < 1 ? i18n.t('jobs:suggested.why.fresher') : i18n.t('jobs:suggested.why.experience', { count: reason.years });
    case 'remote':
      return i18n.t('jobs:suggested.why.remote');
    case 'city':
      // The card already names the city: say that it's theirs.
      return i18n.t('jobs:suggested.why.city');
  }
}

/** The reasons shown for a job, most telling first: "Matches your goal", "You have SQL and Excel"… */
export const suggestionReasons = (reasons: readonly SuggestionReason[]): string[] => reasons.slice(0, WHY_REASONS).map(reasonText);

/** Why a job is suggested, in one line: "Matches your goal · You have SQL and Excel · In your city". */
export const suggestionWhy = (reasons: readonly SuggestionReason[]): string => suggestionReasons(reasons).join(' · ');

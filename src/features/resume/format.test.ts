import { formatEdited } from './format';

describe('formatEdited', () => {
  const now = new Date('2026-12-18T12:00:00Z');
  it.each([
    ['2026-12-18T11:59:45Z', 'Edited just now'],
    ['2026-12-18T11:30:00Z', 'Edited 30 min ago'],
    ['2026-12-18T07:00:00Z', 'Edited 5 h ago'],
    ['2026-12-17T10:00:00Z', 'Edited yesterday'],
    ['2026-12-14T10:00:00Z', 'Edited 4 days ago'],
    ['not a date', ''],
  ])('%s → %s', (iso, expected) => {
    expect(formatEdited(iso, now)).toBe(expected);
  });

  it('shows a date for older edits', () => {
    expect(formatEdited('2026-11-02T10:00:00Z', now)).toMatch(/^Edited 2 /);
    expect(formatEdited('2025-11-02T10:00:00Z', now)).toMatch(/2025$/);
  });
});

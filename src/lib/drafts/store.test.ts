import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clearDraftsForResume,
  clearNotesDraft,
  clearResumeDraft,
  clearInterviewDrafts,
  clearUserDrafts,
  clearJobNotesDraft,
  interviewDraftKey,
  jobNotesKey,
  loadJobNotesDraft,
  saveJobNotesDraft,
  clearSprintDraft,
  sprintDraftKey,
  DRAFT_PREFIX,
  DRAFT_TTL_MS,
  loadNotesDraft,
  loadResumeDraft,
  MAX_DRAFT_CHARS,
  MAX_NOTES_CHARS,
  notesKey,
  pruneDrafts,
  pruneDraftsOnce,
  resetDraftsForTests,
  resumeKey,
  saveNotesDraft,
  saveResumeDraft,
  type ResumeDraftInput,
} from './store';

const ASHA = 'user-asha';
const RAVI = 'user-ravi';
const NOW = Date.UTC(2026, 11, 19, 10, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

const edit = (headline = 'Data Analyst'): ResumeDraftInput => ({
  baseUpdatedAt: '2026-12-19T09:00:00.000+00:00',
  baseHash: 'abcd1234',
  snapshot: { content: { headline, summary: '' }, template: 'classic' },
});

beforeEach(async () => {
  await AsyncStorage.clear();
  resetDraftsForTests();
});

describe('rough notes drafts', () => {
  it('saves and restores the text with the time it was saved', async () => {
    expect(await saveNotesDraft(ASHA, 'BCA 2024, Excel, SQL', NOW)).toBe(true);
    expect(await loadNotesDraft(ASHA, NOW + 1000)).toEqual({ kind: 'notes', userId: ASHA, savedAt: NOW, text: 'BCA 2024, Excel, SQL' });
  });

  it('keeps the text exactly as typed, Hinglish and emoji included', async () => {
    const text = 'Maine 2 saal tuition padhaya 📚\n  Excel mein pivot tables\n';
    await saveNotesDraft(ASHA, text, NOW);
    expect((await loadNotesDraft(ASHA, NOW))?.text).toBe(text);
  });

  it('deletes the draft when the box is emptied', async () => {
    await saveNotesDraft(ASHA, 'some notes', NOW);
    await saveNotesDraft(ASHA, '   \n ', NOW);
    expect(await AsyncStorage.getItem(notesKey(ASHA))).toBeNull();
    expect(await loadNotesDraft(ASHA, NOW)).toBeNull();
  });

  it('clears on request', async () => {
    await saveNotesDraft(ASHA, 'some notes', NOW);
    await clearNotesDraft(ASHA);
    expect(await loadNotesDraft(ASHA, NOW)).toBeNull();
  });

  it('refuses text over the size cap and keeps the previous draft', async () => {
    await saveNotesDraft(ASHA, 'first notes', NOW);
    expect(await saveNotesDraft(ASHA, 'x'.repeat(MAX_NOTES_CHARS + 1), NOW)).toBe(false);
    expect((await loadNotesDraft(ASHA, NOW))?.text).toBe('first notes');
  });

  it('reports a storage failure instead of throwing', async () => {
    // The library's Jest mock is already a jest.fn: queue one failure on it.
    (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
    expect(await saveNotesDraft(ASHA, 'notes', NOW)).toBe(false);
  });
});

describe('résumé edit drafts', () => {
  it('saves and restores the edit with its base', async () => {
    expect(await saveResumeDraft(ASHA, 'r1', edit(), NOW)).toBe(true);
    expect(await loadResumeDraft(ASHA, 'r1', NOW)).toEqual({ kind: 'resume', userId: ASHA, resumeId: 'r1', savedAt: NOW, ...edit() });
  });

  it('keeps one draft per résumé and overwrites it with the latest edit', async () => {
    await saveResumeDraft(ASHA, 'r1', edit('One'), NOW);
    await saveResumeDraft(ASHA, 'r2', edit('Two'), NOW);
    await saveResumeDraft(ASHA, 'r1', edit('One, later'), NOW + 5000);
    expect((await loadResumeDraft(ASHA, 'r1', NOW + 5000))?.snapshot.content.headline).toBe('One, later');
    expect((await loadResumeDraft(ASHA, 'r2', NOW + 5000))?.snapshot.content.headline).toBe('Two');
  });

  it('clears one résumé without touching the others', async () => {
    await saveResumeDraft(ASHA, 'r1', edit(), NOW);
    await saveResumeDraft(ASHA, 'r2', edit(), NOW);
    await clearResumeDraft(ASHA, 'r1');
    expect(await loadResumeDraft(ASHA, 'r1', NOW)).toBeNull();
    expect(await loadResumeDraft(ASHA, 'r2', NOW)).not.toBeNull();
  });

  it('refuses a draft over the size cap', async () => {
    const huge = { ...edit(), snapshot: { content: { summary: 'x'.repeat(MAX_DRAFT_CHARS) }, template: 'classic' } };
    expect(await saveResumeDraft(ASHA, 'r1', huge, NOW)).toBe(false);
    expect(await AsyncStorage.getItem(resumeKey(ASHA, 'r1'))).toBeNull();
  });

  it('deletes the local copies of a deleted résumé', async () => {
    await saveResumeDraft(ASHA, 'r1', edit(), NOW);
    await saveResumeDraft(ASHA, 'r10', edit(), NOW);
    await clearDraftsForResume('r1');
    expect(await loadResumeDraft(ASHA, 'r1', NOW)).toBeNull();
    expect(await loadResumeDraft(ASHA, 'r10', NOW)).not.toBeNull();
  });
});

describe('per-user isolation', () => {
  it('never returns one person’s drafts to another', async () => {
    await saveNotesDraft(ASHA, 'Asha’s notes', NOW);
    await saveResumeDraft(ASHA, 'r1', edit(), NOW);
    expect(await loadNotesDraft(RAVI, NOW)).toBeNull();
    expect(await loadResumeDraft(RAVI, 'r1', NOW)).toBeNull();
    // Asha's are still there after Ravi looked.
    expect(await loadNotesDraft(ASHA, NOW)).not.toBeNull();
  });

  it('drops a value copied under another person’s key', async () => {
    await saveNotesDraft(ASHA, 'Asha’s notes', NOW);
    await AsyncStorage.setItem(notesKey(RAVI), (await AsyncStorage.getItem(notesKey(ASHA))) as string);
    expect(await loadNotesDraft(RAVI, NOW)).toBeNull();
    expect(await AsyncStorage.getItem(notesKey(RAVI))).toBeNull();
  });

  it('drops a résumé draft stored under the wrong résumé id', async () => {
    await saveResumeDraft(ASHA, 'r1', edit(), NOW);
    await AsyncStorage.setItem(resumeKey(ASHA, 'r2'), (await AsyncStorage.getItem(resumeKey(ASHA, 'r1'))) as string);
    expect(await loadResumeDraft(ASHA, 'r2', NOW)).toBeNull();
  });

  it('deletes all of one person’s drafts, and only theirs', async () => {
    await saveNotesDraft(ASHA, 'Asha’s notes', NOW);
    await saveResumeDraft(ASHA, 'r1', edit(), NOW);
    await saveNotesDraft(RAVI, 'Ravi’s notes', NOW);
    await saveResumeDraft(RAVI, 'r9', edit(), NOW);
    // A user id that starts with another one must not be caught by the prefix.
    await saveNotesDraft(`${ASHA}x`, 'someone else', NOW);
    await AsyncStorage.setItem('launchpad.privacy.v1', '{}');

    await clearUserDrafts(ASHA);

    expect(await loadNotesDraft(ASHA, NOW)).toBeNull();
    expect(await loadResumeDraft(ASHA, 'r1', NOW)).toBeNull();
    expect(await loadNotesDraft(RAVI, NOW)).not.toBeNull();
    expect(await loadResumeDraft(RAVI, 'r9', NOW)).not.toBeNull();
    expect(await loadNotesDraft(`${ASHA}x`, NOW)).not.toBeNull();
    expect(await AsyncStorage.getItem('launchpad.privacy.v1')).toBe('{}');
  });

  it('clears a sprint task answer when the sprint is finished, and all of them with the account', async () => {
    await AsyncStorage.setItem(sprintDraftKey('sp1'), 'half a task');
    await AsyncStorage.setItem(sprintDraftKey('sp2'), 'another');
    await clearSprintDraft('sp1');
    expect(await AsyncStorage.getItem(sprintDraftKey('sp1'))).toBeNull();
    expect(await AsyncStorage.getItem(sprintDraftKey('sp2'))).toBe('another');
    await clearUserDrafts(ASHA);
    expect(await AsyncStorage.getItem(sprintDraftKey('sp2'))).toBeNull();
  });

  it('clears unsent interview answers with the round and with the account', async () => {
    await AsyncStorage.setItem(interviewDraftKey('s1', 0), 'half an answer');
    await AsyncStorage.setItem(interviewDraftKey('s1', 2), 'another');
    await AsyncStorage.setItem(interviewDraftKey('s2', 0), 'other round');
    await clearInterviewDrafts('s1');
    expect(await AsyncStorage.getItem(interviewDraftKey('s1', 0))).toBeNull();
    expect(await AsyncStorage.getItem(interviewDraftKey('s1', 2))).toBeNull();
    expect(await AsyncStorage.getItem(interviewDraftKey('s2', 0))).toBe('other round');
    await clearUserDrafts(ASHA);
    expect(await AsyncStorage.getItem(interviewDraftKey('s2', 0))).toBeNull();
  });
});

describe('expiry', () => {
  it('drops a draft older than 30 days when read', async () => {
    await saveNotesDraft(ASHA, 'old notes', NOW);
    expect(await loadNotesDraft(ASHA, NOW + DRAFT_TTL_MS)).not.toBeNull();
    expect(await loadNotesDraft(ASHA, NOW + DRAFT_TTL_MS + 1)).toBeNull();
    expect(await AsyncStorage.getItem(notesKey(ASHA))).toBeNull();
  });

  it('drops a draft dated far in the future (a broken clock)', async () => {
    await saveResumeDraft(ASHA, 'r1', edit(), NOW + 40 * DAY);
    expect(await loadResumeDraft(ASHA, 'r1', NOW)).toBeNull();
  });

  it('prunes expired and corrupt drafts of every account, and nothing else', async () => {
    await saveNotesDraft(ASHA, 'fresh', NOW - DAY);
    await saveNotesDraft(RAVI, 'stale', NOW - 31 * DAY);
    await saveResumeDraft(ASHA, 'r1', edit(), NOW - 31 * DAY);
    await saveResumeDraft(RAVI, 'r2', edit(), NOW - 2 * DAY);
    await AsyncStorage.setItem(`${DRAFT_PREFIX}:user-x:notes`, '{not json');
    await AsyncStorage.setItem('launchpad.privacy.v1', '{"analytics":true}');

    expect(await pruneDrafts(NOW)).toBe(3);

    const keys = await AsyncStorage.getAllKeys();
    expect([...keys].sort()).toEqual([notesKey(ASHA), resumeKey(RAVI, 'r2'), 'launchpad.privacy.v1'].sort());
  });

  it('prunes a value whose owner doesn’t match its key', async () => {
    await saveNotesDraft(ASHA, 'notes', NOW);
    await AsyncStorage.setItem(notesKey(RAVI), (await AsyncStorage.getItem(notesKey(ASHA))) as string);
    expect(await pruneDrafts(NOW)).toBe(1);
    expect(await AsyncStorage.getItem(notesKey(ASHA))).not.toBeNull();
  });

  it('prunes only once per app run', async () => {
    const getAllKeys = AsyncStorage.getAllKeys as jest.Mock;
    getAllKeys.mockClear();
    await Promise.all([pruneDraftsOnce(), pruneDraftsOnce()]);
    await pruneDraftsOnce();
    expect(getAllKeys).toHaveBeenCalledTimes(1);
  });

  it('has nothing to do on a phone without drafts', async () => {
    expect(await pruneDrafts(NOW)).toBe(0);
  });
});

describe('corrupt data', () => {
  const bad: [string, string][] = [
    ['not JSON', '{oops'],
    ['JSON null', 'null'],
    ['a number', '42'],
    ['the wrong kind', JSON.stringify({ kind: 'resume', userId: ASHA, savedAt: NOW, text: 'hi' })],
    ['a missing time', JSON.stringify({ kind: 'notes', userId: ASHA, text: 'hi' })],
    ['a text time', JSON.stringify({ kind: 'notes', userId: ASHA, savedAt: 'yesterday', text: 'hi' })],
    ['empty text', JSON.stringify({ kind: 'notes', userId: ASHA, savedAt: NOW, text: '' })],
    ['text over the cap', JSON.stringify({ kind: 'notes', userId: ASHA, savedAt: NOW, text: 'x'.repeat(MAX_NOTES_CHARS + 1) })],
  ];

  it.each(bad)('drops notes stored as %s', async (_label, raw) => {
    await AsyncStorage.setItem(notesKey(ASHA), raw);
    expect(await loadNotesDraft(ASHA, NOW)).toBeNull();
    expect(await AsyncStorage.getItem(notesKey(ASHA))).toBeNull();
  });

  it('drops a résumé draft whose content isn’t an object', async () => {
    const raw = JSON.stringify({ kind: 'resume', userId: ASHA, resumeId: 'r1', savedAt: NOW, ...edit(), snapshot: { content: ['x'], template: 'classic' } });
    await AsyncStorage.setItem(resumeKey(ASHA, 'r1'), raw);
    expect(await loadResumeDraft(ASHA, 'r1', NOW)).toBeNull();
  });

  it('drops a stored value over the size cap without parsing it', async () => {
    await AsyncStorage.setItem(notesKey(ASHA), `"${'x'.repeat(MAX_DRAFT_CHARS)}"`);
    expect(await loadNotesDraft(ASHA, NOW)).toBeNull();
  });

  it('treats a storage read failure as no draft', async () => {
    (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('locked'));
    expect(await loadNotesDraft(ASHA, NOW)).toBeNull();
  });
});

describe('notes on a job', () => {
  it('keeps the text with what it started from, per person and job', async () => {
    await saveJobNotesDraft(ASHA, 'job-1', 'Spoke to HR', 'old', NOW);
    expect(await loadJobNotesDraft(ASHA, 'job-1', NOW)).toMatchObject({ text: 'Spoke to HR', base: 'old' });
    expect(await loadJobNotesDraft(ASHA, 'job-2', NOW)).toBeNull();
    expect(await loadJobNotesDraft(RAVI, 'job-1', NOW)).toBeNull();
    await clearJobNotesDraft(ASHA, 'job-1');
    expect(await loadJobNotesDraft(ASHA, 'job-1', NOW)).toBeNull();
  });

  it('remembers that notes were emptied', async () => {
    await saveJobNotesDraft(ASHA, 'job-1', '', 'old', NOW);
    expect((await loadJobNotesDraft(ASHA, 'job-1', NOW))?.text).toBe('');
  });

  it('is kept by pruning until it expires, and deleted with the account', async () => {
    await saveJobNotesDraft(ASHA, 'job-1', 'x', '', NOW);
    expect(await pruneDrafts(NOW + DAY)).toBe(0);
    expect(await pruneDrafts(NOW + DRAFT_TTL_MS + DAY)).toBe(1);
    await saveJobNotesDraft(ASHA, 'job-1', 'x', '', NOW);
    await clearUserDrafts(ASHA);
    expect(await AsyncStorage.getItem(jobNotesKey(ASHA, 'job-1'))).toBeNull();
  });
});

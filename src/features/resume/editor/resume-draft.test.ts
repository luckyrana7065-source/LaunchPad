import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ResumeRow } from '@contracts/resume.ts';
import { loadResumeDraft, resetDraftsForTests, resumeKey, saveResumeDraft } from '@/lib/drafts';
import { STRONG_FRESHER } from '../ats/fixtures';
import { openResumeDraft, serverHash } from './resume-draft';

const USER = 'user-asha';
const T0 = '2026-12-19T09:00:00.000+00:00';
const T1 = '2026-12-19T10:00:00.000+00:00';

const row = (over: Partial<ResumeRow> = {}): ResumeRow => ({
  id: 'r1',
  user_id: USER,
  title: 'Data Analyst',
  template: 'classic',
  content: STRONG_FRESHER,
  target_role_id: null,
  target_job_id: null,
  ats_score: 80,
  is_primary: true,
  created_at: T0,
  updated_at: T0,
  ...over,
});

const edited = { ...STRONG_FRESHER, headline: 'Junior Data Analyst' };

async function draftFrom(base: ResumeRow, content = edited, template = 'classic') {
  await saveResumeDraft(USER, base.id, { baseUpdatedAt: base.updated_at, baseHash: serverHash(base), snapshot: { content, template } });
}

beforeEach(async () => {
  await AsyncStorage.clear();
  resetDraftsForTests();
});

describe('openResumeDraft', () => {
  it('opens the server copy when there is no draft or no user', async () => {
    expect(await openResumeDraft(USER, row())).toEqual({ decision: 'none', draft: null });
    await draftFrom(row());
    expect(await openResumeDraft(undefined, row())).toEqual({ decision: 'none', draft: null });
  });

  it('restores unsaved changes made only on this phone, as valid résumé content', async () => {
    await draftFrom(row());
    const opened = await openResumeDraft(USER, row());
    expect(opened.decision).toBe('apply');
    expect(opened.draft?.content.headline).toBe('Junior Data Analyst');
    expect(opened.draft?.template).toBe('classic');
  });

  it('still restores after a rename moved updated_at', async () => {
    await draftFrom(row());
    expect((await openResumeDraft(USER, row({ title: 'Renamed', updated_at: T1 }))).decision).toBe('apply');
  });

  it('asks when the résumé was edited on another device', async () => {
    await draftFrom(row());
    const server = row({ content: { ...STRONG_FRESHER, summary: 'Written on the laptop.' }, updated_at: T1 });
    const opened = await openResumeDraft(USER, server);
    expect(opened.decision).toBe('conflict');
    expect(opened.draft?.content.headline).toBe('Junior Data Analyst');
    // Nothing is deleted until the person chooses.
    expect(await loadResumeDraft(USER, 'r1')).not.toBeNull();
  });

  it('deletes a draft the server already has', async () => {
    await draftFrom(row());
    expect(await openResumeDraft(USER, row({ content: edited, updated_at: T1 }))).toEqual({ decision: 'none', draft: null });
    expect(await AsyncStorage.getItem(resumeKey(USER, 'r1'))).toBeNull();
  });

  it('normalises a draft with odd fields instead of crashing the editor', async () => {
    await saveResumeDraft(USER, 'r1', {
      baseUpdatedAt: T0,
      baseHash: serverHash(row()),
      snapshot: { content: { headline: 42, experience: 'nope' }, template: 'fancy' },
    });
    const opened = await openResumeDraft(USER, row());
    expect(opened.decision).toBe('apply');
    expect(opened.draft?.content.headline).toBe('42');
    expect(opened.draft?.content.experience).toEqual([]);
    expect(opened.draft?.template).toBe('classic');
  });

  it('ignores another account’s draft of the same résumé', async () => {
    await saveResumeDraft('user-ravi', 'r1', { baseUpdatedAt: T0, baseHash: serverHash(row()), snapshot: { content: edited, template: 'classic' } });
    expect((await openResumeDraft(USER, row())).decision).toBe('none');
  });
});

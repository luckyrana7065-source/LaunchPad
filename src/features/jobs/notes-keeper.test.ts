import { createNotesKeeper, mergeNotes, type LocalNotes } from './notes-keeper';
import { NOTES_MAX } from './types';

function setup(server = '', local: LocalNotes | null = null) {
  const box = { local, server, fail: false, sent: [] as string[] };
  const keeper = createNotesKeeper(server, {
    readLocal: async () => box.local,
    writeLocal: async (n) => void (box.local = n),
    clearLocal: async () => void (box.local = null),
    saveRemote: async (text) => {
      if (box.fail) throw new Error('Network request failed');
      box.sent.push(text);
      return (box.server = text);
    },
    delayMs: 10,
  });
  return { box, keeper };
}

describe('mergeNotes', () => {
  it('uses the phone’s text when the server hasn’t changed, even when it was emptied', () => {
    expect(mergeNotes('old', { text: 'new', base: 'old' })).toBe('new');
    expect(mergeNotes('old', { text: '', base: 'old' })).toBe('');
  });
  it('keeps both when the server changed elsewhere, without repeating text', () => {
    expect(mergeNotes('from laptop', { text: 'from phone', base: '' })).toBe('from laptop\n\nfrom phone');
    expect(mergeNotes('a and b', { text: 'b', base: 'x' })).toBe('a and b');
    expect(mergeNotes('a', { text: 'a and b', base: 'x' })).toBe('a and b');
    expect(mergeNotes('kept', { text: '', base: 'x' })).toBe('kept');
  });
  it('never exceeds the database limit', () => {
    expect(mergeNotes('a'.repeat(4000), { text: 'b'.repeat(4000), base: '' })).toHaveLength(NOTES_MAX);
  });
});

describe('createNotesKeeper', () => {
  it('does not send anything when nothing was typed, so late-loading notes are never wiped', async () => {
    const { box, keeper } = setup('');
    keeper.setServer('Spoke to the recruiter');
    await expect(keeper.save()).resolves.toBe('unchanged');
    await keeper.flush();
    expect(box.sent).toEqual([]);
  });

  it('saves once when blur and the Save button both fire', async () => {
    const { box, keeper } = setup('');
    keeper.edit('hello');
    await Promise.all([keeper.save(), keeper.save()]);
    expect(box.sent).toEqual(['hello']);
    expect(keeper.snapshot()).toEqual({ draft: null, saving: false });
    expect(box.local).toBeNull();
  });

  it('keeps typing on the phone after a pause, and still there after a failed save', async () => {
    const { box, keeper } = setup('v1');
    box.fail = true;
    keeper.edit('v2');
    await new Promise((r) => setTimeout(r, 25));
    expect(box.local).toEqual({ text: 'v2', base: 'v1' });
    await expect(keeper.save()).resolves.toBe('failed');
    expect(keeper.snapshot().draft).toBe('v2');
    expect(box.local).toEqual({ text: 'v2', base: 'v1' });
  });

  it('closing the screen keeps and sends unsaved text at once', async () => {
    const { box, keeper } = setup('v1');
    keeper.edit('v2');
    await keeper.flush();
    expect(box.sent).toEqual(['v2']);
    expect(box.local).toBeNull();

    box.fail = true;
    keeper.edit('v3');
    await keeper.flush();
    expect(box.local).toEqual({ text: 'v3', base: 'v2' });
  });

  it('text typed while a save is running stays a draft and is sent next, in order', async () => {
    const { box, keeper } = setup('');
    keeper.edit('one');
    const first = keeper.save();
    keeper.edit('one two');
    await first;
    expect(keeper.snapshot().draft).toBe('one two');
    await keeper.save();
    expect(box.sent).toEqual(['one', 'one two']);

    keeper.edit('a');
    const p1 = keeper.save();
    keeper.edit('ab');
    await Promise.all([p1, keeper.save()]);
    expect(box.sent.slice(-2)).toEqual(['a', 'ab']);
    expect(box.server).toBe('ab');
  });

  it('typing back to the saved text needs no save', async () => {
    const { box, keeper } = setup('same');
    keeper.edit('same!');
    keeper.edit('same');
    await expect(keeper.save()).resolves.toBe('unchanged');
    expect(box.sent).toEqual([]);
    expect(keeper.snapshot().draft).toBeNull();
  });

  it('restores what was left unsent last time and sends it', async () => {
    const { box, keeper } = setup('v1', { text: 'v2', base: 'v1' });
    await keeper.restore();
    expect(box.sent).toEqual(['v2']);
    expect(box.local).toBeNull();
  });

  it('a restore never replaces what is being typed', async () => {
    const { box, keeper } = setup('v1', { text: 'old draft', base: 'v1' });
    keeper.edit('typing');
    await keeper.restore();
    expect(keeper.snapshot().draft).toBe('typing');
    expect(box.sent).toEqual([]);
  });

  it('drops a leftover draft the server already has', async () => {
    const { box, keeper } = setup('v2', { text: 'v2', base: 'v1' });
    await keeper.restore();
    expect(box.local).toBeNull();
    expect(box.sent).toEqual([]);
  });
});

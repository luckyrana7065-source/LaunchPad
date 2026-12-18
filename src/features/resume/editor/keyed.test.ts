import { EMPTY_RESUME } from '@contracts/resume.ts';
import { initEditorState, keyedReducer } from './keyed';

describe('keyedReducer', () => {
  it('keeps keys attached to items through add, move and remove', () => {
    let s = initEditorState(EMPTY_RESUME);
    s = keyedReducer(s, { type: 'addItem', section: 'experience' });
    s = keyedReducer(s, { type: 'addItem', section: 'experience' });
    s = keyedReducer(s, { type: 'addItem', section: 'experience' });
    const [a, b, c] = s.keys.experience;
    expect(new Set([a, b, c]).size).toBe(3);
    s = keyedReducer(s, { type: 'moveItem', section: 'experience', from: 2, to: 0 });
    expect(s.keys.experience).toEqual([c, a, b]);
    s = keyedReducer(s, { type: 'removeItem', section: 'experience', index: 1 });
    expect(s.keys.experience).toEqual([c, b]);
    expect(s.content.experience).toHaveLength(2);
  });

  it('returns the same state for no-op actions', () => {
    const s = initEditorState(EMPTY_RESUME);
    expect(keyedReducer(s, { type: 'removeItem', section: 'projects', index: 0 })).toBe(s);
  });

  it('adds keys when keywords create a skills group', () => {
    const s = keyedReducer(initEditorState(EMPTY_RESUME), { type: 'addKeywords', keywords: ['SQL'] });
    expect(s.keys.skills).toHaveLength(1);
  });

  it('regenerates keys on replace', () => {
    const s = keyedReducer(initEditorState(EMPTY_RESUME), {
      type: 'replace',
      content: { ...EMPTY_RESUME, languages: ['Hindi', 'English'] },
    });
    expect(s.keys.languages).toHaveLength(2);
  });
});

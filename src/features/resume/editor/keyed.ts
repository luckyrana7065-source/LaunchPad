import type { ResumeContent } from '@contracts/resume.ts';
import { editorReducer, itemCount, moveInArray, type EditorAction, type ItemSection, type StringSection } from './reducer';

/**
 * Wraps the content reducer with stable React keys for list items, so that
 * removing or reordering an item animates the right card and keeps focus.
 * The content itself stays a plain ResumeContent.
 */

export type KeyedSection = ItemSection | StringSection;
const SECTIONS: KeyedSection[] = ['experience', 'projects', 'education', 'certifications', 'skills', 'links', 'achievements', 'languages'];

export type EditorState = { content: ResumeContent; keys: Record<KeyedSection, string[]>; seq: number };

function freshKeys(content: ResumeContent, seq: number): { keys: Record<KeyedSection, string[]>; seq: number } {
  const keys = {} as Record<KeyedSection, string[]>;
  let n = seq;
  for (const s of SECTIONS) keys[s] = Array.from({ length: itemCount(content, s) }, () => `${s}-${n++}`);
  return { keys, seq: n };
}

export function initEditorState(content: ResumeContent): EditorState {
  return { content, ...freshKeys(content, 0) };
}

export function keyedReducer(state: EditorState, action: EditorAction): EditorState {
  const content = editorReducer(state.content, action);
  if (content === state.content) return state;
  if (action.type === 'replace') return { content, ...freshKeys(content, state.seq) };

  let seq = state.seq;
  const keys = { ...state.keys };
  const section = 'section' in action ? action.section : null;

  if (section && (action.type === 'removeItem' || action.type === 'removeString')) {
    keys[section] = keys[section].filter((_, i) => i !== action.index);
  } else if (section && (action.type === 'moveItem' || action.type === 'moveString')) {
    keys[section] = moveInArray(keys[section], action.from, action.to);
  }
  // Anything else that changed a list's length (adds, keyword groups) appends or trims keys.
  for (const s of SECTIONS) {
    const n = itemCount(content, s);
    if (keys[s].length < n) keys[s] = [...keys[s], ...Array.from({ length: n - keys[s].length }, () => `${s}-${seq++}`)];
    else if (keys[s].length > n) keys[s] = keys[s].slice(0, n);
  }
  return { content, keys, seq };
}

import { createContext, useContext, type Dispatch } from 'react';
import type { KeyedSection } from './keyed';
import type { EditorAction } from './reducer';
import type { AiAssist } from './use-ai-assist';

export type EditorContextValue = {
  dispatch: Dispatch<EditorAction>;
  keys: Record<KeyedSection, string[]>;
  ai: AiAssist;
  /** Target keywords not yet on the résumé, offered as one-tap skills. */
  missingKeywords: string[];
};

export const EditorContext = createContext<EditorContextValue | null>(null);

export function useEditor(): EditorContextValue {
  const ctx = useContext(EditorContext);
  if (!ctx) throw new Error('useEditor must be used inside the résumé editor');
  return ctx;
}

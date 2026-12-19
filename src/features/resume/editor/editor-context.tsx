import { createContext, useContext, type Dispatch } from 'react';
import type { AtsTextField } from '../ats';
import type { KeyedSection } from './keyed';
import type { EditorAction } from './reducer';
import type { AiAssist } from './use-ai-assist';

/** "Focus this field and select start..end", sent by an ATS fix. `id` makes each request unique. */
export type FocusRequest = { field: AtsTextField; start: number; end: number; id: number };

export type EditorContextValue = {
  dispatch: Dispatch<EditorAction>;
  keys: Record<KeyedSection, string[]>;
  ai: AiAssist;
  /** Target keywords not yet on the résumé, offered as one-tap skills. */
  missingKeywords: string[];
  /** The field an ATS fix asked to focus, until that field has done it. */
  focus: FocusRequest | null;
  /** Called by the field once it is focused, and to scroll it into view. */
  focusDone: (id: number) => void;
  reveal: (input: unknown) => void;
};

export const EditorContext = createContext<EditorContextValue | null>(null);

export function useEditor(): EditorContextValue {
  const ctx = useContext(EditorContext);
  if (!ctx) throw new Error('useEditor must be used inside the résumé editor');
  return ctx;
}

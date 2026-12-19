import { useEffect, useRef, type ComponentRef } from 'react';
import type { TextInput } from 'react-native';
import { motion } from '@/theme/tokens';
import { sameTextField } from '../ats/fixes';
import type { AtsTextField } from '../ats/types';
import { useEditor } from './editor-context';

/** Selects start..end in a TextInput: `setSelection` on iOS/Android, the DOM's `setSelectionRange` on web. */
export function selectRange(input: unknown, start: number, end: number) {
  const el = input as { setSelection?: (s: number, e: number) => void; setSelectionRange?: (s: number, e: number) => void } | null;
  if (!el) return;
  if (typeof el.setSelection === 'function') el.setSelection(start, end);
  else if (typeof el.setSelectionRange === 'function') el.setSelectionRange(start, end);
}

/**
 * Attach the returned ref (pass null for fields ATS fixes never point at) to a field's TextInput. When an ATS "Fill in" fix points
 * at this field, it scrolls into view, takes focus and selects the placeholder, so
 * typing replaces it. Waits for the section to open and the tab to switch first.
 */
export function useFocusTarget(field: AtsTextField | null) {
  const { focus, focusDone, reveal } = useEditor();
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const request = focus && field && sameTextField(focus.field, field) ? focus : null;
  useEffect(() => {
    if (!request) return;
    const timer = setTimeout(() => {
      const input = ref.current;
      if (!input) return;
      reveal(input);
      input.focus();
      selectRange(input, request.start, request.end);
      focusDone(request.id);
    }, motion.slow);
    return () => clearTimeout(timer);
  }, [request, focusDone, reveal]);
  return ref;
}

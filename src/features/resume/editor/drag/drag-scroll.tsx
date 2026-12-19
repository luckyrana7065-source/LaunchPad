import { createContext, useContext, useMemo, useState } from 'react';
import Animated, { useAnimatedRef, useScrollOffset, useSharedValue, type AnimatedRef, type SharedValue } from 'react-native-reanimated';

/**
 * The scroll view that sortable lists live in. Lets a drag auto-scroll the page near
 * its edges and keep the dragged row under the finger while the page moves.
 */
export type DragScroll = {
  ref: AnimatedRef<Animated.ScrollView>;
  /** Current scroll offset (UI thread). */
  offset: SharedValue<number>;
  /** Height of the scroll content, from onContentSizeChange. */
  contentHeight: SharedValue<number>;
  /** Stops the page scrolling under a drag (a native scroll can't be cancelled once it starts). */
  setLocked: (locked: boolean) => void;
};

const DragScrollContext = createContext<DragScroll | null>(null);
export const DragScrollProvider = DragScrollContext.Provider;

export function useDragScrollContext(): DragScroll | null {
  return useContext(DragScrollContext);
}

/**
 * Owns the page's scroll view for sortable lists: pass `scrollRef`, `onContentSizeChange`
 * and `scrollEnabled={!locked}` to the Page, and `context` to a DragScrollProvider.
 */
export function useDragScroll() {
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const offset = useScrollOffset(scrollRef);
  const contentHeight = useSharedValue(0);
  const [locked, setLocked] = useState(false);
  const context = useMemo<DragScroll>(() => ({ ref: scrollRef, offset, contentHeight, setLocked }), [scrollRef, offset, contentHeight]);
  const onContentSizeChange = (_w: number, h: number) => contentHeight.set(h);
  return { scrollRef, context, locked, onContentSizeChange };
}

import { Ionicons } from '@expo/vector-icons';
import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Platform, StyleSheet, View, type AccessibilityActionEvent, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  measure,
  scrollTo,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { glide } from '@/components/ui/calm-motion';
import { scheduleOnRN } from 'react-native-worklets';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { useDragScrollContext } from './drag-scroll';
import { autoScrollSpeed, clampDrag, dropOffset, indexFromOffset, nextScroll, rowShift, slotsReady, stepTarget, type Slot } from './reorder-math';

/**
 * Drag-to-reorder for the editor's lists (jobs, projects, bullets…), built on
 * gesture-handler and Reanimated so it runs on the UI thread and on web.
 *
 * Rows keep their normal layout. While one is dragged it follows the finger and the
 * rows it passes slide out of its way (translations only, no re-layout). On drop it
 * settles into its slot, then the new order is committed to state and every
 * translation is reset in the same frame. Screen-reader users get "Move up" and
 * "Move down" actions on each handle instead.
 */

/** Hold this long on the handle before the row lifts (touch). With a mouse, dragging starts on the first few points of movement. */
const LONG_PRESS_MS = 250;
const MOUSE_DISTANCE = 4;
const IS_WEB = Platform.OS === 'web';
/** Auto-scroll zone at the top and bottom of the page, and its top speed in points per frame. */
const EDGE = 96;
const MAX_SPEED = 14;
const LIFT_SCALE = 0.02;
/** Visual size of the handle; hitSlop makes the touch target 44pt. */
const HANDLE = 36;

type Phase = 0 | 1 | 2; // idle, dragging, settling after the drop

type ListContext = {
  count: number;
  /** Row layouts, frozen when a drag starts. */
  dragSlots: SharedValue<Slot[]>;
  active: SharedValue<number>;
  target: SharedValue<number>;
  dragY: SharedValue<number>;
  lift: SharedValue<number>;
  instant: SharedValue<boolean>;
  /** Layout animations are off from lift until the new order has been laid out. */
  settling: boolean;
  reduceMotion: boolean;
  setSlot: (index: number, top: number, height: number) => void;
  setLabel: (index: number, label: string) => void;
  startDrag: (index: number, pointerY: number) => void;
  updateDrag: (translationY: number, pointerY: number) => void;
  drop: () => void;
  /** Screen-reader move by one step. */
  step: (index: number, step: -1 | 1) => void;
};

const ListCtx = createContext<ListContext | null>(null);
const RowCtx = createContext<number>(-1);

function useList(): ListContext {
  const ctx = useContext(ListCtx);
  if (!ctx) throw new Error('Sortable rows must be inside a SortableList');
  return ctx;
}

type ListProps = {
  count: number;
  onMove: (from: number, to: number) => void;
  /** Gap between rows. */
  gap?: number;
  children: ReactNode;
};

export function SortableList({ count, onMove, gap = spacing.md, children }: ListProps) {
  const { t } = useTranslation('resume');
  const reduceMotion = useReducedMotion();
  const scroll = useDragScrollContext();
  const fallbackOffset = useSharedValue(0);
  const fallbackHeight = useSharedValue(0);
  const scrollRef = scroll?.ref ?? null;
  const scrollOffset = scroll?.offset ?? fallbackOffset;
  const contentHeight = scroll?.contentHeight ?? fallbackHeight;
  const setLocked = scroll?.setLocked;

  const slots = useSharedValue<Slot[]>([]);
  const dragSlots = useSharedValue<Slot[]>([]);
  const active = useSharedValue(-1);
  const target = useSharedValue(-1);
  const phase = useSharedValue<Phase>(0);
  const dragY = useSharedValue(0);
  const translation = useSharedValue(0);
  const lift = useSharedValue(0);
  const instant = useSharedValue(false);
  const pointerY = useSharedValue(0);
  const startScroll = useSharedValue(0);
  const virtualScroll = useSharedValue(0);
  const viewTop = useSharedValue(0);
  const viewHeight = useSharedValue(0);

  const [settling, setSettling] = useState(false);
  const [message, setMessage] = useState('');
  const measured = useRef<Slot[]>([]);
  const labels = useRef<string[]>([]);
  const pendingReset = useRef(false);

  const say = useCallback((msg: string) => {
    // Native screen readers speak it now; on web the live region below reads it.
    if (Platform.OS === 'web') setMessage(msg);
    else AccessibilityInfo.announceForAccessibility(msg);
  }, []);

  const movedMessage = (from: number, to: number) =>
    t('editor.reorder.moved', { label: labels.current[from] ?? '', position: to + 1, total: count });

  const setSlot = (index: number, top: number, height: number) => {
    const prev = measured.current[index];
    if (prev && prev.top === top && prev.height === height) return;
    measured.current[index] = { top, height };
    slots.set(measured.current.slice(0, count));
  };

  const setLabel = (index: number, label: string) => {
    labels.current[index] = label;
  };

  const onTick = () => haptic.select();

  // Worklets below are consts in dependency order: each one captures the ones above it.
  const applyDrag = () => {
    'worklet';
    const from = active.get();
    if (from < 0 || phase.get() !== 1) return;
    const s = dragSlots.get();
    const dy = clampDrag(s, from, translation.get() + virtualScroll.get() - startScroll.get());
    dragY.set(dy);
    const to = indexFromOffset(s, from, dy);
    if (to !== target.get()) {
      target.set(to);
      scheduleOnRN(onTick);
    }
  };

  // Each frame of a drag: scroll the page near its edges, and keep the row under the finger.
  const frame = useFrameCallback(() => {
    if (phase.get() !== 1) return;
    if (scrollRef) {
      const speed = autoScrollSpeed(pointerY.get(), viewTop.get(), viewHeight.get(), EDGE, MAX_SPEED);
      if (speed !== 0) {
        const next = nextScroll(virtualScroll.get(), speed, contentHeight.get(), viewHeight.get());
        if (next !== virtualScroll.get()) {
          virtualScroll.set(next);
          scrollTo(scrollRef, 0, next, false);
        }
      }
    }
    applyDrag();
  }, false);

  const onLifted = () => {
    haptic.lift();
    setSettling(true);
    setLocked?.(true);
    frame.setActive(true);
  };

  const reset = () => {
    pendingReset.current = false;
    instant.set(true);
    active.set(-1);
    target.set(-1);
    phase.set(0);
    dragY.set(0);
    lift.set(0);
    setLocked?.(false);
    // Turn layout animations back on once this layout has been painted.
    requestAnimationFrame(() => setSettling(false));
  };

  const commit = (from: number, to: number) => {
    frame.setActive(false);
    haptic.tap();
    if (from === to) return reset();
    say(movedMessage(from, to));
    pendingReset.current = true;
    onMove(from, to);
  };

  // The parent re-renders with the new order: drop every translation in the same frame.
  useLayoutEffect(() => {
    if (pendingReset.current) reset();
  });

  const startDrag = (index: number, y: number) => {
    'worklet';
    const s = slots.get();
    if (phase.get() !== 0 || !slotsReady(s, count)) return;
    dragSlots.set(s.slice(0, count));
    instant.set(false);
    active.set(index);
    target.set(index);
    translation.set(0);
    dragY.set(0);
    pointerY.set(y);
    const offset = scrollOffset.get();
    startScroll.set(offset);
    virtualScroll.set(offset);
    if (scrollRef) {
      const m = measure(scrollRef);
      if (m) {
        viewTop.set(m.pageY);
        viewHeight.set(m.height);
      }
    }
    lift.set(reduceMotion ? 1 : withTiming(1, glide));
    phase.set(1);
    scheduleOnRN(onLifted);
  };

  const updateDrag = (translationY: number, y: number) => {
    'worklet';
    if (phase.get() !== 1) return;
    translation.set(translationY);
    pointerY.set(y);
    applyDrag();
  };

  const drop = () => {
    'worklet';
    if (phase.get() !== 1) return;
    phase.set(2);
    const from = active.get();
    const to = target.get();
    const settle = dropOffset(dragSlots.get(), from, to);
    lift.set(withTiming(0, { duration: motion.fast }));
    dragY.set(
      withTiming(settle, { duration: motion.fast }, () => {
        scheduleOnRN(commit, from, to);
      }),
    );
  };

  const step = (index: number, dir: -1 | 1) => {
    const to = stepTarget(index, dir, count);
    if (to === null) return say(t(dir < 0 ? 'editor.reorder.atTop' : 'editor.reorder.atBottom'));
    haptic.tap();
    say(movedMessage(index, to));
    onMove(index, to);
  };

  if (count === 0) return null;
  const ctx: ListContext = {
    count,
    dragSlots,
    active,
    target,
    dragY,
    lift,
    instant,
    settling,
    reduceMotion,
    setSlot,
    setLabel,
    startDrag,
    updateDrag,
    drop,
    step,
  };
  return (
    <ListCtx.Provider value={ctx}>
      <View style={{ gap }}>
        {children}
        {Platform.OS === 'web' ? (
          <Text accessibilityLiveRegion="polite" style={styles.srOnly}>
            {message}
          </Text>
        ) : null}
      </View>
    </ListCtx.Provider>
  );
}

type RowProps = {
  index: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Fill and corner of the lifted shadow (matches the row's own background). */
  liftColor: string;
  liftRadius?: number;
  entering?: React.ComponentProps<typeof Animated.View>['entering'];
  exiting?: React.ComponentProps<typeof Animated.View>['exiting'];
  /** Layout transition for adds and removes; paused while a drag settles. */
  layout?: React.ComponentProps<typeof Animated.View>['layout'];
  testID?: string;
};

/** One reorderable row. Put a <DragHandle> somewhere inside it. */
export function SortableRow({ index, children, style, liftColor, liftRadius = radius.md, entering, exiting, layout, testID }: RowProps) {
  const { colors } = useTheme();
  const { dragSlots, active, target, dragY, lift, instant, settling, reduceMotion, setSlot } = useList();
  const offset = useSharedValue(0);

  useAnimatedReaction(
    () => {
      const a = active.get();
      if (a < 0 || a === index) return 0;
      return rowShift(dragSlots.get(), index, a, target.get());
    },
    (next, prev) => {
      if (next === prev) return;
      offset.set(instant.get() ? next : withTiming(next, glide));
    },
    [index],
  );

  // The outer view owns layout animations and stacking; the inner one moves. Keeping the drag
  // transform off the layout-animated view stops the two fighting over `transform`.
  const stacking = useAnimatedStyle(() => ({ zIndex: active.get() === index ? 10 : 0 }));
  const moving = useAnimatedStyle(() => {
    const dragged = active.get() === index;
    const scale = dragged && !reduceMotion ? 1 + LIFT_SCALE * lift.get() : 1;
    return { transform: [{ translateY: dragged ? dragY.get() : offset.get() }, { scale }] };
  });
  const shadow = useAnimatedStyle(() => ({ opacity: active.get() === index ? lift.get() : 0 }));

  const onLayout = (e: LayoutChangeEvent) => setSlot(index, e.nativeEvent.layout.y, e.nativeEvent.layout.height);

  return (
    <RowCtx.Provider value={index}>
      <Animated.View entering={entering} exiting={exiting} layout={settling ? undefined : layout} onLayout={onLayout} style={stacking} testID={testID}>
        <Animated.View style={[style, moving]}>
          <Animated.View
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={[styles.shadow, { backgroundColor: liftColor, borderRadius: liftRadius, borderColor: colors.primary, boxShadow: `0px 8px 20px ${colors.scrim}` }, shadow]}
          />
          {children}
        </Animated.View>
      </Animated.View>
    </RowCtx.Provider>
  );
}

/**
 * The grip that starts a drag (long-press on touch, press-and-move with a mouse).
 * Also the screen-reader stop for the row's position, with Move up / Move down actions.
 */
export function DragHandle({ label }: { label: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation('resume');
  const index = useContext(RowCtx);
  const { count, startDrag, updateDrag, drop, step, setLabel } = useList();
  useLayoutEffect(() => setLabel(index, label));

  const pan = usePanGesture({
    enabled: count > 1,
    minDistance: IS_WEB ? MOUSE_DISTANCE : undefined,
    activateAfterLongPress: IS_WEB ? undefined : LONG_PRESS_MS,
    activeCursor: 'grabbing',
    onActivate: (e) => {
      'worklet';
      startDrag(index, e.absoluteY);
    },
    onUpdate: (e) => {
      'worklet';
      updateDrag(e.translationY, e.absoluteY);
    },
    onDeactivate: () => {
      'worklet';
      drop();
    },
  });

  if (count < 2) return null;
  const onAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'moveUp') step(index, -1);
    else if (e.nativeEvent.actionName === 'moveDown') step(index, 1);
  };
  return (
    <GestureDetector gesture={pan} touchAction="none" userSelect="none">
      <View
        accessible
        accessibilityLabel={t('editor.reorder.handleA11y', { label, position: index + 1, total: count })}
        accessibilityHint={t('editor.reorder.handleHint')}
        accessibilityActions={[
          { name: 'moveUp', label: t('editor.reorder.moveUp') },
          { name: 'moveDown', label: t('editor.reorder.moveDown') },
        ]}
        onAccessibilityAction={onAction}
        hitSlop={(minTouch - HANDLE) / 2}
        style={[styles.handle, Platform.OS === 'web' ? styles.grab : null]}
        testID="drag-handle"
      >
        <Ionicons name="reorder-three" size={iconSize.lg} color={colors.textMuted} />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  shadow: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderWidth: 1.5 },
  handle: { width: HANDLE, height: HANDLE, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  grab: { cursor: 'grab' } as object,
  srOnly: { position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' },
});

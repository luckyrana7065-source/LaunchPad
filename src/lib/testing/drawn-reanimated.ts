// A stand-in for Reanimated that draws each animated component with its animated props, for
// the frame the component is on. The library's own stand-in runs no animation and drops those
// props, so a test couldn't see how a drawing starts, or that Reduce Motion shows it finished.
// Use: jest.mock('react-native-reanimated', () => jest.requireActual('@/lib/testing/drawn-reanimated').drawnReanimated(() => mockReduceMotion));
// Never imported by the app.
import { createElement, type ElementType, forwardRef } from 'react';

export function drawnReanimated(reduceMotion: () => boolean = () => false) {
  const standIn = jest.requireActual('react-native-reanimated/mock');
  const drawn = (C: ElementType) =>
    forwardRef<unknown, { animatedProps?: object }>(function Drawn({ animatedProps, ...props }, ref) {
      return createElement(C, { ...props, ...animatedProps, ref });
    });
  return {
    ...standIn,
    useReducedMotion: () => reduceMotion(),
    createAnimatedComponent: drawn,
    default: { ...standIn.default, createAnimatedComponent: drawn },
  };
}

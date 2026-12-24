import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { HeaderShownContext } from 'expo-router/react-navigation';
import { use } from 'react';
import type { Edge } from 'react-native-safe-area-context';

/**
 * The screen edges a page must keep clear itself: the notch when no title bar is above it, the home
 * indicator when no tab bar is below it. Those bars already keep clear of them, so doing it again
 * would leave an empty strip next to the bar.
 */
export function usePageEdges(): Edge[] {
  const titleBar = use(HeaderShownContext);
  const tabBar = use(BottomTabBarHeightContext) !== undefined;
  const edges: Edge[] = [];
  if (!titleBar) edges.push('top');
  if (!tabBar) edges.push('bottom');
  return edges;
}

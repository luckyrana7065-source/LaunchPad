import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { HeaderShownContext } from 'expo-router/react-navigation';
import type { ReactNode } from 'react';
import { usePageEdges } from './page-edges';

// react-dom ships no types of its own.
const { renderToStaticMarkup } = jest.requireActual<{ renderToStaticMarkup: (node: ReactNode) => string }>('react-dom/server');

function Probe() {
  return <>{usePageEdges().join(' ')}</>;
}

const edges = (titleBar: boolean, tabBarHeight: number | undefined) =>
  renderToStaticMarkup(
    <HeaderShownContext.Provider value={titleBar}>
      <BottomTabBarHeightContext.Provider value={tabBarHeight}>
        <Probe />
      </BottomTabBarHeightContext.Provider>
    </HeaderShownContext.Provider>,
  );

describe('usePageEdges', () => {
  it('keeps clear of both edges when the page fills the screen', () => {
    expect(renderToStaticMarkup(<Probe />)).toBe('top bottom');
  });
  it('leaves the notch to the title bar', () => {
    expect(edges(true, undefined)).toBe('bottom');
  });
  it('leaves the home indicator to the tab bar', () => {
    expect(edges(false, 83)).toBe('top');
  });
  it('adds nothing between a title bar and a tab bar', () => {
    expect(edges(true, 83)).toBe('');
  });
});

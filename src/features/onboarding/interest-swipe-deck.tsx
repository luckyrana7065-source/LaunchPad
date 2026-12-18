import { Text } from '@/components/ui/text';
import type { InterestCard, SwipeValue } from './types';

export type InterestSwipeDeckProps = {
  cards: InterestCard[];
  value: Record<string, SwipeValue>;
  onChange: (value: Record<string, SwipeValue>) => void;
  onComplete: () => void;
};

/**
 * OWNER: components workstream (D). Placeholder until implemented.
 * Tinder-style deck: swipe left = dislike (0), right = like (1), up = love (2),
 * with equivalent buttons for accessibility.
 */
export function InterestSwipeDeck(_props: InterestSwipeDeckProps) {
  return <Text muted>Interest cards coming soon</Text>;
}

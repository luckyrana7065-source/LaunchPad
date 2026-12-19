import { AccessibilityInfo, Platform } from 'react-native';

/**
 * Reads a short message aloud on iOS VoiceOver. Android and web announce through
 * `accessibilityLiveRegion` on the element itself, so this only speaks on iOS
 * (calling it everywhere would make TalkBack say it twice).
 */
export function announce(message: string | null | undefined) {
  if (message && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
}

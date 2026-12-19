// Emoji, their variation selectors and zero-width joiners (so 👩‍💻 goes in one piece).
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}\u{20E3}]/gu;

/**
 * Text for a screen reader when the visible text has decorative emoji in it
 * ("🎯 Career path finder" → "Career path finder"), so it isn't read as
 * "direct hit, Career path finder". Words and numbers stay as they are.
 */
export function withoutEmoji(text: string): string {
  return text.replace(EMOJI, '').replace(/\s{2,}/g, ' ').trim();
}

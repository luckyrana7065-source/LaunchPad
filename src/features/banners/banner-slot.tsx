import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { announce } from '@/components/ui/announce';
import { haptic } from '@/components/ui/haptics';
import { IconButton } from '@/components/ui/icon-button';
import { Text } from '@/components/ui/text';
import { useResource } from '@/lib/store/use-resource';
import { iconSize, minTouch, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { closeBanner, closedBanners, runningBanners } from './api';
import { pickBanner, type Banner } from './pick';

/**
 * The banner space at the top of a tab: one advertisement or coupon, the same on every tab.
 * With nothing to show it takes no room. In development it shows where the space is.
 */
export function BannerSlot({ style }: { style?: StyleProp<ViewStyle> }) {
  const banners = useResource(runningBanners);
  const closed = useResource(closedBanners);
  // Wait for what was closed, so a closed banner never flashes up.
  const banner = closed.data ? pickBanner(banners.data ?? [], closed.data) : null;

  if (banner) {
    return (
      <View style={style}>
        <BannerCard key={banner.id} banner={banner} />
      </View>
    );
  }
  if (__DEV__ && !banners.loading) {
    return (
      <View style={style}>
        <EmptySpace />
      </View>
    );
  }
  return null;
}

function BannerCard({ banner }: { banner: Banner }) {
  const { colors } = useTheme();
  const { t } = useTranslation('banners');
  const { link } = banner;
  const kind = t(banner.kind === 'ad' ? 'ad' : 'offer');
  const label = banner.sponsor ? t('labelWithSponsor', { label: kind, sponsor: banner.sponsor }) : kind;
  const words = (
    <>
      <Text variant="caption" color={colors.accentText}>
        {label}
      </Text>
      <Text variant="label" color={colors.text}>
        {banner.title}
      </Text>
      {banner.body ? (
        <Text variant="caption" color={colors.text}>
          {banner.body}
        </Text>
      ) : null}
    </>
  );
  return (
    <Animated.View entering={FadeIn.duration(motion.base)} style={[styles.card, { backgroundColor: colors.accentSoft }]} testID="banner">
      <View style={styles.row}>
        <Ionicons
          name={banner.kind === 'ad' ? 'megaphone-outline' : 'pricetag-outline'}
          size={iconSize.md}
          color={colors.accentText}
          style={styles.icon}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
        {link ? (
          <Pressable
            onPress={() => {
              haptic.tap();
              WebBrowser.openBrowserAsync(link, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET }).catch(() => {});
            }}
            accessibilityRole="link"
            accessibilityLabel={[label, banner.title, banner.body].filter(Boolean).join('. ')}
            accessibilityHint={t('opens')}
            style={({ pressed }) => [styles.words, pressed && styles.pressed]}
            testID="banner-open"
          >
            {words}
          </Pressable>
        ) : (
          <View style={styles.words} accessible>
            {words}
          </View>
        )}
        <IconButton icon="close" accessibilityLabel={t('close')} onPress={() => closeBanner(banner.id)} testID="banner-close" />
      </View>
      {banner.code ? <CouponCode code={banner.code} /> : null}
    </Animated.View>
  );
}

const COPIED_MS = 2000;

function CouponCode({ code }: { code: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation('banners');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(id);
  }, [copied]);

  async function copy() {
    // If the phone won't copy, the code is still there to read.
    if (!(await Clipboard.setStringAsync(code).catch(() => false))) return;
    haptic.success();
    announce(t('copied'));
    setCopied(true);
  }

  return (
    <Pressable
      onPress={copy}
      accessibilityRole="button"
      accessibilityLabel={t('copyA11y', { code })}
      style={({ pressed }) => [styles.code, { backgroundColor: colors.surface, borderColor: colors.accentText }, pressed && styles.pressed]}
      testID="banner-code"
    >
      <Text variant="label" style={styles.codeText}>
        {code}
      </Text>
      <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={iconSize.sm} color={colors.accentText} />
      <Text variant="label" color={colors.accentText}>
        {copied ? t('copied') : t('copy')}
      </Text>
    </Pressable>
  );
}

/** Development only: marks the space when no banner is running. */
function EmptySpace() {
  const { colors } = useTheme();
  const { t } = useTranslation('banners');
  return (
    <View style={[styles.empty, { borderColor: colors.borderStrong }]} testID="banner-empty">
      <Text variant="caption" muted center>
        {t('devPlaceholder')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, paddingLeft: spacing.md, paddingRight: spacing.xs, paddingVertical: spacing.sm, gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.md },
  icon: { marginTop: spacing.xs },
  words: { flex: 1, minHeight: minTouch, justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  code: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: minTouch,
    marginRight: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  codeText: { flex: 1 },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: radius.lg, minHeight: minTouch + spacing.lg, padding: spacing.md, justifyContent: 'center' },
});

import { Ionicons } from '@expo/vector-icons';
import { Tabs, type BottomTabBarButtonProps } from 'expo-router/js-tabs';
import { PlatformPressable } from 'expo-router/react-navigation';
import { StyleSheet, View, type ColorValue } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { screenHeader } from '@/components/ui/title-bar';
import { iconSize, radius, spacing, tabBarHeight, tabMaxFontScale } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Icon = keyof typeof Ionicons.glyphMap;

/** Outline when idle; filled, on a soft blue pill, when selected. */
function TabIcon({ name, color, focused }: { name: string; color: ColorValue; focused: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.pill, focused && { backgroundColor: colors.primarySoft }]}>
      <Ionicons name={(focused ? name : `${name}-outline`) as Icon} size={iconSize.md + 2} color={typeof color === 'string' ? color : undefined} />
    </View>
  );
}

const icon = (name: string) => {
  const Render = ({ color, focused }: { color: ColorValue; focused: boolean }) => <TabIcon name={name} color={color} focused={focused} />;
  Render.displayName = `TabIcon(${name})`;
  return Render;
};

/** A tab's name: one line at any text size, shrinking a little to fit instead of being cut off. */
function TabLabel({ color, children }: { color: ColorValue; children: string }) {
  return (
    <Text
      variant="tab"
      color={typeof color === 'string' ? color : undefined}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
      maxFontSizeMultiplier={tabMaxFontScale}
      center
    >
      {children}
    </Text>
  );
}

/** Without Android's grey ripple: the icon fills in and the phone taps back, as on iOS. */
function TabButton(props: BottomTabBarButtonProps) {
  return <PlatformPressable {...props} android_ripple={{ color: 'transparent' }} />;
}

/** The places people move between: Home, Jobs, Résumés, Interview and Career. Everything else opens on top. */
export default function TabsLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation(['common', 'jobs', 'career', 'interview']);
  return (
    <Tabs
      screenListeners={{ tabPress: () => haptic.tap() }}
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabel: TabLabel,
        tabBarButton: TabButton,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: tabBarHeight + insets.bottom,
          paddingTop: spacing.sm,
          // Android's own grey shadow; the border line is enough on both.
          elevation: 0,
        },
        header: screenHeader,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home'), headerShown: false, tabBarIcon: icon('home'), tabBarButtonTestID: 'tab-home' }} />
      <Tabs.Screen name="jobs" options={{ title: t('tabs.jobs'), headerTitle: t('jobs:list.title'), tabBarIcon: icon('briefcase'), tabBarButtonTestID: 'tab-jobs' }} />
      {/* The résumé list draws the same title bar itself. */}
      <Tabs.Screen name="resume" options={{ title: t('tabs.resumes'), headerShown: false, tabBarIcon: icon('document-text'), tabBarButtonTestID: 'tab-resumes' }} />
      <Tabs.Screen name="interview" options={{ title: t('tabs.interview'), headerTitle: t('interview:hub.title'), tabBarIcon: icon('chatbubbles'), tabBarButtonTestID: 'tab-interview' }} />
      <Tabs.Screen name="career" options={{ title: t('tabs.career'), headerTitle: t('career:paths.screenTitle'), tabBarIcon: icon('compass'), tabBarButtonTestID: 'tab-career' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  // Material-style indicator: wide enough to read as a shape, short enough to leave room for the name.
  pill: { width: 56, height: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});

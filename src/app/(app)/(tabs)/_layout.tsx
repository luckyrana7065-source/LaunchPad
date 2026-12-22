import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router/js-tabs';
import type { ColorValue } from 'react-native';
import { useTranslation } from 'react-i18next';
import { haptic } from '@/components/ui/haptics';
import { iconSize } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Icon = keyof typeof Ionicons.glyphMap;

/** Outline when idle, filled when selected, like most apps. */
function TabIcon({ name, color, focused }: { name: string; color: ColorValue; focused: boolean }) {
  return <Ionicons name={(focused ? name : `${name}-outline`) as Icon} size={iconSize.lg} color={typeof color === 'string' ? color : undefined} />;
}

const icon = (name: string) => {
  const Render = ({ color, focused }: { color: ColorValue; focused: boolean }) => <TabIcon name={name} color={color} focused={focused} />;
  Render.displayName = `TabIcon(${name})`;
  return Render;
};

/** The places people move between: Home, Jobs, Résumés, Interview and Career. Everything else opens on top. */
export default function TabsLayout() {
  const { colors } = useTheme();
  const { t } = useTranslation(['common', 'jobs', 'career', 'interview']);
  return (
    <Tabs
      screenListeners={{ tabPress: () => haptic.tap() }}
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home'), headerShown: false, tabBarIcon: icon('home'), tabBarButtonTestID: 'tab-home' }} />
      <Tabs.Screen name="jobs" options={{ title: t('tabs.jobs'), headerTitle: t('jobs:list.title'), tabBarIcon: icon('briefcase'), tabBarButtonTestID: 'tab-jobs' }} />
      {/* The résumé list draws its own header bar, like the rest of the résumé screens. */}
      <Tabs.Screen name="resume" options={{ title: t('tabs.resumes'), headerShown: false, tabBarIcon: icon('document-text'), tabBarButtonTestID: 'tab-resumes' }} />
      <Tabs.Screen name="interview" options={{ title: t('tabs.interview'), headerTitle: t('interview:hub.title'), tabBarIcon: icon('chatbubbles'), tabBarButtonTestID: 'tab-interview' }} />
      <Tabs.Screen name="career" options={{ title: t('tabs.career'), headerTitle: t('career:paths.screenTitle'), tabBarIcon: icon('compass'), tabBarButtonTestID: 'tab-career' }} />
    </Tabs>
  );
}

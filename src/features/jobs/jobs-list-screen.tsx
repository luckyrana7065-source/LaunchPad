import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withSpring, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Text } from '@/components/ui/text';
import { toFriendlyError } from '@/lib/errors';
import { maxContentWidth, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { listMyJobs } from './api';
import { JobRow } from './components/job-row';
import { friendlyJobError, JobError } from './errors';
import type { JobListItem } from './types';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function ScanFab() {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      entering={ZoomIn.delay(250).springify().damping(14)}
      onPressIn={() => scale.set(withSpring(0.94, { damping: 15, stiffness: 400 }))}
      onPressOut={() => scale.set(withSpring(1, { damping: 15, stiffness: 400 }))}
      onPress={() => {
        haptic.tap();
        router.push('/(app)/jobs/scan');
      }}
      accessibilityRole="button"
      accessibilityLabel={t('list.scan')}
      style={[styles.fab, { backgroundColor: colors.primary, shadowColor: colors.primary }, style]}
      testID="jobs-fab"
    >
      <Ionicons name="scan" size={20} color={colors.primaryText} />
      <Text variant="label" color={colors.primaryText} style={styles.fabText}>
        {t('list.scan')}
      </Text>
    </AnimatedPressable>
  );
}

function EmptyState() {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  return (
    <Animated.View entering={FadeInDown.duration(400)} style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.primarySoft }]}>
        <Ionicons name="briefcase-outline" size={40} color={colors.primary} />
      </View>
      <Text variant="heading" center>
        {t('list.emptyTitle')}
      </Text>
      <Text muted center>
        {t('list.emptyBody')}
      </Text>
      <View style={styles.emptyCta}>
        <Button title={t('list.emptyCta')} onPress={() => router.push('/(app)/jobs/scan')} icon={<Ionicons name="scan" size={18} color={colors.primaryText} />} />
      </View>
    </Animated.View>
  );
}

function Skeleton() {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  return (
    <Animated.View entering={FadeIn} style={styles.skeleton} accessibilityLabel={t('list.loadingA11y')}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.skelRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.skelCircle, { backgroundColor: colors.surfaceAlt }]} />
          <View style={styles.skelLines}>
            <View style={[styles.skelLine, { width: '70%', backgroundColor: colors.surfaceAlt }]} />
            <View style={[styles.skelLine, { width: '45%', backgroundColor: colors.surfaceAlt }]} />
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

/** "Your jobs": every matched job, newest first, with pull to refresh and a scan button. */
export function JobsListScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const [items, setItems] = useState<JobListItem[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const rows = await listMyJobs();
      setItems(rows);
      setError(null);
    } catch (err) {
      setError(err instanceof JobError ? friendlyJobError(err.code).message : toFriendlyError(err).message);
      setItems((prev) => prev ?? []);
    }
  }, []);

  // Reload whenever the screen comes back into view (e.g. after a scan or a status change).
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]} edges={['bottom']}>
      <Stack.Screen options={{ title: t('list.title') }} />
      {items === null ? (
        <View style={styles.content}>
          <Skeleton />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => i.jobId}
          renderItem={({ item, index }) => <JobRow item={item} index={index} onPress={() => router.push({ pathname: '/(app)/jobs/[id]', params: { id: item.jobId } })} />}
          contentContainerStyle={[styles.content, styles.list]}
          ItemSeparatorComponent={Separator}
          ListHeaderComponent={error ? <ErrorBanner message={error} /> : items.length > 0 ? <ListHeader count={items.length} /> : undefined}
          ListEmptyComponent={EmptyState}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}
        />
      )}
      {items && items.length > 0 ? <ScanFab /> : null}
    </SafeAreaView>
  );
}

function Separator() {
  return <View style={styles.sep} />;
}

function ListHeader({ count }: { count: number }) {
  const { t } = useTranslation('jobs');
  return (
    <Text variant="caption" muted style={styles.header}>
      {t('list.count', { count })}
    </Text>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center', padding: spacing.xl },
  list: { flexGrow: 1, paddingBottom: 120 },
  sep: { height: spacing.md },
  header: { marginBottom: spacing.md },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.xxxl },
  emptyIcon: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  emptyCta: { alignSelf: 'stretch', marginTop: spacing.md },
  fab: {
    position: 'absolute',
    right: spacing.xl,
    bottom: spacing.xxl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    height: 56,
    borderRadius: radius.pill,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  fabText: { fontSize: 16 },
  skeleton: { gap: spacing.md },
  skelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1 },
  skelCircle: { width: 56, height: 56, borderRadius: 28 },
  skelLines: { flex: 1, gap: spacing.sm },
  skelLine: { height: 12, borderRadius: 6 },
});

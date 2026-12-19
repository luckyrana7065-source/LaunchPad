import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ErrorState } from '@/components/ui/error-state';
import { haptic } from '@/components/ui/haptics';
import { Skeleton, SkeletonBlock } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { toFriendlyError } from '@/lib/errors';
import { iconSize, maxContentWidth, motion, radius, spacing } from '@/theme/tokens';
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
      entering={ZoomIn.delay(motion.slow).springify().damping(motion.spring.damping)}
      onPressIn={() => scale.set(withSpring(0.94, motion.pressSpring))}
      onPressOut={() => scale.set(withSpring(1, motion.pressSpring))}
      onPress={() => {
        haptic.tap();
        router.push('/(app)/jobs/scan');
      }}
      accessibilityRole="button"
      accessibilityLabel={t('list.scan')}
      style={[styles.fab, { backgroundColor: colors.primary, shadowColor: colors.primary }, style]}
      testID="jobs-fab"
    >
      <Ionicons name="scan" size={iconSize.md} color={colors.primaryText} />
      <Text variant="button" color={colors.primaryText}>
        {t('list.scan')}
      </Text>
    </AnimatedPressable>
  );
}

function JobsEmpty() {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  return (
    <EmptyState
      art={<Ionicons name="briefcase-outline" size={iconSize.xl} color={colors.primary} />}
      title={t('list.emptyTitle')}
      body={t('list.emptyBody')}
      actionLabel={t('list.emptyCta')}
      onAction={() => router.push('/(app)/jobs/scan')}
    />
  );
}

/** Three placeholder rows shaped like JobRow: fit badge, title and company, status chip. */
function JobsSkeleton() {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  return (
    <Skeleton label={t('list.loadingA11y')}>
      <View style={styles.skeleton}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.skelRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <SkeletonBlock width={56} height={56} round />
            <View style={styles.skelLines}>
              <SkeletonBlock width="70%" height={16} />
              <SkeletonBlock width="45%" height={12} />
              <SkeletonBlock width={72} height={24} round />
            </View>
          </View>
        ))}
      </View>
    </Skeleton>
  );
}

/** "Your jobs": every matched job, newest first, with pull to refresh and a scan button. */
export function JobsListScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const [items, setItems] = useState<JobListItem[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // On failure the last list stays on screen (with a banner); on a first load it stays null (error state).
  const load = useCallback(async () => {
    try {
      const rows = await listMyJobs();
      setItems(rows);
      setError(null);
    } catch (err) {
      setError(err instanceof JobError ? friendlyJobError(err.code).message : toFriendlyError(err).message);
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

  async function retry() {
    setRetrying(true);
    await load();
    setRetrying(false);
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]} edges={['bottom']}>
      <Stack.Screen options={{ title: t('list.title') }} />
      {items === null && error ? (
        <View style={styles.content}>
          <ErrorState title={t('list.loadFailed')} message={error} onRetry={retry} retrying={retrying} />
        </View>
      ) : items === null ? (
        <View style={styles.content}>
          <JobsSkeleton />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => i.jobId}
          renderItem={({ item, index }) => <JobRow item={item} index={index} onPress={() => router.push({ pathname: '/(app)/jobs/[id]', params: { id: item.jobId } })} />}
          contentContainerStyle={[styles.content, styles.list]}
          ItemSeparatorComponent={Separator}
          ListHeaderComponent={error ? <ErrorBanner message={error} onRetry={retry} /> : items.length > 0 ? <ListHeader count={items.length} /> : undefined}
          ListEmptyComponent={JobsEmpty}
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
  // Room for the floating scan button.
  list: { flexGrow: 1, paddingBottom: spacing.xxxl * 2 + spacing.xl },
  sep: { height: spacing.md },
  header: { marginBottom: spacing.md },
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
  skeleton: { gap: spacing.md },
  skelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1 },
  skelLines: { flex: 1, gap: spacing.sm },
});

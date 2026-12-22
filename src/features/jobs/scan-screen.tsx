import { Ionicons } from '@expo/vector-icons';
import { MAX_IMAGES_PER_JOB } from '@contracts/ai-api';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { haptic } from '@/components/ui/haptics';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { iconSize, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { scanJob } from './api';
import { ScanProgress } from './components/scan-progress';
import { ScreenshotTray, type TrayImage } from './components/screenshot-tray';
import { friendlyJobError, type JobErrorCode, readFunctionError } from './errors';
import { type PickedImage, prepareImage } from './image-prep';
import { addPicked, moveImage } from './tray-logic';
import { track } from '@/lib/observability';

type Picked = TrayImage & PickedImage;
type Phase = { kind: 'pick' } | { kind: 'reading' } | { kind: 'error'; code: JobErrorCode };

const TIPS: { icon: keyof typeof Ionicons.glyphMap; key: 'content' | 'sources' | 'privacy' }[] = [
  { icon: 'document-text-outline', key: 'content' },
  { icon: 'apps-outline', key: 'sources' },
  { icon: 'lock-closed-outline', key: 'privacy' },
];

let nextId = 0;

/** Pick 1–3 screenshots of a job post, read them, and open the matched job. */
export function ScanJobScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation(['jobs', 'common']);
  const [images, setImages] = useState<Picked[]>([]);
  const [phase, setPhase] = useState<Phase>({ kind: 'pick' });
  const abortRef = useRef<AbortController | null>(null);

  // Leaving the screen mid-read stops waiting for the result.
  useEffect(() => () => abortRef.current?.abort(), []);

  async function pick(replace: boolean) {
    const room = replace ? MAX_IMAGES_PER_JOB : MAX_IMAGES_PER_JOB - images.length;
    if (room <= 0) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: room,
      orderedSelection: true,
      allowsEditing: false,
      quality: 1,
      exif: false,
    });
    if (result.canceled || result.assets.length === 0) return;
    haptic.tap();
    const picked: Picked[] = result.assets.map((a) => ({ id: `img-${nextId++}`, uri: a.uri, width: a.width, height: a.height }));
    setImages((prev) => addPicked(replace ? [] : prev, picked, MAX_IMAGES_PER_JOB));
    setPhase({ kind: 'pick' });
  }

  async function read() {
    if (images.length === 0) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase({ kind: 'reading' });
    try {
      const prepared = [];
      for (const img of images) prepared.push(await prepareImage(img));
      if (controller.signal.aborted) return;
      const res = await scanJob(prepared, { signal: controller.signal });
      if (controller.signal.aborted) return;
      haptic.success();
      track('job_scanned', { outcome: 'ok' });
      router.replace({ pathname: '/(app)/jobs/[id]', params: { id: res.job.id, fresh: '1' } });
    } catch (err) {
      if (controller.signal.aborted) return;
      haptic.error();
      track('job_scanned', { outcome: 'failed' });
      setPhase({ kind: 'error', code: await readFunctionError(err) });
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  function cancel() {
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase({ kind: 'pick' });
  }

  const reading = phase.kind === 'reading';
  const error = phase.kind === 'error' ? friendlyJobError(phase.code) : null;

  const footer = reading ? (
    <Button title={t('common:actions.cancel')} variant="ghost" onPress={cancel} />
  ) : error ? (
    <ErrorActions
      action={error.action}
      onRetry={read}
      onPickOther={() => pick(true)}
      onDismiss={() => setPhase({ kind: 'pick' })}
      onBack={() => router.back()}
    />
  ) : (
    <Button
      title={images.length > 1 ? t('scan.submitMany', { n: images.length }) : t('scan.submit')}
      onPress={read}
      disabled={images.length === 0}
      icon={<Ionicons name="sparkles" size={iconSize.md} color={colors.primaryText} />}
      testID="scan-submit"
    />
  );

  return (
    <>
      <Stack.Screen options={{ title: t('scan.title'), headerBackVisible: !reading, gestureEnabled: !reading }} />
      <Screen footer={footer}>
        {reading ? (
          <Animated.View entering={FadeIn.duration(motion.slow)}>
            <ScanProgress uris={images.map((i) => i.uri)} />
          </Animated.View>
        ) : (
          <>
            <Animated.View entering={FadeInDown.duration(motion.slow)} style={styles.intro}>
              <Text variant="title" accessibilityRole="header">
                {t('scan.heading')}
              </Text>
              <Text muted>{t('scan.intro')}</Text>
            </Animated.View>

            {error ? (
              <Animated.View
                entering={FadeInDown.springify().damping(18)}
                exiting={FadeOut.duration(motion.fast)}
                accessibilityRole="alert"
                accessibilityLiveRegion="assertive"
                style={[styles.error, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}
              >
                <Ionicons name={phase.kind === 'error' && phase.code === 'quota_exceeded' ? 'hourglass-outline' : 'alert-circle-outline'} size={iconSize.lg} color={colors.danger} />
                <View style={styles.errorText}>
                  <Text variant="label" color={colors.danger}>
                    {error.title}
                  </Text>
                  <Text variant="caption" color={colors.text}>
                    {error.message}
                  </Text>
                </View>
              </Animated.View>
            ) : null}

            {images.length === 0 ? (
              <Animated.View entering={FadeInDown.delay(motion.stagger * 2).duration(motion.slow)}>
                <Pressable
                  onPress={() => pick(false)}
                  accessibilityRole="button"
                  accessibilityLabel={t('scan.chooseA11y')}
                  accessibilityHint={t('scan.chooseHint', { max: MAX_IMAGES_PER_JOB })}
                  style={({ pressed }) => [styles.drop, { borderColor: colors.primary, backgroundColor: colors.primarySoft, opacity: pressed ? 0.85 : 1 }]}
                  testID="scan-pick"
                >
                  <View style={[styles.dropIcon, { backgroundColor: colors.primary }]}>
                    <Ionicons name="images-outline" size={iconSize.xl} color={colors.primaryText} />
                  </View>
                  <Text variant="heading" color={colors.primary}>
                    {t('scan.choose')}
                  </Text>
                  <Text variant="caption" muted center>
                    {t('scan.upTo', { max: MAX_IMAGES_PER_JOB })}
                  </Text>
                </Pressable>
              </Animated.View>
            ) : (
              <Animated.View entering={FadeIn.duration(motion.slow)} style={styles.trayWrap}>
                <ScreenshotTray
                  images={images}
                  max={MAX_IMAGES_PER_JOB}
                  onAdd={() => pick(false)}
                  onRemove={(id) => setImages((prev) => prev.filter((i) => i.id !== id))}
                  onMove={(id, delta) => setImages((prev) => moveImage(prev, id, delta))}
                />
                <Text variant="caption" muted center>
                  {images.length > 1 ? t('scan.orderHint') : t('scan.addMoreHint')}
                </Text>
              </Animated.View>
            )}

            <Animated.View entering={FadeInDown.delay(motion.stagger * 4).duration(motion.slow)}>
              <Card padding="md">
                <Text variant="label" accessibilityRole="header">
                  {t('scan.tipsTitle')}
                </Text>
                {TIPS.map((tip) => (
                  <View key={tip.key} style={styles.tip}>
                    <Ionicons name={tip.icon} size={iconSize.md} color={colors.primary} />
                    <Text variant="caption" style={styles.tipText}>
                      {t(`scan.tips.${tip.key}`)}
                    </Text>
                  </View>
                ))}
              </Card>
            </Animated.View>
          </>
        )}
      </Screen>
    </>
  );
}

function ErrorActions({
  action,
  onRetry,
  onPickOther,
  onDismiss,
  onBack,
}: {
  action: 'retry' | 'pick_other' | 'dismiss' | 'sign_in';
  onRetry: () => void;
  onPickOther: () => void;
  onDismiss: () => void;
  onBack: () => void;
}) {
  const { t } = useTranslation(['jobs', 'common']);
  switch (action) {
    case 'retry':
      return (
        <>
          <Button title={t('common:actions.retry')} onPress={onRetry} />
          <Button title={t('scan.chooseOther')} variant="ghost" onPress={onPickOther} />
        </>
      );
    case 'pick_other':
      return (
        <>
          <Button title={t('scan.tryOther')} onPress={onPickOther} />
          <Button title={t('scan.notNow')} variant="ghost" onPress={onDismiss} />
        </>
      );
    case 'sign_in':
      return <Button title={t('scan.signIn')} onPress={() => router.replace('/(auth)')} />;
    case 'dismiss':
      return (
        <>
          <Button title={t('scan.seeJobs')} onPress={() => router.replace('/(app)/(tabs)/jobs')} />
          <Button title={t('scan.ok')} variant="ghost" onPress={onBack} />
        </>
      );
  }
}

const styles = StyleSheet.create({
  intro: { gap: spacing.sm },
  drop: { borderWidth: 2, borderStyle: 'dashed', borderRadius: radius.xl, paddingVertical: spacing.xxxl, paddingHorizontal: spacing.xl, alignItems: 'center', gap: spacing.sm },
  dropIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  trayWrap: { gap: spacing.md },
  tip: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  tipText: { flex: 1 },
  error: { flexDirection: 'row', gap: spacing.md, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, alignItems: 'flex-start' },
  errorText: { flex: 1, gap: spacing.xs },
});

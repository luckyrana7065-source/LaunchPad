import { Ionicons } from '@expo/vector-icons';
import { MAX_IMAGES_PER_JOB } from '@contracts/ai-api';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { haptic } from '@/components/ui/haptics';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { scanJob } from './api';
import { ScanProgress } from './components/scan-progress';
import { ScreenshotTray, type TrayImage } from './components/screenshot-tray';
import { friendlyJobError, type JobErrorCode, readFunctionError } from './errors';
import { type PickedImage, prepareImage } from './image-prep';
import { addPicked, moveImage } from './tray-logic';

type Picked = TrayImage & PickedImage;
type Phase = { kind: 'pick' } | { kind: 'reading' } | { kind: 'error'; code: JobErrorCode };

const TIPS: { icon: keyof typeof Ionicons.glyphMap; text: string }[] = [
  { icon: 'document-text-outline', text: 'Include the title, company and full description. Scroll and take 2–3 screenshots if it’s long.' },
  { icon: 'apps-outline', text: 'Works with LinkedIn, Naukri, Instagram, WhatsApp forwards and career sites.' },
  { icon: 'lock-closed-outline', text: 'Your screenshots are read once to find the job, then thrown away. We never store them.' },
];

let nextId = 0;

/** Pick 1–3 screenshots of a job post, read them, and open the matched job. */
export function ScanJobScreen() {
  const { colors } = useTheme();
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
      router.replace({ pathname: '/(app)/jobs/[id]', params: { id: res.job.id, fresh: '1' } });
    } catch (err) {
      if (controller.signal.aborted) return;
      haptic.error();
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
    <Button title="Cancel" variant="ghost" onPress={cancel} />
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
      title={images.length > 1 ? `Find my fit (${images.length} screenshots)` : 'Find my fit'}
      onPress={read}
      disabled={images.length === 0}
      icon={<Ionicons name="sparkles" size={18} color={colors.primaryText} />}
      testID="scan-submit"
    />
  );

  return (
    <>
      <Stack.Screen options={{ title: 'Scan a job', headerBackVisible: !reading, gestureEnabled: !reading }} />
      <Screen footer={footer}>
        {reading ? (
          <Animated.View entering={FadeIn.duration(250)}>
            <ScanProgress uris={images.map((i) => i.uri)} />
          </Animated.View>
        ) : (
          <>
            <Animated.View entering={FadeInDown.duration(380)} style={styles.intro}>
              <Text variant="title" accessibilityRole="header">
                Match a job from a screenshot
              </Text>
              <Text muted>Snap any job post and see how well you fit, what matches and what’s missing.</Text>
            </Animated.View>

            {error ? (
              <Animated.View
                entering={FadeInDown.springify().damping(18)}
                exiting={FadeOut}
                accessibilityRole="alert"
                style={[styles.error, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}
              >
                <Ionicons name={phase.kind === 'error' && phase.code === 'quota_exceeded' ? 'hourglass-outline' : 'alert-circle-outline'} size={22} color={colors.danger} />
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
              <Animated.View entering={FadeInDown.delay(80).duration(380)}>
                <Pressable
                  onPress={() => pick(false)}
                  accessibilityRole="button"
                  accessibilityLabel="Choose screenshots of a job post"
                  accessibilityHint={`Pick up to ${MAX_IMAGES_PER_JOB} screenshots`}
                  style={({ pressed }) => [styles.drop, { borderColor: colors.primary, backgroundColor: colors.primarySoft, opacity: pressed ? 0.85 : 1 }]}
                  testID="scan-pick"
                >
                  <View style={[styles.dropIcon, { backgroundColor: colors.primary }]}>
                    <Ionicons name="images-outline" size={30} color={colors.primaryText} />
                  </View>
                  <Text variant="heading" color={colors.primary}>
                    Choose screenshots
                  </Text>
                  <Text variant="caption" muted center>
                    Up to {MAX_IMAGES_PER_JOB}, in reading order
                  </Text>
                </Pressable>
              </Animated.View>
            ) : (
              <Animated.View entering={FadeIn.duration(250)} style={styles.trayWrap}>
                <ScreenshotTray
                  images={images}
                  max={MAX_IMAGES_PER_JOB}
                  onAdd={() => pick(false)}
                  onRemove={(id) => setImages((prev) => prev.filter((i) => i.id !== id))}
                  onMove={(id, delta) => setImages((prev) => moveImage(prev, id, delta))}
                />
                <Text variant="caption" muted center>
                  {images.length > 1 ? 'Use the arrows to put them in reading order.' : 'Long post? Add the next screenshot too.'}
                </Text>
              </Animated.View>
            )}

            <Animated.View entering={FadeInDown.delay(160).duration(380)} style={[styles.tips, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text variant="label">For the best match</Text>
              {TIPS.map((t) => (
                <View key={t.text} style={styles.tip}>
                  <Ionicons name={t.icon} size={18} color={colors.primary} style={styles.tipIcon} />
                  <Text variant="caption" style={styles.tipText}>
                    {t.text}
                  </Text>
                </View>
              ))}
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
  switch (action) {
    case 'retry':
      return (
        <>
          <Button title="Try again" onPress={onRetry} />
          <Button title="Choose other screenshots" variant="ghost" onPress={onPickOther} />
        </>
      );
    case 'pick_other':
      return (
        <>
          <Button title="Try other screenshots" onPress={onPickOther} />
          <Button title="Not now" variant="ghost" onPress={onDismiss} />
        </>
      );
    case 'sign_in':
      return <Button title="Sign in" onPress={() => router.replace('/(auth)')} />;
    case 'dismiss':
      return (
        <>
          <Button title="See your jobs" onPress={() => router.replace('/(app)/jobs')} />
          <Button title="OK" variant="ghost" onPress={onBack} />
        </>
      );
  }
}

const styles = StyleSheet.create({
  intro: { gap: spacing.sm },
  drop: { borderWidth: 2, borderStyle: 'dashed', borderRadius: radius.xl, paddingVertical: spacing.xxxl, paddingHorizontal: spacing.xl, alignItems: 'center', gap: spacing.sm },
  dropIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  trayWrap: { gap: spacing.md },
  tips: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  tip: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  tipIcon: { marginTop: 1 },
  tipText: { flex: 1 },
  error: { flexDirection: 'row', gap: spacing.md, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, alignItems: 'flex-start' },
  errorText: { flex: 1, gap: 2 },
});

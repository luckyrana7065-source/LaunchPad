import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { announce } from '@/components/ui/announce';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { draftWhen } from '@/lib/drafts';
import { iconSize, motion, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { Page } from '../components/page';

type Props = {
  title: string;
  /** When this phone's draft was last written. */
  phoneSavedAt: number;
  /** The server copy's updated_at. */
  savedUpdatedAt: string;
  onKeepPhone: () => void;
  onUseSaved: () => void;
};

/**
 * Shown before the editor when this phone has unsaved changes and the résumé was also edited elsewhere.
 * Nothing is overwritten until the person picks one.
 */
export function DraftConflict({ title, phoneSavedAt, savedUpdatedAt, onKeepPhone, onUseSaved }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('drafts');
  const savedAt = Date.parse(savedUpdatedAt);

  useEffect(() => {
    announce(t('editor.conflict.title'));
  }, [t]);

  return (
    <Page title={title}>
      <Animated.View entering={FadeInDown.duration(motion.base)} testID="draft-conflict">
        <Card>
          <View style={[styles.icon, { backgroundColor: colors.warningSoft }]}>
            <Ionicons name="git-compare-outline" size={iconSize.lg} color={colors.warning} />
          </View>
          <Text variant="heading" accessibilityRole="header">
            {t('editor.conflict.title')}
          </Text>
          <Text muted>{t('editor.conflict.body')}</Text>
          <View style={[styles.times, { backgroundColor: colors.surfaceAlt }]}>
            <Text variant="label">{t('editor.conflict.phoneWhen', { when: draftWhen(phoneSavedAt) })}</Text>
            {Number.isFinite(savedAt) ? <Text variant="label">{t('editor.conflict.savedWhen', { when: draftWhen(savedAt) })}</Text> : null}
          </View>
          <View style={styles.actions}>
            <Button title={t('editor.conflict.keepPhone')} accessibilityHint={t('editor.conflict.keepPhoneHint')} onPress={onKeepPhone} testID="keep-phone" />
            <Button
              title={t('editor.conflict.useSaved')}
              variant="secondary"
              accessibilityHint={t('editor.conflict.useSavedHint')}
              onPress={onUseSaved}
              testID="use-saved"
            />
          </View>
        </Card>
      </Animated.View>
    </Page>
  );
}

const styles = StyleSheet.create({
  icon: { width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  times: { gap: spacing.xs, padding: spacing.md, borderRadius: radius.md },
  actions: { gap: spacing.sm },
});

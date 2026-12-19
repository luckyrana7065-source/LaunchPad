import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme/tokens';
import { LEGAL_ENTITY } from './entity';
import { LEGAL_REVIEWED } from './version';

type Section = { heading: string; paragraphs: readonly string[] };

/** The privacy notice or the terms, laid out as headed sections of short paragraphs. */
export function LegalDocument({ doc }: { doc: 'privacy' | 'terms' }) {
  const { t } = useTranslation('legal');
  const sections = t(`${doc}.sections`, { returnObjects: true, ...LEGAL_ENTITY }) as unknown as readonly Section[];
  return (
    <Screen>
      <View style={styles.page}>
        <Text variant="title" accessibilityRole="header">
          {t(`${doc}.title`)}
        </Text>
        <Text variant="caption" muted>
          {t('updated', { date: LEGAL_ENTITY.updated })}
        </Text>
        {LEGAL_REVIEWED ? null : (
          <Card tone="soft" padding="md">
            <Text variant="bodySmall">{t('draftNote')}</Text>
          </Card>
        )}
        {sections.map((s) => (
          <View key={s.heading} style={styles.section}>
            <Text variant="heading" accessibilityRole="header">
              {s.heading}
            </Text>
            {s.paragraphs.map((p) => (
              <Text key={p}>{p}</Text>
            ))}
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: spacing.lg },
  section: { gap: spacing.sm },
});

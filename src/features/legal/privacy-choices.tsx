import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Switch } from '@/components/ui/switch';
import { Text } from '@/components/ui/text';
import { updatePrivacyPrefs, usePrivacyPrefs } from '@/lib/privacy/preferences';
import { minTouch, spacing } from '@/theme/tokens';

/** The crash-report and usage-stats switches. Saved on the device and applied at once. */
export function PrivacyChoices() {
  const { t } = useTranslation('settings');
  const prefs = usePrivacyPrefs();
  return (
    <>
      <Toggle
        label={t('privacy.crashReports.label')}
        body={t('privacy.crashReports.body')}
        value={prefs.crashReports}
        onChange={(v) => updatePrivacyPrefs({ crashReports: v })}
        testID="privacy-crash-reports"
      />
      <Toggle
        label={t('privacy.analytics.label')}
        body={t('privacy.analytics.body')}
        value={prefs.analytics}
        onChange={(v) => updatePrivacyPrefs({ analytics: v })}
        testID="privacy-analytics"
      />
    </>
  );
}

function Toggle(props: { label: string; body: string; value: boolean; onChange: (v: boolean) => void; testID: string }) {
  return (
    <View style={styles.toggle}>
      <View style={styles.toggleText}>
        <Text variant="label">{props.label}</Text>
        <Text variant="bodySmall" muted>
          {props.body}
        </Text>
      </View>
      <Switch value={props.value} onValueChange={props.onChange} label={props.label} hint={props.body} testID={props.testID} />
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: minTouch },
  toggleText: { flex: 1, gap: spacing.xs },
});

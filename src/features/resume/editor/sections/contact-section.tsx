import { LIMITS, type ResumeContent } from '@contracts/resume.ts';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme/tokens';
import { PillButton } from '../../components/pill-button';
import { safeHref } from '../../render/model';
import { useEditor } from '../editor-context';
import { Field, Row } from '../fields';
import { IconBtn } from '../item-shell';
import { FIELD_MAX } from '../reducer';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ContactSection({ contact }: { contact: ResumeContent['contact'] }) {
  const { dispatch, keys } = useEditor();
  const { t } = useTranslation('resume');
  const set = (field: 'fullName' | 'email' | 'phone' | 'location') => (value: string) => dispatch({ type: 'setContact', field, value });
  const emailError = contact.email.trim() && !EMAIL.test(contact.email.trim()) ? t('contact.emailError') : null;

  return (
    <View style={styles.wrap}>
      <Field
        label={t('contact.fullName')}
        value={contact.fullName}
        onChangeText={set('fullName')}
        maxLength={FIELD_MAX.fullName}
        autoComplete="name"
        textContentType="name"
        placeholder={t('contact.fullNamePlaceholder')}
      />
      <Row>
        <Field
          label={t('contact.email')}
          value={contact.email}
          onChangeText={set('email')}
          maxLength={FIELD_MAX.email}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          placeholder={t('contact.emailPlaceholder')}
          error={emailError}
        />
        <Field
          label={t('contact.phone')}
          value={contact.phone}
          onChangeText={set('phone')}
          maxLength={FIELD_MAX.phone}
          keyboardType="phone-pad"
          autoComplete="tel"
          placeholder={t('contact.phonePlaceholder')}
        />
      </Row>
      <Field
        label={t('contact.city')}
        value={contact.location}
        onChangeText={set('location')}
        maxLength={FIELD_MAX.location}
        placeholder={t('contact.cityPlaceholder')}
        hint={t('contact.cityHint')}
      />

      <Text variant="label">{t('contact.links')}</Text>
      {contact.links.length === 0 ? (
        <Text variant="caption" muted>
          {t('contact.linksEmpty')}
        </Text>
      ) : null}
      {contact.links.map((l, i) => {
        const bad = l.url.trim() !== '' && !safeHref(l.url);
        return (
          <View key={keys.links[i] ?? i} style={styles.link}>
            <View style={styles.linkLabel}>
              <Field
                label={t('contact.linkLabel')}
                value={l.label}
                onChangeText={(label) => dispatch({ type: 'updateItem', section: 'links', index: i, patch: { label } })}
                maxLength={40}
                placeholder={t('contact.linkLabelPlaceholder')}
              />
            </View>
            <View style={styles.linkUrl}>
              <Field
                label={t('contact.url')}
                value={l.url}
                onChangeText={(url) => dispatch({ type: 'updateItem', section: 'links', index: i, patch: { url } })}
                maxLength={LIMITS.textMedium}
                autoCapitalize="none"
                keyboardType="url"
                placeholder={t('contact.urlPlaceholder')}
                error={bad ? t('contact.urlError') : null}
              />
            </View>
            <View style={styles.remove}>
              <IconBtn icon="trash-outline" danger label={t('contact.removeLink', { name: l.label || i + 1 })} onPress={() => dispatch({ type: 'removeItem', section: 'links', index: i })} />
            </View>
          </View>
        );
      })}
      <PillButton
        label={contact.links.length >= LIMITS.links ? t('contact.maxLinks', { max: LIMITS.links }) : t('contact.addLink')}
        icon="link"
        size="sm"
        tone="ghost"
        disabled={contact.links.length >= LIMITS.links}
        onPress={() => dispatch({ type: 'addItem', section: 'links' })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  link: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  linkLabel: { width: 110 },
  linkUrl: { flex: 1, minWidth: 0 },
  // Label (20) + gap (4), then centre the 36pt button on the 44pt input.
  remove: { paddingTop: spacing.xl + spacing.xs },
});

import { LIMITS, type ResumeContent } from '@contracts/resume.ts';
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
  const set = (field: 'fullName' | 'email' | 'phone' | 'location') => (value: string) => dispatch({ type: 'setContact', field, value });
  const emailError = contact.email.trim() && !EMAIL.test(contact.email.trim()) ? 'This email looks incomplete.' : null;

  return (
    <View style={styles.wrap}>
      <Field label="Full name" value={contact.fullName} onChangeText={set('fullName')} maxLength={FIELD_MAX.fullName} autoComplete="name" textContentType="name" placeholder="Asha Verma" />
      <Row>
        <Field
          label="Email"
          value={contact.email}
          onChangeText={set('email')}
          maxLength={FIELD_MAX.email}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          placeholder="you@example.com"
          error={emailError}
        />
        <Field label="Phone" value={contact.phone} onChangeText={set('phone')} maxLength={FIELD_MAX.phone} keyboardType="phone-pad" autoComplete="tel" placeholder="+91 98765 43210" />
      </Row>
      <Field label="City" value={contact.location} onChangeText={set('location')} maxLength={FIELD_MAX.location} placeholder="Pune, Maharashtra" hint="City and state is enough. No full address." />

      <Text variant="label">Links</Text>
      {contact.links.length === 0 ? (
        <Text variant="caption" muted>
          LinkedIn, GitHub or a portfolio helps recruiters check your work.
        </Text>
      ) : null}
      {contact.links.map((l, i) => {
        const bad = l.url.trim() !== '' && !safeHref(l.url);
        return (
          <View key={keys.links[i] ?? i} style={styles.link}>
            <View style={styles.linkLabel}>
              <Field
                label="Label"
                value={l.label}
                onChangeText={(label) => dispatch({ type: 'updateItem', section: 'links', index: i, patch: { label } })}
                maxLength={40}
                placeholder="LinkedIn"
              />
            </View>
            <View style={styles.linkUrl}>
              <Field
                label="URL"
                value={l.url}
                onChangeText={(url) => dispatch({ type: 'updateItem', section: 'links', index: i, patch: { url } })}
                maxLength={LIMITS.textMedium}
                autoCapitalize="none"
                keyboardType="url"
                placeholder="linkedin.com/in/you"
                error={bad ? 'Check this link.' : null}
              />
            </View>
            <View style={styles.remove}>
              <IconBtn icon="trash-outline" danger label={`Remove link ${l.label || i + 1}`} onPress={() => dispatch({ type: 'removeItem', section: 'links', index: i })} />
            </View>
          </View>
        );
      })}
      <PillButton
        label={contact.links.length >= LIMITS.links ? `Max ${LIMITS.links} links` : 'Add link'}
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
  remove: { paddingTop: 24 },
});

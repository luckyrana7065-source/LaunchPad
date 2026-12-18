import { LIMITS, type ResumeCertification, type ResumeEducation } from '@contracts/resume.ts';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme/tokens';
import { AddButton } from '../add-button';
import { useEditor } from '../editor-context';
import { Field, MonthField, Row } from '../fields';
import { ItemShell } from '../item-shell';
import { FIELD_MAX } from '../reducer';
import { DateRange } from './experience-section';

export function EducationSection({ items }: { items: ResumeEducation[] }) {
  const { dispatch, keys } = useEditor();
  return (
    <View style={styles.wrap}>
      {items.map((e, i) => {
        const update = (patch: Partial<ResumeEducation>) => dispatch({ type: 'updateItem', section: 'education', index: i, patch });
        return (
          <ItemShell
            key={keys.education[i] ?? i}
            label={e.institution || e.degree || `Education ${i + 1}`}
            index={i}
            count={items.length}
            onMove={(to) => dispatch({ type: 'moveItem', section: 'education', from: i, to })}
            onRemove={() => dispatch({ type: 'removeItem', section: 'education', index: i })}
          >
            <Field label="College / school" value={e.institution} onChangeText={(institution) => update({ institution })} maxLength={FIELD_MAX.headline} placeholder="Delhi University" />
            <Row>
              <Field label="Degree" value={e.degree} onChangeText={(degree) => update({ degree })} maxLength={FIELD_MAX.headline} placeholder="B.Com" />
              <Field label="Field of study" value={e.field} onChangeText={(field) => update({ field })} maxLength={FIELD_MAX.headline} placeholder="Accounting" />
            </Row>
            <Field label="Score" value={e.score} onChangeText={(score) => update({ score })} maxLength={FIELD_MAX.score} placeholder="CGPA 8.4/10 or 86%" hint="Optional. Leave it out if it’s low." />
            <DateRange startDate={e.startDate} endDate={e.endDate} currentLabel="I’m studying here now" onChange={update} />
          </ItemShell>
        );
      })}
      <AddButton label="Add education" count={items.length} limit={LIMITS.education} onPress={() => dispatch({ type: 'addItem', section: 'education' })} testID="add-education" />
    </View>
  );
}

export function CertificationsSection({ items }: { items: ResumeCertification[] }) {
  const { dispatch, keys } = useEditor();
  return (
    <View style={styles.wrap}>
      {items.length === 0 ? (
        <Text variant="caption" muted>
          Online courses count too: Coursera, NPTEL, Google, Udemy…
        </Text>
      ) : null}
      {items.map((c, i) => {
        const update = (patch: Partial<ResumeCertification>) => dispatch({ type: 'updateItem', section: 'certifications', index: i, patch });
        return (
          <ItemShell
            key={keys.certifications[i] ?? i}
            label={c.name || `Certificate ${i + 1}`}
            index={i}
            count={items.length}
            onMove={(to) => dispatch({ type: 'moveItem', section: 'certifications', from: i, to })}
            onRemove={() => dispatch({ type: 'removeItem', section: 'certifications', index: i })}
          >
            <Field label="Certificate" value={c.name} onChangeText={(name) => update({ name })} maxLength={FIELD_MAX.headline} placeholder="Google Data Analytics" />
            <Row>
              <Field label="Issued by" value={c.issuer} onChangeText={(issuer) => update({ issuer })} maxLength={FIELD_MAX.headline} placeholder="Coursera" />
              <MonthField label="Date" value={c.date} onChange={(date) => update({ date })} />
            </Row>
          </ItemShell>
        );
      })}
      <AddButton
        label="Add certificate"
        count={items.length}
        limit={LIMITS.certifications}
        onPress={() => dispatch({ type: 'addItem', section: 'certifications' })}
      />
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: spacing.md } });

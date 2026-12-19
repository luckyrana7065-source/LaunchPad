import { LIMITS, type ResumeCertification, type ResumeEducation } from '@contracts/resume.ts';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme/tokens';
import { AddButton } from '../add-button';
import { useEditor } from '../editor-context';
import { Field, MonthField, Row } from '../fields';
import { SortableList } from '../drag/sortable';
import { ItemShell } from '../item-shell';
import { FIELD_MAX } from '../reducer';
import { DateRange } from './experience-section';

export function EducationSection({ items }: { items: ResumeEducation[] }) {
  const { dispatch, keys } = useEditor();
  const { t } = useTranslation('resume');
  return (
    <View style={styles.wrap}>
      <SortableList count={items.length} onMove={(from, to) => dispatch({ type: 'moveItem', section: 'education', from, to })}>
        {items.map((e, i) => {
          const update = (patch: Partial<ResumeEducation>) => dispatch({ type: 'updateItem', section: 'education', index: i, patch });
          return (
            <ItemShell
              key={keys.education[i] ?? i}
              label={e.institution || e.degree || t('education.fallback', { n: i + 1 })}
              index={i}
              onRemove={() => dispatch({ type: 'removeItem', section: 'education', index: i })}
            >
              <Field
                label={t('education.institution')}
                value={e.institution}
                onChangeText={(institution) => update({ institution })}
                maxLength={FIELD_MAX.headline}
                placeholder={t('education.institutionPlaceholder')}
              />
              <Row>
                <Field label={t('education.degree')} value={e.degree} onChangeText={(degree) => update({ degree })} maxLength={FIELD_MAX.headline} placeholder={t('education.degreePlaceholder')} />
                <Field label={t('education.field')} value={e.field} onChangeText={(field) => update({ field })} maxLength={FIELD_MAX.headline} placeholder={t('education.fieldPlaceholder')} />
              </Row>
              <Field
                label={t('education.score')}
                value={e.score}
                onChangeText={(score) => update({ score })}
                maxLength={FIELD_MAX.score}
                placeholder={t('education.scorePlaceholder')}
                hint={t('education.scoreHint')}
              />
              <DateRange startDate={e.startDate} endDate={e.endDate} currentLabel={t('education.current')} onChange={update} />
            </ItemShell>
          );
        })}
      </SortableList>
      <AddButton label={t('education.add')} count={items.length} limit={LIMITS.education} onPress={() => dispatch({ type: 'addItem', section: 'education' })} testID="add-education" />
    </View>
  );
}

export function CertificationsSection({ items }: { items: ResumeCertification[] }) {
  const { dispatch, keys } = useEditor();
  const { t } = useTranslation('resume');
  return (
    <View style={styles.wrap}>
      {items.length === 0 ? (
        <Text variant="caption" muted>
          {t('certifications.empty')}
        </Text>
      ) : null}
      <SortableList count={items.length} onMove={(from, to) => dispatch({ type: 'moveItem', section: 'certifications', from, to })}>
        {items.map((c, i) => {
          const update = (patch: Partial<ResumeCertification>) => dispatch({ type: 'updateItem', section: 'certifications', index: i, patch });
          return (
            <ItemShell
              key={keys.certifications[i] ?? i}
              label={c.name || t('certifications.fallback', { n: i + 1 })}
              index={i}
              onRemove={() => dispatch({ type: 'removeItem', section: 'certifications', index: i })}
            >
              <Field
                label={t('certifications.name')}
                value={c.name}
                onChangeText={(name) => update({ name })}
                maxLength={FIELD_MAX.headline}
                placeholder={t('certifications.namePlaceholder')}
              />
              <Row>
                <Field label={t('certifications.issuer')} value={c.issuer} onChangeText={(issuer) => update({ issuer })} maxLength={FIELD_MAX.headline} placeholder={t('certifications.issuerPlaceholder')} />
                <MonthField label={t('certifications.date')} value={c.date} onChange={(date) => update({ date })} />
              </Row>
            </ItemShell>
          );
        })}
      </SortableList>
      <AddButton
        label={t('certifications.add')}
        count={items.length}
        limit={LIMITS.certifications}
        onPress={() => dispatch({ type: 'addItem', section: 'certifications' })}
      />
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: spacing.md } });

import { LIMITS, type ResumeExperience, type ResumeProject } from '@contracts/resume.ts';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme/tokens';
import { dateRangeError } from '../../month';
import { AddButton } from '../add-button';
import { BulletList } from '../bullet-list';
import { useEditor } from '../editor-context';
import { Field, MonthField, Row, ToggleRow } from '../fields';
import { SortableList } from '../drag/sortable';
import { ItemShell } from '../item-shell';
import { FIELD_MAX } from '../reducer';

export function ExperienceSection({ items }: { items: ResumeExperience[] }) {
  const { dispatch, keys } = useEditor();
  const { t } = useTranslation('resume');
  return (
    <View style={styles.wrap}>
      {items.length === 0 ? (
        <Text variant="caption" muted>
          {t('experience.empty')}
        </Text>
      ) : null}
      <SortableList count={items.length} onMove={(from, to) => dispatch({ type: 'moveItem', section: 'experience', from, to })}>
        {items.map((e, i) => {
          const update = (patch: Partial<ResumeExperience>) => dispatch({ type: 'updateItem', section: 'experience', index: i, patch });
          return (
            <ItemShell
              key={keys.experience[i] ?? i}
              label={e.title || e.company || t('experience.fallback', { n: i + 1 })}
              index={i}
              onRemove={() => dispatch({ type: 'removeItem', section: 'experience', index: i })}
            >
              <Row>
                <Field label={t('experience.title')} value={e.title} onChangeText={(title) => update({ title })} maxLength={FIELD_MAX.headline} placeholder={t('experience.titlePlaceholder')} />
                <Field label={t('experience.company')} value={e.company} onChangeText={(company) => update({ company })} maxLength={FIELD_MAX.headline} placeholder={t('experience.companyPlaceholder')} />
              </Row>
              <Field
                label={t('experience.location')}
                value={e.location}
                onChangeText={(location) => update({ location })}
                maxLength={FIELD_MAX.location}
                placeholder={t('experience.locationPlaceholder')}
              />
              <DateRange startDate={e.startDate} endDate={e.endDate} currentLabel={t('experience.current')} onChange={update} />
              <BulletList section="experience" index={i} title={e.title} company={e.company} bullets={e.bullets} />
            </ItemShell>
          );
        })}
      </SortableList>
      <AddButton label={t('experience.add')} count={items.length} limit={LIMITS.experience} onPress={() => dispatch({ type: 'addItem', section: 'experience' })} testID="add-experience" />
    </View>
  );
}

export function ProjectsSection({ items }: { items: ResumeProject[] }) {
  const { dispatch, keys } = useEditor();
  const { t } = useTranslation('resume');
  return (
    <View style={styles.wrap}>
      {items.length === 0 ? (
        <Text variant="caption" muted>
          {t('projects.empty')}
        </Text>
      ) : null}
      <SortableList count={items.length} onMove={(from, to) => dispatch({ type: 'moveItem', section: 'projects', from, to })}>
        {items.map((p, i) => {
          const update = (patch: Partial<ResumeProject>) => dispatch({ type: 'updateItem', section: 'projects', index: i, patch });
          return (
            <ItemShell
              key={keys.projects[i] ?? i}
              label={p.name || t('projects.fallback', { n: i + 1 })}
              index={i}
              onRemove={() => dispatch({ type: 'removeItem', section: 'projects', index: i })}
            >
              <Row>
                <Field label={t('projects.name')} value={p.name} onChangeText={(name) => update({ name })} maxLength={FIELD_MAX.headline} placeholder={t('projects.namePlaceholder')} />
                <Field label={t('projects.role')} value={p.role} onChangeText={(role) => update({ role })} maxLength={FIELD_MAX.headline} placeholder={t('projects.rolePlaceholder')} />
              </Row>
              <Field
                label={t('projects.link')}
                value={p.link}
                onChangeText={(link) => update({ link })}
                maxLength={FIELD_MAX.link}
                autoCapitalize="none"
                keyboardType="url"
                placeholder={t('projects.linkPlaceholder')}
              />
              <DateRange startDate={p.startDate} endDate={p.endDate} currentLabel={t('projects.current')} onChange={update} />
              <BulletList section="projects" index={i} title={p.name} bullets={p.bullets} />
            </ItemShell>
          );
        })}
      </SortableList>
      <AddButton label={t('projects.add')} count={items.length} limit={LIMITS.projects} onPress={() => dispatch({ type: 'addItem', section: 'projects' })} testID="add-project" />
    </View>
  );
}

type RangeProps = {
  startDate: string;
  endDate: string | null;
  currentLabel: string;
  onChange: (patch: { startDate?: string; endDate?: string | null }) => void;
};

/** Start / end months plus an "ongoing" switch that stores endDate = null. */
export function DateRange({ startDate, endDate, currentLabel, onChange }: RangeProps) {
  const { t } = useTranslation('resume');
  const current = endDate === null;
  const error = dateRangeError(startDate, endDate);
  return (
    <View style={styles.range}>
      <Row>
        <MonthField label={t('fields.dates.start')} value={startDate} onChange={(v) => onChange({ startDate: v })} />
        <MonthField label={t('fields.dates.end')} value={endDate ?? ''} disabled={current} disabledText={t('fields.dates.present')} onChange={(v) => onChange({ endDate: v })} error={error} />
      </Row>
      <ToggleRow label={currentLabel} value={current} onChange={(on) => onChange({ endDate: on ? null : '' })} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  range: { gap: spacing.sm },
});

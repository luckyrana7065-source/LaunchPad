import { LIMITS, type ResumeExperience, type ResumeProject } from '@contracts/resume.ts';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme/tokens';
import { dateRangeError } from '../../month';
import { AddButton } from '../add-button';
import { BulletList } from '../bullet-list';
import { useEditor } from '../editor-context';
import { Field, MonthField, Row, ToggleRow } from '../fields';
import { ItemShell } from '../item-shell';
import { FIELD_MAX } from '../reducer';

export function ExperienceSection({ items }: { items: ResumeExperience[] }) {
  const { dispatch, keys } = useEditor();
  return (
    <View style={styles.wrap}>
      {items.length === 0 ? (
        <Text variant="caption" muted>
          Internships, part-time jobs, freelancing and family business all count.
        </Text>
      ) : null}
      {items.map((e, i) => {
        const update = (patch: Partial<ResumeExperience>) => dispatch({ type: 'updateItem', section: 'experience', index: i, patch });
        return (
          <ItemShell
            key={keys.experience[i] ?? i}
            label={e.title || e.company || `Job ${i + 1}`}
            index={i}
            count={items.length}
            onMove={(to) => dispatch({ type: 'moveItem', section: 'experience', from: i, to })}
            onRemove={() => dispatch({ type: 'removeItem', section: 'experience', index: i })}
          >
            <Row>
              <Field label="Job title" value={e.title} onChangeText={(title) => update({ title })} maxLength={FIELD_MAX.headline} placeholder="Marketing Intern" />
              <Field label="Company" value={e.company} onChangeText={(company) => update({ company })} maxLength={FIELD_MAX.headline} placeholder="Zomato" />
            </Row>
            <Field label="Location" value={e.location} onChangeText={(location) => update({ location })} maxLength={FIELD_MAX.location} placeholder="Bengaluru or Remote" />
            <DateRange startDate={e.startDate} endDate={e.endDate} currentLabel="I currently work here" onChange={update} />
            <BulletList section="experience" index={i} title={e.title} company={e.company} bullets={e.bullets} />
          </ItemShell>
        );
      })}
      <AddButton label="Add job" count={items.length} limit={LIMITS.experience} onPress={() => dispatch({ type: 'addItem', section: 'experience' })} testID="add-experience" />
    </View>
  );
}

export function ProjectsSection({ items }: { items: ResumeProject[] }) {
  const { dispatch, keys } = useEditor();
  return (
    <View style={styles.wrap}>
      {items.length === 0 ? (
        <Text variant="caption" muted>
          College projects, hackathons, side projects. Great if you don’t have much work experience yet.
        </Text>
      ) : null}
      {items.map((p, i) => {
        const update = (patch: Partial<ResumeProject>) => dispatch({ type: 'updateItem', section: 'projects', index: i, patch });
        return (
          <ItemShell
            key={keys.projects[i] ?? i}
            label={p.name || `Project ${i + 1}`}
            index={i}
            count={items.length}
            onMove={(to) => dispatch({ type: 'moveItem', section: 'projects', from: i, to })}
            onRemove={() => dispatch({ type: 'removeItem', section: 'projects', index: i })}
          >
            <Row>
              <Field label="Project name" value={p.name} onChangeText={(name) => update({ name })} maxLength={FIELD_MAX.headline} placeholder="Expense tracker app" />
              <Field label="Your role" value={p.role} onChangeText={(role) => update({ role })} maxLength={FIELD_MAX.headline} placeholder="Team lead (optional)" />
            </Row>
            <Field label="Link" value={p.link} onChangeText={(link) => update({ link })} maxLength={FIELD_MAX.link} autoCapitalize="none" keyboardType="url" placeholder="github.com/you/project (optional)" />
            <DateRange startDate={p.startDate} endDate={p.endDate} currentLabel="Still working on it" onChange={update} />
            <BulletList section="projects" index={i} title={p.name} bullets={p.bullets} />
          </ItemShell>
        );
      })}
      <AddButton label="Add project" count={items.length} limit={LIMITS.projects} onPress={() => dispatch({ type: 'addItem', section: 'projects' })} testID="add-project" />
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
  const current = endDate === null;
  const error = dateRangeError(startDate, endDate);
  return (
    <View style={styles.range}>
      <Row>
        <MonthField label="Start" value={startDate} onChange={(v) => onChange({ startDate: v })} />
        <MonthField label="End" value={endDate ?? ''} disabled={current} disabledText="Present" onChange={(v) => onChange({ endDate: v })} error={error} />
      </Row>
      <ToggleRow label={currentLabel} value={current} onChange={(on) => onChange({ endDate: on ? null : '' })} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  range: { gap: spacing.sm },
});

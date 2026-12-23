import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
import { announce } from '@/components/ui/announce';
import { Button } from '@/components/ui/button';
import { haptic } from '@/components/ui/haptics';
import { IconButton } from '@/components/ui/icon-button';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import type { ResumeRow } from '@contracts/resume';
import { myResumes } from '@/features/resume/api';
import { Sheet } from '@/features/resume/components/sheet';
import { track } from '@/lib/observability';
import { iconSize, minTouch, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { updateApplication } from '../api';
import { atTime, DEFAULT_FOLLOW_UP_HOUR, DEFAULT_INTERVIEW_HOUR, addDays, formatWhen } from '../dates';
import type { ReminderJob } from '../reminder-plan';
import { syncJobReminders, type ReminderPermission } from '../reminders';
import { MAX_INTERVIEWS, NOTES_MAX, type ApplicationPatch, type UserJobDetail } from '../types';
import { useJobNotes } from '../use-job-notes';
import { DateSheet } from './date-sheet';

type Props = { detail: UserJobDetail; onChange: (d: UserJobDetail) => void; onError: (message: string | null) => void };
type SheetKind = 'applied' | 'followup' | 'interview' | 'resume' | null;
type DateKind = 'applied' | 'followup' | 'interview';

export const toReminderJob = (d: UserJobDetail): ReminderJob => ({
  jobId: d.job.id,
  title: d.job.title,
  company: d.job.company_name,
  trackerStatus: d.trackerStatus,
  nextFollowupAt: d.nextFollowupAt,
  interviewDates: d.interviewDates,
});

const AFTER_APPLYING = ['applied', 'assessment', 'interview', 'offer', 'rejected', 'withdrawn'];

/** "Your application": applied date, the résumé sent, follow-up and interview reminders, and notes. */
export function ApplicationCard({ detail, onChange, onError }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation('jobs');
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [busy, setBusy] = useState(false);
  const [permission, setPermission] = useState<ReminderPermission | null>(null);
  const notes = useJobNotes(detail.job.id, detail.notes, onChange);
  const [resumes, setResumes] = useState<ResumeRow[] | null>(null);
  const applied = AFTER_APPLYING.includes(detail.trackerStatus) || !!detail.appliedAt;
  const now = new Date();

  async function save(patch: ApplicationPatch, kind?: DateKind) {
    setSheet(null);
    setBusy(true);
    onError(null);
    try {
      const next = await updateApplication(detail.job.id, patch);
      onChange(next);
      haptic.success();
      const perm = await syncJobReminders(toReminderJob(next), { ask: kind === 'followup' || kind === 'interview' });
      if (kind) {
        if (kind !== 'applied') setPermission(perm);
        track('application_date_set', { kind, reminders: perm === 'granted' ? 'on' : perm === 'unsupported' ? 'unsupported' : 'off' });
      }
      return next;
    } catch {
      haptic.error();
      onError(t('application.saveFailed'));
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function saveNotes() {
    const result = await notes.save();
    if (result === 'saved') {
      onError(null);
      haptic.success();
      announce(t('application.notesSaved'));
    } else if (result === 'failed') {
      haptic.error();
      onError(t('application.notesKept'));
    }
  }

  async function openResumes() {
    setSheet('resume');
    // The shared list (fresh copies from memory; reloaded if old) opens the picker at once.
    setResumes(myResumes.snapshot().data ?? null);
    try {
      setResumes(await myResumes.load());
    } catch {
      setSheet(null);
      onError(t('application.saveFailed'));
    }
  }

  const interviews = detail.interviewDates;
  const latestInterview = interviews.length ? new Date(interviews[interviews.length - 1]) : null;

  return (
    <View style={styles.wrap}>
      {applied ? (
        <Row
          icon="paper-plane-outline"
          label={t('application.applied')}
          value={detail.appliedAt ? formatWhen(detail.appliedAt, {}, now) : null}
          empty={t('application.addApplied')}
          action={t('application.edit')}
          onPress={() => setSheet('applied')}
        />
      ) : null}
      {applied ? (
        <View style={styles.row}>
          <Ionicons name="document-text-outline" size={iconSize.md} color={colors.textMuted} />
          <View style={styles.rowText}>
            <Text variant="caption" muted>
              {t('application.sentWith')}
            </Text>
            {detail.appliedResume ? (
              <Text variant="label" numberOfLines={1}>
                {detail.appliedResume.title}
              </Text>
            ) : null}
            <View style={styles.links}>
              {detail.appliedResume ? (
                <Link label={t('application.viewSent')} onPress={() => router.push({ pathname: '/(app)/jobs/sent', params: { id: detail.job.id } })} />
              ) : null}
              <Link label={detail.appliedResume ? t('application.changeSent') : t('application.chooseSent')} onPress={openResumes} testID="choose-sent" />
            </View>
          </View>
        </View>
      ) : null}

      <Row
        icon="notifications-outline"
        label={t('application.followup')}
        value={detail.nextFollowupAt ? formatWhen(detail.nextFollowupAt, { withTime: true }, now) : null}
        empty={t('application.setFollowup')}
        action={t('application.edit')}
        onPress={() => setSheet('followup')}
        testID="set-followup"
      />

      <View style={styles.block}>
        <Text variant="label">{t('application.interviews')}</Text>
        {interviews.map((iso) => {
          const past = Date.parse(iso) < now.getTime();
          const when = formatWhen(iso, { withTime: true }, now);
          return (
            <View key={iso} style={styles.interview}>
              <Ionicons name="calendar" size={iconSize.sm} color={past ? colors.textMuted : colors.primary} />
              <Text style={styles.flex} color={past ? colors.textMuted : colors.text}>
                {when}
              </Text>
              <IconButton
                icon="trash-outline"
                onPress={() => save({ interviewDates: interviews.filter((d) => d !== iso) }, 'interview')}
                accessibilityLabel={t('application.removeInterview', { when })}
                disabled={busy}
              />
            </View>
          );
        })}
        {interviews.length < MAX_INTERVIEWS ? (
          <Button
            title={t('application.addInterview')}
            variant="secondary"
            onPress={() => setSheet('interview')}
            disabled={busy}
            icon={<Ionicons name="add" size={iconSize.md} color={colors.text} />}
            testID="add-interview"
          />
        ) : (
          <Text variant="caption" muted>
            {t('application.maxInterviews', { max: MAX_INTERVIEWS })}
          </Text>
        )}
      </View>

      {permission === 'denied' ? (
        <View style={[styles.note, { backgroundColor: colors.surfaceAlt }]}>
          <Text variant="caption">{t('application.remindersOff')}</Text>
          <Button title={t('application.openSettings')} variant="ghost" onPress={() => Linking.openSettings().catch(() => {})} />
        </View>
      ) : permission === 'unsupported' ? (
        <Text variant="caption" muted>
          {t('application.remindersWeb')}
        </Text>
      ) : permission === 'granted' ? (
        <Text variant="caption" muted accessibilityLiveRegion="polite">
          {t('application.remindersOn')}
        </Text>
      ) : null}

      <View style={styles.block}>
        <TextField
          label={t('application.notes')}
          value={notes.text}
          onChangeText={notes.edit}
          onBlur={saveNotes}
          placeholder={t('application.notesPlaceholder')}
          multiline
          maxLength={NOTES_MAX}
          hint={t('application.notesCount', { count: notes.text.length, max: NOTES_MAX })}
          style={styles.notes}
          testID="application-notes"
        />
        {notes.unsaved ? <Button title={t('application.notesSave')} variant="secondary" onPress={saveNotes} loading={notes.saving} testID="application-notes-save" /> : null}
      </View>
      {busy ? <ActivityIndicator color={colors.primary} /> : null}

      <DateSheet
        visible={sheet === 'applied'}
        title={t('application.sheetApplied')}
        value={detail.appliedAt ? new Date(detail.appliedAt) : null}
        defaultValue={atTime(now, 12)}
        maxDay={now}
        onSave={(d) => save({ appliedAt: d.toISOString() }, 'applied')}
        onClose={() => setSheet(null)}
      />
      <DateSheet
        visible={sheet === 'followup'}
        title={t('application.sheetFollowup')}
        value={detail.nextFollowupAt ? new Date(detail.nextFollowupAt) : null}
        defaultValue={atTime(addDays(now, 7), DEFAULT_FOLLOW_UP_HOUR)}
        withTime
        presets
        minDay={now}
        onSave={(d) => save({ nextFollowupAt: d.toISOString() }, 'followup')}
        onClear={() => save({ nextFollowupAt: null }, 'followup')}
        onClose={() => setSheet(null)}
      />
      <DateSheet
        visible={sheet === 'interview'}
        title={t('application.sheetInterview')}
        value={null}
        defaultValue={atTime(addDays(latestInterview && latestInterview > now ? latestInterview : now, 1), DEFAULT_INTERVIEW_HOUR)}
        withTime
        minDay={now}
        onSave={(d) => save({ interviewDates: [...interviews, d.toISOString()] }, 'interview')}
        onClose={() => setSheet(null)}
      />
      <Sheet visible={sheet === 'resume'} onClose={() => setSheet(null)} title={t('application.chooseSentTitle')} subtitle={t('application.chooseSentBody')}>
        {resumes === null ? (
          <ActivityIndicator color={colors.primary} />
        ) : resumes.length === 0 ? (
          <Text muted>{t('application.noResumes')}</Text>
        ) : (
          <View accessibilityRole="radiogroup">
            {resumes.map((r) => {
              const current = r.id === detail.appliedResume?.id;
              return (
                <Pressable
                  key={r.id}
                  onPress={() => (current ? setSheet(null) : save({ appliedResumeId: r.id }))}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: current }}
                  style={({ pressed }) => [styles.choice, { backgroundColor: pressed ? colors.surfaceAlt : 'transparent' }]}
                >
                  <Text style={styles.flex} numberOfLines={1}>
                    {r.title}
                  </Text>
                  {current ? <Ionicons name="checkmark" size={iconSize.md} color={colors.primary} /> : null}
                </Pressable>
              );
            })}
          </View>
        )}
      </Sheet>
    </View>
  );
}

/** A text-only action with a full-size touch target. */
function Link({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={spacing.sm} style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }]} testID={testID}>
      <Text variant="label" color={colors.primary}>
        {label}
      </Text>
    </Pressable>
  );
}

function Row({
  icon,
  label,
  value,
  empty,
  action,
  onPress,
  testID,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  value: string | null;
  empty: string;
  action: string;
  onPress: () => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}: ${value}. ${action}` : empty}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
      testID={testID}
    >
      <Ionicons name={icon} size={iconSize.md} color={colors.textMuted} />
      <View style={styles.rowText}>
        <Text variant="caption" muted>
          {label}
        </Text>
        <Text variant="label" color={value ? colors.text : colors.primary}>
          {value ?? empty}
        </Text>
      </View>
      {value ? (
        <Text variant="label" color={colors.primary}>
          {action}
        </Text>
      ) : (
        <Ionicons name="add-circle-outline" size={iconSize.md} color={colors.primary} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: minTouch, flexWrap: 'wrap' },
  rowText: { flex: 1, minWidth: 140, gap: spacing.xs },
  block: { gap: spacing.sm },
  links: { flexDirection: 'row', gap: spacing.xl },
  link: { minHeight: spacing.xxl, justifyContent: 'center' },
  interview: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  note: { padding: spacing.md, borderRadius: radius.md, gap: spacing.xs },
  notes: { minHeight: 96, textAlignVertical: 'top' },
  choice: { minHeight: minTouch, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, borderRadius: radius.md, gap: spacing.sm },
});

import type { JobSummary } from '@contracts/job';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { haptic } from '@/components/ui/haptics';
import { ConfirmSheet } from '@/features/resume/components/confirm-sheet';
import { toFriendlyError } from '@/lib/errors';
import { track } from '@/lib/observability';
import { listedStatus, saveOpenJob } from './open-jobs';

/**
 * Apply on an open job: opens the employer's own page. When the person comes back, asks whether
 * they applied; yes puts the job on their list as Applied (with the résumé sent), to track it.
 */
export function useOpenJobApply(opts: { onError: (message: string) => void; onApplied?: (jobId: string) => void; from?: 'suggested' | 'open' }) {
  const { t } = useTranslation('jobs');
  const [asking, setAsking] = useState<JobSummary | null>(null);
  const [saving, setSaving] = useState(false);

  async function apply(job: JobSummary) {
    if (!job.apply_url) return;
    track('open_job_apply', opts.from ? { from: opts.from } : {});
    try {
      await WebBrowser.openBrowserAsync(job.apply_url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });
    } catch {
      opts.onError(t('errors.openApplyFailed'));
      return;
    }
    const status = listedStatus(job.id);
    if (status === null || status === 'saved') setAsking(job);
  }

  async function markApplied() {
    if (!asking) return;
    setSaving(true);
    try {
      await saveOpenJob(asking.id, { applied: true });
      haptic.success();
      track('open_job_applied', {});
      opts.onApplied?.(asking.id);
      setAsking(null);
    } catch (err) {
      haptic.error();
      setAsking(null);
      opts.onError(toFriendlyError(err).message);
    } finally {
      setSaving(false);
    }
  }

  const sheet = (
    <ConfirmSheet
      visible={asking !== null}
      title={t('detail.askApplied')}
      message={asking ? t('open.askAppliedBody', { title: asking.title }) : ''}
      confirmLabel={t('detail.markApplied')}
      cancelLabel={t('detail.notYet')}
      loading={saving}
      onConfirm={markApplied}
      onCancel={() => setAsking(null)}
    />
  );

  return { apply, sheet };
}

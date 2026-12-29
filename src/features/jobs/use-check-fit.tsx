import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { haptic } from '@/components/ui/haptics';
import { ConfirmSheet } from '@/features/resume/components/confirm-sheet';
import { scoreBand, track } from '@/lib/observability';
import { friendlyJobError, JobError } from './errors';
import { checkOpenJobFit } from './open-jobs';

type Sheet = 'quota' | 'no_profile' | null;

/**
 * "Check your Job Fit" on an open job. Uses one of today's Job Fit checks on the server, puts the
 * job on the person's list and opens it there, with their score and why. No checks left, or
 * nothing to score against yet (no résumé or skills): says so in a sheet, and nothing is used.
 */
export function useCheckFit(opts: { onError: (message: string) => void; from?: 'suggested' | 'open' }) {
  const { t } = useTranslation('jobs');
  const [checking, setChecking] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);

  async function check(jobId: string) {
    if (checking) return;
    setChecking(jobId);
    try {
      const fit = await checkOpenJobFit(jobId);
      if (!fit) {
        track('job_fit_checked', { result: 'no_profile', fit: null, from: opts.from });
        setSheet('no_profile');
        return;
      }
      haptic.success();
      track('job_fit_checked', { result: 'scored', fit: scoreBand(fit.score), from: opts.from });
      router.push({ pathname: '/(app)/jobs/[id]', params: { id: jobId } });
    } catch (err) {
      haptic.error();
      if (err instanceof JobError && err.code === 'quota_exceeded') {
        track('job_fit_checked', { result: 'quota', fit: null, from: opts.from });
        setSheet('quota');
      } else {
        track('job_fit_checked', { result: 'failed', fit: null, from: opts.from });
        opts.onError(friendlyJobError(err instanceof JobError ? err.code : 'internal_error').message);
      }
    } finally {
      setChecking(null);
    }
  }

  const sheets = (
    <>
      <ConfirmSheet
        visible={sheet === 'quota'}
        title={t('errors.quota.title')}
        message={t('errors.quota.message')}
        confirmLabel={t('open.ok')}
        cancelLabel={t('open.notNow')}
        onConfirm={() => setSheet(null)}
        onCancel={() => setSheet(null)}
      />
      <ConfirmSheet
        visible={sheet === 'no_profile'}
        title={t('open.noProfileTitle')}
        message={t('open.noProfileBody')}
        confirmLabel={t('open.noProfileAction')}
        cancelLabel={t('open.notNow')}
        onConfirm={() => {
          setSheet(null);
          router.push('/(app)/resume/new');
        }}
        onCancel={() => setSheet(null)}
      />
    </>
  );

  return { check, checking, sheets };
}

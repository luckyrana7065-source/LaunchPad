import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { i18n } from '@/i18n';
import { runQuery } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import { POLICY_VERSION } from './version';

/** Records that the person agreed to the current privacy notice and terms, and is 18 or older. */
export async function acceptPolicies(): Promise<void> {
  await runQuery(() => supabase.rpc('accept_policies', { p_version: POLICY_VERSION, p_adult: true }));
}

/** Everything stored about the signed-in person, as pretty-printed JSON. */
export async function fetchMyData(): Promise<string> {
  return JSON.stringify(await runQuery(() => supabase.rpc('export_my_data')), null, 2);
}

export function exportFileName(now = new Date()): string {
  return `${i18n.t('legal:export.fileName')}-${now.toISOString().slice(0, 10)}.json`;
}

/** Saves the export as a .json file: the share sheet on phones, a download on web. */
export async function downloadMyData(): Promise<void> {
  const json = await fetchMyData();
  const name = exportFileName();
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(json);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: i18n.t('legal:export.button') });
}

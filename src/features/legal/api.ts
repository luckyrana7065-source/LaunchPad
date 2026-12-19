import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { i18n } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { POLICY_VERSION } from './version';

/** Records that the person agreed to the current privacy notice and terms, and is 18 or older. */
export async function acceptPolicies(): Promise<void> {
  const { error } = await supabase.rpc('accept_policies', { p_version: POLICY_VERSION, p_adult: true });
  if (error) throw error;
}

/** Everything stored about the signed-in person, as pretty-printed JSON. */
export async function fetchMyData(): Promise<string> {
  const { data, error } = await supabase.rpc('export_my_data');
  if (error) throw error;
  return JSON.stringify(data, null, 2);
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

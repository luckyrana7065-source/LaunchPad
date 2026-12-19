import type { ResumeContent, ResumeTemplate } from '@contracts/resume.ts';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { i18n } from '@/i18n';
import { renderResumeHtml, resumeFileName } from './html';

/** A4 at 72 PPI, the unit expo-print uses for page size. */
const A4 = { width: 595, height: 842 };

export type ExportResult = 'shared' | 'printed' | 'saved';

/**
 * Renders the résumé to a PDF and opens the share sheet. On web, opens the
 * browser's print dialog, where "Save as PDF" is the default destination.
 */
export async function exportResumePdf(content: ResumeContent, template: ResumeTemplate): Promise<ExportResult> {
  const html = renderResumeHtml(content, template);
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return 'printed';
  }

  const { uri } = await Print.printToFileAsync({ html, ...A4 });
  const fileUri = renameBestEffort(uri, resumeFileName(content.contact.fullName));

  if (!(await Sharing.isAvailableAsync())) {
    await Print.printAsync({ uri: fileUri });
    return 'saved';
  }
  await Sharing.shareAsync(fileUri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: i18n.t('resume:export.shareTitle') });
  return 'shared';
}

/** expo-print names files with a random id; copy to "<Name>_Resume.pdf" so recruiters see a proper name. */
function renameBestEffort(uri: string, fileName: string): string {
  try {
    const target = new File(Paths.cache, fileName);
    if (target.exists) target.delete();
    new File(uri).moveSync(target);
    return target.uri;
  } catch {
    return uri;
  }
}

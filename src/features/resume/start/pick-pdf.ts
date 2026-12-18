import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { checkPdfBase64, checkPickedPdf, PDF_ERRORS, PdfPickError } from './pdf-file';

export type PickedPdf = { name: string; base64: string };

async function readBase64(asset: DocumentPicker.DocumentPickerAsset): Promise<string> {
  if (Platform.OS === 'web') {
    // On web the picker returns the file as a data: URI by default.
    if (asset.uri.startsWith('data:')) return asset.uri;
    if (asset.file) {
      const buf = new Uint8Array(await asset.file.arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return btoa(bin);
    }
    throw new PdfPickError(PDF_ERRORS.unreadable);
  }
  return new File(asset.uri).base64();
}

/**
 * Lets the user choose a PDF and returns it as base64. Returns null if they
 * cancel. Throws PdfPickError (friendly message) for too-big or non-PDF files.
 */
export async function pickResumePdf(): Promise<PickedPdf | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.[0]) return null;
  const asset = res.assets[0];
  checkPickedPdf({ name: asset.name, mimeType: asset.mimeType, size: asset.size });
  let raw: string;
  try {
    raw = await readBase64(asset);
  } catch (err) {
    if (err instanceof PdfPickError) throw err;
    throw new PdfPickError(PDF_ERRORS.unreadable);
  }
  return { name: asset.name, base64: checkPdfBase64(raw) };
}

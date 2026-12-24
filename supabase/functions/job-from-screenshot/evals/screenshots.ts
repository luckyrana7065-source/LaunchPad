// The files behind the screenshot cases: the images a case sends, and the same posting as text.
import type { ImageMediaType, UploadedImage } from '../images.ts';
import type { ScreenshotCase } from './cases.ts';

const MEDIA: Record<string, ImageMediaType> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

const screenshotUrl = (file: string): URL => new URL(`./screenshots/${file}`, import.meta.url);

export async function loadImage(file: string): Promise<UploadedImage> {
  const mediaType = MEDIA[file.split('.').pop()!.toLowerCase()];
  if (!mediaType) throw new Error(`unknown image type: ${file}`);
  const bytes = await Deno.readFile(screenshotUrl(file));
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { mediaType, base64: btoa(bin) };
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', middot: '·', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', bull: '•' };

/** The case's posting as someone would copy it: the text of the page its screenshots were made from. */
export async function postingText(c: ScreenshotCase): Promise<string> {
  const page = c.images[0].replace(/(-1)?\.\w+$/, '');
  const html = await Deno.readTextFile(screenshotUrl(`src/${page}.html`));
  return html
    .replace(/<head>.*?<\/head>|<style.*?<\/style>/gs, '')
    .replace(/<li[^>]*>/g, '\n- ')
    .replace(/<\/?(div|p|h\d|ul|ol|br|tr)\b[^>]*>/g, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&(\w+);/g, (m, name: string) => ENTITIES[name] ?? m)
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

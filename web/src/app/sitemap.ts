import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const pages: [string, number][] = [
    ['/', 1],
    ['/jobs/', 0.9],
    ['/employers/', 0.8],
    ['/privacy/', 0.3],
    ['/terms/', 0.3],
  ];
  return pages.map(([path, priority]) => ({ url: `${SITE.url}${path}`, changeFrequency: path === '/jobs/' ? 'daily' : 'weekly', priority }));
}

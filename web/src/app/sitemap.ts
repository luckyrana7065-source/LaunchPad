import type { MetadataRoute } from 'next';
import { jobPath } from '@/lib/jobs';
import { liveJobs } from '@/lib/server-jobs';
import { SITE } from '@/lib/site';

// Rebuilt with the job list (every 5 minutes at most): every live job is listed, so search engines find new jobs quickly.
export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: [string, number][] = [
    ['/', 1],
    ['/jobs/', 0.9],
    ['/employers/', 0.8],
    ['/privacy/', 0.3],
    ['/terms/', 0.3],
    ['/delete-account/', 0.3],
    ['/pro/', 0.6],
    ['/refunds/', 0.3],
  ];
  const jobs = await liveJobs().catch(() => []);
  return [
    ...pages.map(([path, priority]) => ({ url: `${SITE.url}${path}`, changeFrequency: path === '/jobs/' ? ('hourly' as const) : ('weekly' as const), priority })),
    ...jobs.map((j) => ({ url: `${SITE.url}${jobPath(j.id)}`, lastModified: j.created_at, changeFrequency: 'daily' as const, priority: 0.7 })),
  ];
}

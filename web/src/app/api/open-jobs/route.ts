import { FEED_HEADERS, FEED_VERSION, feedEtag } from '@/lib/feed';
import { feedJobs } from '@/lib/server-jobs';

// The app's Open jobs feed: the newest live jobs with their descriptions, made at most every
// 5 minutes and served from the CDN, so 100,000 phones opening Jobs cost the database nothing.
// The app first reads ./version/ (a few bytes) and downloads this only when the jobs changed.
export const revalidate = 300;

export async function GET(): Promise<Response> {
  const jobs = await feedJobs();
  return new Response(JSON.stringify({ version: FEED_VERSION, etag: feedEtag(jobs), generated_at: new Date().toISOString(), jobs }), { headers: FEED_HEADERS });
}

import { FEED_HEADERS, feedBody } from '@/lib/feed';
import { feedJobs, liveJobCount } from '@/lib/server-jobs';

// The app's Open jobs feed: the newest live jobs with their descriptions, and how many are live in
// all, made at most every 5 minutes and served from the CDN, so 100,000 phones opening Jobs cost
// the database nothing. The app first reads ./version/ (a few bytes) and downloads this only when
// the jobs or the count changed.
export const revalidate = 300;

export async function GET(): Promise<Response> {
  const [jobs, total] = await Promise.all([feedJobs(), liveJobCount()]);
  return new Response(JSON.stringify(feedBody(jobs, total)), { headers: FEED_HEADERS });
}

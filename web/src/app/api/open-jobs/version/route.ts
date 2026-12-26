import { FEED_HEADERS, FEED_VERSION, feedEtag } from '@/lib/feed';
import { feedJobs } from '@/lib/server-jobs';

// The feed's fingerprint alone: what the app checks on each refresh before downloading the feed.
export const revalidate = 300;

export async function GET(): Promise<Response> {
  return new Response(JSON.stringify({ version: FEED_VERSION, etag: feedEtag(await feedJobs()) }), { headers: FEED_HEADERS });
}

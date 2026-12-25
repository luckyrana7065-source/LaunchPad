import path from 'node:path';
import type { NextConfig } from 'next';

// Built for very many visitors at once (docs/website-scale.md):
// - Every public page is pre-rendered and served from Vercel's CDN. Pages that show jobs
//   (home, /jobs/, each job, the sitemap) are rebuilt in the background at most every
//   5 minutes, so the database sees a few queries per page every 5 minutes, whatever the traffic.
// - The employer portal is a static page; its data comes from Supabase in the browser, guarded by
//   the same access rules and functions as the app.
const config: NextConfig = {
  trailingSlash: true,
  poweredByHeader: false,
  compress: true,
  reactStrictMode: true,
  images: { formats: ['image/avif', 'image/webp'] },
  // The privacy notice and terms are the app's own text (src/features/legal), read from the repo root.
  turbopack: { root: path.join(__dirname, '..') },
  outputFileTracingRoot: path.join(__dirname, '..'),
  async headers() {
    return [
      {
        // Brand files never change under the same name: cache them for a year at the CDN and in browsers.
        source: '/:file(favicon.ico|favicon.svg|favicon-16.png|favicon-32.png|apple-touch-icon.png|icon-192.png|icon-512.png|icon-maskable-512.png|logo.svg|logo-on-dark.svg|og.png)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
    ];
  },
};

export default config;

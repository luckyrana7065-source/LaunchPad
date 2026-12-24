import path from 'node:path';
import type { NextConfig } from 'next';

// A static site: every page is plain HTML, CSS and JS, so it can be served from any static host
// (Vercel, Netlify, Cloudflare Pages, S3). Data comes from Supabase in the browser, guarded by its
// access rules, functions and Edge Functions, exactly as for the app.
const config: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
  // The privacy notice and terms are the app's own text (src/features/legal), read from the repo root.
  turbopack: { root: path.join(__dirname, '..') },
  outputFileTracingRoot: path.join(__dirname, '..'),
};

export default config;

import './globals.css';
import { Inter, Outfit } from 'next/font/google';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { jsonLdScript } from '@/lib/jobs';
import { SITE } from '@/lib/site';

// Fonts are downloaded at build time and served from naukriswitch.com itself: no request to Google,
// only the Latin letters, preloaded, with a size-matched fallback so text doesn't jump when they arrive.
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });
const outfit = Outfit({ subsets: ['latin'], display: 'swap', variable: '--font-outfit' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name}: ${SITE.tagline} | Job Fit, ATS résumé, mock interviews`, template: `%s | ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  keywords: ['job fit score', 'ATS resume builder', 'resume score India', 'mock interview app', 'job application tracker', 'jobs for freshers', 'career switch', 'naukri'],
  alternates: { canonical: '/' },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-touch-icon.png',
  },
  manifest: '/site.webmanifest',
  openGraph: {
    type: 'website',
    siteName: SITE.name,
    locale: 'en_IN',
    url: SITE.url,
    title: `${SITE.name}: ${SITE.tagline}`,
    description: SITE.description,
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'NaukriSwitch: know your fit before you apply' }],
  },
  twitter: { card: 'summary_large_image', title: `${SITE.name}: ${SITE.tagline}`, description: SITE.description, images: ['/og.png'] },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: '#4338CA', width: 'device-width', initialScale: 1 };

const ORGANIZATION = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': `${SITE.url}/#org`, name: SITE.name, url: SITE.url, logo: `${SITE.url}/icon-512.png`, email: SITE.email },
    { '@type': 'WebSite', '@id': `${SITE.url}/#site`, name: SITE.name, url: SITE.url, publisher: { '@id': `${SITE.url}/#org` }, inLanguage: 'en-IN' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" className={`${inter.variable} ${outfit.variable}`}>
      <body className="min-h-dvh">
        {children}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(ORGANIZATION) }} />
      </body>
    </html>
  );
}

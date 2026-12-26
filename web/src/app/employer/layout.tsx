import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { PortalHeader } from '@/components/portal/portal-header';
import { SITE } from '@/lib/site';

export const metadata: Metadata = {
  title: { default: 'Employer portal', template: '%s | NaukriSwitch for employers' },
  description: 'Post your jobs on NaukriSwitch: sign in with your work email, paste job links and publish.',
  robots: { index: false, follow: false },
  alternates: { canonical: '/employer/' },
};

export default function EmployerLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <PortalHeader />
      <main id="main" className="container-x flex-1 py-10 sm:py-14">
        {children}
      </main>
      <footer className="border-t border-line py-6 text-center text-sm text-muted">
        Need help? <a href={`mailto:${SITE.email}`} className="font-semibold text-brand-700 hover:underline">{SITE.email}</a>
      </footer>
    </div>
  );
}

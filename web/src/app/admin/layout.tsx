import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AdminHeader } from '@/components/admin/admin-header';

export const metadata: Metadata = {
  title: { default: 'Admin', template: '%s | NaukriSwitch admin' },
  description: 'For the NaukriSwitch team.',
  robots: { index: false, follow: false },
  alternates: { canonical: '/admin/' },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <AdminHeader />
      <main id="main" className="container-x flex-1 py-8 sm:py-10">
        {children}
      </main>
    </div>
  );
}

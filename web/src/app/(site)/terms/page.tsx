import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal-page';
import { EMPLOYER_TERMS, termsDoc } from '@/lib/legal';

export const metadata: Metadata = { title: 'Terms of use', description: 'The terms for using NaukriSwitch, for job seekers and for employers who post jobs.', alternates: { canonical: '/terms/' } };

export default function TermsPage() {
  return <LegalPage doc={termsDoc()} extra={[EMPLOYER_TERMS]} other={{ href: '/privacy/', label: 'Privacy notice' }} />;
}

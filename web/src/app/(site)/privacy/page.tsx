import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal-page';
import { privacyDoc } from '@/lib/legal';

export const metadata: Metadata = { title: 'Privacy notice', description: 'How NaukriSwitch collects, uses and protects your personal data under India’s DPDP Act, 2023.', alternates: { canonical: '/privacy/' } };

export default function PrivacyPage() {
  return <LegalPage doc={privacyDoc()} other={{ href: '/terms/', label: 'Terms of use' }} />;
}

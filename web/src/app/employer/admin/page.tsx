import type { Metadata } from 'next';
import { AdminReview } from '@/components/portal/admin';

export const metadata: Metadata = { title: 'Review jobs' };

export default function AdminPage() {
  return <AdminReview />;
}

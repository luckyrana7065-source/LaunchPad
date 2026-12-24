import type { Metadata } from 'next';
import { JobView } from '@/components/job-view';

export const metadata: Metadata = {
  title: 'Job details',
  description: 'A job from a verified company on NaukriSwitch: see what it asks for, then apply on the company’s own site.',
};

export default function JobViewPage() {
  return (
    <div className="container-x py-12">
      <JobView />
    </div>
  );
}

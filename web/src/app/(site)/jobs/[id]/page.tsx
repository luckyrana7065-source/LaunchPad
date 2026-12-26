import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { JobDetail } from '@/components/job-detail';
import { formatSalary } from '@/lib/format';
import { jobPath } from '@/lib/jobs';
import { liveJob } from '@/lib/server-jobs';

// Each job's page is made the first time someone opens it, then served from the CDN and
// refreshed in the background at most every 5 minutes (a closed job turns into "not found").
export const revalidate = 300;
export const dynamicParams = true;
export const generateStaticParams = async (): Promise<{ id: string }[]> => [];

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const job = await liveJob((await params).id);
  if (!job) return { title: 'Job not found', robots: { index: false } };
  const company = job.company_name ?? job.company_domain ?? '';
  const facts = [job.location, formatSalary(job)].filter(Boolean).join(' · ');
  const title = `${job.title}${company ? ` at ${company}` : ''}${job.location ? `, ${job.location}` : ''}`;
  const description = `${job.title}${company ? ` at ${company}` : ''}${facts ? ` (${facts})` : ''}. ${job.found_by_naukriswitch ? 'Found by NaukriSwitch' : 'A verified company on NaukriSwitch'}: see what it asks for, check your Job Fit, and apply on the company’s own site.`;
  return { title, description, alternates: { canonical: jobPath(job.id) }, openGraph: { title, description, url: jobPath(job.id) } };
}

export default async function JobPage({ params }: Props) {
  const job = await liveJob((await params).id);
  if (!job) notFound();
  return (
    <div className="container-x py-12">
      <JobDetail job={job} now={new Date()} />
    </div>
  );
}

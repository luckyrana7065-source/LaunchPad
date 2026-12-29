// Test fixtures: answers from each job board, in the shape their public APIs return (trimmed to the
// fields read). Never imported by index.ts. Dates are around NOW in the tests (2027-01-10).
const POST = 'You will build dashboards in SQL and Power BI for our payments team, work with product managers and engineers, and present what you find every week. ';
export const LONG_POST = POST.repeat(3);

/** boards-api.greenhouse.io/v1/boards/stripe/jobs?content=true: the list with each post. */
export const GREENHOUSE = {
  jobs: [
    {
      id: 7001,
      title: 'Data Analyst',
      absolute_url: 'https://stripe.com/jobs/listing/data-analyst/7001',
      location: { name: 'Bengaluru, India' },
      updated_at: '2027-01-09T10:00:00-05:00',
      first_published: '2027-01-08T09:00:00-05:00',
      // Greenhouse escapes the HTML once more.
      content: `&lt;h2&gt;About the role&lt;/h2&gt;&lt;p&gt;${LONG_POST}&lt;/p&gt;&lt;ul&gt;&lt;li&gt;SQL&lt;/li&gt;&lt;li&gt;Power BI&lt;/li&gt;&lt;/ul&gt;`,
      offices: [{ id: 1, name: 'Bengaluru', location: 'Bengaluru, Karnataka, India' }],
    },
    {
      id: 7002,
      title: 'Account Executive',
      absolute_url: 'https://stripe.com/jobs/listing/account-executive/7002',
      location: { name: 'New York, NY' },
      updated_at: '2027-01-09T12:00:00-05:00',
      content: `&lt;p&gt;${LONG_POST}&lt;/p&gt;`,
      offices: [{ id: 2, name: 'New York', location: 'New York, NY, United States' }],
    },
    {
      id: 7003,
      title: 'Backend Engineer',
      absolute_url: 'https://stripe.com/jobs/listing/backend-engineer/7003',
      location: { name: 'Bengaluru, India' },
      updated_at: '2026-11-20T10:00:00Z',
      first_published: '2026-11-02T10:00:00Z',
      content: `&lt;p&gt;${LONG_POST}&lt;/p&gt;`,
    },
    {
      id: 7004,
      title: 'Designer',
      absolute_url: 'https://stripe.com/jobs/listing/designer/7004',
      location: { name: 'Remote - India' },
      updated_at: '2027-01-07T10:00:00Z',
      content: '&lt;p&gt;Apply now.&lt;/p&gt;',
    },
  ],
  meta: { total: 4 },
};

/** api.lever.co/v0/postings/cred?mode=json */
export const LEVER = [
  {
    id: 'a1b2c3d4-0001',
    text: 'Product Analyst',
    hostedUrl: 'https://jobs.lever.co/cred/a1b2c3d4-0001',
    applyUrl: 'https://jobs.lever.co/cred/a1b2c3d4-0001/apply',
    createdAt: Date.parse('2027-01-09T08:00:00Z'),
    categories: { location: 'Bangalore', commitment: 'Full-time', team: 'Product' },
    country: 'IN',
    workplaceType: 'onsite',
    descriptionPlain: LONG_POST,
    lists: [{ text: 'What you will do', content: '<li>Own the growth dashboards</li><li>Run experiments</li>' }],
    additionalPlain: 'We value ownership.',
  },
  {
    id: 'a1b2c3d4-0002',
    text: 'Staff Engineer',
    hostedUrl: 'https://jobs.lever.co/cred/a1b2c3d4-0002',
    createdAt: Date.parse('2027-01-05T08:00:00Z'),
    categories: { location: 'Remote', allLocations: ['Remote', 'Singapore'] },
    country: 'SG',
    workplaceType: 'remote',
    descriptionPlain: LONG_POST,
  },
  // No link to the job: left out.
  { id: 'a1b2c3d4-0003', text: 'Broken', createdAt: Date.parse('2027-01-05T08:00:00Z'), categories: { location: 'Pune' }, descriptionPlain: LONG_POST },
];

/** api.ashbyhq.com/posting-api/job-board/notion?includeCompensation=true */
export const ASHBY = {
  apiVersion: '1',
  jobs: [
    {
      id: '5f0c-ashby-1',
      title: 'Customer Success Manager',
      location: 'Hyderabad',
      secondaryLocations: [{ location: 'Pune', address: { postalAddress: { addressLocality: 'Pune', addressCountry: 'India' } } }],
      isListed: true,
      isRemote: false,
      publishedAt: '2027-01-08T05:30:00.000+00:00',
      jobUrl: 'https://jobs.ashbyhq.com/notion/5f0c-ashby-1',
      applyUrl: 'https://jobs.ashbyhq.com/notion/5f0c-ashby-1/application',
      descriptionPlain: LONG_POST,
      address: { postalAddress: { addressLocality: 'Hyderabad', addressRegion: 'Telangana', addressCountry: 'India' } },
      compensation: { compensationTierSummary: '₹18L – ₹24L' },
    },
    {
      id: '5f0c-ashby-2',
      title: 'Hidden role',
      location: 'Hyderabad',
      isListed: false,
      publishedAt: '2027-01-08T05:30:00.000+00:00',
      jobUrl: 'https://jobs.ashbyhq.com/notion/5f0c-ashby-2',
      descriptionPlain: LONG_POST,
    },
    {
      id: '5f0c-ashby-3',
      title: 'Solutions Engineer',
      location: 'London',
      isListed: true,
      isRemote: true,
      publishedAt: '2027-01-06T05:30:00.000+00:00',
      jobUrl: 'https://jobs.ashbyhq.com/notion/5f0c-ashby-3',
      descriptionHtml: `<p>${LONG_POST}</p>`,
      address: { postalAddress: { addressLocality: 'London', addressCountry: 'United Kingdom' } },
    },
  ],
};

/** boards-api.greenhouse.io/v1/boards/stripe/jobs: the list as it is read, without the posts. */
export const GREENHOUSE_LIST = { jobs: GREENHOUSE.jobs.map(({ content: _content, ...job }) => job) };

/** boards-api.greenhouse.io/v1/boards/stripe/jobs/<id>: one job with its post. */
export const greenhouseJob = (id: number) => GREENHOUSE.jobs.find((j) => j.id === id)!;

/** api.smartrecruiters.com/v1/companies/Visa/postings?country=in&limit=100&offset=<n> */
export const smartRecruitersPage = (ids: string[], totalFound: number, country = 'in') => ({
  offset: 0,
  limit: 100,
  totalFound,
  content: ids.map((id, i) => ({
    id,
    name: `Software Engineer ${id}`,
    releasedDate: new Date(Date.parse('2027-01-09T00:00:00Z') - i * 3_600_000).toISOString(),
    company: { identifier: 'Visa', name: 'Visa' },
    location: { city: 'Bangalore', region: 'KA', country, remote: false },
    ref: `https://api.smartrecruiters.com/v1/companies/Visa/postings/${id}`,
  })),
});

/** api.smartrecruiters.com/v1/companies/Visa/postings/<id> */
export const smartRecruitersJob = (id: string) => ({
  id,
  name: `Software Engineer ${id}`,
  postingUrl: `https://jobs.smartrecruiters.com/Visa/${id}-software-engineer`,
  jobAd: {
    sections: {
      companyDescription: { title: 'Company Description', text: '<p>Visa is a world leader in payments.</p>' },
      jobDescription: { title: 'Job Description', text: `<p>${LONG_POST}</p>` },
      qualifications: { title: 'Qualifications', text: '<ul><li>3+ years of Java</li><li>SQL</li></ul>' },
      additionalInformation: { title: 'Additional Information', text: '<p>Hybrid, 3 days in office.</p>' },
    },
  },
});

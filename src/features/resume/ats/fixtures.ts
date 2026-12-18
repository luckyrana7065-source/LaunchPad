// Test and demo résumés for the ATS engine. Fictional people; any resemblance is
// coincidental. Thresholds are asserted in score.test.ts.
import { EMPTY_RESUME, type ResumeContent } from '@contracts/resume.ts';

/** (a) Strong fresher: B.Tech final year, one internship, two projects, every bullet quantified. Must score ≥ 85. */
export const STRONG_FRESHER: ResumeContent = {
  contact: {
    fullName: 'Ananya Iyer',
    email: 'ananya.iyer@gmail.com',
    phone: '+91 98450 12345',
    location: 'Bengaluru, Karnataka',
    links: [
      { label: 'LinkedIn', url: 'linkedin.com/in/ananya-iyer' },
      { label: 'GitHub', url: 'github.com/ananyaiyer' },
    ],
  },
  headline: 'Frontend Developer',
  summary:
    'Final-year B.Tech Computer Science student who builds fast, accessible web apps with React and TypeScript. Interned at a Bengaluru fintech startup and cut page load time by 38% for 20,000 monthly users. Looking for a frontend developer role where I can ship features end to end.',
  experience: [
    {
      title: 'Software Engineering Intern',
      company: 'PaySetu Technologies',
      location: 'Bengaluru',
      startDate: '2025-05',
      endDate: '2025-07',
      bullets: [
        'Rebuilt the merchant dashboard in React and TypeScript, cutting page load time by 38% for 20,000 monthly users.',
        'Wrote 45 Jest unit tests for payment forms, raising coverage from 52% to 81% and catching 6 bugs before release.',
        'Built a reusable date-picker component adopted by 3 product teams, saving roughly 10 developer hours per sprint.',
      ],
    },
  ],
  projects: [
    {
      name: 'CampusKart – student marketplace',
      role: 'Lead developer',
      link: 'github.com/ananyaiyer/campuskart',
      startDate: '2025-01',
      endDate: '2025-04',
      bullets: [
        'Designed and launched a React and Node.js marketplace used by 1,200 students across 4 hostels in its first month.',
        'Implemented Firebase authentication and image uploads, keeping average API response time under 200 ms.',
        'Led a team of 3 using GitHub pull requests and weekly sprints, delivering 14 features in 12 weeks.',
      ],
    },
    {
      name: 'Air Quality Tracker',
      role: '',
      link: 'github.com/ananyaiyer/aqi-tracker',
      startDate: '2024-08',
      endDate: '2024-11',
      bullets: [
        'Developed a responsive web app with Chart.js that visualises live AQI data for 25 Indian cities.',
        'Optimized API calls with caching, reducing daily requests from 9,000 to 1,500 and staying within the free tier.',
      ],
    },
  ],
  education: [
    {
      institution: 'RV College of Engineering, Bengaluru',
      degree: 'B.Tech',
      field: 'Computer Science and Engineering',
      startDate: '2022-08',
      endDate: '2026-06',
      score: 'CGPA 8.6/10',
    },
    {
      institution: 'Kendriya Vidyalaya, Malleswaram',
      degree: 'Class XII (CBSE)',
      field: 'Science',
      startDate: '',
      endDate: '2022-05',
      score: '93%',
    },
  ],
  skills: [
    { label: 'Languages', items: ['JavaScript', 'TypeScript', 'Python', 'SQL', 'HTML', 'CSS'] },
    { label: 'Frameworks & tools', items: ['React', 'Node.js', 'Express.js', 'Jest', 'Git', 'Firebase', 'Figma'] },
    { label: 'Soft skills', items: ['Communication', 'Teamwork'] },
  ],
  certifications: [{ name: 'Meta Front-End Developer Certificate', issuer: 'Coursera', date: '2025-02' }],
  achievements: ['Finalist, Smart India Hackathon 2024 (top 5 of 120 teams in the software edition).'],
  languages: ['English', 'Hindi', 'Tamil', 'Kannada'],
};

/** (b) Strong data analyst with about 4 years of experience. Must score ≥ 85 against DATA_ANALYST_KEYWORDS. */
export const STRONG_ANALYST: ResumeContent = {
  contact: {
    fullName: 'Rohan Mehta',
    email: 'rohan.mehta@outlook.com',
    phone: '98201 55678',
    location: 'Mumbai, Maharashtra',
    links: [{ label: 'LinkedIn', url: 'https://www.linkedin.com/in/rohanmehta-analytics' }],
  },
  headline: 'Senior Data Analyst',
  summary:
    'Data analyst with 4 years of experience turning sales and customer data into decisions for retail and fintech teams. Skilled in SQL, Python and Power BI, with a track record of dashboards that leadership uses every week. Recently cut monthly reporting time by 70% through automation.',
  experience: [
    {
      title: 'Senior Data Analyst',
      company: 'Kirana Cart Retail Pvt Ltd',
      location: 'Mumbai',
      startDate: '2024-04',
      endDate: null,
      bullets: [
        'Built 12 Power BI dashboards tracking sales, margin and inventory for 340 stores, used by the CXO team every Monday.',
        'Automated monthly MIS reporting with Python and SQL, cutting preparation time from 5 days to 1.5 days.',
        'Designed an A/B test on checkout offers that lifted repeat purchases by 9% across 80,000 customers.',
        'Mentored 3 junior analysts on SQL query optimization, reducing average query cost on BigQuery by 35%.',
        'Partnered with the supply chain team to forecast weekly demand for 1,800 SKUs, reducing stock-outs by 22% in two quarters.',
      ],
    },
    {
      title: 'Data Analyst',
      company: 'Finvue Payments',
      location: 'Pune',
      startDate: '2023-01',
      endDate: '2024-03',
      bullets: [
        'Analysed 2 million monthly UPI transactions in SQL to find failure patterns, helping the product team lower failures by 18%.',
        'Created an Excel and Power Query model for customer churn that flagged 4,500 at-risk accounts each quarter.',
        'Presented weekly KPI reviews to 4 business heads, turning insights into 6 approved product changes in a year.',
        'Cleaned and documented 40+ messy source tables, cutting the time new analysts needed to answer ad-hoc questions by half.',
      ],
    },
  ],
  projects: [
    {
      name: 'Customer segmentation with Python',
      role: '',
      link: 'github.com/rohanmehta/segmentation',
      startDate: '2023-09',
      endDate: '2023-11',
      bullets: [
        'Clustered 50,000 customers with k-means in Python (Pandas, scikit-learn) into 5 segments for targeted campaigns.',
        'Visualised segment behaviour in Tableau, which marketing used to plan a campaign with 2.3x higher click-through.',
      ],
    },
  ],
  education: [
    {
      institution: 'Narsee Monjee College of Commerce and Economics, Mumbai',
      degree: 'B.Com',
      field: 'Accounting and Finance',
      startDate: '2018-06',
      endDate: '2021-05',
      score: '78%',
    },
  ],
  skills: [
    { label: 'Analytics', items: ['SQL', 'Python', 'Pandas', 'Statistics', 'A/B Testing', 'Data Cleaning'] },
    { label: 'BI & tools', items: ['Power BI', 'Tableau', 'Advanced Excel', 'Power Query', 'BigQuery', 'Looker Studio'] },
    { label: 'Business', items: ['Stakeholder Management', 'KPI Tracking', 'Data Storytelling'] },
  ],
  certifications: [
    { name: 'Microsoft Certified: Power BI Data Analyst Associate', issuer: 'Microsoft', date: '2023-01' },
    { name: 'Google Data Analytics Professional Certificate', issuer: 'Coursera', date: '2021-10' },
  ],
  achievements: [
    'Won the Kirana Cart “Insight of the Year” award (2024) for the churn early-warning dashboard that saved an estimated ₹1.2 crore in revenue.',
    'Speaker at PyData Mumbai 2025 on building self-serve retail dashboards for 300+ store managers.',
  ],
  languages: ['English', 'Hindi', 'Gujarati'],
};

/** A data analyst job description with typical Indian phrasing. */
export const DATA_ANALYST_JD = `About the role: We are hiring a Data Analyst for our Mumbai office (hybrid).
You will build dashboards in Power BI and Tableau, write SQL queries on BigQuery, and use Python (Pandas) for data cleaning and analysis.
Strong MS Excel skills (pivot tables, VLOOKUP, Power Query) are a must. Experience with A/B testing, statistics and KPI tracking is preferred.
You will work with business stakeholders on customer churn and MIS reporting. Familiarity with Looker Studio is a plus.
Requirements: 2-5 years of experience. B.Com / B.Tech / any graduate.`;

/** Keywords a recruiter would search for in DATA_ANALYST_JD (job skills + JD terms). */
export const DATA_ANALYST_KEYWORDS = [
  'SQL',
  'Python',
  'Power BI',
  'Tableau',
  'Excel',
  'Pandas',
  'BigQuery',
  'Power Query',
  'Statistics',
  'A/B Testing',
  'KPI Tracking',
  'Data Cleaning',
  'MIS Reporting',
  'Looker Studio',
  'Customer churn',
];

/** Keywords for an unrelated job, to prove coverage moves the score. */
export const ANDROID_KEYWORDS = ['Kotlin', 'Android Development', 'Jetpack Compose', 'Firebase', 'REST APIs', 'Retrofit', 'MVVM', 'Room'];

/** (c) Weak résumé: no summary, vague duty bullets, no numbers, missing contact details. Must score < 60. */
export const WEAK_RESUME: ResumeContent = {
  contact: { fullName: 'Rahul', email: 'rahul.gmail.com', phone: '', location: '', links: [] },
  headline: '',
  summary: '',
  experience: [
    {
      title: 'Intern',
      company: 'ABC Company',
      location: '',
      startDate: '2024',
      endDate: '',
      bullets: ['Responsible for data entry work', 'Worked on Excel sheets', 'I helped with various tasks etc'],
    },
  ],
  projects: [
    {
      name: 'College project',
      role: '',
      link: '',
      startDate: '',
      endDate: null,
      bullets: ['Made a website'],
    },
  ],
  education: [{ institution: '', degree: 'B.Com', field: '', startDate: '', endDate: null, score: '' }],
  skills: [{ label: '', items: ['MS Office', 'Hardworking', 'Team player'] }],
  certifications: [],
  achievements: [],
  languages: [],
};

/** (d) The empty résumé. Must score < 15. */
export const EMPTY: ResumeContent = EMPTY_RESUME;

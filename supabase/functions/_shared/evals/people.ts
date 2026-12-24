// Made-up people for the AI tests: what young job seekers in India really bring, in and outside IT.
// Nobody here exists. Every address is @example.com, and most companies are invented too.
import type { ResumeContent } from '../contracts/resume.ts';

type Work = [title: string, company: string, city: string, start: string, end: string | null, ...bullets: string[]];
type Project = [name: string, role: string, start: string, end: string | null, ...bullets: string[]];
type Study = [degree: string, field: string, institution: string, start: string, end: string | null, score: string];
export type Brief = {
  name: string;
  city: string;
  headline?: string;
  summary?: string;
  work?: Work[];
  projects?: Project[];
  study?: Study[];
  /** Group label → skills, comma-separated. */
  skills?: Record<string, string>;
  certs?: [name: string, issuer: string, date: string][];
  wins?: string[];
  languages?: string;
};

const list = (s: string | undefined) => (s ? s.split(',').map((x) => x.trim()) : []);

/** A résumé from a brief: only what the person has is written down. */
export function person(b: Brief): ResumeContent {
  const handle = b.name.toLowerCase().replace(/[^a-z]+/g, '.');
  return {
    contact: { fullName: b.name, email: `${handle}@example.com`, phone: '+91 90000 00000', location: b.city, links: [] },
    headline: b.headline ?? '',
    summary: b.summary ?? '',
    experience: (b.work ?? []).map(([title, company, location, startDate, endDate, ...bullets]) => ({ title, company, location, startDate, endDate, bullets })),
    projects: (b.projects ?? []).map(([name, role, startDate, endDate, ...bullets]) => ({ name, role, link: '', startDate, endDate, bullets })),
    education: (b.study ?? []).map(([degree, field, institution, startDate, endDate, score]) => ({ degree, field, institution, startDate, endDate, score })),
    skills: Object.entries(b.skills ?? {}).map(([label, items]) => ({ label, items: list(items) })),
    certifications: (b.certs ?? []).map(([name, issuer, date]) => ({ name, issuer, date })),
    achievements: b.wins ?? [],
    languages: list(b.languages),
  };
}

export const PEOPLE = {
  // ---- Health ----
  jincy: person({
    name: 'Jincy Thomas',
    city: 'Kottayam, Kerala',
    headline: 'Staff Nurse',
    summary: 'Nurse with GNM. Looking for a good hospital job.',
    work: [
      ['Staff Nurse', 'Sahyadri Care Hospital', 'Kottayam', '2023-08', null, 'Look after 12 patients per shift in the general ward', 'Give injections and IV fluids and write it in the patient file', 'Trained 3 new nurses on hand washing steps'],
      ['Student Nurse (ICU posting)', 'District Hospital', 'Kottayam', '2022-01', '2022-06', 'Checked BP, pulse and oxygen level of ICU patients every hour'],
    ],
    study: [['GNM', 'Nursing', 'St. Agnes School of Nursing', '2019', '2022', '78%']],
    skills: { Clinical: 'IV Cannulation, Vital Signs, Wound Dressing, Patient Care' },
    certs: [['Basic Life Support (BLS)', '', '2024']],
    languages: 'Malayalam, English, Hindi',
  }),
  deepa: person({
    name: 'Deepa Murmu',
    city: 'Ranchi, Jharkhand',
    headline: 'Lab Technician',
    work: [['Lab Technician', 'Surya Diagnostics', 'Ranchi', '2024-02', null, 'Collect blood samples of 60 patients daily', 'Run CBC and sugar tests on the analyser and note the results', 'Clean the machine and keep reagent stock register']],
    study: [['DMLT', 'Medical Laboratory Technology', 'Birsa Paramedical Institute', '2021', '2023', '71%']],
    skills: { Lab: 'Phlebotomy, Haematology, Biochemistry' },
    languages: 'Hindi, Santali, English',
  }),
  kiran: person({
    name: 'Kiran Jadhav',
    city: 'Nashik, Maharashtra',
    headline: 'Registered Pharmacist',
    summary: 'B.Pharm graduate working at a medical store. Handles prescriptions and stock.',
    work: [['Pharmacist', 'Godavari Medicals', 'Nashik', '2023-07', null, 'Give medicines as per doctor prescription, about 90 a day', 'Keep the Schedule H register updated', 'Check expiry dates every month and return old stock to distributors']],
    study: [['B.Pharm', 'Pharmacy', 'NDMVP College of Pharmacy', '2019', '2023', 'CGPA 7.4/10']],
    skills: { Pharmacy: 'Dispensing, Inventory Management, Drug Interactions', Tools: 'Marg ERP, MS Excel' },
    languages: 'Marathi, Hindi, English',
  }),
  // ---- Accounts, banking, office ----
  pooja: person({
    name: 'Pooja Agrawal',
    city: 'Indore, Madhya Pradesh',
    headline: 'Accounts Trainee',
    summary: 'B.Com graduate with six months in a CA office. Knows Tally and GST returns.',
    work: [['Accounts Intern', 'R. K. Mehta & Associates', 'Indore', '2025-01', '2025-06', 'Entered sales and purchase bills of 14 clients in Tally Prime', 'Prepared GSTR-1 and GSTR-3B data for filing', 'Matched bank statements with books every month end']],
    projects: [['Study of digital payments in kirana shops', 'Final year project', '2024-08', '2025-02', 'Surveyed 50 shopkeepers and made charts in Excel']],
    study: [['B.Com', 'Commerce', 'Holkar College', '2022', '2025', '74%']],
    skills: { Accounting: 'Tally Prime, GST, Bank Reconciliation, TDS basics', Tools: 'MS Excel, MS Word' },
    languages: 'Hindi, English',
  }),
  sunita: person({
    name: 'Sunita Joshi',
    city: 'Haldwani, Uttarakhand',
    headline: 'Accounts Assistant',
    summary: '',
    work: [['Accounts Assistant', 'Himalaya Traders', 'Haldwani', '2016-07', '2019-03', 'Made invoices and followed up for payments with 80 dealers', 'Kept petty cash and daily cash book in Tally ERP 9', 'Prepared salary sheet of 25 staff in Excel']],
    projects: [['Home tuition for classes 6 to 8', 'Tutor', '2021', null, 'Teach maths to 9 students in the evening']],
    study: [['B.Com', 'Commerce', 'Kumaun University', '2013', '2016', '68%']],
    skills: { Accounting: 'Tally ERP 9, Invoicing, Petty Cash', Tools: 'MS Excel' },
    certs: [['GST refresher course', 'NIIT', '2025-10']],
    languages: 'Hindi, English',
  }),
  anjali: person({
    name: 'Anjali Nair',
    city: 'Thrissur, Kerala',
    headline: 'Sales Officer, Retail Banking',
    summary: 'MBA in finance with 14 months in a private bank branch, opening accounts and selling loans.',
    work: [['Sales Officer', 'Malabar Union Bank', 'Thrissur', '2024-06', '2025-07', 'Opened 30 savings accounts a month and did KYC of customers', 'Sold gold loans and personal loans to walk-in customers', 'Solved customer complaints about cards and net banking']],
    study: [['MBA', 'Finance', 'School of Management Studies, Kochi', '2022', '2024', 'CGPA 7.9/10'], ['B.Com', 'Finance', 'St. Thomas College', '2019', '2022', '81%']],
    skills: { Banking: 'KYC, Account Opening, Loan Processing, Cross-selling', Tools: 'MS Excel, Finacle' },
    certs: [['JAIIB Paper 1', 'IIBF', '2025-05']],
    languages: 'Malayalam, English, Tamil',
  }),
  lakshmi: person({
    name: 'Lakshmi Devi',
    city: 'Guntur, Andhra Pradesh',
    headline: 'Data Entry Operator',
    work: [['Data Entry Operator', 'Mandal Revenue Office (contract)', 'Guntur', '2023-04', '2024-12', 'Typed land records in the computer, around 120 a day', 'Checked spelling and survey numbers before saving', 'Scanned old papers and kept files in order']],
    study: [['BA', 'Telugu', 'Government Degree College, Guntur', '2019', '2022', '66%']],
    skills: { Office: 'Typing 45 wpm, MS Word, MS Excel, Scanning' },
    languages: 'Telugu, English',
  }),
  ritika: person({
    name: 'Ritika Sharma',
    city: 'Noida, Uttar Pradesh',
    headline: 'HR Trainee',
    summary: 'MBA HR student who did a recruitment internship.',
    work: [['Recruitment Intern', 'PeopleFirst Staffing', 'Noida', '2025-02', '2025-07', 'Searched CVs on Naukri and called 40 candidates a day', 'Fixed interviews for 6 managers and kept the tracker in Google Sheets', 'Helped in joining formalities of 18 new employees']],
    study: [['MBA', 'Human Resources', 'Galgotias University', '2024', '2026', ''], ['BBA', '', 'Meerut University', '2021', '2024', '70%']],
    skills: { HR: 'Recruitment, Resume Screening, Interview Scheduling, Onboarding', Tools: 'Google Sheets, Naukri' },
    languages: 'Hindi, English',
  }),
  // ---- Sales, service, shops ----
  neha: person({
    name: 'Neha Thakur',
    city: 'Shimla, Himachal Pradesh',
    headline: 'Customer Support Executive',
    summary: 'I work in a call centre and I am good at talking to customers.',
    work: [['Customer Support Executive', 'ConnectOne BPO', 'Chandigarh', '2023-05', '2024-11', 'Took 80 calls a day about mobile recharge problems', 'Got CSAT of 92% for 5 months', 'Passed difficult calls to the senior team with notes']],
    study: [['BA', 'Political Science (distance)', 'IGNOU', '2022', null, ''], ['Class XII', 'Arts', 'HP Board', '', '2021', '73%']],
    skills: { Skills: 'Customer Service, Call Handling, Typing, Zendesk' },
    languages: 'Hindi, English, Punjabi',
  }),
  imtiaz: person({
    name: 'Imtiaz Ansari',
    city: 'Patna, Bihar',
    headline: 'Sales Representative',
    summary: '',
    work: [['Sales Representative', 'Annapurna Foods', 'Patna', '2023-02', null, 'Visit 45 shops daily and take orders on the app', 'Achieved 108% of target in the last quarter', 'Put posters and arrange shelves in shops', 'Collect payment and deposit in bank']],
    study: [['BBA', 'Marketing', 'Magadh University', '2019', '2022', '64%']],
    skills: { Sales: 'Field Sales, Order Booking, Merchandising, Negotiation' },
    languages: 'Hindi, Urdu, Bhojpuri',
  }),
  mohit: person({
    name: 'Mohit Saini',
    city: 'Jaipur, Rajasthan',
    headline: 'Store Associate',
    work: [['Store Associate', 'Rangoli Fashion Mart', 'Jaipur', '2024-03', null, 'Help customers find the right size and style', 'Do billing on POS and handle cash up to ₹60,000 a day', 'Refill shelves and count stock every Sunday']],
    study: [['Class XII', 'Commerce', 'RBSE', '', '2023', '69%']],
    skills: { Retail: 'Billing, POS, Customer Service, Stock Counting' },
    languages: 'Hindi, English',
  }),
  rekha: person({
    name: 'Rekha Solanki',
    city: 'Vadodara, Gujarat',
    headline: 'Beautician',
    work: [
      ['Beautician', 'Shringar Salon', 'Vadodara', '2022-09', '2025-02', 'Did facials, waxing and hair spa for 8 to 10 clients a day', 'Told clients about packages and sold 20 memberships in Navratri season'],
      ['Freelance Bridal Make-up', 'Self-employed', 'Vadodara', '2023-10', null, 'Do bridal and party make-up on weekends, 26 weddings till now'],
    ],
    study: [['Certificate in Beauty Therapy', '', 'Vadodara Skill Centre', '', '2022', 'Grade A']],
    skills: { Beauty: 'Facials, Hair Spa, Bridal Make-up, Hygiene' },
    languages: 'Gujarati, Hindi',
  }),
  // ---- Trades, plants, sites ----
  suresh: person({
    name: 'Suresh Yadav',
    city: 'Gorakhpur, Uttar Pradesh',
    headline: 'ITI Fitter',
    work: [['Apprentice Fitter', 'Kisan Tractors Ltd', 'Pune', '2024-01', '2024-12', 'Assembled gearbox parts by reading drawings', 'Used vernier caliper and micrometer to check size', 'Greased and serviced 6 machines on the line every week']],
    study: [['ITI', 'Fitter', 'Government ITI, Gorakhpur', '2021', '2023', '76%'], ['Class X', '', 'UP Board', '', '2021', '61%']],
    skills: { Workshop: 'Fitting, Vernier Caliper, Micrometer, Engineering Drawing' },
    wins: ['Second prize in district skill competition 2023 (fitting)'],
    languages: 'Hindi',
  }),
  ajay: person({
    name: 'Ajay Patil',
    city: 'Kolhapur, Maharashtra',
    headline: 'Diploma Civil Engineer',
    summary: 'Diploma in civil. Worked on a housing site for eight months.',
    work: [['Site Trainee', 'Shivneri Constructions', 'Kolhapur', '2024-07', '2025-02', 'Checked steel and shuttering before concrete with the site engineer', 'Wrote daily progress report of 2 buildings', 'Counted cement bags and sand coming on site']],
    projects: [['Low cost house plan', 'Diploma project', '2023-12', '2024-04', 'Drew plan and elevation of a 600 sq ft house in AutoCAD']],
    study: [['Diploma', 'Civil Engineering', 'Government Polytechnic, Kolhapur', '2021', '2024', '79%']],
    skills: { Civil: 'AutoCAD, Site Supervision, Bar Bending Schedule, Levelling', Tools: 'MS Excel' },
    languages: 'Marathi, Hindi, English',
  }),
  vivek: person({
    name: 'Vivek Reddy',
    city: 'Hyderabad, Telangana',
    headline: 'Graduate Engineer Trainee',
    summary: 'Mechanical engineer with one year on a pump production line.',
    work: [['Graduate Engineer Trainee', 'Deccan Pumps', 'Hyderabad', '2024-08', null, 'Look after one assembly line of 22 workers in B shift', 'Found the reason for leaking seals and brought rejection down from 6% to 2.5%', 'Make daily production report in Excel']],
    projects: [['Solar powered seed sower', 'Team of 4', '2023-08', '2024-03', 'Designed the frame in SolidWorks and tested it on a farm']],
    study: [['B.Tech', 'Mechanical Engineering', 'CVR College of Engineering', '2020', '2024', 'CGPA 7.8/10']],
    skills: { Engineering: 'SolidWorks, AutoCAD, GD&T, 5S', Tools: 'MS Excel' },
    languages: 'Telugu, English, Hindi',
  }),
  rahim: person({
    name: 'Abdul Rahim',
    city: 'Kozhikode, Kerala',
    headline: 'Electrician',
    work: [['Electrician', 'Self-employed', 'Kozhikode', '2020-06', null, 'House wiring for more than 70 homes', 'Fitted solar panels on 11 houses with a contractor', 'Find faults in motors and inverters']],
    study: [['ITI', 'Electrician', 'Government ITI, Kozhikode', '2018', '2020', '82%']],
    skills: { Electrical: 'House Wiring, Solar Installation, Fault Finding, Multimeter' },
    certs: [['Wireman permit', 'Kerala State Electricity Licensing Board', '2021']],
    languages: 'Malayalam, Hindi',
  }),
  karthik: person({
    name: 'Karthik Selvam',
    city: 'Chennai, Tamil Nadu',
    headline: 'Warehouse Associate',
    summary: '',
    work: [['Warehouse Associate', 'SwiftCart Logistics', 'Chennai', '2023-09', null, 'Pick and pack 300 orders a day with a handheld scanner', 'Load trucks as per route list before 6 am', 'Reported wrong labels, mistakes became less in my zone']],
    study: [['BA', 'Economics', 'Presidency College', '2020', '2023', '62%']],
    skills: { Warehouse: 'Order Picking, Barcode Scanning, Dispatch, Inventory Management' },
    languages: 'Tamil, English',
  }),
  manoj: person({
    name: 'Manoj Pal',
    city: 'Kanpur, Uttar Pradesh',
    headline: '',
    work: [['Delivery Partner', 'Food delivery app', 'Kanpur', '2022-01', null, 'Deliver 25 orders a day on time on bike', 'Rating 4.8 from customers', 'Help new riders learn the app and the areas']],
    study: [['Class X', '', 'UP Board', '', '2019', '58%']],
    skills: { Skills: 'Two-wheeler Driving, Google Maps, Customer Service' },
    languages: 'Hindi',
  }),
  gurdeep: person({
    name: 'Gurdeep Singh',
    city: 'Bathinda, Punjab',
    headline: 'B.Sc Agriculture Graduate',
    work: [['Field Officer', 'HariyaliSeeds', 'Bathinda', '2024-05', '2025-04', 'Met 200 farmers in 15 villages about cotton seeds', 'Did soil testing camps with the KVK', 'Wrote weekly report on pest attack']],
    study: [['B.Sc (Hons)', 'Agriculture', 'Khalsa College, Amritsar', '2020', '2024', 'CGPA 7.1/10']],
    skills: { Agriculture: 'Soil Testing, Crop Advisory, Farmer Training', Tools: 'MS Excel' },
    languages: 'Punjabi, Hindi, English',
  }),
  // ---- Teaching, hospitality, law, media, design ----
  farheen: person({
    name: 'Farheen Siddiqui',
    city: 'Bhopal, Madhya Pradesh',
    headline: 'Primary Teacher',
    summary: 'Teacher with B.Ed who teaches maths to small children using games.',
    work: [['Primary Teacher', 'Sunrise Public School', 'Bhopal', '2023-04', null, 'Teach maths to classes 3 to 5, 38 students in each class', 'Made low cost number games with bottle caps', 'Talk to parents every month about progress']],
    study: [['B.Ed', '', 'Barkatullah University', '2021', '2023', '77%'], ['B.Sc', 'Mathematics', 'MLB College', '2018', '2021', '72%']],
    skills: { Teaching: 'Lesson Planning, Classroom Management, Activity-based Learning' },
    certs: [['CTET Paper 1', 'CBSE', '2023-08']],
    languages: 'Hindi, English, Urdu',
  }),
  tenzin: person({
    name: 'Tenzin Dolma',
    city: 'Gangtok, Sikkim',
    headline: 'Front Office Trainee',
    summary: 'Hotel management graduate with front desk training in a four-star hotel.',
    work: [['Front Office Trainee', 'Hotel Kanchen View', 'Gangtok', '2024-11', '2025-05', 'Did check-in and check-out of 35 guests a day in Opera PMS', 'Answered phone and email bookings', 'Arranged cabs and sightseeing for guests']],
    study: [['BHM', 'Hotel Management', 'IHM Gangtok', '2021', '2025', 'CGPA 7.7/10']],
    skills: { Hotel: 'Opera PMS, Reservations, Guest Relations', Tools: 'MS Office' },
    languages: 'Sikkimese, Nepali, English, Hindi',
  }),
  rahul: person({
    name: 'Rahul Bisht',
    city: 'Dehradun, Uttarakhand',
    headline: 'Commis II',
    work: [['Commis II', 'The Doon Table', 'Dehradun', '2023-06', null, 'Cook Indian main course for 120 covers at dinner', 'Keep the kitchen clean as per FSSAI rules', 'Cut waste of vegetables by planning the next day in the evening']],
    study: [['Diploma', 'Food Production', 'State Institute of Hotel Management', '2021', '2023', 'First Division']],
    skills: { Kitchen: 'Indian Cuisine, Food Safety, Menu Prep, Tandoor' },
    languages: 'Hindi, Garhwali',
  }),
  nisha: person({
    name: 'Nisha Pillai',
    city: 'Bengaluru, Karnataka',
    headline: 'Law Graduate',
    summary: 'LLB graduate with two internships, one in a law firm and one in a district court.',
    work: [
      ['Legal Intern', 'Iyer & Kamath Advocates', 'Bengaluru', '2025-01', '2025-03', 'Read case papers and made short notes for the seniors', 'Drafted 12 legal notices for cheque bounce matters'],
      ['Intern', 'District Court', 'Mysuru', '2024-05', '2024-06', 'Watched hearings and wrote a diary of 40 matters'],
    ],
    study: [['BA LLB', 'Law', 'Karnataka State Law University', '2020', '2025', '65%']],
    skills: { Legal: 'Legal Drafting, Legal Research, Contract Review' },
    languages: 'English, Malayalam, Kannada',
  }),
  aditya: person({
    name: 'Aditya Menon',
    city: 'Pune, Maharashtra',
    headline: 'Content Writer',
    summary: 'Writer with a journalism degree. Wrote blogs for a travel website.',
    work: [['Content Writing Intern', 'TripTales', 'Pune', '2025-03', '2025-08', 'Wrote 45 travel blogs on places in India', 'Used keywords from Google Search Console, 3 blogs came on the first page', 'Checked spelling and facts of articles by other interns']],
    projects: [['Campus newsletter', 'Editor', '2023-07', '2024-04', 'Edited a monthly newsletter read by 900 students']],
    study: [['BA', 'Journalism', 'Fergusson College', '2022', '2025', 'CGPA 8.3/10']],
    skills: { Writing: 'Content Writing, SEO, Proofreading', Tools: 'WordPress, Google Search Console, Canva' },
    languages: 'English, Malayalam, Marathi, Hindi',
  }),
  zoya: person({
    name: 'Zoya Khan',
    city: 'Mumbai, Maharashtra',
    headline: 'Graphic Designer',
    summary: 'Designer who makes posts and logos for small businesses.',
    work: [['Freelance Graphic Designer', 'Self-employed', 'Mumbai', '2024-01', null, 'Made logos and menus for 9 cafes and shops', 'Design 20 Instagram posts a month for a bakery']],
    projects: [['Bus ticket app screens', 'Designer', '2025-02', '2025-04', 'Designed 14 screens in Figma and tested them with 7 students']],
    study: [['B.Des', 'Communication Design', 'Pearl Academy', '2021', '2025', 'CGPA 8.0/10']],
    skills: { Design: 'Figma, Adobe Illustrator, Adobe Photoshop, Typography' },
    languages: 'Hindi, English',
  }),
  // ---- IT ----
  pradeep: person({
    name: 'Pradeep Kumar',
    city: 'Coimbatore, Tamil Nadu',
    headline: 'Desktop Support Engineer',
    summary: 'BCA with one year in IT support.',
    work: [['Desktop Support Engineer', 'Kovai Infotech', 'Coimbatore', '2024-04', null, 'Solve 25 tickets a day about printers, passwords and slow laptops', 'Installed Windows and MS Office on 150 systems', 'Changed network cables and checked Wi-Fi routers']],
    study: [['BCA', 'Computer Applications', 'PSG College of Arts and Science', '2020', '2023', '71%']],
    skills: { IT: 'Windows, Active Directory, Troubleshooting, TCP/IP', Tools: 'ServiceNow' },
    certs: [['CCNA course (exam not taken)', 'Local institute', '2024']],
    languages: 'Tamil, English',
  }),
  harpreet: person({
    name: 'Harpreet Kaur',
    city: 'Ludhiana, Punjab',
    headline: 'Web Developer',
    work: [['Freelance Web Developer', 'Self-employed', 'Ludhiana', '2024-06', null, 'Made 5 websites in WordPress for local shops', 'Changed theme colours and layout with HTML and CSS']],
    projects: [['Quiz website', '', '2024-01', '2024-03', 'Made a quiz site with JavaScript, 10 questions with timer and score'], ['Hostel mess feedback form', '', '2023-09', '2023-10', 'Form in PHP that saves answers in MySQL']],
    study: [['BCA', '', 'Guru Nanak Girls College', '2021', '2024', '75%']],
    skills: { Web: 'HTML, CSS, JavaScript, WordPress, PHP, MySQL' },
    languages: 'Punjabi, Hindi, English',
  }),
  siddharth: person({
    name: 'Siddharth Rao',
    city: 'Mysuru, Karnataka',
    headline: 'Java Developer',
    summary: 'Java developer with a year and a half of experience in a billing product team.',
    work: [['Associate Software Engineer', 'LedgerLoop Technologies', 'Mysuru', '2024-06', null, 'Write REST APIs in Spring Boot for the invoice module', 'Fixed a slow query, page now opens in 2 seconds instead of 9', 'Write unit tests in JUnit and review code of juniors']],
    projects: [['Bus pass system', 'Backend', '2023-10', '2024-03', 'Built login and pass renewal in Java with MySQL']],
    study: [['B.E.', 'Computer Science', 'JSS Science and Technology University', '2020', '2024', 'CGPA 8.2/10']],
    skills: { Backend: 'Java, Spring Boot, MySQL, REST APIs, JUnit', Tools: 'Git, Postman' },
    languages: 'Kannada, English',
  }),
  ishaan: person({
    name: 'Ishaan Gupta',
    city: 'Kolkata, West Bengal',
    headline: 'B.Tech AI and Data Science Student',
    summary: '',
    projects: [
      ['Crop price prediction', 'Final year project, team of 3', '2025-01', '2025-05', 'Cleaned 6 years of mandi price data with pandas', 'Trained a random forest model, error came down from 14% to 9%'],
      ['Handwritten digit reader', '', '2024-06', '2024-07', 'Trained a small neural network in PyTorch on MNIST'],
    ],
    study: [['B.Tech', 'Artificial Intelligence and Data Science', 'Heritage Institute of Technology', '2022', '2026', 'CGPA 8.7/10']],
    skills: { Data: 'Python, Pandas, Scikit-learn, PyTorch, SQL' },
    wins: ['Ranked in the top 15% of a Kaggle beginner competition'],
    languages: 'Bengali, English, Hindi',
  }),
  bhavana: person({
    name: 'Bhavana Shetty',
    city: 'Mangaluru, Karnataka',
    headline: 'Software Tester',
    summary: 'Manual tester, one year of experience on a school app.',
    work: [['QA Trainee', 'EduNest Software', 'Mangaluru', '2024-09', null, 'Test every new version of the school app on 4 phones', 'Wrote 160 test cases in Excel', 'Put bugs in Jira with screenshots and check again after fixing']],
    study: [['B.Sc', 'Computer Science', 'St. Aloysius College', '2021', '2024', '80%']],
    skills: { Testing: 'Manual Testing, Test Cases, Regression Testing', Tools: 'Jira, MS Excel, Postman basics' },
    languages: 'Kannada, Tulu, English',
  }),
  // ---- Little to show ----
  priya: person({
    name: 'Priya Kumari',
    city: 'Muzaffarpur, Bihar',
    headline: '',
    projects: [['NSS village cleanliness drive', 'Volunteer', '2024-02', '2024-02', 'Took part in a 7 day camp and spoke to families about clean water']],
    study: [['BA', 'History', 'BRA Bihar University', '2022', '2025', '63%'], ['Class XII', 'Arts', 'Bihar Board', '', '2022', '71%']],
    skills: { Skills: 'MS Word, Hindi Typing' },
    languages: 'Hindi, English',
  }),
  arif: person({
    name: 'Arif Sheikh',
    city: 'Nagpur, Maharashtra',
    headline: 'Fresher',
    summary: 'Hard working and honest person seeking a challenging position in a reputed company to use my skills.',
    study: [['Class XII', 'Science', 'Maharashtra Board', '', '2025', '58%']],
    skills: { Skills: 'Basic Computer, Communication' },
    languages: 'Hindi, Marathi',
  }),
} satisfies Record<string, ResumeContent>;

export type PersonKey = keyof typeof PEOPLE;

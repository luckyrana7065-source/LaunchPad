-- More career roles, and roles people type in themselves.
--
-- 1. Adds 40 roles common for freshers in India, including four new families
--    (engineering, healthcare, education, legal), and the 50 skills they need.
--    Same caveats as 20261219000003_seed_roles.sql: RIASEC values are
--    approximations of O*NET interest profiles, and salary_min_inr /
--    salary_max_inr / demand_index are ESTIMATES to verify before launch.
--    Idempotent: rows are upserted, so re-running refreshes values.
--
-- 2. onboarding_profiles.custom_roles: up to 5 roles a person typed because
--    they weren't in the list. Private to them like the rest of the row. They
--    can't be scored (no interest or skill profile), so they're kept as the
--    person's own words, and the owner can count them (custom_role_requests)
--    to decide which roles to add to the catalogue next.

insert into public.skills (name, slug, category, source, approved, aliases)
select v.name, public.skill_slug(v.name), v.category, 'standard', true, v.aliases::text[]
from (values
  ('AutoCAD', 'Engineering', '{acad,autocad-2d}'),
  ('SolidWorks', 'Engineering', '{solid-works}'),
  ('CATIA', 'Engineering', '{}'),
  ('Revit', 'Engineering', '{revit-architecture}'),
  ('STAAD Pro', 'Engineering', '{staad,staadpro}'),
  ('Geometric Dimensioning and Tolerancing', 'Engineering', '{gdt,gd-t}'),
  ('Mechanical Design', 'Engineering', '{machine-design}'),
  ('Manufacturing Processes', 'Engineering', '{}'),
  ('Site Execution', 'Engineering', '{site-supervision,construction-supervision}'),
  ('Quantity Surveying', 'Engineering', '{boq,bill-of-quantities}'),
  ('Estimation and Costing', 'Engineering', '{}'),
  ('Electrical Design', 'Engineering', '{electrical-drawings}'),
  ('PLC Programming', 'Engineering', '{plc,scada}'),
  ('Embedded C', 'Engineering', '{}'),
  ('Microcontrollers', 'Engineering', '{arduino,stm32,8051}'),
  ('PCB Design', 'Engineering', '{altium,kicad}'),
  ('Internet of Things', 'Engineering', '{iot}'),
  ('Root Cause Analysis', 'Engineering', '{rca,8d,fishbone-analysis}'),
  ('Routing and Switching', 'Engineering', '{ccna,cisco-networking}'),
  ('Database Administration', 'Engineering', '{dba}'),
  ('Unity', 'Engineering', '{unity3d}'),
  ('Unreal Engine', 'Engineering', '{ue5,unreal}'),
  ('Game Design', 'Engineering', '{}'),
  ('Autodesk Maya', 'Engineering', '{maya}'),
  ('3ds Max', 'Engineering', '{3dsmax}'),
  ('SketchUp', 'Engineering', '{sketch-up}'),
  ('Space Planning', 'Engineering', '{}'),
  ('Fashion Design', 'Engineering', '{}'),
  ('Pattern Making', 'Engineering', '{}'),
  ('Textiles', 'Engineering', '{fabric-knowledge}'),
  ('Salesforce Apex', 'Engineering', '{apex}'),
  ('Medical Coding', 'Healthcare', '{icd-10,cpt-coding}'),
  ('Medical Terminology', 'Healthcare', '{}'),
  ('Anatomy and Physiology', 'Healthcare', '{}'),
  ('Clinical Research', 'Healthcare', '{}'),
  ('Good Clinical Practice', 'Healthcare', '{ich-gcp}'),
  ('Pharmacovigilance', 'Healthcare', '{drug-safety}'),
  ('Pharmaceutical Sales', 'Healthcare', '{pharma-sales}'),
  ('Teaching', 'Education', '{}'),
  ('Lesson Planning', 'Education', '{}'),
  ('Classroom Management', 'Education', '{}'),
  ('Curriculum Development', 'Education', '{}'),
  ('Online Tutoring', 'Education', '{online-teaching}'),
  ('Legal Research', 'Legal', '{}'),
  ('Legal Drafting', 'Legal', '{}'),
  ('Contract Review', 'Legal', '{contract-drafting}'),
  ('Corporate Law', 'Legal', '{company-law}'),
  ('KYC and AML', 'Finance & Accounting', '{kyc,aml,anti-money-laundering}'),
  ('Banking Operations', 'Finance & Accounting', '{}'),
  ('Mergers and Acquisitions', 'Finance & Accounting', '{m-and-a}')
) as v(name, category, aliases)
on conflict (slug) do update set name = excluded.name, category = excluded.category, aliases = excluded.aliases;

insert into public.roles
  (id, title, family, onet_soc_code, summary, riasec, work_values,
   min_education, entry_experience, demand_index, salary_min_inr, salary_max_inr, data_source)
values
  -- ------------------------------------------------------------ software
  ('game-developer', 'Game Developer', 'software', '15-1255.01',
   'Builds games for phones, PCs and consoles: gameplay, controls, physics and performance, usually in Unity or Unreal Engine.',
   '{"R":0.45,"I":0.75,"A":0.70,"S":0.10,"E":0.30,"C":0.45}', '{creativity,growth,remote}',
   3, 'none', 0.55, 350000, 900000, 'onet-approx-2026'),
  -- DERIVED: Blend of Computer Hardware Engineers (17-2061.00) and Software Developers (15-1252.00).
  ('embedded-systems-engineer', 'Embedded Systems Engineer', 'software', '17-2061.00',
   'Writes the software that runs inside devices such as appliances, cars and medical equipment, working close to the hardware.',
   '{"R":0.70,"I":0.85,"A":0.20,"S":0.10,"E":0.25,"C":0.60}', '{stability,growth,salary}',
   3, 'none', 0.65, 350000, 900000, 'onet-derived-approx-2026'),
  ('network-engineer', 'Network Engineer', 'software', '15-1244.00',
   'Sets up and looks after an organisation’s computer networks, from routers and switches to Wi-Fi and firewalls, and fixes outages.',
   '{"R":0.65,"I":0.70,"A":0.10,"S":0.25,"E":0.30,"C":0.70}', '{stability,growth,salary}',
   3, 'none', 0.65, 300000, 700000, 'onet-approx-2026'),
  ('database-administrator', 'Database Administrator', 'software', '15-1242.00',
   'Keeps company databases fast, backed up and secure: installs, tunes and monitors them, and recovers data when something breaks.',
   '{"R":0.40,"I":0.75,"A":0.10,"S":0.15,"E":0.30,"C":0.90}', '{stability,salary,remote}',
   3, 'internship', 0.55, 350000, 800000, 'onet-approx-2026'),
  -- DERIVED: Blend of Software Developers (15-1252.00) and Computer Systems Analysts (15-1211.00).
  ('salesforce-developer', 'Salesforce Developer', 'software', '15-1252.00',
   'Customises Salesforce for a company’s sales and support teams: builds screens, automations and integrations on the platform.',
   '{"R":0.30,"I":0.75,"A":0.35,"S":0.25,"E":0.40,"C":0.70}', '{salary,remote,growth}',
   3, 'none', 0.70, 400000, 1000000, 'onet-derived-approx-2026'),
  -- DERIVED: Blend of Computer Systems Analysts (15-1211.00) and Management Analysts (13-1111.00).
  ('sap-consultant', 'SAP Consultant', 'software', '15-1211.00',
   'Sets up and supports SAP business software for finance, supply chain or HR teams, and trains users on it.',
   '{"R":0.25,"I":0.65,"A":0.15,"S":0.40,"E":0.55,"C":0.85}', '{salary,growth,stability}',
   3, 'none', 0.65, 400000, 900000, 'onet-derived-approx-2026'),
  -- ------------------------------------------------------------ ai
  -- DERIVED: No O*NET occupation for AI data work. Blend of Data Entry Keyers (43-9021.00) and Proofreaders (43-9081.00).
  ('ai-data-trainer', 'AI Data Trainer', 'ai', '43-9021.00',
   'Labels data and reviews AI answers so models learn to be accurate and safe, often writing and checking example responses.',
   '{"R":0.15,"I":0.60,"A":0.35,"S":0.20,"E":0.20,"C":0.80}', '{remote,growth,stability}',
   3, 'none', 0.70, 200000, 500000, 'onet-derived-approx-2026'),
  -- ------------------------------------------------------------ data
  ('mis-executive', 'MIS Executive', 'data', '43-9111.00',
   'Prepares the daily, weekly and monthly reports a business runs on, mostly in Excel, and keeps the underlying data tidy.',
   '{"R":0.15,"I":0.55,"A":0.05,"S":0.15,"E":0.30,"C":0.95}', '{stability,growth}',
   2, 'none', 0.75, 200000, 400000, 'onet-approx-2026'),
  -- DERIVED: Blend of Data Scientists (15-2051.00) and Market Research Analysts (13-1161.00).
  ('product-analyst', 'Product Analyst', 'data', '15-2051.00',
   'Studies how people use an app or website, runs experiments, and tells the product team what is working and what to fix.',
   '{"R":0.15,"I":0.85,"A":0.30,"S":0.25,"E":0.55,"C":0.70}', '{growth,salary,remote}',
   3, 'none', 0.70, 500000, 1200000, 'onet-derived-approx-2026'),
  -- ------------------------------------------------------------ design
  ('interior-designer', 'Interior Designer', 'design', '27-1025.00',
   'Plans homes, offices and shops: layouts, materials, lighting and furniture, from drawings through to the finished space.',
   '{"R":0.45,"I":0.35,"A":0.90,"S":0.40,"E":0.50,"C":0.40}', '{creativity,helping,growth}',
   2, 'none', 0.50, 250000, 600000, 'onet-approx-2026'),
  ('3d-artist-animator', '3D Artist / Animator', 'design', '27-1014.00',
   'Creates 3D models, characters and animation for games, films, ads and product videos.',
   '{"R":0.40,"I":0.35,"A":0.95,"S":0.15,"E":0.25,"C":0.30}', '{creativity,remote,growth}',
   2, 'none', 0.55, 250000, 700000, 'onet-approx-2026'),
  ('fashion-designer', 'Fashion Designer', 'design', '27-1022.00',
   'Designs clothing and accessories, from sketches and fabric choices to samples made with pattern makers and factories.',
   '{"R":0.40,"I":0.30,"A":0.95,"S":0.25,"E":0.55,"C":0.35}', '{creativity,growth,prestige}',
   2, 'none', 0.40, 250000, 600000, 'onet-approx-2026'),
  -- ------------------------------------------------------------ business
  ('customer-support-executive', 'Customer Support Executive', 'business', '43-4051.00',
   'Helps customers by phone, chat or email: answers questions, sorts out problems and passes tricky cases to the right team.',
   '{"R":0.10,"I":0.25,"A":0.10,"S":0.85,"E":0.45,"C":0.65}', '{stability,helping,remote}',
   1, 'none', 0.90, 180000, 350000, 'onet-approx-2026'),
  ('inside-sales-executive', 'Inside Sales Executive', 'business', '41-3091.00',
   'Sells a product over phone, video and email: reaches out to leads, explains the product and closes deals against a target.',
   '{"R":0.10,"I":0.25,"A":0.20,"S":0.60,"E":0.95,"C":0.45}', '{salary,growth}',
   2, 'none', 0.85, 250000, 600000, 'onet-approx-2026'),
  -- DERIVED: Blend of General and Operations Managers (11-1021.00) and Management Analysts (13-1111.00).
  ('management-trainee', 'Management Trainee', 'business', '11-1021.00',
   'Rotates through a company’s teams on a structured programme to become a future manager in sales, operations or finance.',
   '{"R":0.20,"I":0.50,"A":0.25,"S":0.50,"E":0.85,"C":0.60}', '{growth,prestige,salary,stability}',
   3, 'none', 0.60, 400000, 900000, 'onet-derived-approx-2026'),
  -- ------------------------------------------------------------ marketing
  ('performance-marketing-executive', 'Performance Marketing Executive', 'marketing', '13-1161.01',
   'Runs paid ads on Google, Meta and other platforms, tracks every rupee spent and shifts budget to what brings customers.',
   '{"R":0.15,"I":0.70,"A":0.45,"S":0.20,"E":0.75,"C":0.65}', '{growth,salary,remote}',
   3, 'none', 0.80, 300000, 700000, 'onet-approx-2026'),
  -- DERIVED: Blend of Advertising and Promotions Managers (11-2011.00) and Marketing Specialists (13-1161.00).
  ('brand-executive', 'Brand Executive', 'marketing', '11-2011.00',
   'Looks after how a brand looks and sounds: campaigns, packaging, launches and agency work, and checks what customers think.',
   '{"R":0.10,"I":0.45,"A":0.75,"S":0.40,"E":0.80,"C":0.40}', '{creativity,growth,prestige}',
   3, 'none', 0.55, 350000, 800000, 'onet-derived-approx-2026'),
  ('pr-executive', 'PR Executive', 'marketing', '27-3031.00',
   'Gets a company covered in the news and online: writes press releases, builds media contacts and handles public questions.',
   '{"R":0.05,"I":0.35,"A":0.70,"S":0.65,"E":0.80,"C":0.40}', '{creativity,growth,prestige}',
   3, 'none', 0.45, 250000, 600000, 'onet-approx-2026'),
  -- DERIVED: Blend of Writers and Authors (27-3043.00) and Marketing Specialists (13-1161.00).
  ('copywriter', 'Copywriter', 'marketing', '27-3043.00',
   'Writes the words that sell: ads, websites, emails, packaging and social posts, in a brand’s voice.',
   '{"R":0.05,"I":0.40,"A":0.95,"S":0.25,"E":0.55,"C":0.35}', '{creativity,remote,growth}',
   3, 'none', 0.60, 250000, 600000, 'onet-derived-approx-2026'),
  -- ------------------------------------------------------------ finance
  -- DERIVED: Financial and Investment Analysts (13-2051.00), weighted towards deal work.
  ('investment-banking-analyst', 'Investment Banking Analyst', 'finance', '13-2051.00',
   'Builds financial models, valuations and pitch decks for mergers, acquisitions and fundraising deals.',
   '{"R":0.10,"I":0.80,"A":0.10,"S":0.15,"E":0.75,"C":0.85}', '{salary,prestige,growth}',
   3, 'none', 0.45, 800000, 2000000, 'onet-derived-approx-2026'),
  ('equity-research-analyst', 'Equity Research Analyst', 'finance', '13-2051.00',
   'Studies companies and industries, builds earnings models and writes reports on whether a stock is worth buying.',
   '{"R":0.10,"I":0.90,"A":0.20,"S":0.10,"E":0.55,"C":0.80}', '{growth,salary,prestige}',
   3, 'none', 0.50, 400000, 1000000, 'onet-approx-2026'),
  ('credit-analyst', 'Credit Analyst', 'finance', '13-2041.00',
   'Checks whether people or businesses can repay a loan by studying their finances, and recommends whether to lend.',
   '{"R":0.10,"I":0.80,"A":0.05,"S":0.20,"E":0.45,"C":0.90}', '{stability,growth,salary}',
   3, 'none', 0.60, 350000, 800000, 'onet-approx-2026'),
  ('audit-associate', 'Audit Associate', 'finance', '13-2011.00',
   'Checks a company’s accounts and controls on behalf of auditors, gathers evidence and reports anything that doesn’t add up.',
   '{"R":0.05,"I":0.65,"A":0.05,"S":0.20,"E":0.40,"C":0.95}', '{stability,growth,prestige}',
   3, 'none', 0.70, 300000, 700000, 'onet-approx-2026'),
  -- DERIVED: Blend of New Accounts Clerks (43-4141.00) and Tellers (43-3071.00).
  ('banking-operations-executive', 'Banking Operations Executive', 'finance', '43-4141.00',
   'Handles the day-to-day work behind bank accounts and payments: account opening, KYC checks, transfers and customer queries.',
   '{"R":0.10,"I":0.35,"A":0.05,"S":0.55,"E":0.40,"C":0.90}', '{stability,helping}',
   3, 'none', 0.70, 250000, 450000, 'onet-derived-approx-2026'),
  -- ------------------------------------------------------------ people
  ('payroll-executive', 'Payroll Executive', 'people', '43-3051.00',
   'Makes sure everyone is paid correctly and on time: salaries, deductions, PF, ESI, TDS and payslips.',
   '{"R":0.05,"I":0.40,"A":0.05,"S":0.30,"E":0.30,"C":0.95}', '{stability,helping}',
   3, 'none', 0.60, 250000, 450000, 'onet-approx-2026'),
  -- ------------------------------------------------------------ operations
  ('logistics-coordinator', 'Logistics Coordinator', 'operations', '13-1081.00',
   'Plans and tracks shipments from warehouse to customer, works with transporters and sorts out delays.',
   '{"R":0.30,"I":0.45,"A":0.05,"S":0.35,"E":0.55,"C":0.80}', '{stability,growth}',
   2, 'none', 0.70, 220000, 450000, 'onet-approx-2026'),
  -- DERIVED: Blend of Production, Planning and Expediting Clerks (43-5061.00) and Online Merchants (13-1199.06).
  ('e-commerce-operations-executive', 'E-commerce Operations Executive', 'operations', '43-5061.00',
   'Keeps an online store running: product listings, orders, returns and seller accounts on marketplaces like Amazon and Flipkart.',
   '{"R":0.20,"I":0.40,"A":0.20,"S":0.30,"E":0.55,"C":0.80}', '{growth,stability}',
   2, 'none', 0.75, 200000, 400000, 'onet-derived-approx-2026'),
  -- ------------------------------------------------------------ engineering
  ('mechanical-design-engineer', 'Mechanical Design Engineer', 'engineering', '17-2141.00',
   'Designs machine parts and products in CAD, checks they will work and be made correctly, and supports production.',
   '{"R":0.85,"I":0.80,"A":0.40,"S":0.10,"E":0.25,"C":0.55}', '{stability,growth,creativity}',
   3, 'none', 0.60, 300000, 650000, 'onet-approx-2026'),
  ('civil-site-engineer', 'Civil Site Engineer', 'engineering', '17-2051.00',
   'Supervises building and infrastructure work on site: checks quality, quantities and safety, and keeps the work to schedule.',
   '{"R":0.90,"I":0.60,"A":0.20,"S":0.30,"E":0.50,"C":0.60}', '{stability,growth}',
   2, 'none', 0.70, 250000, 500000, 'onet-approx-2026'),
  ('electrical-engineer', 'Electrical Engineer', 'engineering', '17-2071.00',
   'Designs, installs and maintains electrical systems in buildings, factories and power networks.',
   '{"R":0.85,"I":0.75,"A":0.15,"S":0.15,"E":0.30,"C":0.60}', '{stability,growth,salary}',
   2, 'none', 0.60, 280000, 600000, 'onet-approx-2026'),
  -- DERIVED: Blend of Industrial Engineers (17-2112.00) and Quality Control Analysts (19-4099.01).
  ('quality-engineer', 'Quality Engineer', 'engineering', '17-2112.00',
   'Finds and fixes the causes of defects in manufacturing, sets inspection checks and keeps quality standards up.',
   '{"R":0.75,"I":0.70,"A":0.10,"S":0.20,"E":0.40,"C":0.80}', '{stability,growth}',
   2, 'none', 0.60, 250000, 550000, 'onet-derived-approx-2026'),
  -- ------------------------------------------------------------ healthcare
  ('medical-coder', 'Medical Coder', 'healthcare', '29-2072.00',
   'Turns doctors’ notes into standard medical codes used for insurance claims, mostly for US healthcare companies.',
   '{"R":0.10,"I":0.60,"A":0.05,"S":0.25,"E":0.20,"C":0.95}', '{stability,remote}',
   3, 'none', 0.75, 220000, 450000, 'onet-approx-2026'),
  ('clinical-research-associate', 'Clinical Research Associate', 'healthcare', '11-9121.01',
   'Monitors trials of new medicines at hospitals: checks patients are safe, data is right and the rules are followed.',
   '{"R":0.20,"I":0.80,"A":0.10,"S":0.55,"E":0.45,"C":0.80}', '{helping,growth,stability}',
   3, 'none', 0.55, 300000, 600000, 'onet-approx-2026'),
  -- DERIVED: Blend of Medical Scientists (19-1042.00) and Health Information Technologists (29-9021.00).
  ('pharmacovigilance-associate', 'Pharmacovigilance Associate', 'healthcare', '19-1042.00',
   'Reviews and reports side effects of medicines so regulators and drug makers can keep patients safe.',
   '{"R":0.15,"I":0.80,"A":0.05,"S":0.35,"E":0.25,"C":0.85}', '{helping,stability,remote}',
   3, 'none', 0.60, 250000, 500000, 'onet-derived-approx-2026'),
  ('medical-representative', 'Medical Representative', 'healthcare', '41-4011.00',
   'Visits doctors, chemists and hospitals to explain a company’s medicines and grow their sales in a territory.',
   '{"R":0.20,"I":0.45,"A":0.10,"S":0.60,"E":0.90,"C":0.40}', '{salary,growth}',
   3, 'none', 0.75, 250000, 500000, 'onet-approx-2026'),
  -- ------------------------------------------------------------ education
  ('school-teacher', 'School Teacher', 'education', '25-2031.00',
   'Teaches a subject to school students, plans lessons, checks work and helps each child keep up.',
   '{"R":0.15,"I":0.50,"A":0.50,"S":0.95,"E":0.40,"C":0.45}', '{helping,stability}',
   3, 'none', 0.70, 200000, 450000, 'onet-approx-2026'),
  ('online-tutor', 'Online Tutor', 'education', '25-3041.00',
   'Teaches students one-to-one or in small groups over video, for school subjects, exams or skills.',
   '{"R":0.10,"I":0.55,"A":0.40,"S":0.90,"E":0.40,"C":0.45}', '{helping,remote,stability}',
   2, 'none', 0.65, 150000, 450000, 'onet-approx-2026'),
  ('instructional-designer', 'Instructional Designer', 'education', '25-9031.00',
   'Designs online courses and training: works out what learners need, then builds lessons, videos and quizzes.',
   '{"R":0.10,"I":0.60,"A":0.70,"S":0.65,"E":0.35,"C":0.60}', '{creativity,helping,remote}',
   3, 'none', 0.55, 300000, 650000, 'onet-approx-2026'),
  -- ------------------------------------------------------------ legal
  ('legal-associate', 'Legal Associate', 'legal', '23-1011.00',
   'Researches the law, drafts contracts and court papers, and supports senior lawyers on client matters.',
   '{"R":0.05,"I":0.75,"A":0.30,"S":0.45,"E":0.75,"C":0.70}', '{prestige,growth,helping}',
   3, 'none', 0.55, 300000, 800000, 'onet-approx-2026'),
  ('compliance-analyst', 'Compliance Analyst', 'legal', '13-1041.00',
   'Makes sure a company follows the laws and rules that apply to it, checks processes and reports gaps.',
   '{"R":0.05,"I":0.65,"A":0.05,"S":0.30,"E":0.50,"C":0.90}', '{stability,growth}',
   3, 'none', 0.60, 350000, 750000, 'onet-approx-2026')
on conflict (id) do update set
  title = excluded.title, family = excluded.family, onet_soc_code = excluded.onet_soc_code,
  summary = excluded.summary, riasec = excluded.riasec, work_values = excluded.work_values,
  min_education = excluded.min_education, entry_experience = excluded.entry_experience,
  demand_index = excluded.demand_index, salary_min_inr = excluded.salary_min_inr,
  salary_max_inr = excluded.salary_max_inr, data_source = excluded.data_source;

insert into public.role_skills (role_id, skill_slug, importance, required)
select v.role_id, v.skill_slug, v.importance, v.required
from (values
  -- Game Developer
  ('game-developer', 'unity', 0.90, true),
  ('game-developer', 'c#', 0.85, true),
  ('game-developer', 'game-design', 0.75, true),
  ('game-developer', 'object-oriented-programming', 0.70, true),
  ('game-developer', 'unreal-engine', 0.55, false),
  ('game-developer', 'c++', 0.50, false),
  ('game-developer', 'blender', 0.40, false),
  ('game-developer', 'git', 0.60, false),
  ('game-developer', 'debugging', 0.65, false),
  -- Embedded Systems Engineer
  ('embedded-systems-engineer', 'embedded-c', 0.95, true),
  ('embedded-systems-engineer', 'microcontrollers', 0.90, true),
  ('embedded-systems-engineer', 'c', 0.85, true),
  ('embedded-systems-engineer', 'debugging', 0.75, true),
  ('embedded-systems-engineer', 'pcb-design', 0.50, false),
  ('embedded-systems-engineer', 'internet-of-things', 0.60, false),
  ('embedded-systems-engineer', 'c++', 0.55, false),
  ('embedded-systems-engineer', 'operating-systems', 0.50, false),
  ('embedded-systems-engineer', 'python', 0.40, false),
  -- Network Engineer
  ('network-engineer', 'routing-and-switching', 0.95, true),
  ('network-engineer', 'computer-networks', 0.90, true),
  ('network-engineer', 'troubleshooting', 0.85, true),
  ('network-engineer', 'firewalls', 0.70, true),
  ('network-engineer', 'linux', 0.55, false),
  ('network-engineer', 'network-security', 0.60, false),
  ('network-engineer', 'windows-server-administration', 0.50, false),
  ('network-engineer', 'cloud-computing', 0.40, false),
  -- Database Administrator
  ('database-administrator', 'database-administration', 0.95, true),
  ('database-administrator', 'sql', 0.90, true),
  ('database-administrator', 'postgresql', 0.60, false),
  ('database-administrator', 'mysql', 0.60, false),
  ('database-administrator', 'oracle-database', 0.55, false),
  ('database-administrator', 'linux', 0.60, true),
  ('database-administrator', 'database-design', 0.60, false),
  ('database-administrator', 'cloud-computing', 0.40, false),
  -- Salesforce Developer
  ('salesforce-developer', 'salesforce', 0.95, true),
  ('salesforce-developer', 'salesforce-apex', 0.90, true),
  ('salesforce-developer', 'javascript', 0.60, false),
  ('salesforce-developer', 'sql', 0.55, false),
  ('salesforce-developer', 'rest-apis', 0.60, true),
  ('salesforce-developer', 'crm-software', 0.60, false),
  ('salesforce-developer', 'workflow-automation', 0.55, false),
  ('salesforce-developer', 'requirements-gathering', 0.45, false),
  -- SAP Consultant
  ('sap-consultant', 'sap', 0.95, true),
  ('sap-consultant', 'erp-systems', 0.85, true),
  ('sap-consultant', 'business-analysis', 0.70, true),
  ('sap-consultant', 'requirements-gathering', 0.65, false),
  ('sap-consultant', 'sap-fico', 0.50, false),
  ('sap-consultant', 'microsoft-excel', 0.55, false),
  ('sap-consultant', 'communication', 0.60, false),
  ('sap-consultant', 'process-mapping', 0.45, false),
  -- AI Data Trainer
  ('ai-data-trainer', 'data-annotation', 0.95, true),
  ('ai-data-trainer', 'attention-to-detail', 0.90, true),
  ('ai-data-trainer', 'written-communication', 0.80, true),
  ('ai-data-trainer', 'prompt-engineering', 0.60, false),
  ('ai-data-trainer', 'large-language-models', 0.50, false),
  ('ai-data-trainer', 'english', 0.70, false),
  ('ai-data-trainer', 'critical-thinking', 0.60, false),
  ('ai-data-trainer', 'google-sheets', 0.40, false),
  -- MIS Executive
  ('mis-executive', 'mis-reporting', 0.95, true),
  ('mis-executive', 'advanced-excel', 0.90, true),
  ('mis-executive', 'pivot-tables', 0.80, true),
  ('mis-executive', 'data-cleaning', 0.70, false),
  ('mis-executive', 'vba', 0.50, false),
  ('mis-executive', 'power-bi', 0.45, false),
  ('mis-executive', 'sql', 0.40, false),
  ('mis-executive', 'attention-to-detail', 0.70, false),
  -- Product Analyst
  ('product-analyst', 'product-analytics', 0.95, true),
  ('product-analyst', 'sql', 0.90, true),
  ('product-analyst', 'a-b-testing', 0.75, true),
  ('product-analyst', 'data-visualization', 0.70, false),
  ('product-analyst', 'statistics', 0.65, false),
  ('product-analyst', 'python', 0.50, false),
  ('product-analyst', 'google-analytics', 0.50, false),
  ('product-analyst', 'data-storytelling', 0.60, false),
  -- Interior Designer
  ('interior-designer', 'space-planning', 0.90, true),
  ('interior-designer', 'autocad', 0.85, true),
  ('interior-designer', 'sketchup', 0.80, true),
  ('interior-designer', '3ds-max', 0.55, false),
  ('interior-designer', 'color-theory', 0.60, false),
  ('interior-designer', 'client-servicing', 0.55, false),
  ('interior-designer', 'estimation-and-costing', 0.45, false),
  ('interior-designer', 'adobe-photoshop', 0.40, false),
  -- 3D Artist / Animator
  ('3d-artist-animator', 'blender', 0.95, true),
  ('3d-artist-animator', 'motion-graphics', 0.45, false),
  ('3d-artist-animator', 'autodesk-maya', 0.70, false),
  ('3d-artist-animator', '3ds-max', 0.50, false),
  ('3d-artist-animator', 'adobe-after-effects', 0.50, false),
  ('3d-artist-animator', 'storyboarding', 0.50, false),
  ('3d-artist-animator', 'color-theory', 0.55, true),
  ('3d-artist-animator', 'attention-to-detail', 0.60, true),
  -- Fashion Designer
  ('fashion-designer', 'fashion-design', 0.95, true),
  ('fashion-designer', 'pattern-making', 0.75, true),
  ('fashion-designer', 'textiles', 0.75, true),
  ('fashion-designer', 'adobe-illustrator', 0.60, false),
  ('fashion-designer', 'color-theory', 0.65, false),
  ('fashion-designer', 'illustration', 0.55, false),
  ('fashion-designer', 'market-research', 0.35, false),
  ('fashion-designer', 'vendor-management', 0.35, false),
  -- Customer Support Executive
  ('customer-support-executive', 'customer-service', 0.95, true),
  ('customer-support-executive', 'verbal-communication', 0.90, true),
  ('customer-support-executive', 'chat-and-email-support', 0.80, true),
  ('customer-support-executive', 'ticketing-systems', 0.60, false),
  ('customer-support-executive', 'voice-process', 0.60, false),
  ('customer-support-executive', 'crm-software', 0.50, false),
  ('customer-support-executive', 'english', 0.70, false),
  ('customer-support-executive', 'active-listening', 0.70, false),
  ('customer-support-executive', 'typing', 0.50, false),
  -- Inside Sales Executive
  ('inside-sales-executive', 'inside-sales', 0.95, true),
  ('inside-sales-executive', 'cold-calling', 0.85, true),
  ('inside-sales-executive', 'persuasion', 0.80, true),
  ('inside-sales-executive', 'crm-software', 0.65, false),
  ('inside-sales-executive', 'lead-generation', 0.65, false),
  ('inside-sales-executive', 'negotiation', 0.60, false),
  ('inside-sales-executive', 'sales-pitching', 0.70, false),
  ('inside-sales-executive', 'verbal-communication', 0.75, false),
  -- Management Trainee
  ('management-trainee', 'communication', 0.80, true),
  ('management-trainee', 'problem-solving', 0.80, true),
  ('management-trainee', 'leadership', 0.70, true),
  ('management-trainee', 'microsoft-excel', 0.65, false),
  ('management-trainee', 'business-strategy', 0.50, false),
  ('management-trainee', 'stakeholder-management', 0.55, false),
  ('management-trainee', 'data-analysis', 0.50, false),
  ('management-trainee', 'presentation-skills', 0.60, false),
  -- Performance Marketing Executive
  ('performance-marketing-executive', 'performance-marketing', 0.95, true),
  ('performance-marketing-executive', 'google-ads', 0.90, true),
  ('performance-marketing-executive', 'meta-ads', 0.85, true),
  ('performance-marketing-executive', 'google-analytics', 0.70, false),
  ('performance-marketing-executive', 'marketing-analytics', 0.65, false),
  ('performance-marketing-executive', 'conversion-rate-optimization', 0.55, false),
  ('performance-marketing-executive', 'microsoft-excel', 0.55, false),
  ('performance-marketing-executive', 'a-b-testing', 0.50, false),
  -- Brand Executive
  ('brand-executive', 'branding', 0.90, true),
  ('brand-executive', 'market-research', 0.70, true),
  ('brand-executive', 'content-strategy', 0.65, false),
  ('brand-executive', 'communication', 0.75, true),
  ('brand-executive', 'social-media-marketing', 0.55, false),
  ('brand-executive', 'competitive-analysis', 0.55, false),
  ('brand-executive', 'presentation-skills', 0.55, false),
  ('brand-executive', 'budgeting', 0.35, false),
  -- PR Executive
  ('pr-executive', 'public-relations', 0.95, true),
  ('pr-executive', 'written-communication', 0.85, true),
  ('pr-executive', 'professional-networking', 0.70, true),
  ('pr-executive', 'storytelling', 0.65, false),
  ('pr-executive', 'content-writing', 0.60, false),
  ('pr-executive', 'event-management', 0.45, false),
  ('pr-executive', 'social-media-management', 0.50, false),
  ('pr-executive', 'english', 0.60, false),
  -- Copywriter
  ('copywriter', 'copywriting', 0.95, true),
  ('copywriter', 'creative-writing', 0.80, true),
  ('copywriter', 'proofreading', 0.70, true),
  ('copywriter', 'content-strategy', 0.50, false),
  ('copywriter', 'seo', 0.45, false),
  ('copywriter', 'storytelling', 0.60, false),
  ('copywriter', 'social-media-marketing', 0.45, false),
  ('copywriter', 'english', 0.70, false),
  -- Investment Banking Analyst
  ('investment-banking-analyst', 'financial-modeling', 0.95, true),
  ('investment-banking-analyst', 'valuation', 0.90, true),
  ('investment-banking-analyst', 'mergers-and-acquisitions', 0.75, true),
  ('investment-banking-analyst', 'advanced-excel', 0.85, false),
  ('investment-banking-analyst', 'corporate-finance', 0.70, false),
  ('investment-banking-analyst', 'microsoft-powerpoint', 0.65, false),
  ('investment-banking-analyst', 'financial-analysis', 0.70, false),
  ('investment-banking-analyst', 'attention-to-detail', 0.60, false),
  -- Equity Research Analyst
  ('equity-research-analyst', 'equity-research', 0.95, true),
  ('equity-research-analyst', 'financial-modeling', 0.85, true),
  ('equity-research-analyst', 'valuation', 0.80, true),
  ('equity-research-analyst', 'financial-markets', 0.70, false),
  ('equity-research-analyst', 'advanced-excel', 0.70, false),
  ('equity-research-analyst', 'written-communication', 0.60, false),
  ('equity-research-analyst', 'financial-reporting', 0.55, false),
  ('equity-research-analyst', 'market-research', 0.45, false),
  -- Credit Analyst
  ('credit-analyst', 'credit-analysis', 0.95, true),
  ('credit-analyst', 'financial-analysis', 0.85, true),
  ('credit-analyst', 'financial-reporting', 0.70, true),
  ('credit-analyst', 'risk-management', 0.65, false),
  ('credit-analyst', 'microsoft-excel', 0.70, false),
  ('credit-analyst', 'attention-to-detail', 0.60, false),
  ('credit-analyst', 'kyc-and-aml', 0.40, false),
  -- Audit Associate
  ('audit-associate', 'auditing', 0.95, true),
  ('audit-associate', 'accounting', 0.85, true),
  ('audit-associate', 'attention-to-detail', 0.80, true),
  ('audit-associate', 'ind-as-and-ifrs', 0.55, false),
  ('audit-associate', 'microsoft-excel', 0.70, false),
  ('audit-associate', 'financial-reporting', 0.60, false),
  ('audit-associate', 'statutory-compliance', 0.55, false),
  ('audit-associate', 'gst', 0.40, false),
  -- Banking Operations Executive
  ('banking-operations-executive', 'banking-operations', 0.95, true),
  ('banking-operations-executive', 'kyc-and-aml', 0.85, true),
  ('banking-operations-executive', 'attention-to-detail', 0.80, true),
  ('banking-operations-executive', 'customer-service', 0.60, false),
  ('banking-operations-executive', 'microsoft-excel', 0.55, false),
  ('banking-operations-executive', 'back-office-operations', 0.60, false),
  ('banking-operations-executive', 'data-entry', 0.45, false),
  -- Payroll Executive
  ('payroll-executive', 'payroll-processing', 0.95, true),
  ('payroll-executive', 'statutory-compliance', 0.80, true),
  ('payroll-executive', 'microsoft-excel', 0.80, true),
  ('payroll-executive', 'tds', 0.60, false),
  ('payroll-executive', 'hrms', 0.60, false),
  ('payroll-executive', 'labour-laws', 0.55, false),
  ('payroll-executive', 'attention-to-detail', 0.70, false),
  -- Logistics Coordinator
  ('logistics-coordinator', 'logistics', 0.95, true),
  ('logistics-coordinator', 'supply-chain-management', 0.75, true),
  ('logistics-coordinator', 'vendor-management', 0.65, true),
  ('logistics-coordinator', 'microsoft-excel', 0.70, false),
  ('logistics-coordinator', 'inventory-management', 0.60, false),
  ('logistics-coordinator', 'erp-systems', 0.50, false),
  ('logistics-coordinator', 'communication', 0.60, false),
  -- E-commerce Operations Executive
  ('e-commerce-operations-executive', 'e-commerce-operations', 0.95, true),
  ('e-commerce-operations-executive', 'microsoft-excel', 0.80, true),
  ('e-commerce-operations-executive', 'inventory-management', 0.65, true),
  ('e-commerce-operations-executive', 'data-entry', 0.50, false),
  ('e-commerce-operations-executive', 'shopify', 0.40, false),
  ('e-commerce-operations-executive', 'customer-service', 0.45, false),
  ('e-commerce-operations-executive', 'attention-to-detail', 0.60, false),
  -- Mechanical Design Engineer
  ('mechanical-design-engineer', 'mechanical-design', 0.95, true),
  ('mechanical-design-engineer', 'solidworks', 0.85, true),
  ('mechanical-design-engineer', 'autocad', 0.75, true),
  ('mechanical-design-engineer', 'geometric-dimensioning-and-tolerancing', 0.65, false),
  ('mechanical-design-engineer', 'catia', 0.50, false),
  ('mechanical-design-engineer', 'manufacturing-processes', 0.65, false),
  ('mechanical-design-engineer', 'problem-solving', 0.60, false),
  ('mechanical-design-engineer', 'microsoft-excel', 0.35, false),
  -- Civil Site Engineer
  ('civil-site-engineer', 'site-execution', 0.95, true),
  ('civil-site-engineer', 'autocad', 0.75, true),
  ('civil-site-engineer', 'quantity-surveying', 0.70, true),
  ('civil-site-engineer', 'estimation-and-costing', 0.65, false),
  ('civil-site-engineer', 'staad-pro', 0.40, false),
  ('civil-site-engineer', 'quality-control', 0.55, false),
  ('civil-site-engineer', 'project-coordination', 0.50, false),
  ('civil-site-engineer', 'leadership', 0.45, false),
  -- Electrical Engineer
  ('electrical-engineer', 'electrical-design', 0.95, true),
  ('electrical-engineer', 'autocad', 0.70, true),
  ('electrical-engineer', 'plc-programming', 0.60, false),
  ('electrical-engineer', 'troubleshooting', 0.75, true),
  ('electrical-engineer', 'quality-control', 0.45, false),
  ('electrical-engineer', 'estimation-and-costing', 0.45, false),
  ('electrical-engineer', 'microsoft-excel', 0.40, false),
  -- Quality Engineer
  ('quality-engineer', 'quality-control', 0.95, true),
  ('quality-engineer', 'root-cause-analysis', 0.85, true),
  ('quality-engineer', 'lean-six-sigma', 0.70, true),
  ('quality-engineer', 'manufacturing-processes', 0.65, false),
  ('quality-engineer', 'geometric-dimensioning-and-tolerancing', 0.45, false),
  ('quality-engineer', 'microsoft-excel', 0.60, false),
  ('quality-engineer', 'sop-writing', 0.50, false),
  ('quality-engineer', 'attention-to-detail', 0.60, false),
  -- Medical Coder
  ('medical-coder', 'medical-coding', 0.95, true),
  ('medical-coder', 'medical-terminology', 0.85, true),
  ('medical-coder', 'anatomy-and-physiology', 0.75, true),
  ('medical-coder', 'attention-to-detail', 0.75, false),
  ('medical-coder', 'english', 0.55, false),
  ('medical-coder', 'typing', 0.40, false),
  -- Clinical Research Associate
  ('clinical-research-associate', 'clinical-research', 0.95, true),
  ('clinical-research-associate', 'good-clinical-practice', 0.90, true),
  ('clinical-research-associate', 'medical-terminology', 0.70, true),
  ('clinical-research-associate', 'attention-to-detail', 0.70, false),
  ('clinical-research-associate', 'written-communication', 0.60, false),
  ('clinical-research-associate', 'statutory-compliance', 0.55, false),
  ('clinical-research-associate', 'microsoft-excel', 0.40, false),
  -- Pharmacovigilance Associate
  ('pharmacovigilance-associate', 'pharmacovigilance', 0.95, true),
  ('pharmacovigilance-associate', 'medical-terminology', 0.85, true),
  ('pharmacovigilance-associate', 'statutory-compliance', 0.70, true),
  ('pharmacovigilance-associate', 'attention-to-detail', 0.75, false),
  ('pharmacovigilance-associate', 'written-communication', 0.60, false),
  ('pharmacovigilance-associate', 'anatomy-and-physiology', 0.50, false),
  -- Medical Representative
  ('medical-representative', 'pharmaceutical-sales', 0.95, true),
  ('medical-representative', 'persuasion', 0.80, true),
  ('medical-representative', 'verbal-communication', 0.80, true),
  ('medical-representative', 'medical-terminology', 0.60, false),
  ('medical-representative', 'professional-networking', 0.60, false),
  ('medical-representative', 'negotiation', 0.50, false),
  ('medical-representative', 'sales', 0.60, false),
  -- School Teacher
  ('school-teacher', 'teaching', 0.95, true),
  ('school-teacher', 'lesson-planning', 0.85, true),
  ('school-teacher', 'classroom-management', 0.80, true),
  ('school-teacher', 'verbal-communication', 0.70, false),
  ('school-teacher', 'curriculum-development', 0.40, false),
  ('school-teacher', 'google-slides', 0.35, false),
  ('school-teacher', 'empathy', 0.60, false),
  -- Online Tutor
  ('online-tutor', 'online-tutoring', 0.95, true),
  ('online-tutor', 'teaching', 0.85, true),
  ('online-tutor', 'verbal-communication', 0.75, true),
  ('online-tutor', 'lesson-planning', 0.60, false),
  ('online-tutor', 'google-workspace', 0.40, false),
  ('online-tutor', 'active-listening', 0.55, false),
  ('online-tutor', 'english', 0.50, false),
  -- Instructional Designer
  ('instructional-designer', 'instructional-design', 0.95, true),
  ('instructional-designer', 'curriculum-development', 0.80, true),
  ('instructional-designer', 'written-communication', 0.75, true),
  ('instructional-designer', 'canva', 0.50, false),
  ('instructional-designer', 'storyboarding', 0.50, false),
  ('instructional-designer', 'video-editing', 0.40, false),
  ('instructional-designer', 'microsoft-powerpoint', 0.50, false),
  -- Legal Associate
  ('legal-associate', 'legal-research', 0.95, true),
  ('legal-associate', 'legal-drafting', 0.90, true),
  ('legal-associate', 'contract-review', 0.80, true),
  ('legal-associate', 'corporate-law', 0.55, false),
  ('legal-associate', 'written-communication', 0.70, false),
  ('legal-associate', 'critical-thinking', 0.65, false),
  ('legal-associate', 'attention-to-detail', 0.60, false),
  -- Compliance Analyst
  ('compliance-analyst', 'statutory-compliance', 0.95, true),
  ('compliance-analyst', 'risk-management', 0.75, true),
  ('compliance-analyst', 'attention-to-detail', 0.80, true),
  ('compliance-analyst', 'kyc-and-aml', 0.50, false),
  ('compliance-analyst', 'legal-research', 0.50, false),
  ('compliance-analyst', 'written-communication', 0.60, false),
  ('compliance-analyst', 'microsoft-excel', 0.50, false),
  ('compliance-analyst', 'data-privacy', 0.40, false)
) as v(role_id, skill_slug, importance, required)
on conflict (role_id, skill_slug) do update set
  importance = excluded.importance, required = excluded.required;

-- Fail the migration if any role references a skill that is not in the catalog.
do $$
declare missing text;
begin
  select string_agg(rs.role_id || ':' || rs.skill_slug, ', ') into missing
  from public.role_skills rs
  where not exists (select 1 from public.skills s where s.slug = rs.skill_slug and s.source = 'standard');
  if missing is not null then
    raise exception 'role_skills reference unknown skills: %', missing;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Typed roles
-- ---------------------------------------------------------------------------
-- 2 to 60 characters, already trimmed, single spaces, at least one letter, no
-- repeats ignoring case. The app allows only letters in any script, numbers,
-- spaces and + # . / & ( ) ' -; this backstop refuses control characters and
-- the symbols outside that set (Postgres's [[:alnum:]] would wrongly refuse the
-- vowel signs of Indian scripts, so it can't be an allow-list here).
create or replace function public.valid_custom_roles(roles text[])
returns boolean language sql immutable set search_path = public as $$
  select cardinality(roles) <= 5
     and not exists (
       select 1 from unnest(roles) r
       where r is null
          or r <> btrim(r)
          or r ~ '\s\s'
          or char_length(r) not between 2 and 60
          or r ~ '[[:cntrl:]<>{}\[\]"\\@$%^*=_|~`!?;:,]'
          or r !~ '[[:alpha:]]')
     and (select count(distinct lower(r)) from unnest(roles) r) = cardinality(roles)
$$;

alter table public.onboarding_profiles
  add column if not exists custom_roles text[] not null default '{}';
alter table public.onboarding_profiles drop constraint if exists onboarding_custom_roles_valid;
alter table public.onboarding_profiles add constraint onboarding_custom_roles_valid
  check (public.valid_custom_roles(custom_roles));
-- Picked and typed roles share the limit of 10.
alter table public.onboarding_profiles drop constraint if exists onboarding_roles_total;
alter table public.onboarding_profiles add constraint onboarding_roles_total
  check (cardinality(interested_role_ids) + cardinality(custom_roles) <= 10);

-- For the owner: which typed roles come up most, to add to the catalogue.
-- Counts only, no user ids; not readable from the app.
create or replace view public.custom_role_requests as
  select lower(r) as role, count(*) as people
  from public.onboarding_profiles o, unnest(o.custom_roles) r
  group by lower(r)
  order by people desc, role;
revoke all on public.custom_role_requests from public, anon, authenticated;
grant select on public.custom_role_requests to service_role;

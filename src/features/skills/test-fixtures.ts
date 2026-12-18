import type { SkillEntry } from './search';

let n = 0;
export function skill(name: string, slug: string, category: string | null, aliases: string[] = []): SkillEntry {
  n += 1;
  return { id: `id-${n}`, name, slug, category, aliases };
}

/** A small catalog shaped like the seeded public.skills rows. */
export const FIXTURE_CATALOG: SkillEntry[] = [
  skill('Python', 'python', 'Programming', ['py', 'python3']),
  skill('JavaScript', 'javascript', 'Programming', ['js', 'es6']),
  skill('TypeScript', 'typescript', 'Programming', ['ts']),
  skill('Java', 'java', 'Programming'),
  skill('C++', 'c++', 'Programming', ['cpp']),
  skill('C#', 'c#', 'Programming', ['csharp']),
  skill('Node.js', 'node.js', 'Web Development', ['nodejs', 'node']),
  skill('React', 'react', 'Web Development', ['react-js', 'reactjs']),
  skill('React Native', 'react-native', 'Mobile Development'),
  skill('SQL', 'sql', 'Databases', ['mysql-basics']),
  skill('PostgreSQL', 'postgresql', 'Databases', ['postgres']),
  skill('Power BI', 'power-bi', 'Data & Analytics', ['powerbi']),
  skill('Data Analysis', 'data-analysis', 'Data & Analytics', ['data-analytics']),
  skill('Machine Learning', 'machine-learning', 'AI & ML', ['ml']),
  skill('Prompt Engineering', 'prompt-engineering', 'AI & ML'),
  skill('MS Excel', 'ms-excel', 'Office Tools', ['excel', 'microsoft-excel']),
  skill('Figma', 'figma', 'Design'),
  skill('Canva', 'canva', 'Design'),
  skill('UI/UX Design', 'ui-ux-design', 'Design', ['ux', 'ui-design']),
  skill('Communication', 'communication', 'Soft Skills'),
  skill('Public Speaking', 'public-speaking', 'Soft Skills'),
  skill('Digital Marketing', 'digital-marketing', 'Marketing', ['seo-sem']),
  skill('Tally', 'tally', 'Finance & Accounting', ['tally-erp-9', 'tally-prime']),
  skill('Jira', 'jira', 'Tools'),
  skill('Spreadsheet Modelling', 'spreadsheet-modelling', 'Finance & Accounting'),
];

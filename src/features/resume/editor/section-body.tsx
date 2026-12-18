import type { ResumeContent } from '@contracts/resume.ts';
import { ContactSection } from './sections/contact-section';
import { CertificationsSection, EducationSection } from './sections/education-section';
import { ExperienceSection, ProjectsSection } from './sections/experience-section';
import { SkillsSection } from './sections/skills-section';
import { StringListSection } from './sections/string-list-section';
import { SummarySection } from './sections/summary-section';
import type { SectionId } from './section-status';

export function SectionBody({ id, content }: { id: SectionId; content: ResumeContent }) {
  switch (id) {
    case 'contact':
      return <ContactSection contact={content.contact} />;
    case 'summary':
      return <SummarySection content={content} />;
    case 'experience':
      return <ExperienceSection items={content.experience} />;
    case 'projects':
      return <ProjectsSection items={content.projects} />;
    case 'education':
      return <EducationSection items={content.education} />;
    case 'skills':
      return <SkillsSection groups={content.skills} />;
    case 'certifications':
      return <CertificationsSection items={content.certifications} />;
    case 'achievements':
      return <StringListSection section="achievements" items={content.achievements} />;
    case 'languages':
      return <StringListSection section="languages" items={content.languages} />;
  }
}

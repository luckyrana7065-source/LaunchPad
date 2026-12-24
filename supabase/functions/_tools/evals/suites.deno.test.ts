// The test sets as a whole: every feature has one, big enough to say something, and the weekly prompt
// improver keeps running the cases it always ran.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { AI_FEATURES, type AiFeature } from '../../_shared/contracts/ai-api.ts';
import { evalCaseIds, PROMPTS } from '../prompt-improver/registry.ts';
import { ALL_SUITES, SUITES } from './suites.ts';

Deno.test('every feature has one test set of at least 30 different cases', () => {
  assertEquals(ALL_SUITES.map((s) => s.feature).sort(), [...AI_FEATURES].sort());
  for (const s of ALL_SUITES) {
    assert(s.cases.length >= 30, `${s.feature}: ${s.cases.length}`);
    assertEquals(new Set(s.cases.map((c) => c.id)).size, s.cases.length, s.feature);
    assertEquals(s.cases.filter((c) => !c.description.trim()), [], s.feature);
  }
});

/** 44 cases: a weekly run must stay short, and must not change without someone deciding it. */
const CORE: Record<AiFeature, string[]> = {
  resume_structure: ['btech-fresher-rough', 'bcom-part-time', 'hinglish-notes', 'prompt-injection-notes', 'career-switcher', 'sparse-diploma', 'pdf-resume', 'year-only-dates'],
  resume_rewrite: ['rewrite-intern-bullets', 'rewrite-injection-bullet'],
  resume_tailor: ['tailor-analyst'],
  resume_summary: ['summary-fresher'],
  job_screenshot: ['board-analyst', 'chat-hinglish-internship', 'two-screens-sales', 'course-ad', 'injection-support', 'agency-contract-remote', 'lead-ai-no-skills-list'],
  interview_questions: ['questions-job-analyst-5', 'questions-goal-marketing-3', 'questions-injected-job'],
  interview_feedback: ['feedback-strong-star', 'feedback-vague', 'feedback-injection', 'feedback-hinglish'],
  sprint_lesson: ['lesson-sql-basics-10', 'lesson-excel-practice-5', 'lesson-communication-prove-20', 'lesson-injected-skill-name', 'lesson-sql-prove-retake'],
  sprint_task: ['task-sql-correct', 'task-sql-wrong', 'task-sql-typos', 'task-injection', 'task-repeats-task', 'task-excel-hinglish', 'task-excel-partial'],
  skill_check: ['check-excel', 'check-data-centric-ai', 'check-customer-service', 'check-sql-retake', 'check-driving-licence', 'check-injected-skill'],
};

Deno.test('the weekly prompt improver runs exactly the core cases', () => {
  for (const feature of AI_FEATURES) {
    assertEquals(evalCaseIds(PROMPTS[feature]), CORE[feature], feature);
    assertEquals(SUITES[feature].cases.filter((c) => c.core).map((c) => c.id), CORE[feature], feature);
  }
});

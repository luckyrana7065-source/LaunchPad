import { completeAnswers } from './fixtures';
import { riasecScoresSchema, skillNameField, submitAnswersSchema } from './schema';

describe('submitAnswersSchema', () => {
  it('accepts a complete quiz and trims / nulls text', () => {
    const r = submitAnswersSchema.parse(completeAnswers({ fullName: '  Asha  ', fieldOfStudy: '   ', preferredCity: ' Pune ' }));
    expect(r.fullName).toBe('Asha');
    expect(r.fieldOfStudy).toBeNull();
    expect(r.preferredCity).toBe('Pune');
  });

  it('rejects missing required answers and bad values', () => {
    expect(submitAnswersSchema.safeParse(completeAnswers({ currentStatus: null })).success).toBe(false);
    expect(submitAnswersSchema.safeParse(completeAnswers({ workValues: [] })).success).toBe(false);
    expect(submitAnswersSchema.safeParse(completeAnswers({ workValues: ['salary', 'salary'] })).success).toBe(false);
    expect(submitAnswersSchema.safeParse(completeAnswers({ interestedRoleIds: ['Bad Id!'] })).success).toBe(false);
    expect(submitAnswersSchema.safeParse(completeAnswers({ expectedSalary: -1 })).success).toBe(false);
    expect(submitAnswersSchema.safeParse(completeAnswers({ resumeSource: null })).success).toBe(false);
  });

  it('only allows skill names the add_skill RPC accepts', () => {
    expect(skillNameField.parse('  C++   programming ')).toBe('C++ programming');
    expect(skillNameField.safeParse('Node.js / React (Hooks)').success).toBe(true);
    expect(skillNameField.safeParse('drop table;').success).toBe(false);
    expect(skillNameField.safeParse('x'.repeat(61)).success).toBe(false);
  });

  it('checks RIASEC scores are 0..1 for every letter', () => {
    expect(riasecScoresSchema.safeParse({ R: 0, I: 1, A: 0.5, S: 0.2, E: 0.3, C: 0.4 }).success).toBe(true);
    expect(riasecScoresSchema.safeParse({ R: 2, I: 1, A: 0.5, S: 0.2, E: 0.3, C: 0.4 }).success).toBe(false);
    expect(riasecScoresSchema.safeParse({ R: 0.1 }).success).toBe(false);
  });
});

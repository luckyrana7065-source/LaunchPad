import { badgeEarned, nextLevel, scoreQuiz, SprintRequestSchema, toPublicLesson, type Lesson } from './sprint.ts';

const lesson: Lesson = {
  title: 'SQL joins',
  intro: 'Joins combine rows.',
  sections: [{ heading: 'Inner join', body: 'Keeps matches.' }],
  quiz: [
    { question: 'Q1', options: ['a', 'b', 'c', 'd'], answer: 2, why: 'because' },
    { question: 'Q2', options: ['a', 'b', 'c', 'd'], answer: 0, why: 'because' },
  ],
  task: { prompt: 'Write a join', lookingFor: 'ON clause' },
};

describe('sprint contract', () => {
  it('hides the answer key from the app', () => {
    const pub = toPublicLesson(lesson);
    expect(JSON.stringify(pub)).not.toContain('because');
    expect(pub.quiz[0]).toEqual({ question: 'Q1', options: ['a', 'b', 'c', 'd'] });
  });

  it('scores a quiz, counting gaps as wrong', () => {
    expect(scoreQuiz(lesson.quiz, [2, 0])).toEqual({ score: 100, correct: [true, true] });
    expect(scoreQuiz(lesson.quiz, [2])).toEqual({ score: 50, correct: [true, false] });
    expect(scoreQuiz(lesson.quiz, [-1, 1]).score).toBe(0);
  });

  it('moves up one level at a time and stops at prove', () => {
    expect(nextLevel([])).toBe(0);
    expect(nextLevel([0])).toBe(1);
    expect(nextLevel([0, 1])).toBe(2);
    expect(nextLevel([2, 2])).toBe(2);
  });

  it('gives a badge only for passing the prove level', () => {
    expect(badgeEarned({ level: 2, quizScore: 80, taskPassed: true })).toBe(true);
    expect(badgeEarned({ level: 2, quizScore: 75, taskPassed: true })).toBe(false);
    expect(badgeEarned({ level: 2, quizScore: 100, taskPassed: false })).toBe(false);
    expect(badgeEarned({ level: 1, quizScore: 100, taskPassed: true })).toBe(false);
  });

  it('validates requests', () => {
    const id = '00000000-0000-4000-8000-000000000000';
    expect(SprintRequestSchema.safeParse({ action: 'start', minutes: 10 }).success).toBe(true);
    expect(SprintRequestSchema.safeParse({ action: 'start', minutes: 7 }).success).toBe(false);
    expect(SprintRequestSchema.safeParse({ action: 'quiz', sprintId: id, answers: [0, 4] }).success).toBe(false);
    expect(SprintRequestSchema.safeParse({ action: 'task', sprintId: id, answer: '   ' }).success).toBe(false);
  });
});

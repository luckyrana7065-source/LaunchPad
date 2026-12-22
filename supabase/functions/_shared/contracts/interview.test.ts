import { buildDebrief, countFillers, InterviewRequestSchema, ROUND_PLAN, scoreFromDimensions, wordCount } from './interview.ts';

const dims = (structure: number, relevance: number, clarity: number, confidence: number) => ({ structure, relevance, clarity, confidence });

describe('interview contract', () => {
  it('scores answers from 20 to 100', () => {
    expect(scoreFromDimensions(dims(1, 1, 1, 1))).toBe(20);
    expect(scoreFromDimensions(dims(5, 5, 5, 5))).toBe(100);
    expect(scoreFromDimensions(dims(3, 4, 4, 3))).toBe(70);
    expect(scoreFromDimensions(dims(9, 0, Number.NaN, 4.6))).toBe(60);
  });

  it('counts fillers as whole words, phrases first', () => {
    expect(countFillers('Um, so basically I, you know, led the team. Um, actually it was umm fun.')).toEqual({
      total: 6,
      top: [
        { word: 'um', count: 2 },
        { word: 'actually', count: 1 },
        { word: 'basically', count: 1 },
      ],
    });
    expect(countFillers('I measured the umbrella sales and actuals').total).toBe(0);
    expect(countFillers('Matlab, I handled the data').top).toEqual([{ word: 'matlab', count: 1 }]);
    expect(countFillers('um um um').total).toBe(3);
  });

  it('counts words', () => {
    expect(wordCount('  I led   a team of five \n people ')).toBe(7);
    expect(wordCount('')).toBe(0);
  });

  it('plans each round as an opener, stories and the job', () => {
    expect(ROUND_PLAN[3]).toEqual(['hr', 'behavioural', 'role']);
    expect(ROUND_PLAN[5]).toHaveLength(5);
  });

  it('accepts only the shapes the function expects', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(InterviewRequestSchema.safeParse({ action: 'start', length: 5 }).success).toBe(true);
    expect(InterviewRequestSchema.safeParse({ action: 'start', length: 4 }).success).toBe(false);
    expect(InterviewRequestSchema.safeParse({ action: 'feedback', sessionId: id, index: 0, answer: '   ' }).success).toBe(false);
    expect(InterviewRequestSchema.safeParse({ action: 'feedback', sessionId: id, index: 10, answer: 'x' }).success).toBe(false);
    expect(InterviewRequestSchema.safeParse({ action: 'finish', sessionId: 'nope' }).success).toBe(false);
  });

  it('builds the debrief from the answers', () => {
    const d = buildDebrief(
      [
        { index: 0, score: 80, dimensions: dims(4, 4, 4, 4) },
        { index: 1, score: 50, dimensions: dims(2, 3, 3, 2) },
        { index: 3, score: 65, dimensions: dims(3, 4, 3, 3) },
      ],
      5,
    );
    expect(d).toEqual({
      overallScore: 65,
      dimensions: { structure: 3, relevance: 3.7, clarity: 3.3, confidence: 3 },
      focus: 'structure',
      answered: 3,
      total: 5,
      strongest: 0,
      weakest: 1,
    });
  });

  it('has nothing to say about an empty or single-answer round', () => {
    expect(buildDebrief([], 3)).toMatchObject({ overallScore: null, focus: null, answered: 0, total: 3 });
    expect(buildDebrief([{ index: 2, score: 70, dimensions: dims(3, 4, 4, 3) }], 3)).toMatchObject({ overallScore: 70, strongest: null, weakest: null });
  });
});

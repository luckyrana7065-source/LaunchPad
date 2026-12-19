import { scoreBand, validateEvent } from './events';

describe('analytics event catalogue', () => {
  it('accepts known events with allowed properties', () => {
    expect(validateEvent('resume_created', { source: 'pdf' })).toEqual({ source: 'pdf' });
    expect(validateEvent('onboarding_completed', {})).toEqual({});
    expect(validateEvent('screen_viewed', { screen: '/(app)/resume/[id]' })).toEqual({ screen: '/(app)/resume/[id]' });
  });

  it('drops extra properties, free text and wrong values', () => {
    expect(validateEvent('resume_created', { source: 'pdf', name: 'Asha' })).toBeNull();
    expect(validateEvent('resume_created', { source: 'my old cv' })).toBeNull();
    expect(validateEvent('screen_viewed', { screen: '/resume/asha@example.com' })).toBeNull();
    expect(validateEvent('job_status_changed', { status: 'hired' })).toBeNull();
  });

  it('turns scores into coarse bands', () => {
    expect(scoreBand(85)).toBe('high');
    expect(scoreBand(55)).toBe('mid');
    expect(scoreBand(10)).toBe('low');
    expect(scoreBand(null)).toBeNull();
  });
});

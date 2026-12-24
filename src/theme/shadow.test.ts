import { shadow, withAlpha } from './shadow';

describe('shadow', () => {
  it('writes the opacity into the colour', () => {
    expect(withAlpha('#4338CA', 1)).toBe('#4338CAff');
    expect(withAlpha('#4338CA', 0.35)).toBe('#4338CA59');
    // Two digits even when small: one digit would be another colour.
    expect(withAlpha('#000000', 0.02)).toBe('#00000005');
  });
  it('uses only boxShadow, which iOS and Android draw alike', () => {
    expect(Object.keys(shadow('high', '#4338CA'))).toEqual(['boxShadow']);
  });
});

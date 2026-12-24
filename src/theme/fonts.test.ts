import { fontFiles } from './fonts';
import { fonts, typography } from './tokens';

describe('fonts', () => {
  it('ships a file for every font the styles name', () => {
    expect(Object.keys(fontFiles).sort()).toEqual(Object.values(fonts).sort());
  });
  it('never leaves the weight to the phone', () => {
    for (const [name, style] of Object.entries(typography)) {
      expect([name, Object.values(fonts)]).toEqual([name, expect.arrayContaining([style.fontFamily])]);
      expect([name, 'fontWeight' in style]).toEqual([name, false]);
    }
  });
});

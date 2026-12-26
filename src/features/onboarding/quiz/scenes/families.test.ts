import { FAMILY_ART } from '@/features/career/family-art';
import { FAMILY_SCENES, familyScene } from './families';

// The drawings aren't run here, only listed, so their kit (and its animation library) can stay out.
jest.mock('./kit', () => ({}));

describe('role field drawings', () => {
  it('draws every field that has a picture', () => {
    expect(Object.keys(FAMILY_SCENES).sort()).toEqual(Object.keys(FAMILY_ART).sort());
  });

  it('has none for an unknown field, even one named like an object method', () => {
    expect(familyScene('software')).toBeDefined();
    expect(familyScene('space')).toBeUndefined();
    expect(familyScene('constructor')).toBeUndefined();
    expect(familyScene('toString')).toBeUndefined();
  });
});

import { screenHeader } from './title-bar';

describe('screenHeader', () => {
  it('can be called as a plain function, as Tabs does, without breaking the rules of hooks', () => {
    expect(() => screenHeader({ options: { title: 'Jobs' }, navigation: { goBack: jest.fn() } })).not.toThrow();
  });
});

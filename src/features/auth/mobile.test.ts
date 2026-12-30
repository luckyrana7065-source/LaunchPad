import { argsOf, requestsOn, resetFake } from '@/lib/testing/fake-supabase';
import { DEFAULT_COUNTRY } from '@/lib/validation';
import { saveMyMobile, splitMobile } from './mobile';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));

beforeEach(resetFake);

describe('saveMyMobile', () => {
  it('sends the number, or none for Skip and Remove', async () => {
    await saveMyMobile('+919876543210');
    await saveMyMobile(null);
    expect(requestsOn('rpc:save_my_mobile').map((r) => argsOf(r, 'rpc')?.[0])).toEqual([{ p_mobile: '+919876543210' }, { p_mobile: null }]);
  });
});

describe('splitMobile', () => {
  it('gives back the country and the digits typed', () => {
    expect(splitMobile('+919876543210')).toEqual({ country: expect.objectContaining({ iso: 'IN' }), number: '9876543210' });
    expect(splitMobile('+14155550123')).toEqual({ country: expect.objectContaining({ dial: '1' }), number: '4155550123' });
  });
  it('starts empty, in India, without one or with one it can’t read', () => {
    expect(splitMobile(null)).toEqual({ country: DEFAULT_COUNTRY, number: '' });
    expect(splitMobile(undefined)).toEqual({ country: DEFAULT_COUNTRY, number: '' });
    expect(splitMobile('+999')).toEqual({ country: DEFAULT_COUNTRY, number: '' });
  });
});

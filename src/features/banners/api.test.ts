import AsyncStorage from '@react-native-async-storage/async-storage';
import { closeBanner, closedBanners, runningBanners } from './api';

const mockLimit = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: () => ({ select: () => ({ order: () => ({ limit: () => mockLimit() }) }) }) },
}));

beforeEach(async () => {
  await AsyncStorage.clear();
  closedBanners.clear();
  runningBanners.clear();
});

it('a closed banner stays closed after the app restarts', async () => {
  await closedBanners.load();
  closeBanner('a');
  expect(closedBanners.snapshot().data).toEqual(['a']);
  closedBanners.clear(); // a restart: memory is gone, the phone's storage is not
  expect(await closedBanners.load()).toEqual(['a']);
});

it('a database without the banners table leaves the app without a banner, nothing more', async () => {
  mockLimit.mockResolvedValue({ data: null, error: { code: 'PGRST205', message: 'Could not find the table' } });
  await expect(runningBanners.load()).rejects.toBeTruthy();
  expect(runningBanners.snapshot().data).toBeUndefined();
});

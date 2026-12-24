import AsyncStorage from '@react-native-async-storage/async-storage';
import { answerWith, requestsOn, resetFake } from '../testing/fake-supabase';
import { createCatalog } from './catalog';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));

const KEY = 'launchpad.catalog.v1:roles';
const DAY = 24 * 60 * 60_000;
const settle = () => new Promise((r) => setTimeout(r, 30));

let version: string | null;
let rows: unknown[];
const download = jest.fn(async () => rows);
const open = (columns = 'id') => createCatalog<string>('roles', { columns, fetch: download, parse: (rs) => rs.filter((r): r is string => typeof r === 'string') });

beforeEach(async () => {
  resetFake();
  await AsyncStorage.clear();
  download.mockClear();
  version = 'monday';
  rows = ['analyst', 'designer'];
  answerWith(({ on }) => (on === 'catalog_versions' ? (version ? { data: [{ name: 'roles', changed_at: version }] } : { error: { message: 'no table', code: 'PGRST205' }, status: 404 }) : undefined));
});

it('downloads the list once, and opens from the phone after that', async () => {
  await expect(open().load()).resolves.toEqual(['analyst', 'designer']);
  await expect(open().load()).resolves.toEqual(['analyst', 'designer']);
  await settle();
  expect(download).toHaveBeenCalledTimes(1);
  expect(requestsOn('catalog_versions')).toHaveLength(2);
});

it('shows the old list at once and the new one as soon as it is here, when the list changed', async () => {
  await open().load();
  version = 'tuesday';
  rows = ['analyst', 'designer', 'nurse'];
  const list = open();
  await expect(list.load()).resolves.toEqual(['analyst', 'designer']);
  await settle();
  expect(list.snapshot().data).toEqual(['analyst', 'designer', 'nurse']);
  await expect(open().load()).resolves.toEqual(['analyst', 'designer', 'nurse']);
  await settle();
  expect(download).toHaveBeenCalledTimes(2);
});

it('downloads again when the app wants other columns', async () => {
  await open('id').load();
  await open('id, title').load();
  expect(download).toHaveBeenCalledTimes(2);
});

it('an older database, which can’t say when the list changed, is asked for it once a day', async () => {
  version = null;
  await open().load();
  await open().load();
  await settle();
  expect(download).toHaveBeenCalledTimes(1);
  const copy = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '');
  await AsyncStorage.setItem(KEY, JSON.stringify({ ...copy, at: Date.now() - DAY - 1 }));
  await open().load();
  await settle();
  expect(download).toHaveBeenCalledTimes(2);
});

it('keeps the list on the phone when the new one can’t be downloaded', async () => {
  await open().load();
  version = 'tuesday';
  download.mockRejectedValueOnce(new Error('Network request failed'));
  const list = open();
  await list.load();
  await settle();
  expect(list.snapshot()).toMatchObject({ data: ['analyst', 'designer'], error: undefined });
});

it('an empty list is never kept: the database may not be filled yet', async () => {
  rows = [];
  const list = open();
  await expect(list.load()).resolves.toEqual([]);
  expect(await AsyncStorage.getItem(KEY)).toBeNull();
  rows = ['analyst'];
  await expect(list.load()).resolves.toEqual(['analyst']);
});

it('a damaged copy is downloaded again', async () => {
  await AsyncStorage.setItem(KEY, '{"columns":"id","rows":[1,2]}');
  await expect(open().load()).resolves.toEqual(['analyst', 'designer']);
  expect(download).toHaveBeenCalledTimes(1);
});

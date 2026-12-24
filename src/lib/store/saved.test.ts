import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';
import { createResource, type Resource } from './resource';
import { keepOnPhone, readSaved, removeSaved, setSavedOwner } from './saved';

const DAY = 24 * 60 * 60_000;
const KEY = 'launchpad.saved.v1:';

let count = 0;
/** A list with its own name, so tests don't share copies. `restart` gives the same list as the app has after a restart. */
function savedList(options?: Parameters<typeof keepOnPhone<number[]>>[3]) {
  const name = `list${++count}`;
  let answer = [1];
  const make = (): Resource<number[]> => keepOnPhone(name, createResource(async () => answer), z.array(z.number()), options);
  return { key: KEY + name, list: make(), restart: make, server: (v: number[]) => void (answer = v) };
}
const settle = () => new Promise((r) => setTimeout(r, 0));
const putBack = async (userId: string) => (await readSaved(userId))();

beforeEach(async () => {
  await AsyncStorage.clear();
  setSavedOwner('asha');
});
afterEach(() => jest.restoreAllMocks());

it('after a restart the list shows what was last seen, then what the server says', async () => {
  const { list, restart, server } = savedList();
  await list.load();
  const again = restart();
  await putBack('asha');
  expect(again.snapshot()).toMatchObject({ data: [1], loading: false });
  server([1, 2]);
  await again.load();
  expect(again.snapshot().data).toEqual([1, 2]);
});

it('keeps a change made on the phone too', async () => {
  const { list, restart } = savedList();
  await list.load();
  list.update((l) => [...l, 9]);
  const again = restart();
  await putBack('asha');
  expect(again.snapshot().data).toEqual([1, 9]);
});

it('never shows one person’s list to another, and deletes it', async () => {
  const { key, list, restart } = savedList();
  await list.load();
  const again = restart();
  await putBack('ravi');
  expect(again.snapshot().data).toBeUndefined();
  expect(await AsyncStorage.getItem(key)).toBeNull();
});

it('saves nothing while nobody is signed in', async () => {
  setSavedOwner(null);
  const { key, list } = savedList();
  await list.load();
  await settle();
  expect(await AsyncStorage.getItem(key)).toBeNull();
});

it.each([
  ['damaged', () => 'not json'],
  ['from another version of the app', () => JSON.stringify({ userId: 'asha', at: Date.now(), value: ['a'] })],
  ['too old', () => JSON.stringify({ userId: 'asha', at: Date.now() - 31 * DAY, value: [1] })],
])('a copy that is %s is deleted, not shown', async (_, raw) => {
  const { key, list } = savedList();
  await AsyncStorage.setItem(key, raw());
  await putBack('asha');
  expect(list.snapshot().data).toBeUndefined();
  expect(await AsyncStorage.getItem(key)).toBeNull();
});

it('a value that no longer holds is dropped, and one that holds differently is changed', async () => {
  const { list, restart } = savedList({ asOfNow: (v) => (v[0] === 1 ? [v[0] + 100] : undefined) });
  await list.load();
  const again = restart();
  await putBack('asha');
  expect(again.snapshot().data).toEqual([101]);
  const gone = savedList({ asOfNow: () => undefined });
  await gone.list.load();
  const goneAgain = gone.restart();
  await putBack('asha');
  expect(goneAgain.snapshot().data).toBeUndefined();
});

it('an answer that arrives while the copy is being read is not overwritten by it', async () => {
  const { list, restart, server } = savedList();
  await list.load();
  const again = restart();
  const show = await readSaved('asha');
  server([7]);
  await again.load();
  show();
  expect(again.snapshot().data).toEqual([7]);
});

it('signing out removes every copy, also of lists not loaded this time', async () => {
  const { key, list } = savedList();
  await list.load();
  savedList().restart();
  await removeSaved();
  expect(await AsyncStorage.getItem(key)).toBeNull();
});

it('a full or broken storage never gets in the way of the list', async () => {
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValue(new Error('disk full'));
  const { list } = savedList();
  await expect(list.load()).resolves.toEqual([1]);
});

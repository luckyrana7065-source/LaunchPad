import { isKnownOffline, offlineRetryDelay, onMaybeOnline } from './network';

describe('offline retries', () => {
  it('backs off from 5 s to a 30 s ceiling', () => {
    expect([0, 1, 2, 3, 10].map(offlineRetryDelay)).toEqual([5000, 10000, 20000, 30000, 30000]);
  });

  it('never claims a phone is offline without a failed request', () => {
    expect(isKnownOffline()).toBe(false);
  });

  it('subscribes and unsubscribes without throwing', () => {
    const off = onMaybeOnline(() => {});
    expect(() => off()).not.toThrow();
  });
});

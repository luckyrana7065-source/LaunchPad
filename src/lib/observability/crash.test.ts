import { carryOnAfterErrors } from './crash';

const scope = globalThis as unknown as { ErrorUtils?: unknown; __DEV__: boolean };
const before = { ErrorUtils: scope.ErrorUtils, dev: scope.__DEV__ };
afterEach(() => {
  scope.ErrorUtils = before.ErrorUtils;
  scope.__DEV__ = before.dev;
});

/** The phone: closes the app when its handler gets an error. */
function phone() {
  let closed = false;
  let handler: (error: unknown) => void = () => (closed = true);
  scope.ErrorUtils = { setGlobalHandler: (h: typeof handler) => (handler = h), getGlobalHandler: () => handler };
  return { tapFails: () => handler(new Error('in a tap')), closed: () => closed };
}

it('an error in a tap does not close the released app', () => {
  const app = phone();
  scope.__DEV__ = false;
  carryOnAfterErrors();
  app.tapFails();
  expect(app.closed()).toBe(false);
});

it('still shows it while developing', () => {
  const app = phone();
  carryOnAfterErrors();
  app.tapFails();
  expect(app.closed()).toBe(true);
});

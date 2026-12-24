import PostHog from 'posthog-react-native';

const ENV = 'EXPO_PUBLIC_POSTHOG_KEY';

function load(key: string | undefined) {
  if (key === undefined) delete process.env[ENV];
  else process.env[ENV] = key;
  let mod!: typeof import('./analytics');
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- a fresh module per test, read after the env var is set
    mod = require('./analytics');
  });
  return mod;
}

afterEach(() => {
  delete process.env[ENV];
  jest.mocked(PostHog).mockClear();
});

describe('analytics', () => {
  it('does nothing without a project key', () => {
    const a = load(undefined);
    a.setAnalytics(true);
    a.track('onboarding_completed', {});
    expect(PostHog).not.toHaveBeenCalled();
  });

  it('sends nothing until the person turns it on, and stops when they turn it off', () => {
    const a = load('phc_test');
    a.track('onboarding_completed', {});
    expect(PostHog).not.toHaveBeenCalled();

    a.setAnalytics(true);
    const client = jest.mocked(PostHog).mock.results[0].value;
    expect(jest.mocked(PostHog).mock.calls[0][1]).toMatchObject({ host: 'https://eu.i.posthog.com', personProfiles: 'never', disableGeoip: true });
    a.track('resume_created', { source: 'rough' });
    expect(client.capture).toHaveBeenCalledWith('resume_created', { source: 'rough' });

    a.setAnalytics(false);
    expect(client.optOut).toHaveBeenCalled();
    expect(client.reset).toHaveBeenCalled();
    a.track('onboarding_completed', {});
    expect(client.capture).toHaveBeenCalledTimes(1);
  });

  it('drops events whose properties are not in the catalogue', () => {
    const a = load('phc_test');
    a.setAnalytics(true);
    const client = jest.mocked(PostHog).mock.results[0].value;
    // @ts-expect-error free text is not allowed
    a.track('resume_created', { source: 'rough', title: 'Asha Verma CV' });
    expect(client.capture).not.toHaveBeenCalled();
  });
});

describe('sending from a share of the phones only', () => {
  const SHARE = 'EXPO_PUBLIC_ANALYTICS_SHARE';
  const ids = Array.from({ length: 20_000 }, (_, i) => `0194${i.toString(16).padStart(4, '0')}-7c3a-7000-8000-${(i * 7919).toString(16).padStart(12, '0')}`);
  afterEach(() => delete process.env[SHARE]);

  /** What happens to an event on the phone with this id. */
  const sent = (id: string, share?: string) => {
    if (share !== undefined) process.env[SHARE] = share;
    const a = load('phc_test');
    a.setAnalytics(true);
    const { calls, results } = jest.mocked(PostHog).mock;
    results[0].value.getDistinctId = () => id;
    const event = { event: 'resume_created' };
    return (calls[0][1]!.before_send as (e: typeof event) => typeof event | null)(event) === event;
  };

  it('is everyone unless set, also when set to something odd', () => {
    const { inShare } = load(undefined);
    expect(ids.every((id) => inShare(id, 1))).toBe(true);
    expect(sent(ids[0])).toBe(true);
    jest.mocked(PostHog).mockClear();
    expect(sent(ids[0], 'all')).toBe(true);
  });

  it('is that part of the phones, each always in or always out', () => {
    const { inShare } = load(undefined);
    for (const share of [0.05, 0.1, 0.5]) expect(ids.filter((id) => inShare(id, share)).length / ids.length).toBeCloseTo(share, 1.7);
    // Whoever is in a small share is in every larger one.
    expect(ids.filter((id) => inShare(id, 0.05)).every((id) => inShare(id, 0.1))).toBe(true);
    const out = ids.find((id) => !inShare(id, 0.1))!;
    const inside = ids.find((id) => inShare(id, 0.1))!;
    expect(sent(out, '0.1')).toBe(false);
    jest.mocked(PostHog).mockClear();
    expect(sent(inside, '0.1')).toBe(true);
  });
});

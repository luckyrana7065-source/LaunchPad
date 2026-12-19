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

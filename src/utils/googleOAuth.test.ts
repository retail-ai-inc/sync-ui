import { googleEnabled, googleSignInURL, parseGoogleFile, toggleGoogleConfig } from './googleOAuth';

const config = {
  clientId: 'client+id',
  clientSecret: '********',
  redirectUri: 'https://sync.test/auth/google/callback?x=1&y=2',
  enabled: true,
};

it('builds Google login from a masked public response with no scopes or endpoint', () => {
  const url = new URL(googleSignInURL(config));
  expect(url.origin).toBe('https://accounts.google.com');
  expect(url.searchParams.get('client_id')).toBe(config.clientId);
  expect(url.searchParams.get('redirect_uri')).toBe(config.redirectUri);
  expect(url.searchParams.get('scope')).toBe('email profile');
  expect(url.searchParams.get('response_type')).toBe('code');
  expect(url.href).not.toContain(config.clientSecret);
  expect(googleEnabled({ ...config, enabled: false })).toBe(false);
  expect(googleEnabled({ clientId: 'legacy' })).toBe(true);
});

it('keeps an existing masked credential when toggling without an upload', () => {
  const disabled = toggleGoogleConfig(config, false);
  expect(disabled).toMatchObject({ ...config, enabled: false });
  expect(toggleGoogleConfig(disabled, true)).toMatchObject(config);
  expect(() => toggleGoogleConfig({ enabled: false }, true)).toThrow();
  expect(() => toggleGoogleConfig({ ...config, clientSecret: undefined }, false)).toThrow();
  expect(toggleGoogleConfig({ enabled: false }, false)).toEqual({ enabled: false });
});

it('reads Google web and legacy configurations and rejects malformed data', () => {
  const web = { client_id: 'id', client_secret: 'secret', redirect_uris: [config.redirectUri] };
  expect(parseGoogleFile(JSON.stringify({ web }))).toMatchObject({
    clientId: 'id',
    clientSecret: 'secret',
    redirectUri: config.redirectUri,
  });
  expect(parseGoogleFile(JSON.stringify(config))).toMatchObject(config);
  expect(() => parseGoogleFile('not json')).toThrow('jsonParseError');
  expect(() => parseGoogleFile('{}')).toThrow('missingClientId');
  expect(() => parseGoogleFile('{"client_id":"id"}')).toThrow('missingClientSecret');
  expect(() => parseGoogleFile(JSON.stringify({ web: { ...web, redirect_uris: [] } }))).toThrow(
    'missingRedirectUri',
  );
});

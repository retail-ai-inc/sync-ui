import { returnPath, saveAuthToken, loginURL } from './auth';
import { authFetch } from './authFetch';

describe('authFetch', () => {
  const realFetch = global.fetch;
  let sent: { url: any; init: RequestInit | undefined };

  beforeEach(() => {
    localStorage.clear();
    sent = { url: undefined, init: undefined };
    global.fetch = jest.fn((url: any, init?: RequestInit) => {
      sent = { url, init };
      return Promise.resolve({ status: 200, json: () => Promise.resolve({}) } as Response);
    }) as any;
  });

  afterEach(() => {
    history.replaceState(null, '', '/');
    global.fetch = realFetch;
  });

  const headerSent = () => new Headers(sent.init?.headers).get('Authorization');

  it('sends the saved access token', async () => {
    localStorage.setItem('accessToken', 'a-token');

    await authFetch('/api/backup', { method: 'GET' });

    expect(sent.url).toBe('/api/backup');
    expect(headerSent()).toBe('Bearer a-token');
  });

  it('keeps content headers and the request body', async () => {
    localStorage.setItem('accessToken', 'a-token');

    await authFetch('/api/backup/1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });

    const headers = new Headers(sent.init?.headers);
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(headers.get('Authorization')).toBe('Bearer a-token');
    expect(sent.init?.method).toBe('PUT');
    expect(sent.init?.body).toBe('{}');
  });

  it('respects a stored token type', async () => {
    localStorage.setItem('accessToken', 'a-token');
    localStorage.setItem('tokenType', 'Token');

    await authFetch('/api/backup');

    expect(headerSent()).toBe('Token a-token');
  });

  it('omits authorization when signed out', async () => {
    await authFetch('/api/backup');

    expect(headerSent()).toBeNull();
  });

  it('keeps an explicit authorization header', async () => {
    localStorage.setItem('accessToken', 'a-token');

    await authFetch('/api/backup', { headers: { Authorization: 'Bearer explicit' } });

    expect(headerSent()).toBe('Bearer explicit');
  });

  it('clears all session data on a 401', async () => {
    history.replaceState(null, '', '/user/login');
    saveAuthToken('stale');
    localStorage.setItem('tokenType', 'Bearer');
    global.fetch = jest.fn(() =>
      Promise.resolve({ status: 401, json: () => Promise.resolve({}) } as Response),
    ) as any;

    await authFetch('/api/backup');

    expect(localStorage.getItem('accessToken')).toBeNull();
    expect(localStorage.getItem('tokenType')).toBeNull();
    expect(localStorage.getItem('loginTime')).toBeNull();
  });

  it('returns the original response', async () => {
    const response = await authFetch('/api/backup');

    expect(response.status).toBe(200);
  });

  it('does not send credentials to a different origin', async () => {
    saveAuthToken('local');
    await authFetch('https://other.test/api/backup');
    expect(headerSent()).toBeNull();
  });

  it('ignores a 401 received after signing in with another token', async () => {
    saveAuthToken('old');
    global.fetch = jest.fn(async () => {
      saveAuthToken('new');
      return { status: 401 } as Response;
    });
    await authFetch('/api/backup');
    expect(localStorage.getItem('accessToken')).toBe('new');
  });

  it('keeps the local route but never redirects to another origin or a sign-in page', () => {
    const path = '/backup?q=1#abc';
    history.replaceState(null, '', path);
    expect(loginURL()).toBe('/user/login?redirect=' + encodeURIComponent(path));
    expect(returnPath(path)).toBe(path);
    for (const value of [
      null,
      'https://other.test',
      '//other.test',
      '/\\other.test',
      '/\t/[invalid',
      '/user/login',
      '/User/Login/',
      '/auth/google/callback/?code=anything',
      '/auth/google/callback?code=anything',
    ]) {
      expect(returnPath(value)).toBe('/');
    }
  });
});

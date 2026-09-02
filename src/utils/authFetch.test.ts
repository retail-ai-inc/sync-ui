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
    global.fetch = realFetch;
  });

  const headerSent = () => new Headers(sent.init?.headers).get('Authorization');

  // 这是这个页面坏掉的原因：原生 fetch 绕过 umi 的拦截器，所以 Backup 页面的
  // 9 处调用从来没带过 token，后端加上鉴权之后就全是 401。
  it('把 token 作为 Authorization 头发出去', async () => {
    localStorage.setItem('accessToken', 'a-token');

    await authFetch('/api/backup', { method: 'GET' });

    expect(sent.url).toBe('/api/backup');
    expect(headerSent()).toBe('Bearer a-token');
  });

  it('保留调用点自己设的头', async () => {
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

  it('沿用存下来的 tokenType', async () => {
    localStorage.setItem('accessToken', 'a-token');
    localStorage.setItem('tokenType', 'Token');

    await authFetch('/api/backup');

    expect(headerSent()).toBe('Token a-token');
  });

  it('没有 token 时不发这个头，而不是发一个空的', async () => {
    await authFetch('/api/backup');

    expect(headerSent()).toBeNull();
  });

  it('调用点自己带了 Authorization 就不覆盖', async () => {
    localStorage.setItem('accessToken', 'a-token');

    await authFetch('/api/backup', { headers: { Authorization: 'Bearer explicit' } });

    expect(headerSent()).toBe('Bearer explicit');
  });

  // 401 表示手里的 token 不再有效。原生 fetch 不走 umi 的 errorHandler，所以
  // 这里要自己清掉，否则页面会拿着一个坏 token 一直转。
  it('401 时清掉坏掉的 token', async () => {
    localStorage.setItem('accessToken', 'stale');
    localStorage.setItem('tokenType', 'Bearer');
    global.fetch = jest.fn(() =>
      Promise.resolve({ status: 401, json: () => Promise.resolve({}) } as Response),
    ) as any;

    await authFetch('/api/backup');

    expect(localStorage.getItem('accessToken')).toBeNull();
    expect(localStorage.getItem('tokenType')).toBeNull();
  });

  it('把响应原样交回调用点', async () => {
    const response = await authFetch('/api/backup');

    expect(response.status).toBe(200);
  });
});

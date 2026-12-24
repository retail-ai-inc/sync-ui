export const loginPath = '/user/login';
export const callbackPath = '/auth/google/callback';

const sessionKeys = ['accessToken', 'tokenType', 'loginTime'];

// A sign-in that is not remembered lives in sessionStorage, which the browser
// clears when the tab closes. Read it first: it is the newer one in this tab.
const tokenStore = () =>
  sessionStorage.getItem('accessToken') === null ? localStorage : sessionStorage;

export const getToken = () => tokenStore().getItem('accessToken');

export function authorizationHeader() {
  const store = tokenStore();
  const token = store.getItem('accessToken');
  return token ? `${store.getItem('tokenType') || 'Bearer'} ${token}` : undefined;
}

export function removeToken() {
  for (const key of sessionKeys) {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  }
}

export function saveAuthToken(token: string, remember = true) {
  if (!token) return false;
  removeToken();
  const store = remember ? localStorage : sessionStorage;
  store.setItem('accessToken', token);
  store.setItem('tokenType', 'Bearer');
  store.setItem('loginTime', Date.now().toString());
  return true;
}

export function isLoginPage(path: string) {
  const normalized = path.replace(/\/+$/, '').toLowerCase();
  return normalized === loginPath || normalized === callbackPath;
}

export function loginURL() {
  const { pathname, search, hash } = window.location;
  return isLoginPage(pathname)
    ? loginPath
    : `${loginPath}?redirect=${encodeURIComponent(pathname + search + hash)}`;
}

// A redirect is a route in this console. Never forward a login code or revisit a login page.
export function returnPath(value: string | null) {
  if (!value?.startsWith('/') || /^\/[/\\]/.test(value)) return '/';
  let url: URL;
  try {
    url = new URL(value, window.location.origin);
  } catch {
    return '/';
  }
  if (
    url.origin !== window.location.origin ||
    url.pathname.startsWith('//') ||
    isLoginPage(url.pathname)
  ) {
    return '/';
  }
  return url.pathname + url.search + url.hash;
}

export function isLocalRequest(url: string, baseURL?: string) {
  const base = baseURL ? new URL(baseURL, window.location.href) : window.location.href;
  return new URL(url, base).origin === window.location.origin;
}

// A late 401 from an old tab/request must not sign a newly logged-in user out.
export function expireSession(sentHeader?: string | null) {
  if (sentHeader !== authorizationHeader()) return;
  removeToken();
  if (!isLoginPage(window.location.pathname)) {
    window.location.replace(loginURL());
  }
}

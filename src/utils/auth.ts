export const loginPath = '/user/login';
export const callbackPath = '/auth/google/callback';

export const getToken = () => localStorage.getItem('accessToken');

export function authorizationHeader() {
  const token = getToken();
  return token ? `${localStorage.getItem('tokenType') || 'Bearer'} ${token}` : undefined;
}

export function saveAuthToken(token: string, tokenType = 'Bearer') {
  if (!token) return false;
  localStorage.setItem('accessToken', token);
  localStorage.setItem('tokenType', tokenType);
  localStorage.setItem('loginTime', Date.now().toString());
  return true;
}

export function removeToken() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('tokenType');
  localStorage.removeItem('loginTime');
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

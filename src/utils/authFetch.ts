/**
 * fetch，带上登录 token。
 *
 * umi 的 request 有一个拦截器负责加 Authorization 头，但 Backup、AddSync 和
 * AuthSettings 这三个页面用的是原生 fetch —— 它绕过拦截器，所以这 14 处调用
 * 从来没带过 token。后端把这些端点放到鉴权后面之后，这些页面就全部
 * 401 了，和 token 是否过期无关：任何人、任何时候都是 401。
 *
 * 所以这里只有一个地方读 token，14 个调用点改成调它。
 */
export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const token = localStorage.getItem('accessToken');
  const tokenType = localStorage.getItem('tokenType') || 'Bearer';

  const headers = new Headers(init.headers);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `${tokenType} ${token}`);
  }

  const response = await fetch(input, { ...init, headers });

  // 401 表示手里的 token 不再有效，而不是这次请求出了问题。原生 fetch 不走
  // umi 的 errorHandler，所以这里要自己处理，否则页面会停在一个永远加载不出
  // 来的状态上。
  if (response.status === 401) {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('tokenType');
    const { pathname, search } = window.location;
    if (pathname !== '/user/login') {
      window.location.href = `/user/login?redirect=${encodeURIComponent(pathname + search)}`;
    }
  }

  return response;
}
